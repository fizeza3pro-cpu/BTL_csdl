CREATE OR ALTER PROCEDURE dbo.usp_KhoHocVien_ChiTiet
    @NguoiDungID varchar(32),
    @LopHPID varchar(32),
    @TaiLieuID varchar(32),
    @Kho nvarchar(max) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @MaHV varchar(32);
    EXEC dbo.usp_HocLieu_XacThucHocVien @NguoiDungID, @MaHV OUTPUT;

    SELECT * INTO #Tep
    FROM dbo.ufn_KhoHocVien_TepCoSan(@MaHV, @LopHPID, SYSUTCDATETIME(), @Kho)
    WHERE TaiLieuID = @TaiLieuID;

    IF NOT EXISTS (SELECT 1 FROM #Tep)
        THROW 51019, N'Bộ tài liệu đã hết hiệu lực hoặc chưa được chia sẻ cho lớp của bạn.', 1;

    SELECT TOP (1)
        h.TaiLieuID,
        h.TenBoTaiLieu,
        h.LoaiTaiLieu,
        h.HetHanLuc,
        lp.MaLopHP,
        hp.TenHocPhan,
        tl.MoTa,
        cd.MaChuDe,
        cd.TenChuDe,
        creator.HoTen AS HoTenNguoiTao
    FROM #Tep h
    JOIN dbo.LopHocPhan lp ON lp.LopHPID = h.LopHPID
    JOIN dbo.HocPhan hp ON hp.MaHocPhan = h.MaHocPhan
    JOIN dbo.TaiLieu tl ON tl.TaiLieuID = h.TaiLieuID
    JOIN dbo.ChuDe cd ON cd.MaChuDe = tl.MaChuDe
    LEFT JOIN dbo.GiangVien gvTao ON gvTao.MaGV = tl.MaGV
    LEFT JOIN dbo.NguoiDung creator ON creator.NguoiDungID = gvTao.NguoiDungID;

    SELECT
        h.TepTaiLieuID,
        h.TenMucTep,
        h.SoPhienBan,
        h.TenTepGoc,
        h.MimeType,
        h.ChoPhepTaiXuong,
        h.KichThuocByte
    FROM #Tep h
    ORDER BY h.ThuTuHienThi, h.TepTaiLieuID;
END;
GO
