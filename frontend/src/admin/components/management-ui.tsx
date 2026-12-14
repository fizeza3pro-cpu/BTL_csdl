import { LogOut, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { api, errorText, type Profile } from '../../shared/api'
import { Dialog, ErrorNotice } from '../../shared/ui/index'
import type { DialogConfig, DialogField, ManagementActions } from '../pages/users-page'

export const PAGE_SIZE = 10
export const pageItems = <T,>(items: T[], page: number) => items.slice((Math.max(1, page) - 1) * PAGE_SIZE, Math.max(1, page) * PAGE_SIZE)

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (!total) return null
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE)); const current = Math.min(page, pages)
  return <div className="management-pagination"><span>Hiển thị {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, total)} trong {total}</span><div><button className="small-button" disabled={current <= 1} onClick={() => onChange(current - 1)}>Trước</button><span>Trang {current} / {pages}</span><button className="small-button" disabled={current >= pages} onClick={() => onChange(current + 1)}>Sau</button></div></div>
}

export function useActions(): ManagementActions {
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [dialog, setDialog] = useState<DialogConfig | null>(null)
  async function run(action: () => Promise<void>, message: string, refresh = true) { if (busy) return; setBusy(true); setError(''); setNotice(''); try { await action(); if (refresh) setRevision(value => value + 1); setNotice(message); setDialog(null) } catch (failure) { setError(errorText(failure)) } finally { setBusy(false) } }
  return { revision, busy, error, notice, dialog, show: next => { setError(''); setDialog(next) }, run }
}

function FormFields({ fields }: { fields: DialogField[] }) { return <>{fields.map(field => <label key={field.name}>{field.label}{field.choices ? <select name={field.name} required defaultValue={field.defaultValue ?? ''}><option value="" disabled>Chọn {field.label.toLowerCase()}</option>{field.choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select> : <input required name={field.name} type={field.type ?? 'text'} defaultValue={field.defaultValue} min={field.min} max={field.max} pattern={field.pattern} maxLength={field.maxLength} minLength={field.type === 'password' ? 8 : undefined} autoComplete={field.type === 'password' ? 'new-password' : undefined} />}</label>)}</> }
export function FormDialog({ actions }: { actions: ManagementActions }) { const dialog = actions.dialog; if (!dialog) return null; function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void actions.run(() => dialog!.submit(new FormData(event.currentTarget)), 'Đã lưu thay đổi.') } return <Dialog title={dialog.title} className="library-dialog management-dialog" close={() => { if (!actions.busy) actions.show(null) }}><form className="dialog-body stack" onSubmit={submit}><ErrorNotice message={actions.error} />{dialog.note && <p className="muted">{dialog.note}</p>}<FormFields fields={dialog.fields} /><div className="management-actions"><button type="button" className="secondary" disabled={actions.busy} onClick={() => actions.show(null)}>Hủy</button><button className={dialog.danger ? 'danger' : 'primary'} disabled={actions.busy}>{actions.busy ? 'Đang xử lý…' : dialog.label}</button></div></form></Dialog> }

export function ManagementFrame({ role, profile, exit, children, navigation }: { role: string; profile: Profile; exit: () => void; children: ReactNode; navigation: ReactNode }) { const [error, setError] = useState(''); const initials = profile.HoTen.trim().split(/\s+/).slice(-2).map(name => name[0]).join('').toUpperCase(); return <div className="library-frame management-frame"><div className="library-layout"><aside className="library-sidebar" aria-label={role}><div className="library-sidebar-brand">Kho Tài liệu</div>{navigation}<div className="sidebar-footer management-sidebar-footer"><span className="avatar" aria-hidden="true">{initials || <UserRound size={18} />}</span><span className="sidebar-account-name" title={profile.HoTen}>{profile.HoTen}</span><button className="icon-button" aria-label="Đăng xuất" title="Đăng xuất" onClick={() => api('/session', 'DELETE').then(exit, failure => setError(errorText(failure)))}><LogOut size={18} /></button></div></aside><div className="management-shell"><ErrorNotice message={error} />{children}</div></div></div> }

const statusLabels: Record<string, string> = { CHUAN_BI: 'Chuẩn bị', MO: 'Đang mở', KET_THUC: 'Đã kết thúc', HUY: 'Đã hủy', HIEU_LUC: 'Đang phụ trách', DANG_THAM_GIA: 'Đang tham gia', DA_ROI_LOP: 'Đã rời lớp' }
export function Status({ value }: { value: string }) { return <span className="management-status" data-status={value}>{statusLabels[value] ?? value}</span> }
export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) { return <section className="management-panel"><header><h2>{title}</h2>{action}</header>{children}</section> }
