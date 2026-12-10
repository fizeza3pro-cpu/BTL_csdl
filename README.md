# Kho tài liệu giảng viên

Ứng dụng React, Tailwind CSS và FastAPI chạy cục bộ trên Windows. Giảng viên dùng tài khoản trong SQL Server để quản lý bộ tài liệu, tệp và lịch sử phiên bản, chia sẻ theo lớp và khôi phục từ thùng rác.

## Chạy trên máy này

Mở PowerShell tại thư mục dự án, chạy lệnh sau rồi truy cập [Kho tài liệu](http://127.0.0.1:8000).

```powershell
.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Đăng nhập bằng tài khoản giảng viên, học viên, cán bộ đào tạo hoặc quản trị viên đang hoạt động trong database. Dùng `Ctrl+C` để dừng ứng dụng.

## Thiết lập lại môi trường

Cần Node.js, Python, SQL Server và Microsoft ODBC Driver 18. Các lệnh sau dùng database hiện có `QLTaiLieuHocPhan` và Windows Authentication.

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
```

Nếu dùng môi trường do `uv venv` tạo, cài thư viện bằng `uv pip install --python .venv/Scripts/python.exe -r backend/requirements.txt`.

Ứng dụng kết nối tới cơ sở dữ liệu `QLTaiLieuHocPhan` đã có procedure, function và trigger nghiệp vụ. Để chuyển sang một máy SQL Server khác, sao lưu cơ sở dữ liệu bằng SSMS rồi khôi phục bản sao lưu trên máy đích. Phần định nghĩa SQL được quản lý trong SSMS.

Tài khoản SQL dùng để chạy backend cần quyền thực thi các procedure ứng dụng gọi. Cấp quyền thực thi `dbo.usp_Kho_TaiKhoanDangNhap` cho riêng tài khoản backend vì thủ tục này trả thông tin phục vụ việc kiểm tra mật khẩu.

Cán bộ đào tạo có thể nhập danh sách lớp bằng CSV UTF-8 một cột `MaHV`, tối đa 500 mã mỗi lần.

Chép `.env.example` thành `.env` nếu cần thay tên instance, tên database hoặc cấu hình đăng nhập SQL. Với SQL Authentication, điền `SQL_USERNAME` và `SQL_PASSWORD` trong file `.env` cục bộ. Mặc định ứng dụng dùng `lpc:localhost`, tương ứng Shared Memory trên máy Windows. Dùng `SQL_TRUST_CERTIFICATE=no` khi đã cấu hình chứng chỉ tin cậy.

## Hỏi đáp tài liệu bằng RAG

Chatbot học viên dùng Gemini Embedding để lập chỉ mục PDF và Gemini 3.5 Flash-Lite để trả lời. Trước khi bật tính năng:

1. Cài thư viện backend theo `backend/requirements.txt`.
2. Chạy `sql/rag_document_chunks.sql` trên database `QLTaiLieuHocPhan` bằng SSMS.
3. Thêm `GEMINI_API_KEY` lấy từ Google AI Studio vào `.env` cục bộ; không commit file `.env`.
4. Lập chỉ mục các PDF hiện có bằng `.venv/Scripts/python.exe -m backend.scripts.reindex_documents`.
5. Khởi động lại backend. PDF mới upload hoặc đổi phiên bản sẽ được lập chỉ mục bằng tác vụ nền.

Chatbot chỉ tìm trong tài liệu hiện hành đang được chia sẻ còn hạn cho các lớp học viên tham gia. Lần đầu chỉ hỗ trợ PDF; tài liệu khác không được đưa vào chỉ mục.

## Tệp và phân quyền

- Kho tệp mặc định là `.runtime/files`. Có thể trỏ `FILE_ROOT` đến kho hiện có. Các đường dẫn tương đối ở cột `KhoaLuuTru` phải khớp với nội dung trong thư mục này thì các bản cũ mới xem hoặc tải được.
- Mỗi đợt nhận tối đa 10 tệp, mỗi tệp tối đa 25 MB. PDF và ảnh hỗ trợ xem trực tiếp. Tệp Office, văn bản và ZIP hỗ trợ tải xuống.
- Chia sẻ lưu hạn và quyền tải theo lớp trong SQL Server. Giao diện học viên cho xem trực tuyến PDF và ảnh, đồng thời kiểm tra lại quyền tải theo lớp mỗi khi mở đường dẫn tệp.
- Các bản đã chuyển vào thùng rác dùng hạn khôi phục trong chính sách SQL hiện có. Tác vụ chạy theo lịch để xóa cứng thuộc giai đoạn sau.

## Phát triển giao diện

Chạy backend ở cổng 8000. Trong một cửa sổ PowerShell khác, chạy `npm.cmd --prefix frontend run dev` rồi mở URL Vite hiển thị. Vite chuyển tiếp `/api` tới FastAPI.
