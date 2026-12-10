import logging
import os
import re
from contextlib import closing
from datetime import UTC, datetime

import pyodbc
from fastapi import HTTPException

log = logging.getLogger(__name__)

MESSAGES = {
    51001: (401, "Phiên đăng nhập không còn hiệu lực."),
    51002: (403, "Tài khoản chưa có quyền học viên hoặc đã bị khóa."),
    51003: (404, "Không tìm thấy bộ tài liệu trong kho của bạn."),
    51005: (422, "Tên hoặc loại tài liệu không hợp lệ."),
    51006: (422, "Chủ đề đã chọn không tồn tại."),
    51007: (409, "Chủ đề mới phải thuộc cùng học phần."),
    51008: (422, "Kiểm tra lại tên mục tệp và thứ tự hiển thị."),
    51009: (422, "Thông tin tệp không hợp lệ."),
    51010: (404, "Không tìm thấy mục tệp trong bộ."),
    51011: (404, "Phiên bản này không còn trong kho."),
    51012: (422, "Hãy chọn ít nhất một lớp."),
    51013: (409, "Kiểm tra lớp được phân công và chọn hạn chia sẻ trong tương lai."),
    51015: (409, "Lượt chia sẻ không còn hiệu lực."),
    51016: (404, "Bộ chưa được chia sẻ với lớp này."),
    51017: (422, "Hãy chọn lớp học phần."),
    51019: (404, "Tài liệu đã hết hiệu lực hoặc bạn chưa có quyền truy cập qua lớp này."),
    51020: (409, "Bộ đã bắt đầu được xóa vĩnh viễn."),
    51021: (409, "Bộ đã hết thời hạn khôi phục."),
    51022: (409, "Mục tệp không còn khả dụng."),
    51023: (409, "Mục tệp đã hết thời hạn khôi phục hoặc bộ vẫn ở trong thùng rác."),
    51024: (403, "Học phần phải thuộc bộ môn của bạn."),
    51025: (409, "Tên chủ đề đã có trong học phần."),
    51026: (422, "Nhập tên chủ đề."),
    51027: (403, "Bạn chưa tham gia lớp học phần nào của môn học này."),
    51201: (403, "Tài khoản chưa được cấp quyền hoặc đã bị khóa."),
    51202: (422, "Kiểm tra dữ liệu đã nhập."),
    51203: (409, "Trạng thái lớp đã thay đổi hoặc thao tác này không còn hợp lệ."),
    51204: (404, "Không tìm thấy dữ liệu đã chọn."),
    51205: (409, "Không thể tự xóa hoặc tự hạ quyền tài khoản đang đăng nhập."),
    51206: (409, "Tài khoản đã có dữ liệu liên quan nên không thể xóa."),
    51207: (422, "Vui lòng chọn đơn vị phù hợp với vai trò tài khoản."),
}


def connection_string():
    def escape(value):
        return "{" + value.replace("}", "}}") + "}"

    options = [
        ("DRIVER", os.getenv("SQL_DRIVER", "ODBC Driver 18 for SQL Server")),
        ("SERVER", os.getenv("SQL_SERVER", "lpc:localhost")),
        ("DATABASE", os.getenv("SQL_DATABASE", "QLTaiLieuHocPhan")),
        ("Encrypt", "yes"),
        ("TrustServerCertificate", os.getenv("SQL_TRUST_CERTIFICATE", "yes")),
    ]
    username = os.getenv("SQL_USERNAME")
    if username:
        options.extend([("UID", username), ("PWD", os.environ["SQL_PASSWORD"])])
    else:
        options.append(("Trusted_Connection", "yes"))
    return ";".join(f"{key}={escape(value)}" for key, value in options)


def utc_value(value):
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def call(procedure, *parameters):
    # Procedure names are fixed literals chosen by the application.
    markers = ", ".join("?" for _ in parameters)
    try:
        with closing(pyodbc.connect(connection_string(), autocommit=True, timeout=5)) as connection:
            with closing(connection.cursor()) as cursor:
                cursor.execute(f"{{CALL dbo.{procedure} ({markers})}}", parameters)
                sets = []
                while True:
                    if cursor.description is not None:
                        columns = [field[0] for field in cursor.description]
                        sets.append([
                            dict(zip(columns, map(utc_value, row))) for row in cursor.fetchall()
                        ])
                    if not cursor.nextset():
                        return sets
    except pyodbc.Error as error:
        message = str(error)
        for code in map(int, re.findall(r"\((51\d{3})\)", message)):
            status, detail = MESSAGES.get(code, (409, "Thao tác chưa thỏa điều kiện nghiệp vụ."))
            raise HTTPException(status, detail) from error
        if re.search(r"\((?:2601|2627)\)", message):
            raise HTTPException(409, "Mã hoặc tên đăng nhập đã tồn tại.") from error
        if "(547)" in message:
            raise HTTPException(422, "Dữ liệu đã chọn không hợp lệ hoặc không còn tồn tại.") from error
        log.error("SQL Server error in %s (%s)", procedure, error.args[0])
        raise HTTPException(503, "Không thể xử lý yêu cầu với SQL Server. Hãy thử lại.") from error


def rows(procedure, *parameters):
    return next(iter(call(procedure, *parameters)), [])
