import { ChevronDown, ChevronRight, FileText, Folder, Plus, Search, Trash2 } from 'lucide-react'
import type { Course, MaterialSummary, Topic } from '../api'
import { kinds } from '../api'
import { ErrorNotice } from '../ui/index'
import type { LibraryScope } from './library-view'

export function LibraryList({
  visible, course, courseInfo, topic, topicInfo, topics, courses, scope, departmentLabel,
  hideSidebar, query, kind, deferred, library, actionError, notice, isAdmin, lastOpened,
  onCreate, onChooseScope, onChooseCourse, onTopic, onQuery, onKind, onOpen, onDelete,
}: {
  visible: boolean; course: string; courseInfo?: Course; topic: string; topicInfo?: Topic
  topics: { data?: Topic[]; loading: boolean }; courses: { data?: Course[] }
  scope: LibraryScope; departmentLabel: string; hideSidebar: boolean; query: string; kind: string; deferred: string
  library: { data?: MaterialSummary[]; loading: boolean; error: string }; actionError: string; notice: string
  isAdmin: boolean; lastOpened: string | null; onCreate: () => void; onChooseScope: (scope: LibraryScope) => void
  onChooseCourse: (course: string) => void; onTopic: (topic: string) => void; onQuery: (query: string) => void
  onKind: (kind: string) => void; onOpen: (id: string) => void; onDelete: (item: MaterialSummary) => void
}) {
  if (!visible) return null
  return <main className="library-content">
    <div className="library-page-head"><h1>{courseInfo?.TenHocPhan ?? (scope === 'mine' ? 'Tài liệu tôi tạo' : departmentLabel)}</h1><button className="primary" type="button" onClick={onCreate}><Plus size={17} /> Tạo tài liệu mới</button></div>
    <ErrorNotice message={actionError || library.error} /><p className="notice" role="status">{notice}</p>
    {!!course && <section className="library-topics" aria-label="Chủ đề"><div className="topic-grid">
      <button type="button" aria-pressed={!topic} onClick={() => onTopic('')}>Tất cả chủ đề</button>
      {topics.data?.map(item => <button type="button" key={item.MaChuDe} aria-pressed={topic === item.MaChuDe} onClick={() => onTopic(item.MaChuDe)}>{item.TenChuDe}</button>)}
    </div>{topics.loading && !topics.data && <p className="muted" role="status">Đang tải chủ đề…</p>}{topics.data?.length === 0 && <p className="muted">Môn học chưa có chủ đề.</p>}</section>}
    <section className="library-documents" aria-label="Danh sách bộ tài liệu" aria-busy={library.loading}>
      <div className="library-section-head"><h2>{topicInfo?.TenChuDe ?? 'Bộ tài liệu'}</h2><div className="library-search">
        {hideSidebar && <><label className="library-select"><select aria-label="Phạm vi tài liệu" value={scope} onChange={e => onChooseScope(e.target.value as LibraryScope)}><option value="department">{departmentLabel}</option><option value="mine">Tài liệu của tôi</option></select><ChevronDown size={15} /></label>
          <label className="library-select"><select aria-label="Môn học" value={course} onChange={e => onChooseCourse(e.target.value)}><option value="">Tất cả môn học</option>{courses.data?.map(item => <option key={item.MaHocPhan} value={item.MaHocPhan}>{item.TenHocPhan}</option>)}</select><ChevronDown size={15} /></label></>}
        <label className="search"><Search size={16} /><input type="search" value={query} maxLength={100} onChange={e => onQuery(e.target.value)} aria-label="Tìm tài liệu hoặc tệp" placeholder="Tìm tài liệu hoặc tệp" /></label>
        <label className="library-select"><select aria-label="Loại tài liệu" value={kind} onChange={e => onKind(e.target.value)}><option value="">Tất cả loại tài liệu</option>{kinds.map((item, index) => <option key={item} value={index}>{item}</option>)}</select><ChevronDown size={15} /></label>
      </div></div>
      {library.loading && !library.data && <p className="empty" role="status">Đang tải kho tài liệu…</p>}
      {library.data?.length === 0 && <div className="empty"><Folder size={29} /><p>{deferred || kind ? 'Không tìm thấy tài liệu khớp với bộ lọc.' : 'Chưa có tài liệu ở đây.'}</p></div>}
      {library.data?.map(item => <div className="library-row-item" key={item.TaiLieuID}><button type="button" className="library-row" data-recent={item.TaiLieuID === lastOpened} onClick={() => onOpen(item.TaiLieuID)}><FileText size={19} /><span><strong>{item.TieuDe}</strong><small>{item.LoaiTaiLieu === 0 ? 'Slide' : kinds[item.LoaiTaiLieu]} · {item.SoTep} tệp</small></span><ChevronRight size={17} /></button>{(isAdmin || scope === 'mine') && <button type="button" className="icon-button material-trash library-row-delete" aria-label={'Xóa ' + item.TieuDe} onClick={() => onDelete(item)}><Trash2 size={16} /></button>}</div>)}
    </section>
  </main>
}
