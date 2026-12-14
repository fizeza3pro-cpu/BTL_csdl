import { ErrorNotice } from '../../shared/ui/index'
import type { TeacherProfile } from '../../shared/api'

export function TeacherProfilePage({ teacher, initials, error }: { teacher: TeacherProfile | null; initials: string; error?: string }) {
  return <main className="library-content library-aux">
    <h1>Hồ sơ giảng viên</h1>
    <ErrorNotice message={error ?? ''} />
    {teacher && <section className="collection teacher-profile"><div className="teacher-profile-head"><span className="avatar">{initials}</span><h2>{teacher.HoTen}</h2></div></section>}
  </main>
}
