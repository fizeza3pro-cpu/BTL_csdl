import { Folder, LayoutDashboard, MessageCircle, Search, UserRound } from 'lucide-react'
import type { Profile } from '../shared/api'

export type StudentNavigationPage = 'dashboard' | 'classes' | 'search' | 'chat' | 'profile'

export function StudentNavigation({ page, profile, initials, onNavigate }: { page: StudentNavigationPage; profile: Profile; initials: string; onNavigate: (page: StudentNavigationPage) => void }) {
  return <>
    <div className="library-sidebar-brand"><button className="sidebar-brand-button" onClick={() => onNavigate('dashboard')} aria-label="Về trang chủ"><Folder size={18} /> <span>Kho Tài liệu</span></button></div>
    <nav aria-label="Điều hướng học viên">
      <button type="button" aria-pressed={page === 'dashboard'} onClick={() => onNavigate('dashboard')}><LayoutDashboard size={17} /> Dashboard</button>
      <button type="button" aria-pressed={page === 'classes'} onClick={() => onNavigate('classes')}><Folder size={17} /> Lớp của tôi</button>
      <button type="button" aria-pressed={page === 'search'} onClick={() => onNavigate('search')}><Search size={17} /> Tìm tài liệu</button>
      <button type="button" aria-pressed={page === 'chat'} onClick={() => onNavigate('chat')}><MessageCircle size={17} /> Hỏi đáp tài liệu</button>
    </nav>
    <div className="sidebar-footer student-sidebar-footer"><button className="student-account-button" title={profile.HoTen} aria-label="Hồ sơ của tôi" aria-pressed={page === 'profile'} onClick={() => onNavigate('profile')}><span className="avatar">{initials || <UserRound size={18} />}</span><span>{profile.HoTen}</span></button></div>
  </>
}
