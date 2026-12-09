import csv
from datetime import date
from io import StringIO
import json
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from .db import call, rows


Code = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_]{1,32}$")]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=256)]


class Term(BaseModel):
    year: int = Field(ge=2000, le=2100)
    number: int = Field(ge=1, le=3)
    start: date
    end: date


class ClassCreate(BaseModel):
    term: Code
    course: Code
    code: Annotated[str, StringConstraints(pattern=r"^lp(?:57|58|59|60|61|62)_[0-9]{3}$")]


class ClassStatus(BaseModel):
    status: Literal["MO", "KET_THUC", "HUY"]


class Assignment(BaseModel):
    teacher: Code
    position: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)] = "Phụ trách"
    active: bool = True


class Roster(BaseModel):
    members: list[Code] | None = Field(default=None, min_length=1, max_length=500)
    text: str | None = Field(default=None, max_length=32000)
    preview: bool = True


class CohortRoster(BaseModel):
    cohorts: list[Code] = Field(min_length=1, max_length=100)
    preview: bool = True


class CohortStudent(BaseModel):
    student: Code


class Course(BaseModel):
    title: Label
    department: Code
    credits: int = Field(ge=1, le=255)


class Program(BaseModel):
    title: Label
    major: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    credits: int = Field(ge=1, le=32767)


class ProgramCourse(BaseModel):
    course: Code
    term: int = Field(ge=1, le=255)
    required: bool = True


class Cohort(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    program: Code
    cohort: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^K(?:57|58|59|60|61|62)$")]


class AccountCreate(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[a-zA-Z0-9_.-]{3,50}$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    password: Password
    role: Literal["student", "teacher", "training", "admin"]
    unit: Code | None = None


class AccountUpdate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    role: Literal["student", "teacher", "training", "admin"]
    unit: Code | None = None


class PasswordChange(BaseModel):
    password: Password


class AccountLock(BaseModel):
    locked: bool


def parse_members(data: Roster) -> list[str]:
    if data.members is not None and data.text is None:
        return data.members
    if data.members is not None or not data.text:
        raise HTTPException(422, "Chọn học viên hoặc tải danh sách CSV.")
    try:
        reader = csv.reader(StringIO(data.text.lstrip("\ufeff")), strict=True)
        records = [row for row in reader if any(field.strip() for field in row)]
    except csv.Error as error:
        raise HTTPException(422, "Định dạng CSV không hợp lệ.") from error
    if records and [cell.strip().lower() for cell in records[0]] == ["mahv"]:
        records.pop(0)
    if not 1 <= len(records) <= 500:
        raise HTTPException(422, "CSV phải có từ 1 đến 500 học viên.")
    members = []
    for index, row in enumerate(records, 1):
        if len(row) != 1 or not re.fullmatch(r"k(?:57|58|59|60|61|62)_[0-9]{3}", row[0].strip().lower()):
            raise HTTPException(422, f"Dòng dữ liệu {index} cần mã học viên dạng k60_001, từ khóa K57 đến K62.")
        members.append(row[0].strip().lower())
    return members


def management_router(session_claims, hash_password):
    router = APIRouter(prefix="/api")

    def by_roles(*roles: str):
        allowed = set(roles)

        def authorize(claims: Annotated[dict, Depends(session_claims)]):
            if claims.get("role") not in allowed:
                raise HTTPException(403, "Bạn không có quyền sử dụng chức năng này.")
            return claims["sub"]

        return authorize

    Admin = Annotated[str, Depends(by_roles("admin", "training"))]
    Training = Admin

    @router.get("/training/reference")
    def reference(user: Training):
        result = call("usp_KhoDaoTao_DanhMuc", user)
        reference_data = dict(zip(("terms", "courses", "teachers", "students", "departments", "programs", "cohorts", "programCourses"), result))
        reference_data["students"] = rows("usp_KhoDaoTao_DanhSachHocVien", user)
        return reference_data

    @router.post("/training/terms", status_code=201)
    def add_term(data: Term, user: Training):
        return rows("usp_KhoDaoTao_TaoKy", user, data.year, data.number, data.start, data.end)[0]

    @router.get("/training/terms/{term}/classes")
    def classes(term: Code, user: Training):
        return rows("usp_KhoDaoTao_DanhSachLop", user, term)

    @router.post("/training/classes", status_code=201)
    def add_class(data: ClassCreate, user: Training):
        return rows("usp_KhoDaoTao_TaoLop", user, data.term, data.course, data.code)[0]

    @router.patch("/training/classes/{room}/status", status_code=204)
    def set_class_status(room: Code, data: ClassStatus, user: Training):
        call("usp_KhoDaoTao_TrangThaiLop", user, room, data.status)

    @router.get("/training/classes/{room}/roster")
    def roster(room: Code, user: Training):
        teachers, students = call("usp_KhoDaoTao_ThanhVienLop", user, room)
        return {"teachers": teachers, "students": students}

    @router.put("/training/classes/{room}/teachers", status_code=204)
    def assign(room: Code, data: Assignment, user: Training):
        call("usp_KhoDaoTao_LuuPhanCong", user, room, data.teacher, data.position, data.active)

    @router.post("/training/classes/{room}/students")
    def add_students(room: Code, data: Roster, user: Training):
        return rows("usp_KhoDaoTao_NhapHocVien", user, room, json.dumps(parse_members(data)), data.preview)

    @router.post("/training/classes/{room}/students/cohorts")
    def add_cohort_students(room: Code, data: CohortRoster, user: Training):
        members = [row["MaHV"] for row in rows(
            "usp_KhoDaoTao_HocVienTheoLopChuyenNganh", user, json.dumps(data.cohorts)
        )]
        if not members:
            raise HTTPException(422, "Các lớp chuyên ngành đã chọn chưa có học viên.")
        return rows("usp_KhoDaoTao_NhapHocVien", user, room, json.dumps(members), data.preview)

    @router.delete("/training/classes/{room}/students/{student}", status_code=204)
    def remove_student(room: Code, student: Code, user: Training):
        call("usp_KhoDaoTao_RoiLop", user, room, student)

    @router.post("/training/courses", status_code=204)
    def add_course(data: Course, user: Training):
        call("usp_KhoDaoTao_TaoHocPhan", user, data.title, data.department, data.credits)

    @router.post("/training/programs", status_code=204)
    def add_program(data: Program, user: Training):
        call("usp_KhoDaoTao_TaoChuongTrinh", user, data.title, data.major, data.credits)

    @router.put("/training/programs/{program}/courses", status_code=204)
    def set_program_course(program: Code, data: ProgramCourse, user: Training):
        call("usp_KhoDaoTao_LuuHocPhanChuongTrinh", user, program, data.course, data.term, data.required)

    @router.post("/training/cohorts", status_code=204)
    def add_cohort(data: Cohort, user: Training):
        call("usp_KhoDaoTao_TaoLopChuyenNganh", user, data.title, data.program, data.cohort)

    @router.post("/training/cohorts/{cohort}/students", status_code=204)
    def add_cohort_student(cohort: Code, data: CohortStudent, user: Training):
        call("usp_KhoDaoTao_ThemHocVienVaoLopChuyenNganh", user, cohort, data.student)

    @router.get("/admin/dashboard")
    def admin_dashboard(user: Admin):
        summary = rows("usp_KhoQuanTri_Dashboard", user)
        return summary[0] if summary else {}

    @router.get("/admin/accounts")
    def accounts(user: Admin):
        accounts, departments, cohorts = call("usp_KhoQuanTri_TaiKhoan", user)
        return {"accounts": accounts, "departments": departments, "cohorts": cohorts}

    @router.post("/admin/accounts", status_code=201)
    def add_account(data: AccountCreate, user: Admin):
        return rows("usp_KhoQuanTri_TaoTaiKhoan", user, data.username, data.name, hash_password(data.password),
                    data.role, data.unit)[0]

    @router.put("/admin/accounts/{account}", status_code=204)
    def update_account(account: Code, data: AccountUpdate, user: Admin):
        call("usp_KhoQuanTri_SuaTaiKhoan", user, account, data.name, data.role, data.unit)

    @router.delete("/admin/accounts/{account}", status_code=204)
    def delete_account(account: Code, user: Admin):
        if account == user:
            raise HTTPException(409, "Không thể tự xóa tài khoản đang đăng nhập.")
        call("usp_KhoQuanTri_XoaTaiKhoan", user, account)

    @router.put("/admin/accounts/{account}/password", status_code=204)
    def reset_password(account: Code, data: PasswordChange, user: Admin):
        call("usp_KhoQuanTri_DatMatKhau", user, account, hash_password(data.password))

    @router.put("/admin/accounts/{account}/lock", status_code=204)
    def lock_account(account: Code, data: AccountLock, user: Admin):
        call("usp_KhoQuanTri_KhoaTaiKhoan", user, account, data.locked)

    return router
