from typing import Annotated, Literal
from datetime import date

from pydantic import AwareDatetime, BaseModel, Field, StringConstraints
from .config import (
    MAX_COHORTS_PER_CLASS_IMPORT, MAX_DESCRIPTION_CHARS, MAX_FILES_PER_BULK_DOWNLOAD,
    MAX_MATERIAL_TITLE_CHARS, MAX_STUDENT_CSV_CHARS, MAX_STUDENTS_PER_IMPORT,
    RAG_MAX_QUESTION_CHARS,
    MAX_TOPIC_TITLE_CHARS,
)


Code = Annotated[str, StringConstraints(min_length=1, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_MATERIAL_TITLE_CHARS)]


class Login(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
    password: str = Field(min_length=1, max_length=256)


class MaterialInput(BaseModel):
    topic: Code
    title: Title
    kind: Literal[0, 1, 2, 3]
    description: str | None = Field(default=None, max_length=MAX_DESCRIPTION_CHARS)


class FileEdit(BaseModel):
    title: Title
    position: int = Field(ge=1, le=2147483647)


class ShareInput(BaseModel):
    class_id: Code
    expires_at: AwareDatetime
    allow_download: bool


class ShareExpiry(BaseModel):
    expires_at: AwareDatetime


class SharePermission(BaseModel):
    allow_download: bool


class NewMaterial(MaterialInput):
    shares: list[ShareInput] = Field(default_factory=list)


class NewTopic(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_TOPIC_TITLE_CHARS)]


Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Password = Annotated[str, StringConstraints(min_length=8, max_length=256)]


class Term(BaseModel):
    year: int = Field(ge=2000, le=2100)
    number: int = Field(ge=1, le=3)
    start: date
    end: date


class ClassCreate(BaseModel):
    term: Code
    course: Code
    code: Annotated[str, StringConstraints(pattern=r"^lp(?:57|58|59|60|61|62)_[0-9]{3}$")]


class ClassStatus(BaseModel):
    status: Literal["MO", "KET_THUC", "HUY"]


class Assignment(BaseModel):
    teacher: Code
    position: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)] = "Phụ trách"
    active: bool = True


class Roster(BaseModel):
    members: list[Code] | None = Field(default=None, min_length=1, max_length=MAX_STUDENTS_PER_IMPORT)
    text: str | None = Field(default=None, max_length=MAX_STUDENT_CSV_CHARS)
    preview: bool = True


class CohortRoster(BaseModel):
    cohorts: list[Code] = Field(min_length=1, max_length=MAX_COHORTS_PER_CLASS_IMPORT)
    preview: bool = True


class CohortStudent(BaseModel):
    student: Code


class StudentBulkDownload(BaseModel):
    files: list[Code] = Field(min_length=1, max_length=MAX_FILES_PER_BULK_DOWNLOAD)


class ChatRequest(BaseModel):
    subject_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=6, pattern=r"^[a-zA-Z0-9_]+$")]
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=RAG_MAX_QUESTION_CHARS)]
    conversation_id: int | None = Field(default=None, gt=0)


class ChatSource(BaseModel):
    document_id: str
    file_name: str
    page: int
    subject_id: str
    file_id: str


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChatSource]
    conversation_id: int | None = None


class CourseCreate(BaseModel):
    title: Label
    department: Code
    credits: int = Field(ge=1, le=255)


class ProgramCreate(BaseModel):
    title: Label
    major: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    credits: int = Field(ge=1, le=32767)


class ProgramCourse(BaseModel):
    course: Code
    term: int = Field(ge=1, le=255)
    required: bool = True


class CohortCreate(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    program: Code
    cohort: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^K(?:57|58|59|60|61|62)$")]


class AccountCreate(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[a-zA-Z0-9_.-]{3,50}$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    password: Password
    role: Literal["student", "teacher", "training", "admin"]
    unit: Code | None = None


class AccountUpdate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    role: Literal["student", "teacher", "training", "admin"]
    unit: Code | None = None


class PasswordChange(BaseModel):
    password: Password


class AccountLock(BaseModel):
    locked: bool
