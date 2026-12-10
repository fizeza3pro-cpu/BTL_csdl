from fastapi import APIRouter

from ..dependencies import User
from ..schemas import Code, ShareExpiry, ShareInput, SharePermission
from ..services import shares as service


router = APIRouter(prefix="/api/materials/{material}", tags=["shares"])


@router.get("/eligible-classes")
def eligible(material: Code, user: User):
    return service.eligible(user, material)


@router.get("/shares")
def shares(material: Code, user: User):
    return service.get_shares(user, material)


@router.put("/shares", status_code=204)
def save_shares(material: Code, data: list[ShareInput], user: User):
    service.save_shares(user, material, data)


@router.delete("/shares/{class_id}", status_code=204)
def revoke(material: Code, class_id: Code, user: User):
    service.revoke(user, material, class_id)


@router.patch("/shares/{class_id}/expiry", status_code=204)
def extend_share(material: Code, class_id: Code, data: ShareExpiry, user: User):
    service.extend(user, material, class_id, data.expires_at)


@router.patch("/shares/{class_id}/permission", status_code=204)
def change_share_permission(material: Code, class_id: Code, data: SharePermission, user: User):
    service.change_permission(user, material, class_id, data.allow_download)


@router.get("/share-history")
def share_history(material: Code, user: User):
    return service.share_history(user, material)
