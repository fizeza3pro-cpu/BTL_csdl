import {
  Archive,
  BookOpen,
  Building2,
  CalendarDays,
  Folder,
  GraduationCap,
  LayoutDashboard,
  MessageCircle,
  ShieldCheck,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'

export type AdminNavigationPage = 'dashboard' | 'library' | 'trash' | 'chat' | 'classes' | 'terms' | 'users' | 'cohorts' | 'departments' | 'catalog'

export function AdminNavigation({ page, onNavigate }: { page: AdminNavigationPage; onNavigate: (page: AdminNavigationPage) => void }): ReactNode {
  return <>
    <nav aria-label="Tổng quan"><p>Tổng quan</p>
      <button type="button" aria-pressed={page === 'dashboard'} onClick={() => onNavigate('dashboard')}><LayoutDashboard size={17} /> Dashboard</button>
    </nav>
    <nav aria-label="Kho tài liệu"><p>Kho tài liệu</p>
      <button type="button" aria-pressed={page === 'library'} onClick={() => onNavigate('library')}><Folder size={17} /> Quản lý tài liệu</button>
      <button type="button" aria-pressed={page === 'trash'} onClick={() => onNavigate('trash')}><Archive size={17} /> Thùng rác</button>
      <button type="button" aria-pressed={page === 'chat'} onClick={() => onNavigate('chat')}><MessageCircle size={17} /> Hỏi đáp tài liệu</button>
    </nav>
    <nav aria-label="Đào tạo"><p>Đào tạo</p>
      <button type="button" aria-pressed={page === 'classes'} onClick={() => onNavigate('classes')}><Users size={17} /> Lớp học phần</button>
      <button type="button" aria-pressed={page === 'terms'} onClick={() => onNavigate('terms')}><CalendarDays size={17} /> Học kỳ</button>
    </nav>
    <nav aria-label="Quản trị và danh mục"><p>Quản trị &amp; Danh mục</p>
      <button type="button" aria-pressed={page === 'users'} onClick={() => onNavigate('users')}><ShieldCheck size={17} /> Người dùng</button>
      <button type="button" aria-pressed={page === 'cohorts'} onClick={() => onNavigate('cohorts')}><GraduationCap size={17} /> Lớp chuyên ngành</button>
      <button type="button" aria-pressed={page === 'departments'} onClick={() => onNavigate('departments')}><Building2 size={17} /> Bộ môn</button>
      <button type="button" aria-pressed={page === 'catalog'} onClick={() => onNavigate('catalog')}><BookOpen size={17} /> Học phần &amp; CTĐT</button>
    </nav>
  </>
}
