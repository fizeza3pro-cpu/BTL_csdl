/* Persistent per-account RAG chat history. */
IF OBJECT_ID(N'dbo.RAGChatConversations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RAGChatConversations
    (
        ConversationId bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_RAGChatConversations PRIMARY KEY,
        NguoiDungID varchar(6) NOT NULL,
        SubjectId varchar(6) NOT NULL,
        Title nvarchar(200) NOT NULL,
        CreatedAt datetime2 NOT NULL CONSTRAINT DF_RAGChatConversations_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt datetime2 NOT NULL CONSTRAINT DF_RAGChatConversations_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_RAGChatConversations_User FOREIGN KEY (NguoiDungID) REFERENCES dbo.NguoiDung(NguoiDungID),
        CONSTRAINT FK_RAGChatConversations_Subject FOREIGN KEY (SubjectId) REFERENCES dbo.HocPhan(MaHocPhan)
    );
END;
GO

IF OBJECT_ID(N'dbo.RAGChatMessages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RAGChatMessages
    (
        MessageId bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_RAGChatMessages PRIMARY KEY,
        ConversationId bigint NOT NULL,
        Role varchar(12) NOT NULL,
        Content nvarchar(max) NOT NULL,
        SourcesJson nvarchar(max) NULL,
        CreatedAt datetime2 NOT NULL CONSTRAINT DF_RAGChatMessages_CreatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_RAGChatMessages_Conversation FOREIGN KEY (ConversationId)
            REFERENCES dbo.RAGChatConversations(ConversationId) ON DELETE CASCADE,
        CONSTRAINT CK_RAGChatMessages_Role CHECK (Role IN ('user', 'assistant')),
        CONSTRAINT CK_RAGChatMessages_SourcesJson CHECK (SourcesJson IS NULL OR ISJSON(SourcesJson) = 1)
    );
END;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.RAGChatConversations') AND name=N'IX_RAGChatConversations_User_Updated')
    CREATE INDEX IX_RAGChatConversations_User_Updated ON dbo.RAGChatConversations(NguoiDungID, UpdatedAt DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.RAGChatMessages') AND name=N'IX_RAGChatMessages_Conversation_Created')
    CREATE INDEX IX_RAGChatMessages_Conversation_Created ON dbo.RAGChatMessages(ConversationId, CreatedAt, MessageId);
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_DanhSachHoiThoai
    @NguoiDungID varchar(6)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT TOP (100) c.ConversationId, c.SubjectId, hp.TenHocPhan,
           c.Title, c.CreatedAt, c.UpdatedAt
    FROM dbo.RAGChatConversations c
    JOIN dbo.HocPhan hp ON hp.MaHocPhan=c.SubjectId
    WHERE c.NguoiDungID=@NguoiDungID
    ORDER BY c.UpdatedAt DESC, c.ConversationId DESC;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_LichSuHoiThoai
    @NguoiDungID varchar(6),
    @ConversationId bigint
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS
    (
        SELECT 1 FROM dbo.RAGChatConversations
        WHERE ConversationId=@ConversationId AND NguoiDungID=@NguoiDungID
    )
        THROW 51204, N'Không tìm thấy cuộc trò chuyện.', 1;

    SELECT c.ConversationId, c.SubjectId, hp.TenHocPhan, c.Title, c.CreatedAt, c.UpdatedAt
    FROM dbo.RAGChatConversations c
    JOIN dbo.HocPhan hp ON hp.MaHocPhan=c.SubjectId
    WHERE c.ConversationId=@ConversationId AND c.NguoiDungID=@NguoiDungID;

    SELECT m.MessageId, m.Role, m.Content, m.SourcesJson, m.CreatedAt
    FROM dbo.RAGChatMessages m
    JOIN dbo.RAGChatConversations c ON c.ConversationId=m.ConversationId
    WHERE c.ConversationId=@ConversationId AND c.NguoiDungID=@NguoiDungID
    ORDER BY m.MessageId;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_RAG_LuuHoiThoai
    @NguoiDungID varchar(6),
    @SubjectId varchar(6),
    @ConversationId bigint = NULL,
    @Question nvarchar(2000),
    @Answer nvarchar(max),
    @SourcesJson nvarchar(max)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF ISJSON(@SourcesJson) <> 1
        THROW 51202, N'Danh sách nguồn hội thoại không hợp lệ.', 1;

    BEGIN TRANSACTION;
    IF @ConversationId IS NULL
    BEGIN
        INSERT dbo.RAGChatConversations(NguoiDungID, SubjectId, Title)
        VALUES(@NguoiDungID, @SubjectId, LEFT(LTRIM(RTRIM(@Question)), 200));
        SET @ConversationId = SCOPE_IDENTITY();
    END
    ELSE
    BEGIN
        UPDATE dbo.RAGChatConversations WITH (UPDLOCK, ROWLOCK)
        SET UpdatedAt=SYSUTCDATETIME()
        WHERE ConversationId=@ConversationId
          AND NguoiDungID=@NguoiDungID
          AND SubjectId=@SubjectId;
        IF @@ROWCOUNT=0
            THROW 51204, N'Không tìm thấy cuộc trò chuyện thuộc học phần này.', 1;
    END;

    INSERT dbo.RAGChatMessages(ConversationId, Role, Content)
    VALUES(@ConversationId, 'user', @Question);
    INSERT dbo.RAGChatMessages(ConversationId, Role, Content, SourcesJson)
    VALUES(@ConversationId, 'assistant', @Answer, @SourcesJson);

    COMMIT TRANSACTION;
    SELECT @ConversationId AS ConversationId;
END;
GO
