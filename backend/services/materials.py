import json

from fastapi import HTTPException
from pydantic import ValidationError

from ..config import MAX_FILES_PER_UPLOAD
from ..db import call, rows
from ..schemas import MaterialInput, NewMaterial
from .shares import serialize_shares
from .rag_ingestion import queue_index_material
from .storage import storage_file, upload_transaction


def teacher_profile(user: str):
    return rows("usp_KhoGiangVien_HoSo", user)[0]


def courses(user: str):
    return rows("usp_HocPhan_DanhSachChoKho", user)


def creation_courses(user: str):
    return rows("usp_KhoGiangVien_HocPhanTaoTaiLieu", user)


def topics(user: str, course: str):
    return rows("usp_ChuDe_DanhSachTheoHocPhan", user, course)


def create_topic(user: str, course: str, title: str):
    return rows("usp_KhoGiangVien_TaoChuDe", user, course, title)[0]


def classes_for_creation(user: str, course: str):
    return rows("usp_KhoGiangVien_LopKhiTaoTaiLieu", user, course)


def material_list(user: str, course, topic, q, kind, scope: str):
    procedure = "usp_KhoGiangVien_DanhSachBoMon" if scope == "department" else "usp_KhoGiangVien_DanhSachCuaToi"
    return rows(procedure, user, course, topic, (q or "").strip() or None, kind)


def dashboard(user: str):
    keys = rows("usp_KhoGiangVien_KhoaTepDashboard", user)
    available = json.dumps([row["KhoaLuuTru"] for row in keys if storage_file(row["KhoaLuuTru"]) is not None])
    totals, recent, expiring, courses_data, uploads, classes = call("usp_KhoGiangVien_Dashboard", user, available)
    return {"totals": totals[0], "recent": recent, "expiring": expiring,
            "courses": courses_data, "uploads": uploads, "classes": classes}


def create_material(user: str, data: MaterialInput):
    return rows("usp_TaiLieu_Tao", user, data.topic, data.title, data.kind, data.description)[0]


def material_detail(user: str, material: str):
    summary, files = call("usp_KhoGiangVien_ChiTiet", user, material)
    for file in files:
        key = file.pop("KhoaLuuTru", None)
        file["TepCoSan"] = storage_file(key) is not None
    return {**summary[0], "files": files}


def edit_material(user: str, material: str, data: MaterialInput):
    call("usp_TaiLieu_CapNhat", user, material, data.topic, data.title, data.kind, data.description)


def create_with_files(user: str, metadata: str, files, background_tasks):
    try:
        data = NewMaterial.model_validate_json(metadata)
    except ValidationError as error:
        raise HTTPException(422, "Kiểm tra thông tin bộ tài liệu và các lớp được chọn.") from error
    uploads = files or []
    if len(uploads) > MAX_FILES_PER_UPLOAD:
        raise HTTPException(422, f"Chọn tối đa {MAX_FILES_PER_UPLOAD} tệp mỗi lần.")
    if data.shares and not uploads:
        raise HTTPException(422, "Đính kèm ít nhất một tệp trước khi chia sẻ.")
    saved = upload_transaction(
        uploads, "usp_KhoGiangVien_TaoTaiLieuKemTep", user,
        data.topic, data.title, data.kind, data.description,
        extra=(serialize_shares(data.shares),),
    )
    material = saved[-1][0]
    if uploads:
        queue_index_material(user, material["TaiLieuID"], background_tasks)
    return material


def upload_material_files(user: str, material: str, files, background_tasks):
    if not 1 <= len(files) <= MAX_FILES_PER_UPLOAD:
        raise HTTPException(422, f"Chọn từ 1 đến {MAX_FILES_PER_UPLOAD} tệp mỗi lần.")
    material_detail(user, material)
    result = upload_transaction(files, "usp_KhoGiangVien_ThemNhieuTep", user, material)
    queue_index_material(user, material, background_tasks)
    return result
