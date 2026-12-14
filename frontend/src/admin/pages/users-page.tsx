import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, type AccountUpdate, type Profile } from '../../shared/api'
import { useRemote } from '../../shared/remote'
import { Dialog, ErrorNotice } from '../../shared/ui/index'

export type Account = {
  NguoiDungID: string
  Username: string
  HoTen: string
  TenVaiTro: string
  TrangThaiTaiKhoan: string
  MaGV?: string
  MaHV?: string
  VaiTro?: string
  MaBoMon?: string
  MaLopCN?: string
}

export type Department = { MaBoMon: string; TenBoMon: string }
export type Cohort = { MaLopCN: string; TenLop: string }

export type DialogField = {
  name: string
  label: string
  type?: string
  choices?: { id: string; label: string }[]
  defaultValue?: string
  min?: number
  max?: number
  pattern?: string
  maxLength?: number
}

export type DialogConfig = {
  title: string
  label: string
  fields: DialogField[]
  danger?: boolean
  note?: string
  submit: (form: FormData) => Promise<void>
}

export type ManagementActions = {
  revision: number
  busy: boolean
  error: string
  notice: string
  dialog: DialogConfig | null
  show: (next: DialogConfig | null) => void
  run: (action: () => Promise<void>, message: string, refresh?: boolean) => Promise<void>
}

const roleOptions = [
  { id: 'student', label: 'Học viên' },
  { id: 'teacher', label: 'Giảng viên' },
  { id: 'training', label: 'Cán bộ đào tạo' },
  { id: 'admin', label: 'Quản trị viên' },
] as const

const statuses: Record<string, string> = {
  HOAT_DONG: 'Đang hoạt động',
  KHOA: 'Đã khóa',
}

const val = (form: FormData, name: string) => String(form.get(name) ?? '')
const PAGE_SIZE = 10

function AccountPagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (!total) return null
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(page, pages)
  return <div className="management-pagination">
    <span>Hiển thị {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, total)} trong {total} tài khoản</span>
    <div>
      <button className="small-button" disabled={current <= 1} onClick={() => onChange(current - 1)}>Trước</button>
      <span>Trang {current} / {pages}</span>
      <button className="small-button" disabled={current >= pages} onClick={() => onChange(current + 1)}>Sau</button>
    </div>
  </div>
}
const accountPageItems = (items: Account[], page: number) => {
  const lastPage = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const first = (Math.min(page, lastPage) - 1) * PAGE_SIZE
  return items.slice(first, first + PAGE_SIZE)
}

function inferRole(account: Account): 'student' | 'teacher' | 'training' | 'admin' {
  const raw = (account.VaiTro ?? account.TenVaiTro).trim().toLocaleLowerCase('vi')
  if (raw === 'admin' || raw.includes('quản trị')) return 'admin'
  if (raw === 'training' || raw.includes('đào tạo')) return 'training'
  if (raw === 'teacher' || raw.includes('giảng viên') || account.MaGV) return 'teacher'
  return 'student'
}

export function UsersPanel({ profile, actions }: { profile: Profile; actions: ManagementActions }) {
  const data = useRemote<{ accounts: Account[]; departments: Department[]; cohorts: Cohort[] }>('/admin/accounts', actions.revision)
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [accountPage, setAccountPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [createRole, setCreateRole] = useState<'student' | 'teacher' | 'training' | 'admin'>('student')
  const [editing, setEditing] = useState<Account | null>(null)
  const [editRole, setEditRole] = useState<'student' | 'teacher' | 'training' | 'admin'>('student')

  const normalizedQuery = query.trim().toLocaleLowerCase('vi')
  const accountList = data.data?.accounts.filter(item => {
    if (roleFilter && inferRole(item) !== roleFilter) return false
    if (!normalizedQuery) return true
    return [item.Username, item.HoTen, item.TenVaiTro, item.MaGV ?? '', item.MaHV ?? '']
      .some(value => value.toLocaleLowerCase('vi').includes(normalizedQuery))
  })

  const createUnits = createRole === 'teacher'
    ? data.data?.departments.map(item => ({ id: item.MaBoMon, label: item.TenBoMon }))
    : createRole === 'student'
      ? data.data?.cohorts.map(item => ({ id: item.MaLopCN, label: item.TenLop }))
      : undefined

  const editUnits = editRole === 'teacher'
    ? data.data?.departments.map(item => ({ id: item.MaBoMon, label: item.TenBoMon }))
    : editRole === 'student'
      ? data.data?.cohorts.map(item => ({ id: item.MaLopCN, label: item.TenLop }))
      : undefined

  function openEdit(item: Account) {
    actions.show(null)
    setCreating(false)
    setEditRole(inferRole(item))
    setEditing(item)
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void actions.run(async () => {
      await api('/admin/accounts', 'POST', {
        username: val(form, 'username'),
        name: val(form, 'name'),
        role: createRole,
        password: val(form, 'password'),
        unit: val(form, 'unit') || null,
      })
      setCreating(false)
    }, 'Đã tạo tài khoản.')
  }

  function handleEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const form = new FormData(event.currentTarget)
    const payload: AccountUpdate = {
      name: val(form, 'name').trim(),
      role: editRole,
      unit: val(form, 'unit') || null,
    }
    void actions.run(async () => {
      await api('/admin/accounts/' + editing.NguoiDungID, 'PUT', payload)
      setEditing(null)
    }, 'Đã cập nhật tài khoản.')
  }

  return <>
    <div className="management-page-heading">
      <h1>Người dùng</h1>
      <button
        className="primary"
        disabled={!data.data}
        onClick={() => { actions.show(null); setEditing(null); setCreateRole('student'); setCreating(true) }}
      >
        <Plus size={17} /> Thêm tài khoản
      </button>
    </div>

    <ErrorNotice message={(creating || editing || actions.dialog ? '' : actions.error) || data.error} />
    <p className="notice" role="status">{actions.notice}</p>

    <section className="management-panel">
      <header>
        <h2>Danh sách tài khoản</h2>
        <div className="management-toolbar">
          <label className="search management-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Tìm tài khoản"
              placeholder="Tên, tài khoản hoặc mã GV/HV"
              value={query}
              onChange={event => { setQuery(event.target.value); setAccountPage(1) }}
            />
          </label>
          <select
            className="management-role-filter"
            aria-label="Lọc theo vai trò"
            value={roleFilter}
            onChange={event => { setRoleFilter(event.target.value); setAccountPage(1) }}
          >
            <option value="">Tất cả vai trò</option>
            {roleOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
      </header>

      {data.loading && !data.data && <p className="management-empty" role="status">Đang tải tài khoản…</p>}
      {accountList?.length === 0 && <p className="management-empty">Chưa tìm thấy tài khoản phù hợp.</p>}
      {accountList && accountPageItems(accountList, accountPage).map(item => {
        const isSelf = item.NguoiDungID === profile.NguoiDungID
        const locked = item.TrangThaiTaiKhoan !== 'KHOA'
        return <div className="management-row" key={item.NguoiDungID}>
          <span>
            <strong>{item.HoTen}</strong>
            <small>{item.Username} · {item.TenVaiTro}{item.MaGV || item.MaHV ? ' · ' + (item.MaGV || item.MaHV) : ''}</small>
          </span>
          <span className="management-status" data-status={item.TrangThaiTaiKhoan}>
            {statuses[item.TrangThaiTaiKhoan] ?? item.TrangThaiTaiKhoan}
          </span>
          <div className="management-actions">
            <button className="small-button" onClick={() => openEdit(item)}>
              <Pencil size={14} /> Sửa
            </button>
            <button className="small-button" onClick={() => actions.show({
              title: 'Đặt lại mật khẩu cho ' + item.Username,
              label: 'Lưu mật khẩu',
              fields: [{ name: 'password', label: 'Mật khẩu mới', type: 'password', maxLength: 256 }],
              submit: form => api('/admin/accounts/' + item.NguoiDungID + '/password', 'PUT', { password: val(form, 'password') }),
            })}>
              Đặt lại mật khẩu
            </button>
            {!isSelf && <button className="small-button" onClick={() => {
              const label = locked ? 'Khóa tài khoản' : 'Mở khóa'
              actions.show({
                title: label + ' ' + item.Username,
                label,
                fields: [],
                submit: () => api('/admin/accounts/' + item.NguoiDungID + '/lock', 'PUT', { locked }),
              })
            }}>
              {item.TrangThaiTaiKhoan === 'KHOA' ? 'Mở khóa' : 'Khóa'}
            </button>}
            {!isSelf && <button className="small-button danger-button" onClick={() => actions.show({
              title: 'Xóa tài khoản ' + item.Username,
              label: 'Xóa tài khoản',
              danger: true,
              note: 'Thao tác này sẽ xóa tài khoản khỏi hệ thống nếu không còn ràng buộc dữ liệu.',
              fields: [],
              submit: () => api('/admin/accounts/' + item.NguoiDungID, 'DELETE'),
            })}>
              <Trash2 size={14} /> Xóa
            </button>}
          </div>
        </div>
      })}
      {accountList && <AccountPagination page={accountPage} total={accountList.length} onChange={setAccountPage} />}
    </section>

    {creating && <Dialog title="Thêm tài khoản" className="library-dialog management-dialog" close={() => { if (!actions.busy) setCreating(false) }}>
      <form className="dialog-body stack" onSubmit={handleCreate}>
        <ErrorNotice message={actions.error} />
        <label>Họ tên<input required name="name" maxLength={100} /></label>
        <label>Tên đăng nhập<input required name="username" pattern="[A-Za-z0-9_.\-]{3,50}" maxLength={50} /></label>
        <label>Mật khẩu<input required name="password" type="password" minLength={8} maxLength={256} autoComplete="new-password" /></label>
        <label>Vai trò
          <select value={createRole} onChange={event => setCreateRole(event.target.value as typeof createRole)}>
            {roleOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {createUnits && <label key={createRole}>
          {createRole === 'teacher' ? 'Bộ môn' : 'Lớp chuyên ngành'}
          <select name="unit" required defaultValue="">
            <option value="" disabled>Chọn {createRole === 'teacher' ? 'bộ môn' : 'lớp chuyên ngành'}</option>
            {createUnits.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>}
        <div className="management-actions">
          <button type="button" className="secondary" disabled={actions.busy} onClick={() => setCreating(false)}>Hủy</button>
          <button className="primary" disabled={actions.busy}>{actions.busy ? 'Đang tạo…' : 'Tạo tài khoản'}</button>
        </div>
      </form>
    </Dialog>}

    {editing && <Dialog title={'Sửa tài khoản · ' + editing.Username} className="library-dialog management-dialog" close={() => { if (!actions.busy) setEditing(null) }}>
      <form className="dialog-body stack" onSubmit={handleEdit}>
        <ErrorNotice message={actions.error} />
        <label>Họ tên<input required name="name" maxLength={100} defaultValue={editing.HoTen} /></label>
        <label>Vai trò
          <select value={editRole} onChange={event => setEditRole(event.target.value as typeof editRole)}>
            {roleOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        {editUnits && <label key={editRole}>
          {editRole === 'teacher' ? 'Bộ môn' : 'Lớp chuyên ngành'}
          <select
            name="unit"
            defaultValue={editRole === 'teacher' ? (editing.MaBoMon ?? '') : (editing.MaLopCN ?? '')}
          >
            <option value="">Giữ nguyên đơn vị hiện tại</option>
            {editUnits.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>}
        <div className="management-actions">
          <button type="button" className="secondary" disabled={actions.busy} onClick={() => setEditing(null)}>Hủy</button>
          <button className="primary" disabled={actions.busy}>{actions.busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
        </div>
      </form>
    </Dialog>}
  </>
}
