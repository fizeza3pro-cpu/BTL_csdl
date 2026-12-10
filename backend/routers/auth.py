from fastapi import APIRouter, Response

from ..config import COOKIE
from ..dependencies import Session, User
from ..schemas import Login
from ..services.auth import authenticate, cookie_options, delete_cookie_options, session_profile
from ..services.materials import teacher_profile


router = APIRouter(prefix="/api", tags=["session"])


@router.post("/session")
def login(data: Login, response: Response):
    account, token = authenticate(data.username, data.password)
    response.set_cookie(COOKIE, token, **cookie_options())
    return account


@router.get("/session")
def get_session(claims: Session):
    return session_profile(claims)


@router.get("/profile")
def profile(user: User):
    return teacher_profile(user)


@router.delete("/session", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE, **delete_cookie_options())
