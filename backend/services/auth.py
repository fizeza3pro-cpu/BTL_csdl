import os
import secrets
from datetime import UTC, datetime

import jwt
from fastapi import HTTPException
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError

from ..config import COOKIE, SESSION_AGE, session_secret
from ..db import rows


SECRET = session_secret()
passwords = PasswordHash.recommended()
DUMMY = passwords.hash(secrets.token_hex(24))


def decode_session(session: str | None) -> dict:
    try:
        return jwt.decode(session or "", SECRET, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError as error:
        raise HTTPException(401, "Vui lòng đăng nhập để tiếp tục.") from error


def authenticate(username: str, password: str) -> tuple[dict, str]:
    candidates = rows("usp_Kho_TaiKhoanDangNhap", username)
    account = candidates[0] if candidates else None
    try:
        verified = passwords.verify(password, account["PasswordHash"] if account else DUMMY)
    except (UnknownHashError, ValueError):
        verified = False
    if not account or not verified:
        raise HTTPException(401, "Tên đăng nhập hoặc mật khẩu không đúng.")

    account.pop("PasswordHash")
    token = jwt.encode({
        "sub": account["NguoiDungID"],
        "role": account["Role"],
        "exp": datetime.now(UTC) + SESSION_AGE,
    }, SECRET, algorithm="HS256")
    return account, token


def session_profile(claims: dict) -> dict:
    role = claims.get("role")
    if role in {"training", "admin"}:
        return rows("usp_KhoQuanLy_HoSo", claims["sub"], role)[0]
    if role == "student":
        from .students import student_profile

        return {**student_profile(claims["sub"]), "Role": "student"}
    from .materials import teacher_profile

    return {**teacher_profile(claims["sub"]), "Role": "teacher"}


def cookie_options() -> dict:
    return {
        "httponly": True,
        "samesite": "strict",
        "secure": os.getenv("SESSION_SECURE") == "1",
        "max_age": int(SESSION_AGE.total_seconds()),
    }


def delete_cookie_options() -> dict:
    return {"samesite": "strict", "secure": os.getenv("SESSION_SECURE") == "1"}
