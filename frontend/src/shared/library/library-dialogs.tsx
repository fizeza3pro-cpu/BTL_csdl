import { Dialog, ErrorNotice } from '../ui/index'
import type { MaterialSummary, TrashItem } from '../api'

export function LibraryDialogs({ deleteTarget, purgeTarget, isAdmin, deleteBusy, deleteError, onCloseDelete, onDelete, onClosePurge, onPurge }: {
  deleteTarget: MaterialSummary | null; purgeTarget: TrashItem | null; isAdmin: boolean; deleteBusy: boolean; deleteError: string
  onCloseDelete: () => void; onDelete: (permanent: boolean) => void; onClosePurge: () => void; onPurge: () => void
}) {
  return <>
    {deleteTarget && <Dialog title={isAdmin ? 'Xóa bộ tài liệu?' : 'Chuyển bộ tài liệu vào thùng rác?'} subtitle={deleteTarget.TieuDe} className="library-dialog" close={onCloseDelete}>
      <div className="dialog-body stack"><ErrorNotice message={deleteError} /><p>{isAdmin ? 'Bạn có thể chuyển bộ vào thùng rác hoặc xóa vĩnh viễn khỏi hệ thống.' : 'Bộ và các tệp sẽ được ẩn khỏi kho và các lớp đang chia sẻ.'}</p><div className="actions">
        <button type="button" className="secondary" disabled={deleteBusy} onClick={onCloseDelete}>Hủy</button>
        <button className={isAdmin ? 'secondary' : 'danger'} type="button" disabled={deleteBusy} onClick={() => onDelete(false)}>Chuyển vào thùng rác</button>
        {isAdmin && <button className="danger" type="button" disabled={deleteBusy} onClick={() => onDelete(true)}>Xóa vĩnh viễn</button>}
      </div></div>
    </Dialog>}
    {purgeTarget && <Dialog title="Xóa vĩnh viễn khỏi hệ thống?" subtitle={purgeTarget.TieuDe} className="library-dialog" close={onClosePurge}>
      <div className="dialog-body stack"><ErrorNotice message={deleteError} /><p>Thao tác này sẽ xóa hoàn toàn dữ liệu và các tệp vật lý liên quan, không thể khôi phục.</p><div className="actions">
        <button type="button" className="secondary" disabled={deleteBusy} onClick={onClosePurge}>Hủy</button><button className="danger" type="button" disabled={deleteBusy} onClick={onPurge}>Xóa vĩnh viễn</button>
      </div></div>
    </Dialog>}
  </>
}
