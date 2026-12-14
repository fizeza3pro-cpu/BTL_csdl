# Tra cứu Router, Endpoint và Stored Procedure

> Tài liệu này mô tả các router FastAPI trong `backend/routers`, endpoint tương ứng, service được gọi và stored procedure SQL Server ở tầng service.

## 1. Quy ước chung

- Tất cả endpoint đều có tiền tố `/api` (hoặc tiền tố riêng ghép với `/api`).
- Request thay đổi dữ liệu phải có header `X-Kho-Action: 1`; middleware trong `backend/main.py` sẽ từ chối request thiếu header.
- `User` là tài khoản có vai trò `teacher`, `admin` hoặc `training`, truyền xuống service dưới dạng `NguoiDungID` từ JWT.
- `Student` chỉ cho vai trò `student`.
- `Admin/Training` trong `management.py` kiểm tra role từ JWT trước khi gọi service.
- `rows(procedure, ...)` trả về result set đầu tiên; `call(procedure, ...)` trả về nhiều result set. Hai hàm này mở kết nối SQL Server qua `backend/db.py`.

---

## 2. `auth.py` — đăng nhập và phiên làm việc

Router: `APIRouter(prefix="/api", tags=["session"])`

| Method và endpoint | Quyền | Service / xử lý | Stored procedure |
|---|---|---|---|
| `POST /api/session` | Công khai | `authenticate`; tạo JWT và cookie | `usp_Kho_TaiKhoanDangNhap` — lấy tài khoản và hash mật khẩu |
| `GET /api/session` | Đã đăng nhập | `session_profile` | `usp_KhoQuanLy_HoSo`, `usp_KhoHocVien_HoSo` hoặc `usp_KhoGiangVien_HoSo` tùy role |
| `GET /api/profile` | Giảng viên/admin/training | `teacher_profile` | `usp_KhoGiangVien_HoSo` |
| `DELETE /api/session` | Đã đăng nhập | Xóa cookie phiên | Không gọi procedure |

---

## 3. `library.py` — kho tài liệu và học phần

Router: `APIRouter(prefix="/api", tags=["library"])`

| Method và endpoint | Mục đích | Service | Stored procedure |
|---|---|---|---|
| `GET /api/courses` | Học phần cho phạm vi tài liệu của tôi | `materials.courses` | `usp_HocPhan_DanhSachChoKho` |
| `GET /api/courses/for-creation` | Học phần dùng khi tạo tài liệu/Kho bộ môn | `materials.creation_courses` | `usp_KhoGiangVien_HocPhanTaoTaiLieu` |
| `GET /api/courses/{course}/topics` | Chủ đề của học phần | `materials.topics` | `usp_ChuDe_DanhSachTheoHocPhan` |
| `POST /api/courses/{course}/topics` | Tạo chủ đề | `materials.create_topic` | `usp_KhoGiangVien_TaoChuDe` |
| `GET /api/courses/{course}/eligible-classes` | Lớp có thể chia sẻ tài liệu | `materials.classes_for_creation` | `usp_KhoGiangVien_LopKhiTaoTaiLieu` |
| `GET /api/dashboard` | Dashboard giảng viên | `materials.dashboard` | `usp_KhoGiangVien_KhoaTepDashboard`, `usp_KhoGiangVien_Dashboard` |
| `GET /api/materials` | Danh sách bộ tài liệu; `scope=department/mine` | `materials.material_list` | `usp_KhoGiangVien_DanhSachBoMon` hoặc `usp_KhoGiangVien_DanhSachCuaToi` |
| `POST /api/materials` | Tạo metadata bộ tài liệu | `materials.create_material` | `usp_TaiLieu_Tao` |
| `GET /api/materials/{material}` | Chi tiết bộ tài liệu và file | `materials.material_detail` | `usp_KhoGiangVien_ChiTiet` |
| `PUT /api/materials/{material}` | Sửa metadata | `materials.edit_material` | `usp_TaiLieu_CapNhat` |
| `POST /api/materials/with-files` | Tạo tài liệu kèm file; lập chỉ mục RAG nền | `materials.create_with_files` | `usp_KhoGiangVien_TaoTaiLieuKemTep`; sau đó `index_material` |

Luồng mở **Kho bộ môn**:

```text
TeacherNavigation
  → scope = department
  → GET /api/courses/for-creation
  → usp_KhoGiangVien_HocPhanTaoTaiLieu
  → chọn môn
  → GET /api/courses/{course}/topics
  → usp_ChuDe_DanhSachTheoHocPhan
  → GET /api/materials?scope=department&course=...
  → usp_KhoGiangVien_DanhSachBoMon
```

---

## 4. `files.py` — file và phiên bản

Router: `APIRouter(prefix="/api", tags=["files"])`

| Method và endpoint | Mục đích | Service | Stored procedure / xử lý |
|---|---|---|---|
| `POST /api/materials/{material}/files` | Thêm nhiều file | `materials.upload_material_files` | `usp_KhoGiangVien_ThemNhieuTep`; lưu file và `index_material` |
| `PUT /api/materials/{material}/files/{file}` | Đổi tên/thứ tự file | `files.rename_file` | `usp_TepTaiLieu_CapNhatThongTin` |
| `GET /api/materials/{material}/files/{file}/versions` | Lịch sử phiên bản | `files.file_history` | `usp_TepTaiLieu_LichSu` |
| `POST /api/materials/{material}/files/{file}/versions` | Upload phiên bản mới | `files.upload_version` | `usp_TepTaiLieu_ThemPhienBan`; sau đó `index_material` |
| `GET /api/versions/{version}` | Lấy/preview file | `files.get_version` + storage | `usp_TepTaiLieu_LayPhienBanKho` |

---

## 5. `shares.py` — chia sẻ tài liệu

Router: `APIRouter(prefix="/api/materials/{material}", tags=["shares"])`

| Method và endpoint | Mục đích | Service | Stored procedure |
|---|---|---|---|
| `GET /api/materials/{material}/eligible-classes` | Lớp có thể chọn | `shares.eligible` | `usp_ChiaSe_LayLopCoTheChon` |
| `GET /api/materials/{material}/shares` | Lượt chia sẻ hiện tại | `shares.get_shares` | `usp_ChiaSe_DanhSachTheoTaiLieu` |
| `PUT /api/materials/{material}/shares` | Lưu danh sách lớp chia sẻ | `shares.save_shares` | `usp_KhoGiangVien_LuuChiaSe` |
| `DELETE /api/materials/{material}/shares/{class_id}` | Thu hồi chia sẻ | `shares.revoke` | `usp_ChiaSe_ThuHoi` |
| `PATCH /api/materials/{material}/shares/{class_id}/expiry` | Gia hạn | `shares.extend` | `usp_ChiaSe_GiaHan` |
| `PATCH /api/materials/{material}/shares/{class_id}/permission` | Đổi quyền tải | `shares.change_permission` | `usp_ChiaSe_DoiQuyenTai` |
| `GET /api/materials/{material}/share-history` | Lịch sử chia sẻ | `shares.share_history` | `usp_KhoGiangVien_SuKienChiaSe` |

---

## 6. `trash.py` — thùng rác

Router: `APIRouter(prefix="/api", tags=["trash"])`

| Method và endpoint | Mục đích | Service | Stored procedure / xử lý |
|---|---|---|---|
| `GET /api/trash` | Liệt kê thùng rác | `trash.list_trash` | `usp_ThungRac_DanhSach` |
| `DELETE /api/materials/{material}` | Xóa mềm bộ tài liệu | `trash.trash_material` | `usp_TaiLieu_XoaMem` |
| `POST /api/materials/{material}/restore` | Khôi phục bộ | `trash.restore_material` | `usp_TaiLieu_KhoiPhuc`; re-index nền |
| `DELETE /api/materials/{material}/permanent` | Xóa vĩnh viễn bộ | `trash.permanently_delete_material` | `usp_TaiLieu_XoaCung`; xóa storage |
| `DELETE /api/materials/{material}/files/{file}` | Xóa mềm file | `trash.trash_file` | `usp_TepTaiLieu_XoaMem` |
| `DELETE /api/materials/{material}/files/{file}/permanent` | Xóa vĩnh viễn file | `trash.permanently_delete_file` | `usp_TepTaiLieu_XoaCung`; xóa storage |
| `POST /api/materials/{material}/files/{file}/restore` | Khôi phục file | `trash.restore_file` | `usp_TepTaiLieu_KhoiPhuc`; re-index nền |

---

## 7. `management.py` — quản trị đào tạo và tài khoản

Router: `APIRouter(prefix="/api", tags=["management"])`. Các endpoint `/training/*` và `/admin/*` yêu cầu role `training` hoặc `admin`.

### Đào tạo, lớp học phần và học viên

| Method và endpoint | Mục đích | Service | Stored procedure |
|---|---|---|---|
| `GET /api/training/reference` | Danh mục quản trị đào tạo | `training_reference` | `usp_KhoDaoTao_DanhMuc`, `usp_KhoDaoTao_DanhSachHocVien` |
| `POST /api/training/terms` | Tạo kỳ học | `add_term` | `usp_KhoDaoTao_TaoKy` |
| `GET /api/training/terms/{term}/classes` | Danh sách lớp trong kỳ | `classes` | `usp_KhoDaoTao_DanhSachLop` |
| `POST /api/training/classes` | Tạo lớp học phần | `add_class` | `usp_KhoDaoTao_TaoLop` |
| `PATCH /api/training/classes/{room}/status` | Đổi trạng thái lớp | `set_class_status` | `usp_KhoDaoTao_TrangThaiLop` |
| `GET /api/training/classes/{room}/roster` | Giảng viên và học viên của lớp | `class_roster` | `usp_KhoDaoTao_ThanhVienLop` (2 result set) |
| `PUT /api/training/classes/{room}/teachers` | Phân công/kết thúc phân công | `assign_teacher` | `usp_KhoDaoTao_LuuPhanCong` |
| `POST /api/training/classes/{room}/students` | Thêm học viên | `add_students` | `usp_KhoDaoTao_NhapHocVien` |
| `POST /api/training/classes/{room}/students/cohorts` | Thêm theo lớp chuyên ngành | `add_cohort_students` | `usp_KhoDaoTao_HocVienTheoLopChuyenNganh`, rồi `usp_KhoDaoTao_NhapHocVien` |
| `DELETE /api/training/classes/{room}/students/{student}` | Xóa học viên khỏi lớp | `remove_student` | `usp_KhoDaoTao_RoiLop` |
| `POST /api/training/courses` | Tạo học phần | `add_course` | `usp_KhoDaoTao_TaoHocPhan` |
| `POST /api/training/programs` | Tạo chương trình | `add_program` | `usp_KhoDaoTao_TaoChuongTrinh` |
| `PUT /api/training/programs/{program}/courses` | Gắn học phần vào chương trình/kỳ | `set_program_course` | `usp_KhoDaoTao_LuuHocPhanChuongTrinh` |
| `POST /api/training/cohorts` | Tạo lớp chuyên ngành | `add_cohort` | `usp_KhoDaoTao_TaoLopChuyenNganh` |
| `POST /api/training/cohorts/{cohort}/students` | Thêm HV vào lớp chuyên ngành | `add_cohort_student` | `usp_KhoDaoTao_ThemHocVienVaoLopChuyenNganh` |

### Tài khoản và dashboard

| Method và endpoint | Mục đích | Service | Stored procedure |
|---|---|---|---|
| `GET /api/admin/dashboard` | Tổng quan hệ thống | `admin_dashboard` | `usp_KhoQuanTri_Dashboard` |
| `GET /api/admin/accounts` | Tài khoản, bộ môn, lớp chuyên ngành | `accounts` | `usp_KhoQuanTri_TaiKhoan` |
| `POST /api/admin/accounts` | Tạo tài khoản; hash mật khẩu bằng `pwdlib` | `add_account` | `usp_KhoQuanTri_TaoTaiKhoan` |
| `PUT /api/admin/accounts/{account}` | Sửa tài khoản | `update_account` | `usp_KhoQuanTri_SuaTaiKhoan` |
| `DELETE /api/admin/accounts/{account}` | Xóa tài khoản | `delete_account` | `usp_KhoQuanTri_XoaTaiKhoan` |
| `PUT /api/admin/accounts/{account}/password` | Đặt lại mật khẩu | `reset_password` | `usp_KhoQuanTri_DatMatKhau` |
| `PUT /api/admin/accounts/{account}/lock` | Khóa/mở khóa | `lock_account` | `usp_KhoQuanTri_KhoaTaiKhoan` |

---

## 8. `students.py` — giao diện học viên

Router: `APIRouter(prefix="/api/student", tags=["students"])`; mọi endpoint yêu cầu role `student`.

| Method và endpoint | Mục đích | Service | Stored procedure |
|---|---|---|---|
| `GET /api/student/profile` | Hồ sơ học viên | `student_profile` | `usp_KhoHocVien_HoSo` |
| `GET /api/student/dashboard` | Dashboard học viên | `student_dashboard` | `usp_KhoHocVien_Dashboard`; kèm `usp_KhoHocVien_KhoaTep` |
| `GET /api/student/classes` | Lớp đang học | `student_classes` | `usp_HocVien_LayLopCuaToi` |
| `GET /api/student/classes/{room}/materials` | Tài liệu trong lớp | `student_materials` | `usp_HocVien_LayHocLieuTheoLop` |
| `GET /api/student/classes/{room}/materials/{material}` | Chi tiết bộ tài liệu | `student_material` | `usp_KhoHocVien_ChiTiet` |
| `POST /api/student/classes/{room}/materials/{material}/download` | Tải file thành ZIP | `student_material_archive` | `usp_KhoHocVien_ChiTiet`, `usp_HocVien_LayTepDeTai`; kiểm tra quyền trong Python |
| `GET /api/student/search` | Tìm kiếm tài liệu | `student_search` | `usp_HocVien_TimHocLieu` |
| `GET /api/student/topics` | Chủ đề theo môn/lớp | `student_topics` | `usp_KhoHocVien_ChuDe` |
| `GET /api/student/classes/{room}/files/{file}/{action}` | Xem/tải file | `student_file` | `usp_HocVien_LayTepDeXem` hoặc `usp_HocVien_LayTepDeTai` |

---

## 9. `chat.py` — RAG chatbot

Router: `APIRouter(prefix="/api/chat", tags=["chat"])`.

| Method và endpoint | Mục đích | Service / xử lý | Stored procedure |
|---|---|---|---|
| `GET /api/chat/courses` | Học phần được hỏi đáp | `rag.chat_courses` | `usp_RAG_HocPhanChoChat` |
| `GET /api/chat/conversations` | Lịch sử trò chuyện | `rag.chat_conversations` | `usp_RAG_DanhSachHoiThoai` |
| `GET /api/chat/conversations/{conversation_id}` | Chi tiết cuộc trò chuyện | `rag.chat_conversation` | `usp_RAG_LichSuHoiThoai` |
| `POST /api/chat` | Embedding, truy hồi chunk, Gemini, lưu lịch sử | `rag.ask`, `rag.save_chat_turn` | `usp_RAG_TimChunks`, `usp_RAG_LuuHoiThoai` |
| `GET /api/chat/sources/{subject}/{file}/view` | Mở nguồn citation | `db.rows` + storage | `usp_RAG_LayTepChoXem` |

Luồng `POST /api/chat`:

```text
usp_RAG_HocPhanChoChat
  → embed câu hỏi
  → usp_RAG_TimChunks(subject, vector, threshold, top_k)
  → Gemini sinh câu trả lời
  → usp_RAG_LuuHoiThoai
```

---

## 10. `test.py` — endpoint kiểm thử

| Method và endpoint | Service | Stored procedure |
|---|---|---|
| `GET /api/test/test1` | `services.test.hamtest` | `rows("test", user)` → `dbo.test` |

Endpoint này yêu cầu tài khoản có quyền giảng viên/quản trị/đào tạo.

---

## 11. Bảng tra cứu nhanh

| Nhóm | Router | Prefix |
|---|---|---|
| Phiên đăng nhập | `auth.py` | `/api` |
| Kho tài liệu | `library.py` | `/api` |
| File/phiên bản | `files.py` | `/api` |
| Chia sẻ | `shares.py` | `/api/materials/{material}` |
| Thùng rác | `trash.py` | `/api` |
| Quản trị đào tạo/tài khoản | `management.py` | `/api` |
| Học viên | `students.py` | `/api/student` |
| RAG chatbot | `chat.py` | `/api/chat` |
| Kiểm thử | `test.py` | `/api/test` |

### Cách lần endpoint xuống SQL

Ví dụ `GET /api/materials?scope=department`:

```text
frontend fetch('/api/materials?...')
  → backend/routers/library.py::materials
  → backend/services/materials.py::material_list
  → db.rows('usp_KhoGiangVien_DanhSachBoMon', ...)
  → pyodbc gọi dbo.usp_KhoGiangVien_DanhSachBoMon
  → SQL Server trả result set
  → FastAPI trả JSON
```

Mẫu chung: tìm hàm endpoint trong router, mở service được gọi, rồi xem chuỗi truyền vào `rows(...)` hoặc `call(...)`.

