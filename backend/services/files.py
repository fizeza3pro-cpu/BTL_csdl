from fastapi import HTTPException
from fastapi import BackgroundTasks

from ..db import call, rows
from .materials import material_detail
from .rag_ingestion import queue_index_material
from .storage import save_upload


def rename_file(user: str, material: str, file: str, title: str, position: int):
    call("usp_TepTaiLieu_CapNhatThongTin", user, material, file, title, position)


def file_history(user: str, material: str, file: str):
    return rows("usp_TepTaiLieu_LichSu", user, material, file)


def upload_version(user: str, material: str, file: str, upload, note, background_tasks: BackgroundTasks):
    if not any(item["TepTaiLieuID"] == file for item in material_detail(user, material)["files"]):
        raise HTTPException(404, "Không tìm thấy mục tệp trong bộ.")
    stored = save_upload(upload, note)
    try:
        result = rows("usp_TepTaiLieu_ThemPhienBan", user, material, file, stored["storage_key"],
                      stored["filename"], stored["mime"], stored["size"], stored["note"])[0]
        queue_index_material(user, material, background_tasks)
        return result
    except HTTPException as error:
        if error.status_code < 500:
            from ..config import FILE_ROOT

            (FILE_ROOT / stored["storage_key"]).unlink(missing_ok=True)
        raise


def get_version(user: str, version: str):
    return rows("usp_TepTaiLieu_LayPhienBanKho", user, version)[0]
