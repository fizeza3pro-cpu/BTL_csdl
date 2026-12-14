/* Automatic cleanup audit + procedure. Apply once to QLTaiLieuHocPhan. */
IF OBJECT_ID(N'dbo.DonDepLichSu', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.DonDepLichSu
  (
    DonDepID bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_DonDepLichSu PRIMARY KEY,
    TaiLieuID varchar(6) NOT NULL,
    TieuDe nvarchar(200) NOT NULL,
    MaHocPhan varchar(6) NULL,
    TenHocPhan nvarchar(150) NULL,
    XoaMemLuc datetime2(0) NULL,
    XoaCungLuc datetime2(0) NOT NULL,
    LyDo nvarchar(40) NOT NULL,
    SoTep int NOT NULL,
    SoByte bigint NOT NULL
  );
  CREATE INDEX IX_DonDepLichSu_XoaCungLuc ON dbo.DonDepLichSu(XoaCungLuc DESC, DonDepID DESC);
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_DonDep_TuDong
AS
BEGIN
  SET NOCOUNT ON;
  SET XACT_ABORT ON;
  DECLARE @Now datetime2(7)=SYSUTCDATETIME();
  DECLARE @Now0 datetime2(0)=CAST(@Now AS datetime2(0));
  DECLARE @SoNgayKhoiPhuc int=(SELECT SoNgayKhoiPhuc FROM dbo.ufn_ChinhSachHocLieu());
  DECLARE @TaiLieuCanXoa TABLE(TaiLieuID varchar(6) PRIMARY KEY);
  DECLARE @TepCanXoa TABLE(TepTaiLieuID varchar(6) PRIMARY KEY);
  DECLARE @Keys TABLE(KhoaLuuTru varchar(450));

  BEGIN TRY
    BEGIN TRANSACTION;

    UPDATE tl SET XoaMemLuc=@Now0
    FROM dbo.TaiLieu tl
    WHERE tl.XoaMemLuc IS NULL AND tl.LuuDenLuc<=@Now0
      AND NOT EXISTS(SELECT 1 FROM dbo.ufn_LuotChiaSeHieuLuc(@Now) cs WHERE cs.TaiLieuID=tl.TaiLieuID);

    INSERT @TaiLieuCanXoa(TaiLieuID)
    SELECT TaiLieuID FROM dbo.TaiLieu WITH (UPDLOCK,HOLDLOCK)
    WHERE XoaMemLuc IS NOT NULL AND DATEADD(day,@SoNgayKhoiPhuc,XoaMemLuc)<=@Now;

    INSERT @TepCanXoa(TepTaiLieuID)
    SELECT tp.TepTaiLieuID FROM dbo.TepTaiLieu tp WITH (UPDLOCK,HOLDLOCK)
    WHERE tp.XoaMemLuc IS NOT NULL AND DATEADD(day,@SoNgayKhoiPhuc,tp.XoaMemLuc)<=@Now
      AND NOT EXISTS(SELECT 1 FROM @TaiLieuCanXoa d WHERE d.TaiLieuID=tp.TaiLieuID);

    /* Persist useful document details before deleting their source rows. */
    INSERT dbo.DonDepLichSu(TaiLieuID,TieuDe,MaHocPhan,TenHocPhan,XoaMemLuc,XoaCungLuc,LyDo,SoTep,SoByte)
    SELECT tl.TaiLieuID,tl.TieuDe,cd.MaHocPhan,hp.TenHocPhan,tl.XoaMemLuc,@Now0,
      CASE WHEN tl.LuuDenLuc<=@Now0 THEN N'QUA_HAN_LUU_TRU' ELSE N'QUA_HAN_THUNG_RAC' END,
      COUNT(DISTINCT tp.TepTaiLieuID),COALESCE(SUM(pb.KichThuocByte),0)
    FROM @TaiLieuCanXoa x
    JOIN dbo.TaiLieu tl ON tl.TaiLieuID=x.TaiLieuID
    LEFT JOIN dbo.ChuDe cd ON cd.MaChuDe=tl.MaChuDe
    LEFT JOIN dbo.HocPhan hp ON hp.MaHocPhan=cd.MaHocPhan
    LEFT JOIN dbo.TepTaiLieu tp ON tp.TaiLieuID=tl.TaiLieuID
    LEFT JOIN dbo.PhienBanTep pb ON pb.TepTaiLieuID=tp.TepTaiLieuID
    GROUP BY tl.TaiLieuID,tl.TieuDe,cd.MaHocPhan,hp.TenHocPhan,tl.XoaMemLuc,tl.LuuDenLuc;

    INSERT @Keys(KhoaLuuTru)
    SELECT DISTINCT pb.KhoaLuuTru
    FROM dbo.PhienBanTep pb
    JOIN dbo.TepTaiLieu tp ON tp.TepTaiLieuID=pb.TepTaiLieuID
    WHERE pb.KhoaLuuTru IS NOT NULL AND
      (EXISTS(SELECT 1 FROM @TaiLieuCanXoa d WHERE d.TaiLieuID=tp.TaiLieuID)
       OR EXISTS(SELECT 1 FROM @TepCanXoa f WHERE f.TepTaiLieuID=tp.TepTaiLieuID));

    IF EXISTS(SELECT 1 FROM @TaiLieuCanXoa)
    BEGIN
      DELETE dc FROM dbo.DocumentChunks dc JOIN @TaiLieuCanXoa x ON x.TaiLieuID=dc.DocumentId;
      DELETE h FROM dbo.LichSuChiaSe h JOIN @TaiLieuCanXoa x ON x.TaiLieuID=h.TaiLieuID;
      DELETE s FROM dbo.TaiLieu_LopHocPhan s JOIN @TaiLieuCanXoa x ON x.TaiLieuID=s.TaiLieuID;
      DELETE pb FROM dbo.PhienBanTep pb JOIN dbo.TepTaiLieu tp ON tp.TepTaiLieuID=pb.TepTaiLieuID JOIN @TaiLieuCanXoa x ON x.TaiLieuID=tp.TaiLieuID;
      DELETE tp FROM dbo.TepTaiLieu tp JOIN @TaiLieuCanXoa x ON x.TaiLieuID=tp.TaiLieuID;
      DELETE tl FROM dbo.TaiLieu tl JOIN @TaiLieuCanXoa x ON x.TaiLieuID=tl.TaiLieuID;
    END;
    IF EXISTS(SELECT 1 FROM @TepCanXoa)
    BEGIN
      DELETE dc FROM dbo.DocumentChunks dc JOIN @TepCanXoa x ON x.TepTaiLieuID=dc.SourceFileId;
      DELETE pb FROM dbo.PhienBanTep pb JOIN @TepCanXoa x ON x.TepTaiLieuID=pb.TepTaiLieuID;
      DELETE tp FROM dbo.TepTaiLieu tp JOIN @TepCanXoa x ON x.TepTaiLieuID=tp.TepTaiLieuID;
    END;
    COMMIT TRANSACTION;

    /* Result set 1 is consumed by backend to remove physical files. */
    SELECT DISTINCT KhoaLuuTru FROM @Keys;
  END TRY
  BEGIN CATCH
    IF XACT_STATE()<>0 ROLLBACK TRANSACTION;
    THROW;
  END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_DonDep_LichSuDashboard
  @NguoiDungID varchar(32), @SoLuong int=20
AS
BEGIN
  SET NOCOUNT ON;
  EXEC dbo.usp_KhoQuanLy_XacThuc @NguoiDungID,'admin';
  SELECT TOP (CASE WHEN @SoLuong BETWEEN 1 AND 100 THEN @SoLuong ELSE 20 END)
    TaiLieuID,TieuDe,MaHocPhan,TenHocPhan,XoaMemLuc,XoaCungLuc,LyDo,SoTep,SoByte
  FROM dbo.DonDepLichSu ORDER BY XoaCungLuc DESC,DonDepID DESC;
END;
GO

