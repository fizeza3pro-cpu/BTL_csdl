from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, File, Form, Query, UploadFile

from ..config import MAX_MATERIAL_METADATA_CHARS
from ..dependencies import User
from ..schemas import Code, MaterialInput, NewTopic
from ..services import materials as service
from ..services.rag_ingestion import dismiss_index_status, index_statuses


router = APIRouter(prefix="/api", tags=["library"])


@router.get("/rag/indexing")
def rag_indexing(user: User):
    return index_statuses(user)


@router.delete("/rag/indexing/{material}", status_code=204)
def dismiss_rag_indexing(material: Code, user: User):
    dismiss_index_status(user, material)


@router.get("/courses")
def courses(user: User):
    return service.courses(user)


@router.get("/courses/for-creation")
def creation_courses(user: User):
    return service.creation_courses(user)


@router.get("/courses/{course}/topics")
def topics(course: Code, user: User):
    return service.topics(user, course)


@router.post("/courses/{course}/topics", status_code=201)
def create_topic(course: Code, data: NewTopic, user: User):
    return service.create_topic(user, course, data.title)


@router.get("/courses/{course}/eligible-classes")
def classes_for_creation(course: Code, user: User):
    return service.classes_for_creation(user, course)


@router.get("/dashboard")
def dashboard(user: User):
    return service.dashboard(user)


@router.get("/materials")
def materials(user: User, course: Code | None = None, topic: Code | None = None,
              q: Annotated[str | None, Query(max_length=100)] = None,
              kind: Annotated[int | None, Query(ge=0, le=3)] = None,
              scope: Literal["department", "mine"] = "mine"):
    return service.material_list(user, course, topic, q, kind, scope)


@router.post("/materials", status_code=201)
def create_material(data: MaterialInput, user: User):
    return service.create_material(user, data)


@router.get("/materials/{material}")
def detail(material: Code, user: User):
    return service.material_detail(user, material)


@router.put("/materials/{material}", status_code=204)
def edit_material(material: Code, data: MaterialInput, user: User):
    service.edit_material(user, material, data)


@router.post("/materials/with-files", status_code=201)
def create_with_files(user: User, background_tasks: BackgroundTasks,
                      metadata: Annotated[str, Form(max_length=MAX_MATERIAL_METADATA_CHARS)],
                      files: Annotated[list[UploadFile] | None, File()] = None):
    return service.create_with_files(user, metadata, files, background_tasks)
