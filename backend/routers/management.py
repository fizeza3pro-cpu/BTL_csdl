from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException

from ..dependencies import Session
from ..schemas import (
    AccountCreate, AccountLock, AccountUpdate, Assignment, ClassCreate, ClassStatus, CohortCreate,
    CohortRoster, CohortStudent, CourseCreate, PasswordChange, ProgramCourse,
    ProgramCreate, Roster, Term, Code,
)
from ..services.auth import passwords
from ..services import management as service


router = APIRouter(prefix="/api", tags=["management"])


def by_roles(*roles: str):
    allowed = set(roles)

    def authorize(claims: Session):
        if claims.get("role") not in allowed:
            raise HTTPException(403, "Bạn không có quyền sử dụng chức năng này.")
        return claims["sub"]

    return authorize


Admin = Annotated[str, Depends(by_roles("admin", "training"))]
Training = Admin


@router.get("/training/reference")
def reference(user: Training):
    return service.training_reference(user)


@router.post("/training/terms", status_code=201)
def add_term(data: Term, user: Training):
    return service.add_term(user, data)


@router.get("/training/terms/{term}/classes")
def classes(term: Code, user: Training):
    return service.classes(user, term)


@router.post("/training/classes", status_code=201)
def add_class(data: ClassCreate, user: Training):
    return service.add_class(user, data)


@router.patch("/training/classes/{room}/status", status_code=204)
def set_class_status(room: Code, data: ClassStatus, user: Training):
    service.set_class_status(user, room, data.status)


@router.get("/training/classes/{room}/roster")
def roster(room: Code, user: Training):
    return service.class_roster(user, room)


@router.put("/training/classes/{room}/teachers", status_code=204)
def assign(room: Code, data: Assignment, user: Training):
    service.assign_teacher(user, room, data)


@router.post("/training/classes/{room}/students")
def add_students(room: Code, data: Roster, user: Training):
    return service.add_students(user, room, data)


@router.post("/training/classes/{room}/students/cohorts")
def add_cohort_students(room: Code, data: CohortRoster, user: Training):
    return service.add_cohort_students(user, room, data)


@router.delete("/training/classes/{room}/students/{student}", status_code=204)
def remove_student(room: Code, student: Code, user: Training):
    service.remove_student(user, room, student)


@router.post("/training/courses", status_code=204)
def add_course(data: CourseCreate, user: Training):
    service.add_course(user, data)


@router.post("/training/programs", status_code=204)
def add_program(data: ProgramCreate, user: Training):
    service.add_program(user, data)


@router.put("/training/programs/{program}/courses", status_code=204)
def set_program_course(program: Code, data: ProgramCourse, user: Training):
    service.set_program_course(user, program, data)


@router.post("/training/cohorts", status_code=204)
def add_cohort(data: CohortCreate, user: Training):
    service.add_cohort(user, data)


@router.post("/training/cohorts/{cohort}/students", status_code=204)
def add_cohort_student(cohort: Code, data: CohortStudent, user: Training):
    service.add_cohort_student(user, cohort, data.student)


@router.get("/admin/dashboard")
def admin_dashboard(user: Admin):
    return service.admin_dashboard(user)


@router.get("/admin/cleanup-history")
def cleanup_history(user: Admin):
    return service.cleanup_history(user)


@router.get("/admin/accounts")
def accounts(user: Admin):
    return service.accounts(user)


@router.post("/admin/accounts", status_code=201)
def add_account(data: AccountCreate, user: Admin):
    return service.add_account(user, data, passwords.hash)


@router.put("/admin/accounts/{account}", status_code=204)
def update_account(account: Code, data: AccountUpdate, user: Admin):
    service.update_account(user, account, data)


@router.delete("/admin/accounts/{account}", status_code=204)
def delete_account(account: Code, user: Admin):
    service.delete_account(user, account)


@router.put("/admin/accounts/{account}/password", status_code=204)
def reset_password(account: Code, data: PasswordChange, user: Admin):
    service.reset_password(user, account, data, passwords.hash)


@router.put("/admin/accounts/{account}/lock", status_code=204)
def lock_account(account: Code, data: AccountLock, user: Admin):
    service.lock_account(user, account, data.locked)
