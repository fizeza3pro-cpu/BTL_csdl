import { Archive } from 'lucide-react'
import type { TrashItem } from '../api'
import { date } from '../api'
import { ErrorNotice } from '../ui/index'

export function TrashPage({
  visible,
  showBack,
  actionError,
  notice,
  trash,
  restoring,
  deleteBusy,
  isAdmin,
  onBack,
  onRestore,
  onPurge,
}: {
  visible: boolean
  showBack: boolean
  actionError: string
  notice: string
  trash: { data?: TrashItem[]; loading: boolean; error: string }
  restoring: boolean
  deleteBusy: boolean
  isAdmin: boolean
  onBack: () => void
  onRestore: (item: TrashItem) => void
  onPurge: (item: TrashItem) => void
}) {
  if (!visible) return null
  return <main className="library-content library-aux">
    {showBack && <button className="breadcrumb-link" onClick={onBack}>Kho tài liệu</button>}
    <h1>Thùng rác</h1>
    <ErrorNotice message={actionError || trash.error} />
    <p className="notice" role="status">{notice}</p>
    <section className="collection" aria-label="Nội dung thùng rác" aria-busy={trash.loading}>
      {trash.loading && !trash.data && <p className="empty" role="status">Đang tải thùng rác…</p>}
      {trash.data?.length === 0 && <div className="empty"><Archive size={30} /><p>Thùng rác đang trống.</p></div>}
      {trash.data?.map(item => <div className="trash-row" key={item.TepTaiLieuID ?? item.TaiLieuID}>
        <span className="row-title"><strong>{item.TieuDe}</strong><small>{item.DoiTuong === 'BO' ? 'Bộ tài liệu' : 'Mục tệp'} · Đã xóa {date(item.XoaMemLuc)}</small></span>
        <span className="muted">Hạn {date(item.HanKhoiPhuc)}</span>
        <div className="trash-row-actions">
          <button className="secondary" type="button" disabled={!item.CoTheKhoiPhuc || restoring} onClick={() => onRestore(item)}>Khôi phục</button>
          {isAdmin && <button className="danger" type="button" disabled={restoring || deleteBusy} onClick={() => onPurge(item)}>Xóa vĩnh viễn</button>}
        </div>
      </div>)}
    </section>
  </main>
}
