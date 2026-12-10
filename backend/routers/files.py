from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, File, Form, UploadFile

from ..config import MAX_FILE_NOTE_CHARS
from ..dependencies import User
from ..schemas import Code, FileEdit
from ..services import files as service
from ..services.materials import upload_material_files
from ..services.storage import open_file


router = APIRouter(prefix="/api", tags=["files"])


@router.post("/materials/{material}/files", status_code=201)
def upload_files(material: Code, files: Annotated[list[UploadFile], File()], user: User,
                 background_tasks: BackgroundTasks):
    return upload_material_files(user, material, files, background_tasks)


@router.put("/materials/{material}/files/{file}", status_code=204)
def rename_file(material: Code, file: Code, data: FileEdit, user: User):
    service.rename_file(user, material, file, data.title, data.position)


@router.get("/materials/{material}/files/{file}/versions")
def history(material: Code, file: Code, user: User):
    return service.file_history(user, material, file)


@router.post("/materials/{material}/files/{file}/versions", status_code=201)
def upload_version(material: Code, file: Code, upload: Annotated[UploadFile, File()],
                   user: User, background_tasks: BackgroundTasks,
                   note: Annotated[str | None, Form(max_length=MAX_FILE_NOTE_CHARS)] = None):
    return service.upload_version(user, material, file, upload, note, background_tasks)


@router.get("/versions/{version}")
def get_file(version: Code, user: User, preview: bool = False):
    return open_file(service.get_version(user, version), preview)
