import { ChevronDown } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, date, dateTime, datetimeInput, type EligibleClass, type MaterialDetail, type Share } from './api'
import { Dialog, ErrorNotice } from './ui'
import { useRemote } from './remote'

type Choice = { expires: string; download: boolean }
type RequestState = { data?: Share[]; loading: boolean; error: string }
type ShareEvent = { SuKienID: number | null; LopHPID: string; MaLopHP: string; ThaoTac: string; ThoiDiem: string; HetHanLuc: string; ChoPhepTaiXuong: boolean }
const eventLabels: Record<string, string> = { CHIA_SE: 'Chia sẻ', THU_HOI: 'Thu hồi', DOI_HAN: 'Đổi hạn', DOI_QUYEN: 'Đổi quyền tải', HET_HAN: 'Hết hạn' }
const localDate = (value: Date) => datetimeInput(value).slice(0, 10)

export function SharesDialog({ path, item, shares, busy, error, run, updated, close }: {
  path: string; item: MaterialDetail; shares: RequestState; busy: boolean; error: string
  run: (action: () => Promise<void>) => Promise<void>; updated: (message: string) => void; close: () => void
}) {
  const eligible = useRemote<EligibleClass[]>(path + '/eligible-classes')
  const [tab, setTab] = useState<'choose' | 'active'>('choose')
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [common, setCommon] = useState(() => localDate(new Date(Date.now() + 30 * 86400000)))
  const [individual, setIndividual] = useState(false)
  const [revoking, setRevoking] = useState<Share | null>(null)
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<{ share: Share; mode: 'expiry' | 'permission' } | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const history = useRemote<ShareEvent[]>(historyOpen && tab === 'active' ? path + '/share-history' : null, revision)
  const count = Object.keys(choices).length
  const active = shares.data?.filter(share => share.DangChiaSe) ?? []
  const today = localDate(new Date())

  function makeChoice(prior?: Share): Choice {
    return { expires: prior ? localDate(new Date(prior.HetHanLuc)) : common, download: prior?.ChoPhepTaiXuong ?? false }
  }

  function toggle(id: string, prior?: Share) {
    setChoices(previous => {
      if (previous[id]) return Object.fromEntries(Object.entries(previous).filter(([key]) => id !== key))
      return { ...previous, [id]: makeChoice(prior) }
    })
  }

  function edit(id: string, choice: Choice) {
    setChoices(previous => ({ ...previous, [id]: choice }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus('')
    void run(async () => {
      const selected = Object.entries(choices).map(([class_id, choice]) => {
        const day = individual ? choice.expires : common
        const prior = active.find(share => share.LopHPID === class_id)
        const expires = prior && day === localDate(new Date(prior.HetHanLuc))
          ? new Date(prior.HetHanLuc) : new Date(day + 'T23:59:59')
        if (!(expires.getTime() > Date.now())) throw new Error('Hạn chia sẻ phải ở trong tương lai.')
        return { class_id, expires_at: expires.toISOString(), allow_download: choice.download }
      })
      await api(path + '/shares', 'PUT', selected)
      setChoices({}); setTab('active')
      setStatus('Đã lưu chia sẻ cho lớp.')
      setRevision(value => value + 1)
      updated('Đã lưu chia sẻ cho lớp.')
    })
  }

  function revoke(id: string) {
    setStatus('')
    void run(async () => {
      await api(path + '/shares/' + id, 'DELETE')
      setRevoking(null)
      setChoices(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)))
      setStatus('Đã thu hồi chia sẻ.')
      setRevision(value => value + 1)
      updated('Đã thu hồi chia sẻ.')
    })
  }

  function saveChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const input = new FormData(event.currentTarget)
    const { share, mode } = editing
    void run(async () => {
      const message = mode === 'expiry' ? 'Đã gia hạn chia sẻ.' : 'Đã cập nhật quyền tải.'
      const value = mode === 'expiry'
        ? { expires_at: new Date(String(input.get('expires')) + 'T23:59:59').toISOString() }
        : { allow_download: input.get('permission') === 'download' }
      await api(path + '/shares/' + share.LopHPID + '/' + mode, 'PATCH', value)
      setEditing(null); setRevision(current => current + 1); setStatus(message); updated(message)
    })
  }

  return <Dialog title="Chia sẻ cho lớp" subtitle={item.TieuDe} className="library-dialog library-share-dialog"
    close={() => { if (!busy) close() }}>
    <div className="library-share-body">
      <div className="share-tabs" role="group" aria-label="Chế độ chia sẻ">
        <button type="button" aria-pressed={tab === 'choose'} onClick={() => { setTab('choose'); setRevoking(null); setEditing(null) }} disabled={busy}>Chọn lớp</button>
        <button type="button" aria-pressed={tab === 'active'} onClick={() => setTab('active')} disabled={busy}>Đang chia sẻ</button>
      </div>
      <ErrorNotice message={error || (tab === 'choose' ? eligible.error || shares.error : shares.error)} />
      <p className="notice" role="status">{status}</p>
      {tab === 'choose' ? <form onSubmit={submit}>
        <div className="share-column-head"><h3>Lớp bạn được phân công dạy</h3><span>Quyền học viên</span></div>
        <div className="share-rooms" aria-busy={eligible.loading}>
          {eligible.loading && <p className="empty small" role="status">Đang tải danh sách lớp…</p>}
          {eligible.data?.length === 0 && <p className="empty small">Chưa có lớp cùng học phần đủ điều kiện chia sẻ.</p>}
          {eligible.data?.map(room => {
            const id = room.LopHPID
            const prior = active.find(share => share.LopHPID === id)
            const choice = choices[id]
            return <div className="share-room" key={id}>
              <label className="check-label">
                <input type="checkbox" checked={!!choice} disabled={busy} onChange={() => toggle(id, prior)} />
                <span><strong>{room.MaLopHP}</strong><small>{id}{prior ? ' · Đang chia sẻ' : ''}</small></span>
              </label>
              <label className="library-select">
                <select aria-label={'Quyền học viên lớp ' + room.MaLopHP}
                  value={(choice?.download ?? prior?.ChoPhepTaiXuong) ? 'download' : 'view'} disabled={busy || !choice}
                  onChange={event => choice && edit(id, { ...choice, download: event.target.value === 'download' })}>
                  <option value="view">Chỉ xem</option><option value="download">Xem và tải</option>
                </select><ChevronDown size={16} aria-hidden="true" />
              </label>
              {choice && individual && <label className="share-date-individual">Hạn của lớp {room.MaLopHP}
                <input type="date" min={today} required value={choice.expires} disabled={busy}
                  onChange={event => edit(id, { ...choice, expires: event.target.value })} />
              </label>}
            </div>
          })}
        </div>
        <section className="share-dates">
          {!individual && <label>Hạn chia sẻ chung<input type="date" min={today} required value={common}
            disabled={busy} onChange={event => setCommon(event.target.value)} /></label>}
          <button type="button" className="breadcrumb-link" aria-pressed={individual} disabled={busy}
            onClick={() => setIndividual(value => !value)}>{individual ? 'Dùng hạn chia sẻ chung' : 'Đặt hạn riêng từng lớp'}</button>
        </section>
        <footer className="share-footer"><span>{count} lớp đã chọn</span><div className="actions">
          <button type="button" className="secondary" onClick={close} disabled={busy}>Hủy</button>
          <button className="primary" disabled={busy || !count}>{busy ? 'Đang lưu…' : 'Lưu chia sẻ'}</button>
        </div></footer>
      </form> : <>
        <h3 className="share-active-heading">Các lớp đang được chia sẻ</h3>
        {shares.loading && !shares.data && <p className="empty small" role="status">Đang tải lượt chia sẻ…</p>}
        {!!shares.data && !active.length && <p className="empty small">Chưa có lớp đang được chia sẻ.</p>}
        {active.map(share => <div className="share-active-row" key={share.LopHPID}>
          <div><strong>{share.MaLopHP}</strong><small>{share.LopHPID} · Đến {date(share.HetHanLuc)}</small></div>
          {revoking?.LopHPID === share.LopHPID ? <div className="actions">
            <button type="button" className="secondary" disabled={busy} onClick={() => setRevoking(null)}>Hủy</button>
            <button type="button" className="danger" disabled={busy} onClick={() => revoke(share.LopHPID)}>Xác nhận thu hồi</button>
          </div> : editing?.share.LopHPID === share.LopHPID ? <form className="stack" onSubmit={saveChange}>
            {editing.mode === 'expiry' ? <label>Hạn chia sẻ mới <input type="date" name="expires" required
              min={localDate(new Date(share.HetHanLuc))} defaultValue={localDate(new Date(new Date(share.HetHanLuc).getTime() + 7 * 86400000))} /></label>
              : <label>Quyền học viên<select name="permission" defaultValue={share.ChoPhepTaiXuong ? 'download' : 'view'}>
                <option value="view">Chỉ xem</option><option value="download">Xem và tải</option>
              </select></label>}
            <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => setEditing(null)}>Hủy</button>
              <button className="primary" disabled={busy}>{editing.mode === 'expiry' ? 'Lưu hạn mới' : 'Lưu quyền tải'}</button></div>
          </form> : <div className="actions">
            <span>{share.ChoPhepTaiXuong ? 'Xem và tải' : 'Chỉ xem'}</span>
            <button type="button" className="small-button" disabled={busy}
              onClick={() => { setRevoking(null); setEditing({ share, mode: 'permission' }) }}>Đổi quyền tải</button>
            <button type="button" className="small-button" disabled={busy || !eligible.data?.some(room => room.LopHPID === share.LopHPID)}
              onClick={() => { setRevoking(null); setEditing({ share, mode: 'expiry' }) }}>Gia hạn</button>
            <button type="button" className="small-button" disabled={busy} onClick={() => { setEditing(null); setRevoking(share) }}>Thu hồi</button>
          </div>}
        </div>)}
        <details className="share-history" onToggle={event => setHistoryOpen(event.currentTarget.open)}>
          <summary>Lịch sử chia sẻ</summary><ErrorNotice message={history.error} />
          {history.loading && !history.data && <p className="muted" role="status">Đang tải lịch sử…</p>}
          {history.data?.length === 0 && <p className="muted">Chưa có sự kiện chia sẻ.</p>}
          {history.data?.map(event => <div className="share-active-row" key={event.SuKienID ?? event.LopHPID + event.ThaoTac}>
            <div><strong>{event.MaLopHP} · {eventLabels[event.ThaoTac]}</strong>
              <small>{dateTime(event.ThoiDiem)} · Hạn {date(event.HetHanLuc)} · {event.ChoPhepTaiXuong ? 'Xem và tải' : 'Chỉ xem'}</small></div>
          </div>)}
        </details>
        <footer className="share-footer share-footer-close"><button type="button" className="secondary" onClick={close} disabled={busy}>Đóng</button></footer>
      </>}
    </div>
  </Dialog>
}
