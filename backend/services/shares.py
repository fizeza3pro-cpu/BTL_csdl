import json
from datetime import UTC

from fastapi import HTTPException

from ..db import call, rows
from ..schemas import ShareInput


def serialize_shares(data: list[ShareInput]):
    ids = {share.class_id.upper() for share in data}
    if len(ids) != len(data):
        raise HTTPException(422, "Mỗi lớp chỉ được xuất hiện một lần.")
    payload = [{
        "class_id": share.class_id,
        "expires_at": share.expires_at.astimezone(UTC).replace(tzinfo=None).isoformat(timespec="seconds"),
        "allow_download": share.allow_download,
    } for share in data]
    return json.dumps(payload)


def eligible(user: str, material: str):
    return rows("usp_ChiaSe_LayLopCoTheChon", user, material)


def get_shares(user: str, material: str):
    result = rows("usp_ChiaSe_DanhSachTheoTaiLieu", user, material)
    # Newer SQL returns only active shares and omits the status flag.
    for share in result:
        share.setdefault("DangChiaSe", True)
    return result


def save_shares(user: str, material: str, data: list[ShareInput]):
    if not data:
        raise HTTPException(422, "Hãy chọn ít nhất một lớp.")
    call("usp_KhoGiangVien_LuuChiaSe", user, material, serialize_shares(data))


def revoke(user: str, material: str, class_id: str):
    call("usp_ChiaSe_ThuHoi", user, material, class_id)


def extend(user: str, material: str, class_id: str, expires_at):
    expiry = expires_at.astimezone(UTC).replace(tzinfo=None, microsecond=0)
    call("usp_ChiaSe_GiaHan", user, material, class_id, expiry)


def change_permission(user: str, material: str, class_id: str, allow_download: bool):
    call("usp_ChiaSe_DoiQuyenTai", user, material, class_id, allow_download)


def share_history(user: str, material: str):
    return rows("usp_KhoGiangVien_SuKienChiaSe", user, material)
