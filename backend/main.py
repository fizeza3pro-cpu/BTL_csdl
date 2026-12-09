import json
import mimetypes
import os
import secrets
from datetime import UTC, datetime, timedelta
from pathlib import Path, PurePosixPath
from typing import Annotated, Literal
from uuid import uuid4

import jwt
from dotenv import load_dotenv
from fastapi import Cookie, Depends, FastAPI, File, Form, Header, HTTPException, Query, Response, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints, ValidationError
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError

from .db import call, rows
from .management import management_router

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
RUNTIME = ROOT / ".runtime"
RUNTIME.mkdir(exist_ok=True)
FILE_ROOT = (ROOT / os.getenv("FILE_ROOT", ".runtime/files")).resolve()
FILE_ROOT.mkdir(parents=True, exist_ok=True)
COOKIE = "kho_session"
SESSION_AGE = timedelta(hours=8)
LIMIT = 25 * 1024 * 1024
TYPES = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".doc", ".ppt", ".pptx",
         ".xls", ".xlsx", ".txt", ".csv", ".zip"}
PREVIEW = {"application/pdf", "image/png", "image/jpeg", "image/webp"}
passwords = PasswordHash.recommended()
DUMMY = passwords.hash(secrets.token_hex(24))


def session_secret():
    if configured := os.getenv("SESSION_SECRET"):
        return configured
    path = RUNTIME / "session-key"
    if not path.exists():
        pending = RUNTIME / f"key-{uuid4().hex}"
        pending.write_text(secrets.token_urlsafe(48), encoding="ascii")
        try:
            os.link(pending, path)
        except FileExistsError:
            pass
        finally:
            pending.unlink()
    return path.read_text(encoding="ascii")


SECRET = session_secret()
app = FastAPI(title="Kho tài liệu")


@app.middleware("http")
async def api_requests(request, call_next):
    if request.url.path.startswith("/api/"):
        if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("X-Kho-Action") != "1":
            return JSONResponse({"detail": "Yêu cầu không hợp lệ."}, status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    return await call_next(request)


Code = Annotated[str, StringConstraints(min_length=1, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Login(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
    password: str = Field(min_length=1, max_length=256)


class Material(BaseModel):
    topic: Code
    title: Title
    kind: Literal[0, 1, 2, 3]
    description: str | None = Field(default=None, max_length=10000)


class FileEdit(BaseModel):
    title: Title
    position: int = Field(ge=1, le=2147483647)


class Share(BaseModel):
    class_id: Code
    expires_at: AwareDatetime
    allow_download: bool


class ShareExpiry(BaseModel):
    expires_at: AwareDatetime


class SharePermission(BaseModel):
    allow_download: bool


class NewMaterial(Material):
    shares: list[Share] = Field(default_factory=list)


class NewTopic(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]


def session_claims(session: Annotated[str | None, Cookie(alias=COOKIE)] = None):
    try:
        claims = jwt.decode(session or "", SECRET, algorithms=["HS256"],
                            options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError as error:
        raise HTTPException(401, "Vui lòng đăng nhập để tiếp tục.") from error
    return claims


Session = Annotated[dict, Depends(session_claims)]


def current_user(claims: Session):
    if claims.get("role", "teacher") not in {"teacher", "admin", "training"}:
        raise HTTPException(403, "Chức năng dành cho giảng viên.")
    return claims["sub"]


def current_student(claims: Session):
    if claims.get("role") != "student":
        raise HTTPException(403, "Chức năng dành cho học viên.")
    return claims["sub"]


def current_admin(claims: Session):
    if claims.get("role") not in {"admin", "training"}:
        raise HTTPException(403, "Chức năng dành cho quản trị viên.")
    return claims["sub"]


User = Annotated[str, Depends(current_user)]
Student = Annotated[str, Depends(current_student)]
AdminUser = Annotated[str, Depends(current_admin)]


@app.post("/api/session")
def login(data: Login, response: Response):
    candidates = rows("usp_Kho_TaiKhoanDangNhap", data.username)
    account = candidates[0] if candidates else None
    try:
        verified = passwords.verify(data.password, account["PasswordHash"] if account else DUMMY)
    except (UnknownHashError, ValueError):
        verified = False
    if not account or not verified:
        raise HTTPException(401, "Tên đăng nhập hoặc mật khẩu không đúng.")
    account.pop("PasswordHash")
    token = jwt.encode({"sub": account["NguoiDungID"], "role": account["Role"], "exp": datetime.now(UTC) + SESSION_AGE},
                       SECRET, algorithm="HS256")
    response.set_cookie(COOKIE, token, httponly=True, samesite="strict",
                        secure=os.getenv("SESSION_SECURE") == "1",
                        max_age=int(SESSION_AGE.total_seconds()))
    return account


@app.get("/api/session")
def session_profile(claims: Session):
    role = claims.get("role")
    if role in {"training", "admin"}:
        return rows("usp_KhoQuanLy_HoSo", claims["sub"], role)[0]
    if claims.get("role") == "student":
        return {**student_profile(claims["sub"]), "Role": "student"}
    return {**profile(claims["sub"]), "Role": "teacher"}


app.include_router(management_router(session_claims, passwords.hash))


@app.get("/api/profile")
def profile(user: User):
    return rows("usp_KhoGiangVien_HoSo", user)[0]


@app.delete("/api/session", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE, samesite="strict", secure=os.getenv("SESSION_SECURE") == "1")


@app.get("/api/student/profile")
def student_profile(student: Student):
    return rows("usp_KhoHocVien_HoSo", student)[0]


def student_storage(student: str, room: str | None = None) -> str:
    keys = rows("usp_KhoHocVien_KhoaTep", student, room)
    return json.dumps([row["KhoaLuuTru"] for row in keys if storage_file(row["KhoaLuuTru"]) is not None])


@app.get("/api/student/dashboard")
def student_dashboard(student: Student):
    totals, recent, expiring, classes = call("usp_KhoHocVien_Dashboard", student, student_storage(student))
    return {"totals": totals[0], "recent": recent, "expiring": expiring, "classes": classes}


@app.get("/api/student/classes")
def student_classes(student: Student):
    return rows("usp_HocVien_LayLopCuaToi", student)


@app.get("/api/student/classes/{room}/materials")
def student_materials(room: Code, student: Student):
    return rows("usp_HocVien_LayHocLieuTheoLop", student, room, student_storage(student, room))


@app.get("/api/student/classes/{room}/materials/{material}")
def student_material(room: Code, material: Code, student: Student):
    summary, files = call("usp_KhoHocVien_ChiTiet", student, room, material, student_storage(student, room))
    return {**summary[0], "files": files}


@app.get("/api/student/search")
def student_search(student: Student, q: Annotated[str | None, Query(max_length=100)] = None,
                   room: Code | None = None, course: Code | None = None, topic: Code | None = None,
                   kind: Annotated[int | None, Query(ge=0, le=3)] = None,
                   page: Annotated[int, Query(ge=1, le=100000)] = 1):
    return rows("usp_HocVien_TimHocLieu", student, (q or "").strip() or None, room, course, topic, kind, page, 20,
                student_storage(student, room))


@app.get("/api/student/topics")
def student_topics(student: Student, course: Code, room: Code | None = None):
    return rows("usp_KhoHocVien_ChuDe", student, room, course, student_storage(student, room))


@app.get("/api/student/classes/{room}/files/{file}/{action}")
def student_file(room: Code, file: Code, action: Literal["view", "download"], student: Student):
    preview = action == "view"
    procedure = "usp_HocVien_LayTepDeXem" if preview else "usp_HocVien_LayTepDeTai"
    item = rows(procedure, student, room, file)[0]
    if preview and item["MimeType"] not in PREVIEW:
        raise HTTPException(415, "Định dạng này chưa hỗ trợ xem trực tuyến.")
    return open_file(item, preview)


@app.get("/api/courses")
def courses(user: User):
    return rows("usp_HocPhan_DanhSachChoKho", user)


@app.get("/api/courses/for-creation")
def creation_courses(user: User):
    return rows("usp_KhoGiangVien_HocPhanTaoTaiLieu", user)


@app.get("/api/courses/{course}/topics")
def topics(course: Code, user: User):
    return rows("usp_ChuDe_DanhSachTheoHocPhan", user, course)


@app.post("/api/courses/{course}/topics", status_code=201)
def create_topic(course: Code, data: NewTopic, user: User):
    return rows("usp_KhoGiangVien_TaoChuDe", user, course, data.title)[0]


@app.get("/api/courses/{course}/eligible-classes")
def classes_for_creation(course: Code, user: User):
    return rows("usp_KhoGiangVien_LopKhiTaoTaiLieu", user, course)


@app.get("/api/materials")
def materials(user: User, course: Code | None = None, topic: Code | None = None,
              q: Annotated[str | None, Query(max_length=100)] = None,
              kind: Annotated[int | None, Query(ge=0, le=3)] = None,
              scope: Literal["department", "mine"] = "mine"):
    procedure = ("usp_KhoGiangVien_DanhSachBoMon" if scope == "department"
                 else "usp_KhoGiangVien_DanhSachCuaToi")
    return rows(procedure, user, course, topic, (q or "").strip() or None, kind)

@app.get("/api/dashboard")
def dashboard(user: User):
    keys = rows("usp_KhoGiangVien_KhoaTepDashboard", user)
    available = json.dumps([row["KhoaLuuTru"] for row in keys if storage_file(row["KhoaLuuTru"]) is not None])
    totals, recent, expiring, courses, uploads, classes = call("usp_KhoGiangVien_Dashboard", user, available)
    return {"totals": totals[0], "recent": recent, "expiring": expiring,
            "courses": courses, "uploads": uploads, "classes": classes}


@app.post("/api/materials", status_code=201)
def create_material(data: Material, user: User):
    return rows("usp_TaiLieu_Tao", user, data.topic, data.title, data.kind, data.description)[0]


@app.get("/api/materials/{material}")
def detail(material: Code, user: User):
    summary, files = call("usp_KhoGiangVien_ChiTiet", user, material)
    for file in files:
        key = file.pop("KhoaLuuTru", None)
        file["TepCoSan"] = storage_file(key) is not None
    return {**summary[0], "files": files}


@app.put("/api/materials/{material}", status_code=204)
def edit_material(material: Code, data: Material, user: User):
    call("usp_TaiLieu_CapNhat", user, material, data.topic, data.title, data.kind, data.description)


def save_upload(upload, note=None):
    filename = (upload.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    extension = Path(filename).suffix.lower()
    if not filename or len(filename) > 255 or extension not in TYPES:
        raise HTTPException(422, "Định dạng hoặc tên tệp không được hỗ trợ.")
    key = uuid4().hex
    path = FILE_ROOT / key
    try:
        with path.open("xb") as target:
            size = 0
            while block := upload.file.read(1024 * 1024):
                size += len(block)
                if size > LIMIT:
                    raise HTTPException(413, "Mỗi tệp được phép có dung lượng tối đa 25 MB.")
                target.write(block)
            if not size:
                raise HTTPException(422, "Tệp tải lên đang trống.")
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {"title": Path(filename).stem[:200], "filename": filename, "size": size,
            "mime": mimetypes.guess_type(filename)[0] or "application/octet-stream",
            "storage_key": key, "note": note}


def upload_transaction(files, procedure, *parameters, extra=()):
    stored = []
    try:
        for upload in files:
            stored.append(save_upload(upload))
        return call(procedure, *parameters, json.dumps(stored), *extra)
    except Exception as error:
        # If the SQL connection drops during commit, retain bytes until its outcome is known.
        if not isinstance(error, HTTPException) or error.status_code < 500:
            for item in stored:
                (FILE_ROOT / item["storage_key"]).unlink(missing_ok=True)
        raise


@app.post("/api/materials/with-files", status_code=201)
def create_with_files(user: User, metadata: Annotated[str, Form(max_length=200000)],
                      files: Annotated[list[UploadFile] | None, File()] = None):
    try:
        data = NewMaterial.model_validate_json(metadata)
    except ValidationError as error:
        raise HTTPException(422, "Kiểm tra thông tin bộ tài liệu và các lớp được chọn.") from error
    uploads = files or []
    if len(uploads) > 10:
        raise HTTPException(422, "Chọn tối đa 10 tệp mỗi lần.")
    if data.shares and not uploads:
        raise HTTPException(422, "Đính kèm ít nhất một tệp trước khi chia sẻ.")
    saved = upload_transaction(uploads, "usp_KhoGiangVien_TaoTaiLieuKemTep",
                               user, data.topic, data.title, data.kind, data.description,
                               extra=(serialize_shares(data.shares),))
    return saved[-1][0]


@app.post("/api/materials/{material}/files", status_code=201)
def upload_files(material: Code, files: Annotated[list[UploadFile], File()], user: User):
    if not 1 <= len(files) <= 10:
        raise HTTPException(422, "Chọn từ 1 đến 10 tệp mỗi lần.")
    detail(material, user)
    return upload_transaction(files, "usp_KhoGiangVien_ThemNhieuTep", user, material)


@app.put("/api/materials/{material}/files/{file}", status_code=204)
def rename_file(material: Code, file: Code, data: FileEdit, user: User):
    call("usp_TepTaiLieu_CapNhatThongTin", user, material, file, data.title, data.position)


@app.get("/api/materials/{material}/files/{file}/versions")
def history(material: Code, file: Code, user: User):
    return rows("usp_TepTaiLieu_LichSu", user, material, file)


@app.post("/api/materials/{material}/files/{file}/versions", status_code=201)
def upload_version(material: Code, file: Code, upload: Annotated[UploadFile, File()],
                   user: User, note: Annotated[str | None, Form(max_length=500)] = None):
    if not any(item["TepTaiLieuID"] == file for item in detail(material, user)["files"]):
        raise HTTPException(404, "Không tìm thấy mục tệp trong bộ.")
    stored = save_upload(upload, note)
    try:
        return rows("usp_TepTaiLieu_ThemPhienBan", user, material, file, stored["storage_key"],
                    stored["filename"], stored["mime"], stored["size"], stored["note"])[0]
    except HTTPException as error:
        if error.status_code < 500:
            (FILE_ROOT / stored["storage_key"]).unlink(missing_ok=True)
        raise


def storage_file(key: str | None) -> Path | None:
    if not key:
        return None
    relative = PurePosixPath(key.replace("\\", "/"))
    if relative.is_absolute() or any(part == ".." or ":" in part for part in relative.parts):
        return None
    path = (FILE_ROOT / relative).resolve()
    if not path.is_relative_to(FILE_ROOT) or not path.is_file():
        return None
    return path


@app.get("/api/versions/{version}")
def get_file(version: Code, user: User, preview: bool = False):
    item = rows("usp_TepTaiLieu_LayPhienBanKho", user, version)[0]
    return open_file(item, preview)


def open_file(item, preview: bool):
    path = storage_file(item["KhoaLuuTru"])
    if path is None:
        raise HTTPException(404, "Tệp này chưa có trong thư mục lưu trữ trên máy.")
    inline = preview and item["MimeType"] in PREVIEW
    return FileResponse(path, filename=item["TenTepGoc"],
                        media_type=item["MimeType"] if inline else "application/octet-stream",
                        content_disposition_type="inline" if inline else "attachment",
                        headers={"X-Content-Type-Options": "nosniff",
                                 "Content-Security-Policy": "sandbox; default-src 'none'"})


@app.get("/api/materials/{material}/eligible-classes")
def eligible(material: Code, user: User):
    return rows("usp_ChiaSe_LayLopCoTheChon", user, material)


@app.get("/api/materials/{material}/shares")
def shares(material: Code, user: User):
    result = rows("usp_ChiaSe_DanhSachTheoTaiLieu", user, material)
    # The newer SQL procedure returns only active shares and omits the status flag.
    for share in result:
        share.setdefault("DangChiaSe", True)
    return result


def serialize_shares(data):
    ids = {share.class_id.upper() for share in data}
    if len(ids) != len(data):
        raise HTTPException(422, "Mỗi lớp chỉ được xuất hiện một lần.")
    payload = [{
        "class_id": share.class_id,
        "expires_at": share.expires_at.astimezone(UTC).replace(tzinfo=None).isoformat(timespec="seconds"),
        "allow_download": share.allow_download,
    } for share in data]
    return json.dumps(payload)


@app.put("/api/materials/{material}/shares", status_code=204)
def save_shares(material: Code, data: list[Share], user: User):
    if not data:
        raise HTTPException(422, "Hãy chọn ít nhất một lớp.")
    call("usp_KhoGiangVien_LuuChiaSe", user, material, serialize_shares(data))


@app.delete("/api/materials/{material}/shares/{class_id}", status_code=204)
def revoke(material: Code, class_id: Code, user: User):
    call("usp_ChiaSe_ThuHoi", user, material, class_id)


@app.patch("/api/materials/{material}/shares/{class_id}/expiry", status_code=204)
def extend_share(material: Code, class_id: Code, data: ShareExpiry, user: User):
    expiry = data.expires_at.astimezone(UTC).replace(tzinfo=None, microsecond=0)
    call("usp_ChiaSe_GiaHan", user, material, class_id, expiry)


@app.patch("/api/materials/{material}/shares/{class_id}/permission", status_code=204)
def change_share_permission(material: Code, class_id: Code, data: SharePermission, user: User):
    call("usp_ChiaSe_DoiQuyenTai", user, material, class_id, data.allow_download)


@app.get("/api/materials/{material}/share-history")
def share_history(material: Code, user: User):
    return rows("usp_KhoGiangVien_SuKienChiaSe", user, material)

@app.get("/api/trash")
def trash(user: User):
    return rows("usp_ThungRac_DanhSach", user)


@app.delete("/api/materials/{material}", status_code=204)
def trash_material(material: Code, user: User):
    call("usp_TaiLieu_XoaMem", user, material)


@app.post("/api/materials/{material}/restore", status_code=204)
def restore_material(material: Code, user: User):
    call("usp_TaiLieu_KhoiPhuc", user, material)


def purge_storage(keys: list[dict]):
    for row in keys:
        path = storage_file(row.get("KhoaLuuTru"))
        if path is not None:
            path.unlink(missing_ok=True)


@app.delete("/api/materials/{material}/permanent", status_code=204)
def hard_delete_material(material: Code, user: AdminUser):
    purge_storage(rows("usp_TaiLieu_XoaCung", user, material))


@app.delete("/api/materials/{material}/files/{file}", status_code=204)
def trash_file(material: Code, file: Code, user: User):
    call("usp_TepTaiLieu_XoaMem", user, material, file)


@app.delete("/api/materials/{material}/files/{file}/permanent", status_code=204)
def hard_delete_file(material: Code, file: Code, user: AdminUser):
    purge_storage(rows("usp_TepTaiLieu_XoaCung", user, material, file))


@app.post("/api/materials/{material}/files/{file}/restore", status_code=204)
def restore_file(material: Code, file: Code, user: User):
    call("usp_TepTaiLieu_KhoiPhuc", user, material, file)


if (ROOT / "frontend/dist/index.html").is_file():
    app.mount("/", StaticFiles(directory=ROOT / "frontend/dist", html=True), name="web")
