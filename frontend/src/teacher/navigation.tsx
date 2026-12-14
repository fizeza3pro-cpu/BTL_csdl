import { BarChart3, FileText, Folder, LayoutDashboard, MessageCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { LibraryPage, LibraryScope } from '../shared/library/library-view'

export function TeacherNavigation({ page, scope, onNavigate, onScopeChange, onStatistics, children }: {
  page: LibraryPage | 'chat' | 'profile' | 'statistics'
  scope: LibraryScope
  onNavigate: (page: LibraryPage | 'chat' | 'profile' | 'statistics') => void
  onScopeChange: (scope: LibraryScope) => void
  onStatistics: () => void
  children?: ReactNode
}) {
  return <nav aria-label="Điều hướng giảng viên">
    <button type="button" aria-pressed={page === 'dashboard'} onClick={() => onNavigate('dashboard')}><LayoutDashboard size={18} /> Dashboard</button>
    <button type="button" aria-pressed={page === 'library' && scope === 'department'} onClick={() => onScopeChange('department')}><Folder size={18} /> Kho bộ môn</button>
    <button type="button" aria-pressed={page === 'library' && scope === 'mine'} onClick={() => onScopeChange('mine')}><FileText size={18} /> Tài liệu tôi tạo</button>
    <button type="button" aria-pressed={page === 'chat'} onClick={() => onNavigate('chat')}><MessageCircle size={18} /> Hỏi đáp tài liệu</button>
    <button type="button" aria-pressed={page === 'statistics'} onClick={onStatistics}><BarChart3 size={18} /> Thống kê</button>
    {children}
  </nav>
}
