import json
import mimetypes
from pathlib import Path, PurePosixPath
from uuid import uuid4

from fastapi import HTTPException
from fastapi.responses import FileResponse

from ..config import DOCX_MIME, FILE_ROOT, MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB, MAX_FILENAME_CHARS, PREVIEW, UPLOAD_EXTENSIONS
from ..db import call


def save_upload(upload, note=None):
    filename = (upload.filename or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    extension = Path(filename).suffix.lower()
    if not filename or len(filename) > MAX_FILENAME_CHARS or extension not in UPLOAD_EXTENSIONS:
        raise HTTPException(422, "Định dạng hoặc tên tệp không được hỗ trợ.")
    key = uuid4().hex
    path = FILE_ROOT / key
    try:
        with path.open("xb") as target:
            size = 0
            while block := upload.file.read(1024 * 1024):
                size += len(block)
                if size > MAX_FILE_SIZE_BYTES:
                    raise HTTPException(413, f"Mỗi tệp được phép có dung lượng tối đa {MAX_FILE_SIZE_MB} MB.")
                target.write(block)
            if not size:
                raise HTTPException(422, "Tệp tải lên đang trống.")
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {
        "title": Path(filename).stem[:200],
        "filename": filename,
        "size": size,
        "mime": mimetypes.guess_type(filename)[0] or "application/octet-stream",
        "storage_key": key,
        "note": note,
    }


def upload_transaction(files, procedure, *parameters, extra=()):
    stored = []
    try:
        for upload in files:
            stored.append(save_upload(upload))
        return call(procedure, *parameters, json.dumps(stored), *extra)
    except Exception as error:
        # Preserve files if SQL may have committed but its response was lost.
        if not isinstance(error, HTTPException) or error.status_code < 500:
            for item in stored:
                (FILE_ROOT / item["storage_key"]).unlink(missing_ok=True)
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


def open_file(item, preview: bool):
    path = storage_file(item["KhoaLuuTru"])
    if path is None:
        raise HTTPException(404, "Tệp này chưa có trong thư mục lưu trữ trên máy.")
    is_docx = item["MimeType"] == DOCX_MIME or str(item.get("TenTepGoc", "")).lower().endswith(".docx")
    inline = preview and (item["MimeType"] in PREVIEW or is_docx)
    media_type = item["MimeType"] if item["MimeType"] in PREVIEW else DOCX_MIME if is_docx else "application/octet-stream"
    return FileResponse(
        path,
        filename=item["TenTepGoc"],
        media_type=media_type if inline else "application/octet-stream",
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'"},
    )


def purge_storage(keys: list[dict]):
    for row in keys:
        path = storage_file(row.get("KhoaLuuTru"))
        if path is not None:
            path.unlink(missing_ok=True)
