# Kế hoạch tích hợp RAG Chatbot hỏi đáp tài liệu theo môn học

## 1. Mục tiêu và hiện trạng đã khảo sát

Triển khai chatbot hỏi đáp dựa trên PDF thuộc môn học, dùng Google Gemini để tạo embedding và trả lời, đồng thời lưu embedding trong SQL Server 2025. Giai đoạn đầu phục vụ học viên đã đăng nhập; kết quả chỉ được lấy từ tài liệu mà học viên hiện có quyền truy cập trong môn học đó.

Codebase hiện dùng FastAPI, React và SQL Server. Backend đã chia thành `backend/routers/`, `backend/services/`, `backend/schemas.py`, `backend/dependencies.py`, `backend/db.py` và `backend/config.py`. Kết nối CSDL hiện dùng `pyodbc` trực tiếp, gọi stored procedure bằng tham số `?`; không dùng SQLAlchemy và chưa có thư mục ORM models. Quy ước cấu hình là `load_dotenv(ROOT / ".env")`, còn ví dụ môi trường nằm ở `.env.example`. Backend cài thư viện qua `backend/requirements.txt`.

Các đối tượng trong database không có tên `Documents`/`Subjects`: tài liệu là bộ `dbo.TaiLieu`, môn học là `dbo.HocPhan`; mỗi bộ có các mục tệp `dbo.TepTaiLieu` và các bản lưu `dbo.PhienBanTep`. Đã kiểm tra metadata trên database cục bộ: `TaiLieuID`, `MaHocPhan`, `TepTaiLieuID`, `PhienBanTepID` đều là `varchar(6)`. Vì vậy migration phải dùng các kiểu này cho ID, không dùng `INT` cho khóa ngoại. SQL Server cục bộ là SQL Server 2025 RTM, phiên bản `17.0.1000.7`.

Upload hiện đi qua `backend/services/materials.py` (`create_with_files`, `upload_material_files`), `backend/services/files.py` (`upload_version`) và `backend/services/storage.py` (`upload_transaction`, `save_upload`). Các API tương ứng nằm trong `backend/routers/library.py` và `backend/routers/files.py`. Xóa/khôi phục nằm trong `backend/services/trash.py` và `backend/routers/trash.py`; phần lớn thao tác xóa là xóa mềm, còn xóa cứng gọi procedure SQL rồi dọn tệp trên đĩa. Sinh viên dùng dependency `Student` và các API dưới prefix `/api/student`.

## 2. Quyết định kiến trúc

- **Giữ đúng kiến trúc đang có:** không thêm SQLAlchemy models. Bổ sung schema Pydantic vào `backend/schemas.py`, router/service/data access theo các module hiện hữu.
- **Danh tính nguồn:** `DocumentId` ánh xạ `TaiLieuID varchar(6)`; `SubjectId` ánh xạ `MaHocPhan varchar(6)`. Thêm `SourceFileId varchar(6)` và `SourceVersionId varchar(6)` để biết chính xác mục tệp/bản PDF tạo ra mỗi đoạn, tránh trộn các tệp khác nhau trong cùng một bộ.
- **Chỉ lập chỉ mục PDF hiện hành:** lấy danh sách bằng quy tắc tương đương `dbo.ufn_TepHienHanh`; bỏ qua file khác PDF, file xóa mềm và phiên bản cũ. Mỗi page có số trang bắt đầu từ 1.
- **Thay thế chỉ mục theo bộ tài liệu:** khi có upload hoặc đổi phiên bản, tái lập chỉ mục các PDF hiện hành trong bộ. Tạo đủ chunks và embeddings trước; sau đó xóa và chèn thay thế trong cùng một transaction SQL. Nếu trích xuất, gọi Gemini hoặc ghi SQL lỗi thì rollback, giữ nguyên chỉ mục cũ.
- **Chống kết quả cũ và lộ tài liệu:** truy vấn phải đối chiếu `SourceFileId`/`SourceVersionId` với phiên bản hiện hành, loại tài liệu xóa mềm và kiểm tra chia sẻ/lớp học viên còn hiệu lực. Không chỉ lọc theo môn học.
- **Xóa:** xóa mềm phải làm tài liệu/tệp không xuất hiện trong retrieval ngay bằng điều kiện trạng thái hiện hành. Xóa cứng phải dọn chunks trước khi xóa các hàng nguồn. Khôi phục tài liệu/tệp sẽ xếp lại indexing nếu chunks đã bị dọn hoặc thiếu.
- **SQL parameter binding:** các thao tác mới dùng `pyodbc` và dấu `?`, không dùng cú pháp `:name` của SQLAlchemy. Đưa vector JSON vào parameter rồi chuyển kiểu trong SQL bằng `CAST(? AS VECTOR(768))`; mọi tên bảng/cột trong câu SQL là hằng số trong code.
- **BackgroundTasks:** enqueue sau khi stored procedure upload đã hoàn tất thành công. Background task trong tiến trình phù hợp yêu cầu hiện tại nhưng không bền vững khi tiến trình dừng đột ngột; bổ sung lệnh reindex để khôi phục/chạy lại tác vụ lỗi.

## 3. Các module và file dự kiến

| Phần | File dự kiến | Trách nhiệm |
|---|---|---|
| Cấu hình | `backend/config.py` | Đọc `GEMINI_API_KEY`; khai báo tên model, kích thước embedding, chunk/overlap, batch size, top-k, ngưỡng distance và giới hạn question. Không ghi API key vào source. |
| Môi trường | `.env.example` | Thêm `GEMINI_API_KEY=` cùng ghi chú lấy API key; `.env` thật không đưa vào git. |
| Thư viện | `backend/requirements.txt` | Thêm `google-genai` và `pymupdf` với dải phiên bản tương thích đã kiểm tra khi triển khai. Không thêm `google-generativeai`. |
| Schema SQL | `sql/rag_document_chunks.sql` | Tạo bảng, chỉ mục quan hệ, khóa ngoại và các stored procedure hỗ trợ việc lấy file hiện hành, retrieval có phân quyền và dọn chunks. |
| Request/response | `backend/schemas.py` | `ChatRequest` (course/subject ID và question); `ChatResponse` (answer và danh sách sources); giới hạn độ dài câu hỏi và kiểu ID theo convention `Code`. |
| Gemini client | `backend/services/rag_client.py` | Tạo client `google.genai.Client` theo kiểu lazy; kiểm tra thiếu key; embedding/generate-content; kiểm tra số chiều; timeout/retry có giới hạn và log lỗi không lộ key/nội dung riêng tư. |
| PDF/chunk | `backend/services/rag_ingestion.py` | Đọc tệp kho bằng `fitz`, trích văn bản từng trang, bỏ trang rỗng, chia đoạn theo kích thước và overlap, gom batch embedding, gọi thay thế chỉ mục. |
| Data access | `backend/services/rag_store.py` | Kết nối `pyodbc`, lấy nguồn PDF hiện hành, insert/retrieve vector, transaction/rollback và dọn chỉ mục. Cô lập câu SQL vector khỏi router và Gemini. |
| Điều phối service | `backend/services/rag.py` | Kiểm tra quyền môn học, embed câu hỏi, truy vấn top 5, áp ngưỡng, dựng prompt và lọc/deduplicate citations. |
| API | `backend/routers/chat.py` | Endpoint chatbot dưới prefix `/api/student`; dùng dependency `Student`; trả JSON theo schema. Đăng ký router trong `backend/main.py`. |
| Tích hợp upload | `backend/routers/library.py`, `backend/routers/files.py`, `backend/services/materials.py`, `backend/services/files.py` | Thêm `BackgroundTasks` ở router và truyền job sau khi upload/commit thành công; xử lý tạo bộ kèm tệp, thêm tệp và upload version. |
| Đồng bộ xóa/khôi phục | `backend/services/trash.py`, `sql/rag_document_chunks.sql` | Đồng bộ xóa cứng với chunks; lọc xóa mềm ở retrieval; reindex khi khôi phục nếu cần. Giữ đồng nhất transaction giữa procedure nghiệp vụ và việc dọn chỉ mục. |
| UI học viên | `frontend/src/student-chat.tsx`, `frontend/src/student-chat.css`, `frontend/src/student-workspace.tsx` (hoặc module workspace tương ứng) | Chọn môn học đang có quyền, nhập câu hỏi, hiển thị câu trả lời, trích dẫn theo tên file/trang, loading/error/empty state; gọi API cùng cookie phiên hiện tại. |
| Backfill/retry | `backend/scripts/reindex_documents.py` | CLI để lập chỉ mục tài liệu PDF đang tồn tại, chạy lại tài liệu thất bại và khôi phục chỉ mục sau triển khai. Không chạy khi import ứng dụng. |
| Tài liệu vận hành | `README.md` (sau khi triển khai) | Hướng dẫn migration qua SSMS, cấu hình key, reindex dữ liệu cũ, khởi động và xử lý lỗi Gemini. |

## 4. Migration `DocumentChunks`

Tạo `dbo.DocumentChunks` với các cột cốt lõi theo yêu cầu, nhưng dùng đúng kiểu khóa của database hiện tại:

```sql
Id              INT IDENTITY(1,1) PRIMARY KEY
DocumentId      VARCHAR(6) NOT NULL       -- dbo.TaiLieu.TaiLieuID
SubjectId       VARCHAR(6) NOT NULL       -- dbo.HocPhan.MaHocPhan
SourceFileId    VARCHAR(6) NOT NULL       -- dbo.TepTaiLieu.TepTaiLieuID
SourceVersionId VARCHAR(6) NOT NULL       -- dbo.PhienBanTep.PhienBanTepID
FileName        NVARCHAR(255) NOT NULL
PageNumber      INT NOT NULL
ChunkIndex      INT NOT NULL
Content         NVARCHAR(MAX) NOT NULL
Embedding       VECTOR(768) NOT NULL
CreatedAt       DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
```

Thêm khóa ngoại từ `DocumentId` sang `TaiLieu`, `SubjectId` sang `HocPhan`, `SourceFileId` sang `TepTaiLieu`, `SourceVersionId` sang `PhienBanTep`; dùng đúng thứ tự dọn dữ liệu trước khi xóa cứng, tránh cấu hình nhiều đường cascade. Tạo index theo `(SubjectId, DocumentId)` như yêu cầu, thêm index phục vụ lọc theo nguồn file/phiên bản và unique key hợp lý trên `(SourceVersionId, PageNumber, ChunkIndex)` để tránh duplicate khi retry. Mọi thao tác thay thế theo `DocumentId` phải bảo toàn index thuộc các file/bản hiện hành của cùng bộ.

Migration cũng cần thủ tục lấy nguồn indexing và retrieval. Retrieval nhận `@NguoiDungID`, `@MaHocPhan`, JSON vector; đổi vector bằng `CAST(? AS VECTOR(768))` trong query parameterized. Chọn `TOP (5)` theo `VECTOR_DISTANCE('cosine', ...) ASC`, lọc `Distance < 0.45`, trạng thái tài liệu/file/phiên bản, lớp đăng ký, quyền chia sẻ và hạn chia sẻ. Quy tắc phân quyền nên được đặt ở stored procedure hoặc một truy vấn data-access duy nhất, dựa trên các quy tắc hiện hành của API học viên.

## 5. Luồng ingestion

1. API tiếp nhận file như hiện tại; backend lưu file vào `.runtime/files` và gọi procedure nghiệp vụ. Chỉ khi procedure thành công mới thêm `BackgroundTasks.add_task(index_material, TaiLieuID)`.
2. Service lấy các file PDF và version hiện hành của bộ từ SQL, kiểm tra đường dẫn qua helper `storage_file`; bỏ qua nguồn cũ/mất khỏi kho và không chấp nhận đường dẫn lấy trực tiếp từ request.
3. Dùng `fitz.open()` đọc từng trang. Gán `PageNumber = page_index + 1`; bỏ trang rỗng sau khi trim. Tách text ở khoảng 800 ký tự, overlap khoảng 100 ký tự; bảo đảm mỗi vòng cắt tiến về phía trước và chunk không rỗng.
4. Gửi embedding theo lô cấu hình (mặc định 50 chunks/lần, giới hạn dưới 100). Dùng `gemini-embedding-001`, `output_dimensionality=768`; dùng task type phù hợp cho tài liệu và câu truy vấn, kiểm tra SDK/API trả đúng một embedding 768 chiều cho từng chunk.
5. Chuyển danh sách float thành JSON bằng `json.dumps`; không tạo câu SQL bằng nối chuỗi vector. Ghi dữ liệu theo batch với `CAST(? AS VECTOR(768))` trong transaction.
6. Xóa và insert chunks của bộ tài liệu trong một transaction; rollback khi có lỗi. Chỉ log mã tài liệu và thông tin lỗi kỹ thuật cần thiết, không log key hoặc toàn văn tài liệu.
7. Đồng bộ ở các điểm: tạo bộ có tệp, upload tệp vào bộ, upload phiên bản mới; xóa mềm loại nguồn khỏi retrieval; khôi phục xếp lại indexing; xóa cứng xóa chunks trước dữ liệu nguồn. Rename metadata không cần gọi embedding lại trừ khi thay đổi filename dùng làm nguồn.
8. Bổ sung backfill/retry CLI để indexing tài liệu PDF đã có trước khi ra mắt và phục hồi job lỗi sau khi app restart.

## 6. Luồng hỏi đáp

1. Frontend gửi câu hỏi đến endpoint có phiên học viên; không gửi Gemini key về trình duyệt.
2. Router xác thực schema, chiều dài câu hỏi, role và subject ID. Service xác thực học viên được đăng ký vào ít nhất một lớp học phần của môn và có tài liệu đang được chia sẻ, còn hiệu lực trong lớp đó.
3. Gemini tạo embedding cho question với cùng model, chiều 768 và cấu hình task dành cho retrieval query.
4. SQL chỉ tìm trong `SubjectId` được yêu cầu và nguồn hiện hành mà học viên thực sự được xem. Tính cosine distance trong SQL Server, lọc `< 0.45`, lấy năm kết quả distance thấp nhất.
5. Nếu không có nguồn đạt ngưỡng, trả thông báo cố định rằng tài liệu môn học chưa đề cập nội dung này; không gọi LLM.
6. Nếu có nguồn, dựng context tối đa 5 chunk cùng nhãn `[Nguồn: tên file - Trang N]`. System instruction tiếng Việt yêu cầu chỉ dựa vào context, không tự bổ sung kiến thức; mỗi ý có trích dẫn ngay cạnh ý đó.
7. Gọi `gemini-3.5-flash-lite` với `temperature=0.15`. Trả `{answer, sources}`; lọc `sources` trùng theo cặp `document_id` và `page`. Nên có `file_id` nội bộ nếu UI cần link mở đúng tệp, nhưng giữ các trường JSON đã yêu cầu.
8. Xử lý riêng lỗi thiếu `GEMINI_API_KEY`, quota/429, timeout/503, SQL lỗi, PDF không đọc được và không có nguồn; trả HTTP status/message phù hợp, không trả stack trace hoặc nội dung khóa.

## 7. UI và phân quyền

- Thêm điểm vào chatbot trong vùng học viên; mặc định chỉ liệt kê môn học suy ra từ lớp học viên đang tham gia, không cho tự do hỏi mọi `MaHocPhan`.
- Giao diện có ô hỏi, nút gửi, trạng thái đang xử lý, câu trả lời, trích dẫn tên tệp/trang và thông báo không tìm thấy thông tin.
- API dùng session cookie như các API student hiện có; không tạo route công khai và không dùng `User`/quyền giảng viên thay cho `Student`.
- Retrieval phải kiểm tra chia sẻ còn hiệu lực và trạng thái tài liệu/file mỗi lần hỏi, không chỉ dựa vào filter frontend hoặc `SubjectId`.
- Cấu hình giới hạn độ dài câu hỏi, timeout, retry và rate limit để tránh request dài/chi phí ngoài dự kiến. Ghi log số chunks/kết quả và thời gian xử lý, tránh lưu câu hỏi/câu trả lời nếu chưa có chính sách lưu lịch sử.

## 8. Trình tự triển khai

1. Chốt migration, kiểu khóa và rule SQL quyền truy cập; kiểm tra execution plan trên lượng chunks dự kiến.
2. Thêm dependencies/config/schema; cài thư viện trong môi trường backend.
3. Triển khai `rag_client`, `rag_store`, PDF chunker và atomic reindex service.
4. Thêm migration SQL và đồng bộ xóa/khôi phục; chạy migration trên database dev trước.
5. Gắn background task vào ba loại upload/version; thêm CLI backfill/retry; lập chỉ mục dữ liệu mẫu.
6. Thêm retrieval + generation service, router và response citations; thử nghiệm phân quyền học viên theo lớp và hạn chia sẻ.
7. Tích hợp UI học viên và citation links.
8. Kiểm tra toàn bộ luồng bằng unit/integration tests được bổ sung khi bắt đầu triển khai, sau đó cập nhật README và vận hành production.

## 9. Tiêu chí hoàn thành

- Tạo mới/tải thêm/đổi phiên bản PDF đều tạo chunks cho đúng `TaiLieuID`, `MaHocPhan`, file, phiên bản và số trang; PDF lỗi không làm hỏng request upload.
- Retry không sinh duplicate; lỗi giữa lúc ghi database rollback đầy đủ; reindex có thể chạy thủ công cho dữ liệu cũ.
- Tệp không phải PDF không tạo chunks; tài liệu/file/version đã xóa hoặc hết quyền không thể xuất hiện trong nguồn chatbot.
- Query môn học khác hoặc tài liệu chưa chia sẻ cho học viên không trả chunk; khi không có kết quả dưới threshold không gọi model sinh câu trả lời.
- Câu trả lời được neo vào tối đa 5 chunks, có citation; sources không lặp theo cặp tài liệu/trang.
- API key chỉ ở backend `.env`; backend không import lỗi khi key chưa được cấu hình, nhưng chatbot trả thông báo cấu hình rõ ràng.
- Migration dùng đúng `varchar(6)` của DB hiện tại và `VECTOR(768)`; không thêm ORM không phù hợp với kiến trúc.

## 10. Điểm cần xác nhận khi bước sang triển khai

- **Nguồn PDF:** ban đầu chỉ index PDF; định dạng Office/ảnh hiện có không được ingest. Có thể thêm conversion/OCR trong giai đoạn sau.
- **Indexing nền:** `BackgroundTasks` không phải hàng đợi bền vững. Nếu indexing phải bảo đảm hoàn tất dù app restart, cần thêm bảng job + worker/queue; kế hoạch hiện tại bù bằng backfill/retry CLI.
- **Model ID và API access:** model sinh câu trả lời đã đổi theo yêu cầu sang `gemini-3.5-flash-lite`; vẫn cần kiểm tra API key/quota của môi trường triển khai.
- **768 chiều:** Gemini Embedding 001 hỗ trợ 768 chiều; Google lưu ý embedding dưới 3072 chiều cần normalization thủ công nếu cần vector chuẩn hóa. Dùng cùng quy tắc cho query và document, rồi xác nhận cosine distance/threshold bằng bộ câu hỏi mẫu.
- **Threshold 0.45:** coi là giá trị khởi đầu theo yêu cầu, cần đánh giá trên dữ liệu môn học thật để cân bằng bỏ sót và lấy nhầm nguồn.

## Tài liệu tham khảo kỹ thuật

- [Gemini API – Embeddings](https://ai.google.dev/gemini-api/docs/embeddings): model `gemini-embedding-001`, chiều embedding, batch inputs và normalization cho embedding thấp hơn 3072 chiều.
- [Gemini API – Models](https://ai.google.dev/gemini-api/docs/models): mã model sinh câu trả lời `gemini-3.5-flash-lite`.
- [SQL Server – Vector data type](https://learn.microsoft.com/en-us/sql/t-sql/data-types/vector-data-type?view=sql-server-ver17): `VECTOR(768)`, cast từ chuỗi JSON và giới hạn của vector type.
- [SQL Server – Vector functions](https://learn.microsoft.com/en-us/sql/t-sql/functions/vector-functions-transact-sql?view=sql-server-ver17): `VECTOR_DISTANCE` và các hàm vector.
