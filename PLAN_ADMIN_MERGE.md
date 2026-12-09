# Kế hoạch chi tiết: Gộp quyền Cán bộ đào tạo & Quản trị viên, mở rộng phân hệ Admin

Tài liệu này mô tả kế hoạch thiết kế và triển khai việc gộp vai trò **Cán bộ đào tạo (`training`)** và **Quản trị viên (`admin`)**, đồng thời cấp cho **`admin`** đầy đủ giao diện và chức năng của **Giảng viên (`teacher`)**, **Cán bộ đào tạo**, và **Quản trị người dùng**.

---

## 1. Mục tiêu & Kiến trúc phân quyền mới

### 1.1. Phạm vi quyền hạn của `admin`
Sau khi gộp, tài khoản có vai trò `admin` sẽ sở hữu toàn bộ 3 nhóm chức năng:
1. **Quản trị người dùng (User Management):**
   - Xem danh sách, tìm kiếm, lọc theo vai trò.
   - Thêm mới, **chỉnh sửa thông tin** (họ tên, vai trò, bộ môn/lớp chuyên ngành), đặt lại mật khẩu, khóa/mở khóa, và **xóa** tài khoản.
2. **Quản lý đào tạo (Training Management):**
   - Quản lý học kỳ (xem, tạo học kỳ mới trong tương lai).
   - Quản lý lớp học phần (xem theo kỳ, tạo lớp học phần mới, chuyển trạng thái `CHUAN_BI` / `MO` / `KET_THUC` / `HUY`).
   - Phân công giảng dạy (thêm/kết thúc phân công giảng viên theo vị trí).
   - Quản lý học viên trong lớp (thêm từng học viên, nhập hàng loạt qua CSV UTF-8 có preview, cho rời lớp).
   - Quản lý danh mục: Học phần, Chương trình đào tạo (gán học phần vào CTĐT), Lớp chuyên ngành, Bộ môn.
3. **Kho tài liệu (Giảng viên):**
   - Dashboard tổng quan hoạt động tài liệu & giảng dạy.
   - Duyệt kho tài liệu (lọc theo học phần, chủ đề, loại tài liệu, từ khóa).
   - Tạo bộ tài liệu mới kèm tệp và chia sẻ ngay, tạo chủ đề mới.
   - Sửa thông tin bộ tài liệu, thêm nhiều tệp, đổi tên/thứ tự tệp, quản lý lịch sử phiên bản tệp.
   - Chia sẻ tài liệu theo lớp học phần (thiết lập hạn, quyền tải xuống, gia hạn, thu hồi, xem lịch sử chia sẻ).
   - Xóa mềm bộ tài liệu/tệp và khôi phục từ thùng rác.

### 1.2. Xử lý vai trò `training` cũ
- **Phương án khuyến nghị:** Giữ tương thích ngược ở tầng xác thực (nếu trong DB còn tài khoản mang `Role = 'training'` thì vẫn cho phép đăng nhập vào giao diện `AdminWorkspace` mới hoặc map quyền tương đương `admin`), đồng thời trong form tạo/sửa tài khoản mới có thể bỏ hoặc gộp tùy chọn `Cán bộ đào tạo` vào `Quản trị viên`.

---

## 2. Tầng Cơ sở dữ liệu (SQL Server – Quản lý trong SSMS)

Toàn bộ nghiệp vụ và kiểm tra quyền dữ liệu của hệ thống đang nằm trong các stored procedures (`dbo.usp_*`) của database `QLTaiLieuHocPhan`. Cần cập nhật và bổ sung các procedure sau:

### 2.1. Mở rộng quyền `admin` cho nhóm Procedure Giảng viên
Kiểm tra và cập nhật các procedure hiện tại:
- `usp_KhoGiangVien_HoSo`, `usp_KhoGiangVien_Dashboard`, `usp_KhoGiangVien_KhoaTepDashboard`
- `usp_HocPhan_DanhSachChoKho`, `usp_KhoGiangVien_HocPhanTaoTaiLieu`
- `usp_ChuDe_DanhSachTheoHocPhan`, `usp_KhoGiangVien_TaoChuDe`
- `usp_KhoGiangVien_DanhSachBoMon`, `usp_KhoGiangVien_DanhSachCuaToi`
- `usp_KhoGiangVien_TaoTaiLieuKemTep`, `usp_TaiLieu_Tao`, `usp_TaiLieu_CapNhat`, `usp_KhoGiangVien_ChiTiet`
- `usp_KhoGiangVien_ThemNhieuTep`, `usp_TepTaiLieu_CapNhatThongTin`, `usp_TepTaiLieu_LichSu`, `usp_TepTaiLieu_ThemPhienBan`, `usp_TepTaiLieu_LayPhienBanKho`
- `usp_KhoGiangVien_LopKhiTaoTaiLieu`, `usp_ChiaSe_LayLopCoTheChon`, `usp_ChiaSe_DanhSachTheoTaiLieu`, `usp_KhoGiangVien_LuuChiaSe`, `usp_ChiaSe_ThuHoi`, `usp_ChiaSe_GiaHan`, `usp_ChiaSe_DoiQuyenTai`, `usp_KhoGiangVien_SuKienChiaSe`
- `usp_ThungRac_DanhSach`, `usp_TaiLieu_XoaMem`, `usp_TaiLieu_KhoiPhuc`, `usp_TepTaiLieu_XoaMem`, `usp_TepTaiLieu_KhoiPhuc`

**Điểm cần lưu ý trong SQL:**
- Tài khoản `admin` thường không có bản ghi trong bảng `GiangVien` (`MaGV`, `MaBoMon`), hoặc nếu có thì phạm vi quản lý của `admin` nên là **toàn trường** thay vì chỉ 1 bộ môn.
- Khi `Role = 'admin'`, cần bỏ qua ràng buộc chỉ thuộc bộ môn (`51024`) và cho phép xem/tạo/sửa/chia sẻ/khôi phục tài liệu trên tất cả học phần và lớp học phần.

### 2.2. Mở rộng quyền `admin` cho nhóm Procedure Đào tạo
Cho phép `Role = 'admin'` (cùng với `'training'` nếu giữ tương thích) thực thi toàn bộ:
- `usp_KhoDaoTao_DanhMuc`
- `usp_KhoDaoTao_TaoKy`, `usp_KhoDaoTao_DanhSachLop`, `usp_KhoDaoTao_TaoLop`, `usp_KhoDaoTao_TrangThaiLop`
- `usp_KhoDaoTao_ThanhVienLop`, `usp_KhoDaoTao_LuuPhanCong`, `usp_KhoDaoTao_NhapHocVien`, `usp_KhoDaoTao_RoiLop`
- `usp_KhoDaoTao_TaoHocPhan`, `usp_KhoDaoTao_TaoChuongTrinh`, `usp_KhoDaoTao_LuuHocPhanChuongTrinh`, `usp_KhoDaoTao_TaoLopChuyenNganh`

### 2.3. Bổ sung Stored Procedures mới
1. **`usp_KhoQuanTri_SuaTaiKhoan`:**
   - Tham số: `@NguoiThucHienID`, `@TaiKhoanID`, `@HoTen`, `@VaiTro`, `@DonViID` (`MaBoMon` nếu là `teacher`, `MaLopCN` nếu là `student`, `NULL` nếu là `admin`/`training`).
   - Nghiệp vụ: Cập nhật thông tin người dùng, xử lý chuyển đổi hoặc cập nhật bảng `GiangVien` / `HocVien` tương ứng khi đổi vai trò hoặc đơn vị. Chặn việc tự hạ quyền tài khoản đang đăng nhập (nếu cần).
2. **`usp_KhoQuanTri_XoaTaiKhoan`:**
   - Tham số: `@NguoiThucHienID`, `@TaiKhoanID`.
   - Nghiệp vụ: Chặn tự xóa chính tài khoản đang đăng nhập. Kiểm tra ràng buộc dữ liệu (nếu đã có tài liệu, phân công, lịch sử chia sẻ... thì báo lỗi nghiệp vụ `51xxx` hoặc thực hiện xóa mềm/khóa vĩnh viễn theo quy ước DB).
3. **`usp_KhoQuanTri_Dashboard` (tùy chọn cho số liệu tổng quan):**
   - Trả về các bộ kết quả tổng hợp cho Admin: tổng số tài khoản (theo từng vai trò), số lớp học phần đang mở/chuẩn bị, số học phần, số bộ môn, số lớp chuyên ngành, số bộ tài liệu toàn hệ thống.
4. **Procedure cho Bộ môn (nếu cần thêm/sửa ngoài việc xem danh sách):**
   - `usp_KhoDaoTao_TaoBoMon`, `usp_KhoDaoTao_SuaBoMon` (hiện tại `usp_KhoDaoTao_DanhMuc` đã trả về danh sách `departments`).

---

## 3. Tầng Backend (FastAPI)

### 3.1. File `backend/main.py`
- **`current_user(claims: Session)`:**
  - Cập nhật điều kiện từ `claims.get("role", "teacher") != "teacher"` thành cho phép `claims.get("role") not in {"teacher", "admin", "training"}`.
  - Khi đó toàn bộ API của giảng viên (`/api/dashboard`, `/api/materials*`, `/api/courses*`, `/api/trash`, `/api/versions/*`) đều mở cho `admin`.
- **`session_profile(claims: Session)`:**
  - Với `role in {"training", "admin"}`: trả về kết quả `usp_KhoQuanLy_HoSo` (đảm bảo có đầy đủ `NguoiDungID`, `HoTen`, `Username`, `Role`).

### 3.2. File `backend/management.py`
- **Hợp nhất dependency phân quyền:**
  - Cập nhật `by_role` để nhận danh sách vai trò (ví dụ `by_roles("admin", "training")`) hoặc gộp `Training` và `Admin` dùng chung quyền cho toàn bộ router quản lý (`/api/training/*` và `/api/admin/*`).
- **Thêm Pydantic models & endpoints quản lý User:**
  - `AccountUpdate(BaseModel)`: `name`, `role` (`Literal["student", "teacher", "training", "admin"]`), `unit: Code | None = None`.
  - `PUT /api/admin/accounts/{account}` $\rightarrow$ gọi `usp_KhoQuanTri_SuaTaiKhoan`.
  - `DELETE /api/admin/accounts/{account}` $\rightarrow$ gọi `usp_KhoQuanTri_XoaTaiKhoan`.
- **Thêm endpoint Dashboard Admin (nếu tách riêng số liệu hệ thống):**
  - `GET /api/admin/dashboard` $\rightarrow$ gọi `usp_KhoQuanTri_Dashboard`.
- **Thêm endpoint Bộ môn (nếu hỗ trợ tạo/sửa):**
  - `POST /api/training/departments`, `PUT /api/training/departments/{department}`.

### 3.3. File `backend/db.py`
- Bổ sung mã lỗi nghiệp vụ `51xxx` mới (nếu có từ các SP sửa/xóa tài khoản hoặc bộ môn) vào dictionary `MESSAGES` để trả về HTTP status code (`403`, `409`, `422`) và thông báo tiếng Việt thân thiện.

---

## 4. Tầng Frontend (React + TypeScript)

### 4.1. Định tuyến vai trò (`frontend/src/main.tsx`)
- Khi `profile.Role === 'admin'` hoặc `'training'`, render `AdminWorkspace` mới (thay thế cho việc tách `AdminWorkspace` và `TrainingWorkspace` như hiện tại).
- `student` vẫn dùng `StudentWorkspace`, `teacher` vẫn dùng `Workspace`.

### 4.2. Cấu trúc thanh điều hướng (Sidebar Nav) của `AdminWorkspace`
Thiết kế sidebar bên trái chia theo 4 nhóm rõ ràng, trực quan:

1. **Tổng quan**
   - **`Dashboard`**:
     - Hàng thẻ thống kê nhanh (Metrics): Tổng tài khoản, Lớp học phần đang mở/chuẩn bị, Bộ tài liệu trong kho, Chia sẻ sắp hết hạn.
     - Khu vực biểu đồ & danh sách từ `Dashboard` giảng viên (`frontend/src/dashboard.tsx`): Phân bố tài liệu theo học phần, hoạt động tải tệp 6 tháng, tài liệu cập nhật gần đây (click để mở chi tiết), lớp đang giảng dạy/chia sẻ, chia sẻ sắp hết hạn.

2. **Quản lý tài liệu (Chức năng Giảng viên)**
   - **`Kho tài liệu`**:
     - Lọc theo phạm vi (*Toàn hệ thống / Kho bộ môn / Tài liệu tôi tạo*), lọc theo Học phần, Chủ đề, Loại tài liệu, tìm kiếm theo từ khóa.
     - Tạo bộ tài liệu mới kèm tệp & chia sẻ ngay (`CreateMaterial`).
     - Xem chi tiết bộ tài liệu, sửa thông tin, thêm nhiều tệp, quản lý lịch sử phiên bản (`MaterialPage`), chia sẻ theo lớp học phần (`Shares`).
   - **`Thùng rác`**:
     - Xem danh sách bộ tài liệu / tệp đã xóa mềm và khôi phục.

3. **Quản lý đào tạo**
   - **`Lớp học phần`**:
     - Chọn học kỳ (bao gồm cả các học kỳ tương lai).
     - Tạo lớp học phần mới (`lp57_001` .. `lp62_999`), chuyển trạng thái lớp (`CHUAN_BI` $\rightarrow$ `MO` $\rightarrow$ `KET_THUC` / `HUY`).
     - Vào chi tiết lớp để **Phân công giảng dạy** (thêm giảng viên, chọn vị trí, kết thúc phân công) và **Quản lý học viên** (thêm lẻ, nhập CSV có xem trước, cho rời lớp).
   - **`Học kỳ`**:
     - Xem danh sách các học kỳ và tạo học kỳ mới trong tương lai; click vào học kỳ để nhảy sang danh sách lớp của kỳ đó.

4. **Quản trị & Danh mục**
   - **`Người dùng (Users)`**:
     - Tìm kiếm theo tên, username, mã GV/HV; lọc theo vai trò.
     - Thao tác: **Thêm tài khoản**, **Sửa tài khoản** (họ tên, vai trò, đơn vị bộ môn/lớp CN), **Đặt lại mật khẩu**, **Khóa/Mở khóa**, **Xóa tài khoản** (có hộp thoại xác nhận).
   - **`Lớp chuyên ngành`**:
     - Xem danh sách lớp chuyên ngành (`cohorts`), tìm kiếm/lọc theo khóa tuyển sinh (`K57`–`K62`), tạo lớp chuyên ngành mới.
   - **`Bộ môn`**:
     - Xem danh sách bộ môn (`departments`), hiển thị mã bộ môn, tên bộ môn và thống kê số học phần/giảng viên thuộc bộ môn (và nút tạo/sửa nếu có SP).
   - **`Học phần & CTĐT`**:
     - Quản lý danh sách học phần và chương trình đào tạo (tạo học phần, tạo CTĐT, gán học phần vào CTĐT theo học kỳ dự kiến & bắt buộc/tự chọn).

### 4.3. Tổ chức lại code Frontend
- **Tách component dùng chung từ `frontend/src/workspace.tsx`:**
  - Tách phần ruột quản lý kho tài liệu, bộ lọc, thùng rác, chi tiết tài liệu và tạo tài liệu thành component tái sử dụng (ví dụ `LibraryManager` hoặc `TeacherLibrary`) để `Workspace` (giảng viên) và `AdminWorkspace` (quản trị viên) dùng chung, tránh lặp logic.
- **Mở rộng `frontend/src/management.tsx` (hoặc tách module `frontend/src/admin/`):**
  - Nên tách các tab lớn (như `UsersPanel`, `TrainingClassesPanel`, `CatalogPanels`, `AdminDashboard`) thành các component nhỏ gọn để dễ bảo trì thay vì dồn toàn bộ vào một file `management.tsx` quá dài.
- **Cập nhật `frontend/src/api.ts` và CSS (`management.css`, `library.css`):**
  - Thêm type cho `AccountUpdate`, `AdminDashboardData`.
  - Bổ sung style cho nhóm tiêu đề trong sidebar (`nav p` hoặc divider), nút xóa/cảnh báo trong quản lý user, và bộ lọc vai trò.

---

## 5. Lộ trình triển khai & Kiểm thử

| Giai đoạn | Công việc chính | Kết quả đầu ra |
| :--- | :--- | :--- |
| **Giai đoạn 1: SQL Server** | Cập nhật phân quyền `admin` trong các `usp_KhoGiangVien_*`, `usp_TaiLieu_*`, `usp_ChiaSe_*`, `usp_KhoDaoTao_*`; viết thêm `usp_KhoQuanTri_SuaTaiKhoan`, `usp_KhoQuanTri_XoaTaiKhoan`, `usp_KhoQuanTri_Dashboard`. | Chạy test thành công các stored procedure trực tiếp trong SSMS. |
| **Giai đoạn 2: Backend** | Mở quyền `admin` trong `backend/main.py` và `backend/management.py`; thêm route `PUT/DELETE /api/admin/accounts/{account}`, `GET /api/admin/dashboard`; cập nhật `MESSAGES` trong `backend/db.py`. | API trả về đúng dữ liệu và mã lỗi chuẩn khi gọi bằng `admin`. |
| **Giai đoạn 3: Frontend** | Tách component kho tài liệu dùng chung; xây dựng `AdminWorkspace` với thanh nav đầy đủ các tab (Dashboard, Users, Tài liệu, Lớp HP, Học kỳ, Lớp CN, Bộ môn, Học phần & CTĐT); cập nhật CSS. | `npm.cmd --prefix frontend run build` pass không lỗi TypeScript/Vite. |
| **Giai đoạn 4: Kiểm thử E2E** | Đăng nhập lần lượt `admin`, `teacher`, `student`. Kiểm tra toàn bộ luồng CRUD user, tạo kỳ/lớp tương lai, phân công giảng dạy, tạo/chia sẻ/khôi phục tài liệu; xác nhận `teacher` và `student` vẫn bị chặn đúng các API quản trị. | Hệ thống hoạt động ổn định, phân quyền chặt chẽ. |
