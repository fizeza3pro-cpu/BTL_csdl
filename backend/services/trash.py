from ..db import call, rows
from .rag_ingestion import queue_index_material
from .storage import purge_storage


def list_trash(user: str):
    return rows("usp_ThungRac_DanhSach", user)


def trash_material(user: str, material: str):
    call("usp_TaiLieu_XoaMem", user, material)


def restore_material(user: str, material: str, background_tasks):
    call("usp_TaiLieu_KhoiPhuc", user, material)
    queue_index_material(user, material, background_tasks)


def permanently_delete_material(user: str, material: str):
    purge_storage(rows("usp_TaiLieu_XoaCung", user, material))


def trash_file(user: str, material: str, file: str):
    call("usp_TepTaiLieu_XoaMem", user, material, file)


def permanently_delete_file(user: str, material: str, file: str):
    purge_storage(rows("usp_TepTaiLieu_XoaCung", user, material, file))


def restore_file(user: str, material: str, file: str, background_tasks):
    call("usp_TepTaiLieu_KhoiPhuc", user, material, file)
    queue_index_material(user, material, background_tasks)
