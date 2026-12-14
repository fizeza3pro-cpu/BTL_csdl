import json
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

from fastapi import HTTPException

from ..config import DOCX_MIME, MAX_BULK_DOWNLOAD_SIZE_BYTES, MAX_BULK_DOWNLOAD_SIZE_MB, MAX_FILES_PER_BULK_DOWNLOAD, PREVIEW
from ..db import call, rows
from .storage import open_file, storage_file


def student_profile(student: str):
    return rows("usp_KhoHocVien_HoSo", student)[0]


def student_storage(student: str, room: str | None = None) -> str:
    keys = rows("usp_KhoHocVien_KhoaTep", student, room)
    available = [row["KhoaLuuTru"] for row in keys if storage_file(row["KhoaLuuTru"]) is not None]
    return json.dumps(available)


def student_dashboard(student: str):
    totals, recent, expiring, classes = call("usp_KhoHocVien_Dashboard", student, student_storage(student))
    return {"totals": totals[0], "recent": recent, "expiring": expiring, "classes": classes}


def student_classes(student: str):
    return rows("usp_HocVien_LayLopCuaToi", student)


def student_materials(student: str, room: str):
    return rows("usp_HocVien_LayHocLieuTheoLop", student, room, student_storage(student, room))


def student_material(student: str, room: str, material: str):
    summary, files = call("usp_KhoHocVien_ChiTiet", student, room, material, student_storage(student, room))
    return {**summary[0], "files": files}


def student_search(student: str, q, room, course, topic, kind, page: int):
    return rows("usp_HocVien_TimHocLieu", student, (q or "").strip() or None, room, course, topic, kind, page, 20,
                student_storage(student, room))


def student_topics(student: str, course: str, room):
    return rows("usp_KhoHocVien_ChuDe", student, room, course, student_storage(student, room))


def student_file(student: str, room: str, file: str, preview: bool):
    procedure = "usp_HocVien_LayTepDeXem" if preview else "usp_HocVien_LayTepDeTai"
    item = rows(procedure, student, room, file)[0]
    is_docx = item["MimeType"] == DOCX_MIME or str(item.get("TenTepGoc", "")).lower().endswith(".docx")
    if preview and item["MimeType"] not in PREVIEW and not is_docx:
        raise HTTPException(415, "Định dạng này chưa hỗ trợ xem trực tuyến.")
    return open_file(item, preview)


def student_material_archive(student: str, room: str, material: str, file_ids: list[str]):
    if len(file_ids) > MAX_FILES_PER_BULK_DOWNLOAD:
        raise HTTPException(422, f"Ch\u1ecdn t\u1ed1i \u0111a {MAX_FILES_PER_BULK_DOWNLOAD} t\u00e0i li\u1ec7u m\u1ed7i l\u1ea7n.")
    if len(set(file_ids)) != len(file_ids):
        raise HTTPException(422, "Danh s\u00e1ch t\u00e0i li\u1ec7u b\u1ecb tr\u00f9ng.")

    detail = student_material(student, room, material)
    available = {item["TepTaiLieuID"]: item for item in detail["files"]}
    selected = []
    total_bytes = 0
    for file_id in file_ids:
        item = available.get(file_id)
        if item is None:
            raise HTTPException(404, "T\u00e0i li\u1ec7u kh\u00f4ng c\u00f2n trong b\u1ed9 ho\u1eb7c b\u1ea1n kh\u00f4ng c\u00f3 quy\u1ec1n truy c\u1eadp.")
        if not item.get("ChoPhepTaiXuong"):
            raise HTTPException(403, "C\u00f3 t\u00e0i li\u1ec7u ch\u1ec9 \u0111\u01b0\u1ee3c ph\u00e9p xem, kh\u00f4ng th\u1ec3 t\u1ea3i xu\u1ed1ng.")

        response = student_file(student, room, file_id, preview=False)
        path = Path(response.path)
        total_bytes += path.stat().st_size
        if total_bytes > MAX_BULK_DOWNLOAD_SIZE_BYTES:
            raise HTTPException(413, f"T\u1ed5ng dung l\u01b0\u1ee3ng t\u00e0i li\u1ec7u kh\u00f4ng \u0111\u01b0\u1ee3c v\u01b0\u1ee3t qu\u00e1 {MAX_BULK_DOWNLOAD_SIZE_MB} MB.")
        original_name = str(item.get("TenTepGoc") or file_id).replace("\\", "/")
        filename = PurePosixPath(original_name).name.replace("\x00", "").strip() or file_id
        selected.append((path, filename))

    archive_file = tempfile.TemporaryFile(mode="w+b")
    try:
        used_names: set[str] = set()
        with zipfile.ZipFile(archive_file, "w", compression=zipfile.ZIP_DEFLATED, allowZip64=True) as archive:
            for path, filename in selected:
                stem, suffix = Path(filename).stem, Path(filename).suffix
                archive_name = filename
                index = 2
                while archive_name.casefold() in used_names:
                    archive_name = f"{stem} ({index}){suffix}"
                    index += 1
                used_names.add(archive_name.casefold())
                archive.write(path, arcname=archive_name)
        archive_file.seek(0)
        return archive_file
    except Exception:
        archive_file.close()
        raise
