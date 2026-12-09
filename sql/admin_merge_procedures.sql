/*
===============================================================================
  QLTaiLieuHocPhan - T-SQL Migration Script for Admin / Training Role Merge
  - Merges 'training' and 'admin' permissions in usp_KhoQuanLy_XacThuc
  - Enables 'admin' (and 'training') to use all Teacher Library & Sharing flows
    with school-wide scope (all courses, all materials, all open classes)
  - Adds dbo.usp_KhoQuanTri_SuaTaiKhoan, dbo.usp_KhoQuanTri_XoaTaiKhoan,
    and dbo.usp_KhoQuanTri_Dashboard
===============================================================================
*/

USE QLTaiLieuHocPhan;
GO

/* 1. Backfill GiangVien shadow row for existing admin/training accounts
      so TaiLieu.MaGV (NOT NULL FK) works seamlessly when they create materials.
      Note: usp_KhoDaoTao_DanhMuc filters teachers by v.TenVaiTro = N'Giảng viên',
      so these accounts will NOT appear in regular teacher assignment dropdowns. */
DECLARE @DefaultBoMon varchar(6) = (SELECT TOP (1) MaBoMon FROM dbo.BoMon ORDER BY MaBoMon);
IF @DefaultBoMon IS NOT NULL
BEGIN
    INSERT INTO dbo.GiangVien (MaGV, NguoiDungID, MaBoMon)
    SELECT 'gv_' + n.NguoiDungID, n.NguoiDungID, @DefaultBoMon
    FROM dbo.NguoiDung n
    JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
    WHERE v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
      AND NOT EXISTS (SELECT 1 FROM dbo.GiangVien g WHERE g.NguoiDungID = n.NguoiDungID);
END;
GO

/* 2. Merge admin & training authorization in usp_KhoQuanLy_XacThuc */
CREATE OR ALTER PROCEDURE dbo.usp_KhoQuanLy_XacThuc
    @NguoiDungID varchar(32),
    @Role varchar(10)
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (
        SELECT 1
        FROM dbo.NguoiDung n
        JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID
          AND n.TrangThaiTaiKhoan = 'HOAT_DONG'
          AND (
              (@Role IN ('admin', 'training') AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo'))
          )
    )
        THROW 51201, N'Tài khoản chưa được cấp quyền hoặc đã bị khóa.', 1;
END;
GO

/* 3. Allow admin & training in usp_HocLieu_XacThucGiangVien (auto-creating GiangVien row if missing) */
CREATE OR ALTER PROCEDURE dbo.usp_HocLieu_XacThucGiangVien
    @NguoiDungID varchar(32),
    @MaGV varchar(32) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @MaGV = NULL;

    DECLARE @TenVaiTro nvarchar(120);
    SELECT @TenVaiTro = vt.TenVaiTro, @MaGV = gv.MaGV
    FROM dbo.NguoiDung n
    JOIN dbo.VaiTro vt ON vt.MaVaiTro = n.MaVaiTro
    LEFT JOIN dbo.GiangVien gv ON gv.NguoiDungID = n.NguoiDungID
    WHERE n.NguoiDungID = @NguoiDungID
      AND n.TrangThaiTaiKhoan = 'HOAT_DONG'
      AND vt.TenVaiTro IN (N'Giảng viên', N'Quản trị viên', N'Cán bộ đào tạo');

    IF @TenVaiTro IS NULL
        THROW 51001, N'Tài khoản không có quyền giảng viên.', 1;

    IF @MaGV IS NULL AND @TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    BEGIN
        DECLARE @DefaultBoMon varchar(6) = (SELECT TOP (1) MaBoMon FROM dbo.BoMon ORDER BY MaBoMon);
        IF @DefaultBoMon IS NULL
            THROW 51001, N'Tài khoản không có quyền giảng viên.', 1;
        SET @MaGV = 'gv_' + @NguoiDungID;
        IF NOT EXISTS (SELECT 1 FROM dbo.GiangVien WHERE NguoiDungID = @NguoiDungID)
            INSERT INTO dbo.GiangVien (MaGV, NguoiDungID, MaBoMon)
            VALUES (@MaGV, @NguoiDungID, @DefaultBoMon);
        ELSE
            SELECT @MaGV = MaGV FROM dbo.GiangVien WHERE NguoiDungID = @NguoiDungID;
    END;

    IF @MaGV IS NULL
        THROW 51001, N'Tài khoản không có quyền giảng viên.', 1;
END;
GO

/* 4. School-wide material lock for admin/training */
CREATE OR ALTER PROCEDURE dbo.usp_HocLieu_KhoaBoCuaGiangVien
    @NguoiDungID varchar(32),
    @TaiLieuID varchar(32),
    @MaGV varchar(32) OUTPUT,
    @ChoPhepBoTrongThungRac bit = 0
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    IF NOT EXISTS (
        SELECT 1 FROM dbo.TaiLieu WITH (UPDLOCK, HOLDLOCK)
        WHERE TaiLieuID = @TaiLieuID
          AND (@IsAdmin = 1 OR MaGV = @MaGV)
          AND (@ChoPhepBoTrongThungRac = 1 OR XoaMemLuc IS NULL)
    )
        THROW 51003, N'Không tìm thấy bộ hoặc bộ không thuộc kho của giảng viên.', 1;
END;
GO

/* 5. School-wide courses for creation (admin/training sees all courses) */
CREATE OR ALTER PROCEDURE dbo.usp_KhoGiangVien_HocPhanTaoTaiLieu
    @NguoiDungID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaGV varchar(32);
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    SELECT hp.MaHocPhan, hp.TenHocPhan
    FROM dbo.HocPhan hp
    WHERE @IsAdmin = 1 OR EXISTS (
        SELECT 1 FROM dbo.GiangVien gv WHERE gv.MaGV = @MaGV AND gv.MaBoMon = hp.MaBoMon
    )
    ORDER BY hp.TenHocPhan, hp.MaHocPhan;
END;
GO

/* 6. School-wide material list (Kho toàn trường for admin/training) */
CREATE OR ALTER PROCEDURE dbo.usp_KhoGiangVien_DanhSachBoMon
    @NguoiDungID varchar(32),
    @MaHocPhan varchar(32) = NULL,
    @MaChuDe varchar(32) = NULL,
    @TuKhoa nvarchar(100) = NULL,
    @LoaiTaiLieu tinyint = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaGV varchar(32);
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    SELECT tl.TaiLieuID, tl.TieuDe, tl.LoaiTaiLieu, tep.SoTep
    FROM dbo.ufn_KhoGiangVien_BoHienThi() tl
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
    CROSS APPLY (
        SELECT COUNT(*) AS SoTep,
               MAX(CASE WHEN CHARINDEX(@TuKhoa, t.TenMucTep) > 0
                         OR CHARINDEX(@TuKhoa, t.TenTepGoc) > 0 THEN 1 ELSE 0 END) AS CoTepKhop
        FROM dbo.ufn_TepHienHanh(tl.TaiLieuID) t
    ) tep
    WHERE (@IsAdmin = 1 OR EXISTS (SELECT 1 FROM dbo.GiangVien gv WHERE gv.MaGV = @MaGV AND gv.MaBoMon = hp.MaBoMon))
      AND (@MaHocPhan IS NULL OR hp.MaHocPhan = @MaHocPhan)
      AND (@MaChuDe IS NULL OR cd.MaChuDe = @MaChuDe)
      AND (@LoaiTaiLieu IS NULL OR tl.LoaiTaiLieu = @LoaiTaiLieu)
      AND (@TuKhoa IS NULL OR CHARINDEX(@TuKhoa, tl.TieuDe) > 0 OR tep.CoTepKhop = 1)
    ORDER BY hp.TenHocPhan, cd.ThuTuHienThi, tl.TieuDe, tl.TaiLieuID;
END;
GO

/* 7. School-wide material detail & CoTheSua = 1 for admin/training */
CREATE OR ALTER PROCEDURE dbo.usp_KhoGiangVien_ChiTiet
    @NguoiDungID varchar(32),
    @TaiLieuID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaGV varchar(32), @MaBoMon varchar(32);
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;
    SELECT @MaBoMon = MaBoMon FROM dbo.GiangVien WHERE MaGV = @MaGV;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    SELECT tl.TaiLieuID, tl.TieuDe, tl.MoTa, tl.LoaiTaiLieu, tl.TaoLuc, tl.LuuDenLuc,
           cd.MaHocPhan, hp.TenHocPhan, cd.MaChuDe, cd.TenChuDe,
           creator.HoTen AS HoTenNguoiTao,
           CONVERT(bit, CASE WHEN @IsAdmin = 1 OR tl.MaGV = @MaGV THEN 1 ELSE 0 END) AS CoTheSua
    FROM dbo.TaiLieu tl
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
    JOIN dbo.GiangVien gvTao ON gvTao.MaGV = tl.MaGV
    JOIN dbo.NguoiDung creator ON creator.NguoiDungID = gvTao.NguoiDungID
    WHERE tl.TaiLieuID = @TaiLieuID AND tl.XoaMemLuc IS NULL
      AND (@IsAdmin = 1 OR hp.MaBoMon = @MaBoMon OR tl.MaGV = @MaGV);

    IF @@ROWCOUNT = 0
        THROW 51003, N'Không tìm thấy bộ tài liệu trong kho.', 1;

    SELECT tp.TepTaiLieuID, tp.TieuDe AS TenMucTep, tp.ThuTuHienThi,
           h.PhienBanTepID, h.SoPhienBan, h.TenTepGoc, h.MimeType, h.KichThuocByte, pb.KhoaLuuTru
    FROM dbo.TepTaiLieu tp
    JOIN dbo.TaiLieu tl ON tl.TaiLieuID = tp.TaiLieuID
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    JOIN dbo.HocPhan hp ON hp.MaHocPhan = cd.MaHocPhan
    LEFT JOIN dbo.ufn_TepHienHanh(@TaiLieuID) h ON h.TepTaiLieuID = tp.TepTaiLieuID
    LEFT JOIN dbo.PhienBanTep pb ON pb.PhienBanTepID = h.PhienBanTepID
    WHERE tl.TaiLieuID = @TaiLieuID AND tl.XoaMemLuc IS NULL AND tp.XoaMemLuc IS NULL
      AND (@IsAdmin = 1 OR hp.MaBoMon = @MaBoMon OR tl.MaGV = @MaGV)
    ORDER BY tp.ThuTuHienThi, tp.TepTaiLieuID;
END;
GO

/* 8. Allow admin/training to create topics in any course */
CREATE OR ALTER PROCEDURE dbo.usp_KhoGiangVien_TaoChuDe
    @NguoiDungID varchar(32),
    @MaHocPhan varchar(32),
    @TenChuDe nvarchar(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        DECLARE @MaGV varchar(32);
        EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

        DECLARE @IsAdmin bit = CASE WHEN EXISTS (
            SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
            WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
        ) THEN 1 ELSE 0 END;

        SET @TenChuDe = LTRIM(RTRIM(@TenChuDe));
        IF NULLIF(@TenChuDe, N'') IS NULL THROW 51026, N'Nhập tên chủ đề.', 1;

        IF @IsAdmin = 1
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM dbo.HocPhan WITH (UPDLOCK, HOLDLOCK) WHERE MaHocPhan = @MaHocPhan)
                THROW 51024, N'Học phần không tồn tại.', 1;
        END
        ELSE IF NOT EXISTS (
            SELECT 1 FROM dbo.HocPhan hp WITH (UPDLOCK, HOLDLOCK)
            JOIN dbo.GiangVien gv WITH (HOLDLOCK) ON gv.MaBoMon = hp.MaBoMon
            WHERE hp.MaHocPhan = @MaHocPhan AND gv.MaGV = @MaGV
        )
            THROW 51024, N'Học phần phải thuộc bộ môn của bạn.', 1;

        IF EXISTS (SELECT 1 FROM dbo.ChuDe WHERE MaHocPhan = @MaHocPhan AND TenChuDe = @TenChuDe)
            THROW 51025, N'Tên chủ đề đã có trong học phần này.', 1;

        DECLARE @ThuTu int = (SELECT COALESCE(MAX(ThuTuHienThi), 0) + 1
                              FROM dbo.ChuDe WHERE MaHocPhan = @MaHocPhan);
        DECLARE @Moi table (MaChuDe varchar(32));
        INSERT dbo.ChuDe (MaHocPhan, TenChuDe, ThuTuHienThi)
        OUTPUT inserted.MaChuDe INTO @Moi
        VALUES (@MaHocPhan, @TenChuDe, @ThuTu);
        COMMIT TRANSACTION;
        SELECT MaChuDe, @MaHocPhan AS MaHocPhan, @TenChuDe AS TenChuDe FROM @Moi;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

/* 9. Allow admin/training to share to any open class of the material's course */
CREATE OR ALTER FUNCTION dbo.ufn_LopCoTheChiaSe(@MaGV varchar(32), @TaiLieuID varchar(32))
RETURNS TABLE
AS RETURN
(
    SELECT lp.LopHPID, lp.MaLopHP, lp.MaHocPhan, lp.KyHocID
    FROM dbo.TaiLieu tl
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    JOIN dbo.LopHocPhan lp ON lp.MaHocPhan = cd.MaHocPhan
    JOIN dbo.GiangVien gvCaller ON gvCaller.MaGV = @MaGV
    JOIN dbo.NguoiDung ndCaller ON ndCaller.NguoiDungID = gvCaller.NguoiDungID
    JOIN dbo.VaiTro vtCaller ON vtCaller.MaVaiTro = ndCaller.MaVaiTro
    WHERE tl.TaiLieuID = @TaiLieuID
      AND tl.XoaMemLuc IS NULL
      AND lp.TrangThai = 'MO'
      AND EXISTS (SELECT 1 FROM dbo.ufn_TepHienHanh(tl.TaiLieuID))
      AND (
          vtCaller.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
          OR (
              tl.MaGV = @MaGV
              AND EXISTS (
                  SELECT 1 FROM dbo.PhanCongGiangDay pc
                  WHERE pc.LopHPID = lp.LopHPID AND pc.MaGV = tl.MaGV AND pc.TrangThai = 'HIEU_LUC'
              )
          )
      )
);
GO

CREATE OR ALTER PROCEDURE dbo.usp_KhoGiangVien_LopKhiTaoTaiLieu
    @NguoiDungID varchar(32),
    @MaHocPhan varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaGV varchar(32);
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    SELECT l.LopHPID, l.MaLopHP, ky.NamBatDau, ky.KySo
    FROM dbo.LopHocPhan l
    JOIN dbo.HocPhan hp ON hp.MaHocPhan = l.MaHocPhan
    JOIN dbo.KyHoc ky ON ky.KyHocID = l.KyHocID
    WHERE hp.MaHocPhan = @MaHocPhan
      AND l.TrangThai = 'MO'
      AND (
          @IsAdmin = 1
          OR EXISTS (
              SELECT 1 FROM dbo.GiangVien gv
              JOIN dbo.PhanCongGiangDay pc ON pc.LopHPID = l.LopHPID AND pc.MaGV = gv.MaGV
              WHERE gv.MaGV = @MaGV AND gv.MaBoMon = hp.MaBoMon AND pc.TrangThai = 'HIEU_LUC'
          )
      )
    ORDER BY ky.NamBatDau DESC, ky.KySo DESC, l.MaLopHP;
END;
GO

/* 10. Trash list: admin/training sees all soft-deleted items */
CREATE OR ALTER PROCEDURE dbo.usp_ThungRac_DanhSach
    @NguoiDungID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaGV varchar(32);
    EXEC dbo.usp_HocLieu_XacThucGiangVien @NguoiDungID, @MaGV OUTPUT;

    DECLARE @IsAdmin bit = CASE WHEN EXISTS (
        SELECT 1 FROM dbo.NguoiDung n JOIN dbo.VaiTro v ON v.MaVaiTro = n.MaVaiTro
        WHERE n.NguoiDungID = @NguoiDungID AND v.TenVaiTro IN (N'Quản trị viên', N'Cán bộ đào tạo')
    ) THEN 1 ELSE 0 END;

    DECLARE @SoNgay int = (SELECT SoNgayKhoiPhuc FROM dbo.ufn_ChinhSachHocLieu());
    DECLARE @Luc datetime2(7) = SYSUTCDATETIME();

    SELECT 'BO' AS DoiTuong, tl.TaiLieuID, CAST(NULL AS varchar(32)) AS TepTaiLieuID,
           tl.TieuDe, tl.XoaMemLuc, tl.BatDauXoaCungLuc, DATEADD(day, @SoNgay, tl.XoaMemLuc) AS HanKhoiPhuc,
           CONVERT(bit, CASE WHEN tl.BatDauXoaCungLuc IS NULL AND DATEADD(day, @SoNgay, tl.XoaMemLuc) > @Luc
                             THEN 1 ELSE 0 END) AS CoTheKhoiPhuc
    FROM dbo.TaiLieu tl
    WHERE (@IsAdmin = 1 OR tl.MaGV = @MaGV) AND tl.XoaMemLuc IS NOT NULL
    UNION ALL
    SELECT 'TEP', tl.TaiLieuID, tp.TepTaiLieuID, tp.TieuDe, tp.XoaMemLuc, tp.BatDauXoaCungLuc,
           DATEADD(day, @SoNgay, tp.XoaMemLuc),
           CONVERT(bit, CASE WHEN tl.XoaMemLuc IS NULL AND tp.BatDauXoaCungLuc IS NULL
                              AND DATEADD(day, @SoNgay, tp.XoaMemLuc) > @Luc THEN 1 ELSE 0 END)
    FROM dbo.TepTaiLieu tp
    JOIN dbo.TaiLieu tl ON tl.TaiLieuID = tp.TaiLieuID
    WHERE (@IsAdmin = 1 OR tl.MaGV = @MaGV) AND tp.XoaMemLuc IS NOT NULL
    ORDER BY XoaMemLuc DESC, TaiLieuID, TepTaiLieuID;
END;
GO

/* 11. Admin user management: Edit account */
CREATE OR ALTER PROCEDURE dbo.usp_KhoQuanTri_SuaTaiKhoan
    @NguoiThucHienID varchar(32),
    @TaiKhoanID      varchar(32),
    @HoTen           nvarchar(100),
    @VaiTro          varchar(20),
    @DonViID         varchar(32) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiThucHienID, 'admin';

    DECLARE @MaVaiTro varchar(6) = (
        SELECT MaVaiTro FROM dbo.VaiTro
        WHERE TenVaiTro = CASE @VaiTro
            WHEN 'teacher'  THEN N'Giảng viên'
            WHEN 'student'  THEN N'Học viên'
            WHEN 'training' THEN N'Cán bộ đào tạo'
            WHEN 'admin'    THEN N'Quản trị viên'
        END
    );
    IF @MaVaiTro IS NULL
        THROW 51202, N'Vai trò không hợp lệ.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.NguoiDung WHERE NguoiDungID = @TaiKhoanID)
        THROW 51204, N'Không tìm thấy tài khoản.', 1;

    IF @NguoiThucHienID = @TaiKhoanID AND @VaiTro NOT IN ('admin', 'training')
        THROW 51205, N'Không thể tự hạ quyền tài khoản đang đăng nhập.', 1;

    IF @VaiTro = 'teacher' AND (@DonViID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.BoMon WHERE MaBoMon = @DonViID))
        THROW 51207, N'Vui lòng chọn bộ môn hợp lệ cho giảng viên.', 1;

    IF @VaiTro = 'student' AND (@DonViID IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.LopChuyenNganh WHERE MaLopCN = @DonViID))
        THROW 51207, N'Vui lòng chọn lớp chuyên ngành hợp lệ cho học viên.', 1;

    BEGIN TRAN;

    UPDATE dbo.NguoiDung
    SET HoTen    = LTRIM(RTRIM(@HoTen)),
        MaVaiTro = @MaVaiTro
    WHERE NguoiDungID = @TaiKhoanID;

    IF @VaiTro = 'teacher'
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.GiangVien WHERE NguoiDungID = @TaiKhoanID)
            UPDATE dbo.GiangVien SET MaBoMon = @DonViID WHERE NguoiDungID = @TaiKhoanID;
        ELSE
        BEGIN
            DECLARE @GV varchar(32), @GVPrefix varchar(24) = (SELECT 'gv_' + VietTat FROM dbo.BoMon WHERE MaBoMon = @DonViID);
            IF @GVPrefix IS NULL THROW 51202, N'Bộ môn chưa có tên viết tắt.', 1;
            EXEC dbo.usp_MaDinhDanh_TiepTheo 'GV', @GVPrefix, @GV OUTPUT;
            INSERT INTO dbo.GiangVien (MaGV, NguoiDungID, MaBoMon)
            VALUES (@GV, @TaiKhoanID, @DonViID);
        END;
    END;

    IF @VaiTro = 'student'
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.HocVien WHERE NguoiDungID = @TaiKhoanID)
            UPDATE dbo.HocVien SET MaLopCN = @DonViID WHERE NguoiDungID = @TaiKhoanID;
        ELSE
        BEGIN
            DECLARE @HV varchar(32), @HVPrefix varchar(24) = (SELECT LOWER(KhoaTuyenSinh) + '_' FROM dbo.LopChuyenNganh WHERE MaLopCN = @DonViID);
            IF @HVPrefix NOT IN ('k57_','k58_','k59_','k60_','k61_','k62_')
                THROW 51202, N'Khóa học viên phải từ K57 đến K62.', 1;
            EXEC dbo.usp_MaDinhDanh_TiepTheo 'HV', @HVPrefix, @HV OUTPUT;
            INSERT INTO dbo.HocVien (MaHV, NguoiDungID, MaLopCN)
            VALUES (@HV, @TaiKhoanID, @DonViID);
        END;
    END;

    IF @VaiTro IN ('admin', 'training')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM dbo.GiangVien WHERE NguoiDungID = @TaiKhoanID)
        BEGIN
            DECLARE @DefaultBM varchar(6) = (SELECT TOP (1) MaBoMon FROM dbo.BoMon ORDER BY MaBoMon);
            IF @DefaultBM IS NOT NULL
                INSERT INTO dbo.GiangVien (MaGV, NguoiDungID, MaBoMon)
                VALUES ('gv_' + @TaiKhoanID, @TaiKhoanID, @DefaultBM);
        END;
    END;

    COMMIT TRAN;
END;
GO

/* 12. Admin user management: Delete account */
CREATE OR ALTER PROCEDURE dbo.usp_KhoQuanTri_XoaTaiKhoan
    @NguoiThucHienID varchar(32),
    @TaiKhoanID      varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiThucHienID, 'admin';

    IF @NguoiThucHienID = @TaiKhoanID
        THROW 51205, N'Không thể tự xóa tài khoản đang đăng nhập.', 1;

    IF NOT EXISTS (SELECT 1 FROM dbo.NguoiDung WHERE NguoiDungID = @TaiKhoanID)
        THROW 51204, N'Không tìm thấy tài khoản.', 1;

    IF EXISTS (
        SELECT 1 FROM dbo.TaiLieu tl
        JOIN dbo.GiangVien gv ON gv.MaGV = tl.MaGV
        WHERE gv.NguoiDungID = @TaiKhoanID
    )
    OR EXISTS (
        SELECT 1 FROM dbo.PhanCongGiangDay pc
        JOIN dbo.GiangVien gv ON gv.MaGV = pc.MaGV
        WHERE gv.NguoiDungID = @TaiKhoanID
    )
    OR EXISTS (
        SELECT 1 FROM dbo.ThanhVienLopHocPhan tv
        JOIN dbo.HocVien hv ON hv.MaHV = tv.MaHV
        WHERE hv.NguoiDungID = @TaiKhoanID
    )
        THROW 51206, N'Tài khoản đã có dữ liệu liên quan nên không thể xóa.', 1;

    BEGIN TRAN;
    DELETE FROM dbo.GiangVien WHERE NguoiDungID = @TaiKhoanID;
    DELETE FROM dbo.HocVien   WHERE NguoiDungID = @TaiKhoanID;
    DELETE FROM dbo.NguoiDung WHERE NguoiDungID = @TaiKhoanID;
    COMMIT TRAN;
END;
GO

/* 13. Admin dashboard summary */
CREATE OR ALTER PROCEDURE dbo.usp_KhoQuanTri_Dashboard
    @NguoiDungID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';

    SELECT
        (SELECT COUNT(*) FROM dbo.NguoiDung) AS TongTaiKhoan,
        (SELECT COUNT(*) FROM dbo.NguoiDung WHERE TrangThaiTaiKhoan = 'HOAT_DONG') AS TaiKhoanHoatDong,
        (SELECT COUNT(*) FROM dbo.LopHocPhan WHERE TrangThai = 'MO') AS LopDangMo,
        (SELECT COUNT(*) FROM dbo.LopHocPhan WHERE TrangThai = 'CHUAN_BI') AS LopChuanBi,
        (SELECT COUNT(*) FROM dbo.HocPhan) AS TongHocPhan,
        (SELECT COUNT(*) FROM dbo.BoMon) AS TongBoMon,
        (SELECT COUNT(*) FROM dbo.LopChuyenNganh) AS TongLopCN,
        (SELECT COUNT(*) FROM dbo.TaiLieu WHERE XoaMemLuc IS NULL) AS TongBoTaiLieu;
END;
GO


/* 14. Admin permanent (hard) delete: Material & File */
CREATE OR ALTER PROCEDURE dbo.usp_TaiLieu_XoaCung
    @NguoiDungID varchar(32),
    @TaiLieuID   varchar(32)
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
    WHERE tp.TaiLieuID = @TaiLieuID
      AND pb.KhoaLuuTru IS NOT NULL;

    BEGIN TRAN;
    DELETE FROM dbo.LichSuChiaSe WHERE TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TaiLieu_LopHocPhan WHERE TaiLieuID = @TaiLieuID;
    DELETE pb
    FROM dbo.PhienBanTep pb
    JOIN dbo.TepTaiLieu tp ON tp.TepTaiLieuID = pb.TepTaiLieuID
    WHERE tp.TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TepTaiLieu WHERE TaiLieuID = @TaiLieuID;
    DELETE FROM dbo.TaiLieu WHERE TaiLieuID = @TaiLieuID;
    COMMIT TRAN;

    SELECT KhoaLuuTru FROM @Keys;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_TepTaiLieu_XoaCung
    @NguoiDungID  varchar(32),
    @TaiLieuID    varchar(32),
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
    WHERE TepTaiLieuID = @TepTaiLieuID
      AND KhoaLuuTru IS NOT NULL;

    BEGIN TRAN;
    DELETE FROM dbo.PhienBanTep WHERE TepTaiLieuID = @TepTaiLieuID;
    DELETE FROM dbo.TepTaiLieu WHERE TaiLieuID = @TaiLieuID AND TepTaiLieuID = @TepTaiLieuID;
    COMMIT TRAN;

    SELECT KhoaLuuTru FROM @Keys;
END;
GO

/* 15. Student directory for cohort and course-class management */
CREATE OR ALTER PROCEDURE dbo.usp_KhoDaoTao_DanhSachHocVien
    @NguoiDungID varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';

    SELECT hv.MaHV, nd.HoTen, hv.MaLopCN, lcn.TenLop, lcn.KhoaTuyenSinh
    FROM dbo.HocVien hv
    JOIN dbo.NguoiDung nd ON nd.NguoiDungID = hv.NguoiDungID
    LEFT JOIN dbo.LopChuyenNganh lcn ON lcn.MaLopCN = hv.MaLopCN
    WHERE nd.TrangThaiTaiKhoan = 'HOAT_DONG'
    ORDER BY lcn.KhoaTuyenSinh, lcn.TenLop, hv.MaHV;
END;
GO

/* 16. Assign one student to a specialized cohort */
CREATE OR ALTER PROCEDURE dbo.usp_KhoDaoTao_ThemHocVienVaoLopChuyenNganh
    @NguoiDungID varchar(32),
    @MaLopCN varchar(32),
    @MaHV varchar(32)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';

    IF NOT EXISTS (SELECT 1 FROM dbo.LopChuyenNganh WHERE MaLopCN = @MaLopCN)
        THROW 51204, N'Không tìm thấy lớp chuyên ngành.', 1;
    IF NOT EXISTS (
        SELECT 1 FROM dbo.HocVien hv JOIN dbo.NguoiDung nd ON nd.NguoiDungID = hv.NguoiDungID
        WHERE hv.MaHV = @MaHV AND nd.TrangThaiTaiKhoan = 'HOAT_DONG'
    )
        THROW 51204, N'Không tìm thấy học viên đang hoạt động.', 1;

    UPDATE dbo.HocVien
    SET MaLopCN = @MaLopCN
    WHERE MaHV = @MaHV;
END;
GO

/* 17. Resolve one or more cohorts to student IDs for bulk course-class enrollment */
CREATE OR ALTER PROCEDURE dbo.usp_KhoDaoTao_HocVienTheoLopChuyenNganh
    @NguoiDungID varchar(32),
    @DanhSachLopCN nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID, 'admin';

    IF ISJSON(@DanhSachLopCN) <> 1
        THROW 51202, N'Danh sách lớp chuyên ngành không hợp lệ.', 1;

    IF EXISTS (
        SELECT 1 FROM OPENJSON(@DanhSachLopCN) j
        LEFT JOIN dbo.LopChuyenNganh lcn ON lcn.MaLopCN = j.value
        WHERE lcn.MaLopCN IS NULL
    )
        THROW 51204, N'Không tìm thấy một hoặc nhiều lớp chuyên ngành đã chọn.', 1;

    SELECT DISTINCT hv.MaHV
    FROM OPENJSON(@DanhSachLopCN) j
    JOIN dbo.LopChuyenNganh lcn ON lcn.MaLopCN = j.value
    JOIN dbo.HocVien hv ON hv.MaLopCN = lcn.MaLopCN
    JOIN dbo.NguoiDung nd ON nd.NguoiDungID = hv.NguoiDungID
    WHERE nd.TrangThaiTaiKhoan = 'HOAT_DONG'
    ORDER BY hv.MaHV;
END;
GO
