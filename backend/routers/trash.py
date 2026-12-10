from fastapi import APIRouter, BackgroundTasks

from ..dependencies import AdminUser, User
from ..schemas import Code
from ..services import trash as service


router = APIRouter(prefix="/api", tags=["trash"])


@router.get("/trash")
def trash(user: User):
    return service.list_trash(user)


@router.delete("/materials/{material}", status_code=204)
def trash_material(material: Code, user: User):
    service.trash_material(user, material)


@router.post("/materials/{material}/restore", status_code=204)
def restore_material(material: Code, user: User, background_tasks: BackgroundTasks):
    service.restore_material(user, material, background_tasks)


@router.delete("/materials/{material}/permanent", status_code=204)
def hard_delete_material(material: Code, user: AdminUser):
    service.permanently_delete_material(user, material)


@router.delete("/materials/{material}/files/{file}", status_code=204)
def trash_file(material: Code, file: Code, user: User):
    service.trash_file(user, material, file)


@router.delete("/materials/{material}/files/{file}/permanent", status_code=204)
def hard_delete_file(material: Code, file: Code, user: AdminUser):
    service.permanently_delete_file(user, material, file)


@router.post("/materials/{material}/files/{file}/restore", status_code=204)
def restore_file(material: Code, file: Code, user: User, background_tasks: BackgroundTasks):
    service.restore_file(user, material, file, background_tasks)
