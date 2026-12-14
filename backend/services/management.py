import csv
import json
import re
from io import StringIO

from fastapi import HTTPException

from ..config import MAX_STUDENT_CSV_BYTES, MAX_STUDENTS_PER_IMPORT
from ..db import call, rows
from ..schemas import CohortRoster, Roster


def parse_members(data: Roster) -> list[str]:
    if data.members is not None and data.text is None:
        return data.members
    if data.members is not None or not data.text:
        raise HTTPException(422, "Chọn học viên hoặc tải danh sách CSV.")
    if len(data.text.encode("utf-8")) > MAX_STUDENT_CSV_BYTES:
        raise HTTPException(422, f"Tệp CSV tối đa {MAX_STUDENT_CSV_BYTES // 1000} KB.")
    try:
        reader = csv.reader(StringIO(data.text.lstrip("\ufeff")), strict=True)
        records = [row for row in reader if any(field.strip() for field in row)]
    except csv.Error as error:
        raise HTTPException(422, "Định dạng CSV không hợp lệ.") from error
    if records and [cell.strip().lower() for cell in records[0]] == ["mahv"]:
        records.pop(0)
    if not 1 <= len(records) <= MAX_STUDENTS_PER_IMPORT:
        raise HTTPException(422, f"CSV phải có từ 1 đến {MAX_STUDENTS_PER_IMPORT} học viên.")
    members = []
    for index, row in enumerate(records, 1):
        if len(row) != 1 or not re.fullmatch(r"k(?:57|58|59|60|61|62)_[0-9]{3}", row[0].strip().lower()):
            raise HTTPException(422, f"Dòng dữ liệu {index} cần mã học viên dạng k60_001, từ khóa K57 đến K62.")
        members.append(row[0].strip().lower())
    return members


def training_reference(user: str):
    result = call("usp_KhoDaoTao_DanhMuc", user)
    reference_data = dict(zip(("terms", "courses", "teachers", "students", "departments", "programs", "cohorts", "programCourses"), result))
    reference_data["students"] = rows("usp_KhoDaoTao_DanhSachHocVien", user)
    return reference_data


def add_term(user: str, data):
    return rows("usp_KhoDaoTao_TaoKy", user, data.year, data.number, data.start, data.end)[0]


def classes(user: str, term: str):
    return rows("usp_KhoDaoTao_DanhSachLop", user, term)


def add_class(user: str, data):
    return rows("usp_KhoDaoTao_TaoLop", user, data.term, data.course, data.code)[0]


def set_class_status(user: str, room: str, status: str):
    call("usp_KhoDaoTao_TrangThaiLop", user, room, status)


def class_roster(user: str, room: str):
    teachers, students = call("usp_KhoDaoTao_ThanhVienLop", user, room)
    return {"teachers": teachers, "students": students}


def assign_teacher(user: str, room: str, data):
    call("usp_KhoDaoTao_LuuPhanCong", user, room, data.teacher, data.position, data.active)


def add_students(user: str, room: str, data: Roster):
    return rows("usp_KhoDaoTao_NhapHocVien", user, room, json.dumps(parse_members(data)), data.preview)


def add_cohort_students(user: str, room: str, data: CohortRoster):
    members = [row["MaHV"] for row in rows("usp_KhoDaoTao_HocVienTheoLopChuyenNganh", user, json.dumps(data.cohorts))]
    if not members:
        raise HTTPException(422, "Các lớp chuyên ngành đã chọn chưa có học viên.")
    return rows("usp_KhoDaoTao_NhapHocVien", user, room, json.dumps(members), data.preview)


def remove_student(user: str, room: str, student: str):
    call("usp_KhoDaoTao_RoiLop", user, room, student)


def add_course(user: str, data):
    call("usp_KhoDaoTao_TaoHocPhan", user, data.title, data.department, data.credits)


def add_program(user: str, data):
    call("usp_KhoDaoTao_TaoChuongTrinh", user, data.title, data.major, data.credits)


def set_program_course(user: str, program: str, data):
    call("usp_KhoDaoTao_LuuHocPhanChuongTrinh", user, program, data.course, data.term, data.required)


def add_cohort(user: str, data):
    call("usp_KhoDaoTao_TaoLopChuyenNganh", user, data.title, data.program, data.cohort)


def add_cohort_student(user: str, cohort: str, student: str):
    call("usp_KhoDaoTao_ThemHocVienVaoLopChuyenNganh", user, cohort, student)


def admin_dashboard(user: str):
    summary = rows("usp_KhoQuanTri_Dashboard", user)
    return summary[0] if summary else {}


def cleanup_history(user: str):
    return rows("usp_DonDep_LichSuDashboard", user, 20)


def accounts(user: str):
    account_rows, departments, cohorts = call("usp_KhoQuanTri_TaiKhoan", user)
    return {"accounts": account_rows, "departments": departments, "cohorts": cohorts}


def add_account(user: str, data, hash_password):
    return rows("usp_KhoQuanTri_TaoTaiKhoan", user, data.username, data.name, hash_password(data.password),
                data.role, data.unit)[0]


def update_account(user: str, account: str, data):
    call("usp_KhoQuanTri_SuaTaiKhoan", user, account, data.name, data.role, data.unit)


def delete_account(user: str, account: str):
    if account == user:
        raise HTTPException(409, "Không thể tự xóa tài khoản đang đăng nhập.")
    call("usp_KhoQuanTri_XoaTaiKhoan", user, account)


def reset_password(user: str, account: str, data, hash_password):
    call("usp_KhoQuanTri_DatMatKhau", user, account, hash_password(data.password))


def lock_account(user: str, account: str, locked: bool):
    call("usp_KhoQuanTri_KhoaTaiKhoan", user, account, locked)
