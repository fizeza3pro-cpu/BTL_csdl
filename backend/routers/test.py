from fastapi import APIRouter, Query

from ..dependencies import User
from ..services import test as service

router = APIRouter(prefix="/api/test", tags=["test"])

@router.get("/test1")
def test(
    user:User
):
    return service.hamtest(user)