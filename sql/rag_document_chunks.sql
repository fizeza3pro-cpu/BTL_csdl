/*
    RAG chunk store for SQL Server 2025.
    Source IDs match the current database schema (varchar(6)).
    Apply this script to QLTaiLieuHocPhan before starting the RAG API.
*/

IF OBJECT_ID(N'dbo.DocumentChunks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.DocumentChunks
    (
        Id              int IDENTITY(1,1) NOT NULL CONSTRAINT PK_DocumentChunks PRIMARY KEY,
        DocumentId      varchar(6) NOT NULL,
        SubjectId       varchar(6) NOT NULL,
        SourceFileId    varchar(6) NOT NULL,
        SourceVersionId varchar(6) NOT NULL,
        FileName        nvarchar(255) NOT NULL,
        PageNumber      int NOT NULL,
        ChunkIndex      int NOT NULL,
        Content         nvarchar(max) NOT NULL,
        Embedding       vector(768) NOT NULL,
        CreatedAt       datetime2 NOT NULL CONSTRAINT DF_DocumentChunks_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_DocumentChunks_TaiLieu FOREIGN KEY (DocumentId) REFERENCES dbo.TaiLieu(TaiLieuID),
        CONSTRAINT FK_DocumentChunks_HocPhan FOREIGN KEY (SubjectId) REFERENCES dbo.HocPhan(MaHocPhan),
        CONSTRAINT FK_DocumentChunks_TepTaiLieu FOREIGN KEY (SourceFileId) REFERENCES dbo.TepTaiLieu(TepTaiLieuID),
        CONSTRAINT FK_DocumentChunks_PhienBanTep FOREIGN KEY (SourceVersionId) REFERENCES dbo.PhienBanTep(PhienBanTepID),
        CONSTRAINT CK_DocumentChunks_PageNumber CHECK (PageNumber >= 1),
        CONSTRAINT CK_DocumentChunks_ChunkIndex CHECK (ChunkIndex >= 0)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DocumentChunks') AND name = N'IX_DocumentChunks_Subject_Document')
    CREATE INDEX IX_DocumentChunks_Subject_Document ON dbo.DocumentChunks(SubjectId, DocumentId);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DocumentChunks') AND name = N'UX_DocumentChunks_Version_Page_Chunk')
    CREATE UNIQUE INDEX UX_DocumentChunks_Version_Page_Chunk
        ON dbo.DocumentChunks(SourceVersionId, PageNumber, ChunkIndex);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.DocumentChunks') AND name = N'IX_DocumentChunks_SourceFile')
    CREATE INDEX IX_DocumentChunks_SourceFile ON dbo.DocumentChunks(SourceFileId, SourceVersionId);
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_LayNguonIndex
    @TaiLieuID varchar(6)
AS
BEGIN
    SET NOCOUNT ON;

    SELECT tl.TaiLieuID AS DocumentId,
           cd.MaHocPhan AS SubjectId,
           tp.TepTaiLieuID AS SourceFileId,
           tp.PhienBanTepID AS SourceVersionId,
           tp.TenTepGoc AS FileName,
           tp.MimeType,
           p.KhoaLuuTru AS StorageKey
    FROM dbo.TaiLieu tl
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    CROSS APPLY dbo.ufn_TepHienHanh(tl.TaiLieuID) tp
    JOIN dbo.PhienBanTep p ON p.PhienBanTepID = tp.PhienBanTepID
    WHERE tl.TaiLieuID = @TaiLieuID
      AND tl.XoaMemLuc IS NULL
      AND LOWER(RIGHT(tp.TenTepGoc, 4)) = N'.pdf'
    ORDER BY tp.TepTaiLieuID;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_DanhSachCanIndex
AS
BEGIN
    SET NOCOUNT ON;
    SELECT DISTINCT tl.TaiLieuID
    FROM dbo.TaiLieu tl
    CROSS APPLY dbo.ufn_TepHienHanh(tl.TaiLieuID) tp
    WHERE tl.XoaMemLuc IS NULL
      AND LOWER(RIGHT(tp.TenTepGoc, 4)) = N'.pdf'
    ORDER BY tl.TaiLieuID;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_TimChunks
    @NguoiDungID varchar(32),
    @MaHocPhan varchar(6),
    @VectorJson nvarchar(max),
    @Nguong float = 0.45,
    @TopK int = 5
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MaHV varchar(32), @MaGV varchar(32), @MaBoMon varchar(6),
            @VaiTro nvarchar(120), @IsAdmin bit = 0;
    SELECT @VaiTro = vt.TenVaiTro
    FROM dbo.NguoiDung nd
    JOIN dbo.VaiTro vt ON vt.MaVaiTro = nd.MaVaiTro
    WHERE nd.NguoiDungID = @NguoiDungID AND nd.TrangThaiTaiKhoan = 'HOAT_DONG';

    IF @VaiTro = N'Học viên'
        EXEC dbo.usp_HocLieu_XacThucHocVien @NguoiDungID, @MaHV OUTPUT;
    ELSE IF @VaiTro IN (N'Giảng viên', N'Quản trị viên', N'Cán bộ đào tạo')
    BEGIN
        EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;
        SELECT @MaBoMon = MaBoMon FROM dbo.GiangVien WHERE MaGV = @MaGV;
        SET @IsAdmin = CASE WHEN @VaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo') THEN 1 ELSE 0 END;
    END
    ELSE
        THROW 51001, N'Tài khoản không có quyền sử dụng chatbot.', 1;

    CREATE TABLE #AccessibleFiles
    (
        TaiLieuID varchar(6) NOT NULL,
        MaHocPhan varchar(6) NOT NULL,
        TepTaiLieuID varchar(6) NOT NULL,
        PhienBanTepID varchar(6) NOT NULL,
        LopHPID varchar(32) NULL
    );

    IF @VaiTro = N'Học viên'
        INSERT #AccessibleFiles (TaiLieuID, MaHocPhan, TepTaiLieuID, PhienBanTepID, LopHPID)
        SELECT h.TaiLieuID, h.MaHocPhan, h.TepTaiLieuID, h.PhienBanTepID, h.LopHPID
        FROM dbo.ufn_KhoHocVien_Tep(@MaHV, NULL, SYSUTCDATETIME()) h;
    ELSE
        INSERT #AccessibleFiles (TaiLieuID, MaHocPhan, TepTaiLieuID, PhienBanTepID)
        SELECT DISTINCT tl.TaiLieuID, cd.MaHocPhan, current_file.TepTaiLieuID, current_file.PhienBanTepID
        FROM dbo.ufn_KhoGiangVien_BoHienThi() visible
        JOIN dbo.TaiLieu tl ON tl.TaiLieuID = visible.TaiLieuID
        JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
        JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
        CROSS APPLY dbo.ufn_TepHienHanh(tl.TaiLieuID) current_file
        WHERE @IsAdmin = 1 OR tl.MaGV = @MaGV OR hp.MaBoMon = @MaBoMon;

    DECLARE @QueryVector vector(768) = CAST(@VectorJson AS vector(768));

    IF @TopK < 1 SET @TopK = 1;
    IF @TopK > 50 SET @TopK = 50;

    SELECT TOP (@TopK)
           chunks.DocumentId AS document_id,
           chunks.SubjectId AS subject_id,
           chunks.FileName AS file_name,
           chunks.PageNumber AS page,
           chunks.Content AS content,
           distance.Distance AS distance,
           chunks.SourceFileId AS file_id,
           access.LopHPID AS room_id
    FROM dbo.DocumentChunks chunks
    CROSS APPLY
    (
        SELECT TOP (1) visible.LopHPID
        FROM #AccessibleFiles visible
        WHERE visible.TaiLieuID = chunks.DocumentId
          AND visible.MaHocPhan = chunks.SubjectId
          AND visible.TepTaiLieuID = chunks.SourceFileId
          AND visible.PhienBanTepID = chunks.SourceVersionId
        ORDER BY visible.LopHPID
    ) access
    CROSS APPLY
    (
        SELECT VECTOR_DISTANCE('cosine', chunks.Embedding, @QueryVector) AS Distance
    ) distance
    WHERE chunks.SubjectId = @MaHocPhan
      AND distance.Distance < @Nguong
    ORDER BY distance.Distance ASC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_HocPhanChoChat
    @NguoiDungID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaHV varchar(32), @MaGV varchar(32), @MaBoMon varchar(6),
            @VaiTro nvarchar(120), @IsAdmin bit = 0;
    SELECT @VaiTro = vt.TenVaiTro
    FROM dbo.NguoiDung nd
    JOIN dbo.VaiTro vt ON vt.MaVaiTro = nd.MaVaiTro
    WHERE nd.NguoiDungID = @NguoiDungID AND nd.TrangThaiTaiKhoan = 'HOAT_DONG';

    IF @VaiTro = N'Học viên'
        EXEC dbo.usp_HocLieu_XacThucHocVien @NguoiDungID, @MaHV OUTPUT;
    ELSE IF @VaiTro IN (N'Giảng viên', N'Quản trị viên', N'Cán bộ đào tạo')
    BEGIN
        EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;
        SELECT @MaBoMon = MaBoMon FROM dbo.GiangVien WHERE MaGV = @MaGV;
        SET @IsAdmin = CASE WHEN @VaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo') THEN 1 ELSE 0 END;
    END
    ELSE
        THROW 51001, N'Tài khoản không có quyền sử dụng chatbot.', 1;

    IF @VaiTro = N'Học viên'
        SELECT DISTINCT hp.MaHocPhan, hp.TenHocPhan
        FROM dbo.ufn_KhoHocVien_Tep(@MaHV, NULL, SYSUTCDATETIME()) visible
        JOIN dbo.HocPhan hp ON hp.MaHocPhan = visible.MaHocPhan
        JOIN dbo.DocumentChunks chunks
          ON chunks.DocumentId = visible.TaiLieuID
         AND chunks.SubjectId = visible.MaHocPhan
         AND chunks.SourceFileId = visible.TepTaiLieuID
         AND chunks.SourceVersionId = visible.PhienBanTepID
        ORDER BY hp.TenHocPhan, hp.MaHocPhan;
    ELSE
        SELECT DISTINCT hp.MaHocPhan, hp.TenHocPhan
        FROM dbo.ufn_KhoGiangVien_BoHienThi() visible
        JOIN dbo.TaiLieu tl ON tl.TaiLieuID = visible.TaiLieuID
        JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
        JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
        CROSS APPLY dbo.ufn_TepHienHanh(tl.TaiLieuID) current_file
        JOIN dbo.DocumentChunks chunks
          ON chunks.DocumentId = tl.TaiLieuID
         AND chunks.SubjectId = cd.MaHocPhan
         AND chunks.SourceFileId = current_file.TepTaiLieuID
         AND chunks.SourceVersionId = current_file.PhienBanTepID
        WHERE @IsAdmin = 1 OR tl.MaGV = @MaGV OR hp.MaBoMon = @MaBoMon
        ORDER BY hp.TenHocPhan, hp.MaHocPhan;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_LayTepChoXem
    @NguoiDungID varchar(32),
    @MaHocPhan varchar(6),
    @TepTaiLieuID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaHV varchar(32), @MaGV varchar(32), @MaBoMon varchar(6),
            @VaiTro nvarchar(120), @IsAdmin bit = 0;
    SELECT @VaiTro = vt.TenVaiTro
    FROM dbo.NguoiDung nd
    JOIN dbo.VaiTro vt ON vt.MaVaiTro = nd.MaVaiTro
    WHERE nd.NguoiDungID = @NguoiDungID AND nd.TrangThaiTaiKhoan = 'HOAT_DONG';

    IF @VaiTro = N'Học viên'
    BEGIN
        EXEC dbo.usp_HocLieu_XacThucHocVien @NguoiDungID, @MaHV OUTPUT;
        SELECT TOP (1) visible.LopHPID, visible.PhienBanTepID,
               pb.KhoaLuuTru AS KhoaLuuTru, visible.TenTepGoc AS TenTepGoc,
               visible.MimeType AS MimeType, visible.KichThuocByte AS KichThuocByte
        FROM dbo.ufn_KhoHocVien_Tep(@MaHV, NULL, SYSUTCDATETIME()) visible
        JOIN dbo.PhienBanTep pb ON pb.PhienBanTepID = visible.PhienBanTepID
        WHERE visible.MaHocPhan = @MaHocPhan
          AND visible.TepTaiLieuID = @TepTaiLieuID
        ORDER BY visible.LopHPID;
    END
    ELSE IF @VaiTro IN (N'Giảng viên', N'Quản trị viên', N'Cán bộ đào tạo')
    BEGIN
        EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;
        SELECT @MaBoMon = MaBoMon FROM dbo.GiangVien WHERE MaGV = @MaGV;
        SET @IsAdmin = CASE WHEN @VaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo') THEN 1 ELSE 0 END;

        SELECT TOP (1) CAST(NULL AS varchar(32)) AS LopHPID, current_file.PhienBanTepID,
               pb.KhoaLuuTru AS KhoaLuuTru, current_file.TenTepGoc AS TenTepGoc,
               current_file.MimeType AS MimeType, current_file.KichThuocByte AS KichThuocByte
        FROM dbo.ufn_KhoGiangVien_BoHienThi() visible
        JOIN dbo.TaiLieu tl ON tl.TaiLieuID = visible.TaiLieuID
        JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
        JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
        CROSS APPLY dbo.ufn_TepHienHanh(tl.TaiLieuID) current_file
        JOIN dbo.PhienBanTep pb ON pb.PhienBanTepID = current_file.PhienBanTepID
        WHERE cd.MaHocPhan = @MaHocPhan
          AND current_file.TepTaiLieuID = @TepTaiLieuID
          AND (@IsAdmin = 1 OR tl.MaGV = @MaGV OR hp.MaBoMon = @MaBoMon)
        ORDER BY tl.TaiLieuID;
    END
    ELSE
        THROW 51001, N'Tài khoản không có quyền sử dụng chatbot.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_RAG_TaiLieu_XoaChunks
ON dbo.TaiLieu
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF UPDATE(XoaMemLuc)
        DELETE chunks
        FROM dbo.DocumentChunks chunks
        JOIN inserted i ON i.TaiLieuID = chunks.DocumentId
        WHERE i.XoaMemLuc IS NOT NULL;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_RAG_TepTaiLieu_XoaChunks
ON dbo.TepTaiLieu
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF UPDATE(XoaMemLuc)
        DELETE chunks
        FROM dbo.DocumentChunks chunks
        JOIN inserted i ON i.TepTaiLieuID = chunks.SourceFileId
        WHERE i.XoaMemLuc IS NOT NULL;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_RAG_PhienBanTep_XoaChunks
ON dbo.PhienBanTep
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    DELETE chunks
    FROM dbo.DocumentChunks chunks
    JOIN inserted i ON i.PhienBanTepID = chunks.SourceVersionId
    WHERE i.BiThayTheLuc IS NOT NULL
       OR i.BatDauXoaCungLuc IS NOT NULL
       OR i.XoaCungLuc IS NOT NULL;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_TaiLieu_XoaCung
    @NguoiDungID varchar(32),
    @TaiLieuID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';
    IF NOT EXISTS (SELECT 1 FROM dbo.TaiLieu WHERE TaiLieuID = @TaiLieuID)
        THROW 51003, N'Không tìm thấy bộ tài liệu trong kho.', 1;

    DECLARE @Keys TABLE (KhoaLuuTru varchar(450));
    INSERT INTO @Keys (KhoaLuuTru)
    SELECT DISTINCT pb.KhoaLuuTru
    FROM dbo.PhienBanTep pb
    JOIN dbo.TepTaiLieu tp ON tp.TepTaiLieuID = pb.TepTaiLieuID
    WHERE tp.TaiLieuID = @TaiLieuID AND pb.KhoaLuuTru IS NOT NULL;

    BEGIN TRANSACTION;
    DELETE FROM dbo.DocumentChunks WHERE DocumentId = @TaiLieuID;
    DELETE FROM dbo.LichSuChiaSe WHERE TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TaiLieu_LopHocPhan WHERE TaiLieuID = @TaiLieuID;
    DELETE pb
    FROM dbo.PhienBanTep pb
    JOIN dbo.TepTaiLieu tp ON tp.TepTaiLieuID = pb.TepTaiLieuID
    WHERE tp.TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TepTaiLieu WHERE TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TaiLieu WHERE TaiLieuID = @TaiLieuID;
    COMMIT TRANSACTION;

    SELECT KhoaLuuTru FROM @Keys;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_TepTaiLieu_XoaCung
    @NguoiDungID varchar(32),
    @TaiLieuID varchar(32),
    @TepTaiLieuID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';
    IF NOT EXISTS (SELECT 1 FROM dbo.TepTaiLieu WHERE TaiLieuID = @TaiLieuID AND TepTaiLieuID = @TepTaiLieuID)
        THROW 51010, N'Không tìm thấy mục tệp trong bộ.', 1;

    DECLARE @Keys TABLE (KhoaLuuTru varchar(450));
    INSERT INTO @Keys (KhoaLuuTru)
    SELECT DISTINCT KhoaLuuTru
    FROM dbo.PhienBanTep
    WHERE TepTaiLieuID = @TepTaiLieuID AND KhoaLuuTru IS NOT NULL;

    BEGIN TRANSACTION;
    DELETE FROM dbo.DocumentChunks WHERE SourceFileId = @TepTaiLieuID;
    DELETE FROM dbo.PhienBanTep WHERE TepTaiLieuID = @TepTaiLieuID;
    DELETE FROM dbo.TepTaiLieu WHERE TaiLieuID = @TaiLieuID AND TepTaiLieuID = @TepTaiLieuID;
    COMMIT TRANSACTION;

    SELECT KhoaLuuTru FROM @Keys;
END;
GO
