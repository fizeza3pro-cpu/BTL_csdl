from typing import Annotated, Literal

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from ..dependencies import Student
from ..schemas import Code, StudentBulkDownload
from ..services import students as service


router = APIRouter(prefix="/api/student", tags=["students"])


def archive_chunks(archive):
    try:
        while chunk := archive.read(1024 * 1024):
            yield chunk
    finally:
        archive.close()


@router.get("/profile")
def profile(student: Student):
    return service.student_profile(student)


@router.get("/dashboard")
def dashboard(student: Student):
    return service.student_dashboard(student)


@router.get("/classes")
def classes(student: Student):
    return service.student_classes(student)


@router.get("/classes/{room}/materials")
def materials(room: Code, student: Student):
    return service.student_materials(student, room)


@router.get("/classes/{room}/materials/{material}")
def material(room: Code, material: Code, student: Student):
    return service.student_material(student, room, material)


@router.post("/classes/{room}/materials/{material}/download")
def download_material_files(room: Code, material: Code, data: StudentBulkDownload, student: Student):
    archive = service.student_material_archive(student, room, material, data.files)
    return StreamingResponse(
        archive_chunks(archive),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="tai-lieu.zip"'},
    )


@router.get("/search")
def search(student: Student, q: Annotated[str | None, Query(max_length=100)] = None,
           room: Code | None = None, course: Code | None = None, topic: Code | None = None,
           kind: Annotated[int | None, Query(ge=0, le=3)] = None,
           page: Annotated[int, Query(ge=1, le=100000)] = 1):
    return service.student_search(student, q, room, course, topic, kind, page)


@router.get("/topics")
def topics(student: Student, course: Code, room: Code | None = None):
    return service.student_topics(student, course, room)


@router.get("/classes/{room}/files/{file}/{action}")
def file(room: Code, file: Code, action: Literal["view", "download"], student: Student):
    return service.student_file(student, room, file, action == "view")
