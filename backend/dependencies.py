from typing import Annotated

from fastapi import Cookie, Depends, HTTPException

from .config import COOKIE
from .services.auth import decode_session


def session_claims(session: Annotated[str | None, Cookie(alias=COOKIE)] = None):
    return decode_session(session)


Session = Annotated[dict, Depends(session_claims)]


def current_user(claims: Session):
    if claims.get("role", "teacher") not in {"teacher", "admin", "training"}:
        raise HTTPException(403, "Chức năng dành cho giảng viên.")
    return claims["sub"]


def current_student(claims: Session):
    if claims.get("role") != "student":
        raise HTTPException(403, "Chức năng dành cho học viên.")
    return claims["sub"]


def current_account(claims: Session):
    if claims.get("role") not in {"teacher", "student", "admin", "training"}:
        raise HTTPException(403, "Tài khoản không có quyền sử dụng chức năng này.")
    return claims


def current_admin(claims: Session):
    if claims.get("role") not in {"admin", "training"}:
        raise HTTPException(403, "Chức năng dành cho quản trị viên.")
    return claims["sub"]


User = Annotated[str, Depends(current_user)]
Student = Annotated[str, Depends(current_student)]
AdminUser = Annotated[str, Depends(current_admin)]
Account = Annotated[dict, Depends(current_account)]
