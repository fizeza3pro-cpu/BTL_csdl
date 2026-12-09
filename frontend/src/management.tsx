import {
  Archive,
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronRight,
  FileUp,
  Folder,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  UsersPanel,
  type Cohort,
  type Department,
  type DialogConfig,
  type DialogField,
  type ManagementActions,
} from './admin-users'
import { api, date, errorText, type AdminDashboardSummary, type Profile } from './api'
import { LibraryView, type LibraryPage } from './library-view'
import { useRemote } from './remote'
import { Brand, Dialog, ErrorNotice } from './ui'
import './library.css'
import './management.css'

type Term = { KyHocID: string; NamBatDau: number; KySo: number; NgayBatDau: string; NgayKetThuc: string }
type Room = { LopHPID: string; MaLopHP: string; MaHocPhan: string; TenHocPhan: string; TrangThai: string; SoHocVien: number; SoGiangVien: number }
type TrainingReference = {
  terms: Term[]
  courses: { MaHocPhan: string; TenHocPhan: string; SoTinChi: number; MaBoMon: string; TenBoMon: string }[]
  teachers: { MaGV: string; HoTen: string; MaBoMon: string }[]
  students: { MaHV: string; HoTen: string; MaLopCN: string | null; TenLop: string | null; KhoaTuyenSinh: string | null }[]
  departments: Department[]
  programs: { MaCTDT: string; TenCTDT: string; NganhHoc: string; TongTinChi: number }[]
  cohorts: (Cohort & { MaCTDT: string; KhoaTuyenSinh: string })[]
  programCourses: { MaCTDT: string; MaHocPhan: string; HocKyDuKien: number; BatBuoc: boolean }[]
}
type Roster = {
  teachers: { MaGV: string; HoTen: string; ViTri: string; TrangThai: string }[]
  students: { MaHV: string; HoTen: string; NgayVaoLop: string; TrangThai: string }[]
}
type Preview = { Dong: number; MaHV: string; HoTen?: string; KetQua: 'SAI_MA' | 'TRUNG' | 'DA_CO' | 'HOP_LE' }
type AdminPage = LibraryPage | 'classes' | 'terms' | 'users' | 'cohorts' | 'departments' | 'catalog'

const statuses: Record<string, string> = {
  CHUAN_BI: 'Chuẩn bị',
  MO: 'Đang mở',
  KET_THUC: 'Đã kết thúc',
  HUY: 'Đã hủy',
  HIEU_LUC: 'Đang phụ trách',
  DANG_THAM_GIA: 'Đang tham gia',
  DA_ROI_LOP: 'Đã rời lớp',
}
const previewLabels = {
  SAI_MA: 'Mã sai hoặc tài khoản đã khóa',
  TRUNG: 'Trùng trong CSV',
  DA_CO: 'Đã có trong lớp',
  HOP_LE: 'Có thể thêm',
}
const val = (form: FormData, name: string) => String(form.get(name) ?? '')
const termName = (term: Term) => 'Kỳ ' + term.KySo + ' · ' + term.NamBatDau + '–' + (term.NamBatDau + 1)
const isLibraryPage = (value: AdminPage): value is LibraryPage => value === 'dashboard' || value === 'library' || value === 'trash'

function useActions(): ManagementActions {
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState<DialogConfig | null>(null)
  async function run(action: () => Promise<void>, message: string, refresh = true) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await action()
      if (refresh) setRevision(value => value + 1)
      setNotice(message)
      setDialog(null)
    } catch (failure) { setError(errorText(failure)) }
    finally { setBusy(false) }
  }
  function show(next: DialogConfig | null) { setError(''); setDialog(next) }
  return { revision, busy, error, notice, dialog, show, run }
}

function FormFields({ fields }: { fields: DialogField[] }) {
  return <>{fields.map(field => <label key={field.name}>{field.label}
    {field.choices ? <select name={field.name} required defaultValue={field.defaultValue ?? ''}>
      <option value="" disabled>Chọn {field.label.toLowerCase()}</option>
      {field.choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select> : <input required name={field.name} type={field.type ?? 'text'} defaultValue={field.defaultValue}
      min={field.min} max={field.max} pattern={field.pattern} maxLength={field.maxLength}
      minLength={field.type === 'password' ? 8 : undefined} autoComplete={field.type === 'password' ? 'new-password' : undefined} />}
  </label>)}</>
}

function FormDialog({ actions }: { actions: ManagementActions }) {
  const dialog = actions.dialog
  if (!dialog) return null
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void actions.run(() => dialog!.submit(form), 'Đã lưu thay đổi.')
  }
  return <Dialog title={dialog.title} className="library-dialog management-dialog" close={() => { if (!actions.busy) actions.show(null) }}>
    <form className="dialog-body stack" onSubmit={submit}>
      <ErrorNotice message={actions.error} />
      {dialog.note && <p className="muted">{dialog.note}</p>}
      <FormFields fields={dialog.fields} />
      <div className="management-actions">
        <button type="button" className="secondary" disabled={actions.busy} onClick={() => actions.show(null)}>Hủy</button>
        <button className={dialog.danger ? 'danger' : 'primary'} disabled={actions.busy}>
          {actions.busy ? 'Đang xử lý…' : dialog.label}
        </button>
      </div>
    </form>
  </Dialog>
}

function ManagementFrame({ role, profile, exit, children, navigation }: {
  role: string; profile: Profile; exit: () => void; children: ReactNode; navigation: ReactNode
}) {
  const [error, setError] = useState('')
  return <div className="library-frame management-frame">
    <header className="library-header">
      <div className="library-brand"><Brand /></div>
      <span className="library-header-unit">{role}</span>
      <div className="library-account management-account">
        <span>{profile.HoTen}</span>
        <button className="icon-button" aria-label="Đăng xuất" title="Đăng xuất"
          onClick={() => api('/session', 'DELETE').then(exit, failure => setError(errorText(failure)))}>
          <LogOut size={18} />
        </button>
      </div>
    </header>
    <div className="library-layout">
      <aside className="library-sidebar" aria-label={role}>{navigation}</aside>
      <div className="management-shell">
        <ErrorNotice message={error} />
        {children}
      </div>
    </div>
  </div>
}

function Status({ value }: { value: string }) {
  return <span className="management-status" data-status={value}>{statuses[value] ?? value}</span>
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <section className="management-panel">
    <header><h2>{title}</h2>{action}</header>{children}
  </section>
}

function ClassRoster({ room, roster, refs, actions }: { room: Room; roster?: Roster; refs?: TrainingReference; actions: ManagementActions }) {
  const path = '/training/classes/' + room.LopHPID
  const editable = ['CHUAN_BI', 'MO'].includes(room.TrangThai)
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null)
  const [preview, setPreview] = useState<Preview[] | null>(null)
  const [cohortPreview, setCohortPreview] = useState<Preview[] | null>(null)
  const [selectedCohorts, setSelectedCohorts] = useState<string[]>([])
  const [loadingCohorts, setLoadingCohorts] = useState(false)
  const [inputError, setInputError] = useState('')
  const [loadingFile, setLoadingFile] = useState(false)
  function addTeacher() {
    actions.show({
      title: 'Phân công giảng viên',
      label: 'Lưu phân công',
      fields: [
        { name: 'teacher', label: 'Giảng viên', choices: refs?.teachers.map(item => ({ id: item.MaGV, label: item.HoTen + ' · ' + item.MaGV })) ?? [] },
        { name: 'position', label: 'Vị trí', defaultValue: 'Phụ trách', maxLength: 40 },
      ],
      submit: form => api(path + '/teachers', 'PUT', { teacher: val(form, 'teacher'), position: val(form, 'position') }),
    })
  }
  function addStudent() {
    actions.show({
      title: 'Thêm học viên vào lớp',
      label: 'Thêm học viên',
      fields: [
        {
          name: 'member',
          label: 'Học viên',
          choices: refs?.students
            .filter(item => !roster?.students.some(row => row.MaHV === item.MaHV && row.TrangThai === 'DANG_THAM_GIA'))
            .map(item => ({ id: item.MaHV, label: item.HoTen + ' · ' + item.MaHV + ' · ' + item.TenLop })) ?? [],
        },
      ],
      submit: form => api(path + '/students', 'POST', { members: [val(form, 'member')], preview: false }),
    })
  }
  async function inspect(file?: File) {
    if (!file || actions.busy) return
    setInputError(''); setCsv(null); setPreview(null); setLoadingFile(true)
    try {
      if (file.size > 32000) throw new Error('Tệp CSV tối đa 32 KB.')
      const text = await file.text()
      setPreview(await api<Preview[]>(path + '/students', 'POST', { text, preview: true }))
      setCsv({ name: file.name, text })
    } catch (failure) { setInputError(errorText(failure)) }
    finally { setLoadingFile(false) }
  }
  async function previewCohorts() {
    if (!selectedCohorts.length || actions.busy) return
    setInputError(''); setCohortPreview(null); setLoadingCohorts(true)
    try {
      setCohortPreview(await api<Preview[]>(path + '/students/cohorts', 'POST', { cohorts: selectedCohorts, preview: true }))
    } catch (failure) { setInputError(errorText(failure)) }
    finally { setLoadingCohorts(false) }
  }
  return <div className="management-roster">
    <Panel title="Phân công giảng dạy" action={editable && <button className="secondary" onClick={addTeacher}><Plus size={16} /> Phân công</button>}>
      {roster?.teachers.length === 0 && <p className="management-empty">Lớp chưa có phân công.</p>}
      {roster?.teachers.map(item => <div className="management-row" key={item.MaGV}>
        <span><strong>{item.HoTen}</strong><small>{item.MaGV} · {item.ViTri}</small></span><Status value={item.TrangThai} />
        {editable && item.TrangThai === 'HIEU_LUC' && <button className="small-button" onClick={() => actions.show({
          title: 'Kết thúc phân công của ' + item.HoTen,
          label: 'Kết thúc phân công',
          fields: [],
          submit: () => api(path + '/teachers', 'PUT', { teacher: item.MaGV, active: false }),
        })}>Kết thúc</button>}
      </div>)}
    </Panel>
    <Panel title="Danh sách học viên" action={editable && <button className="secondary" onClick={addStudent}><Plus size={16} /> Thêm học viên</button>}>
      {editable && refs?.cohorts.length ? <div className="management-import management-cohort-import">
        <label>Lớp chuyên ngành
          <select multiple value={selectedCohorts} disabled={loadingCohorts || actions.busy}
            onChange={event => { setSelectedCohorts(Array.from(event.target.selectedOptions, option => option.value)); setCohortPreview(null) }}>
            {(refs?.cohorts ?? []).map(item => <option key={item.MaLopCN} value={item.MaLopCN}>{item.TenLop} · {item.KhoaTuyenSinh}</option>)}
          </select>
        </label>
        <button className="secondary" disabled={!selectedCohorts.length || loadingCohorts || actions.busy} onClick={() => void previewCohorts()}>
          {loadingCohorts ? 'Đang kiểm tra…' : 'Xem học viên sẽ thêm'}
        </button>
        <small>Chọn một hoặc nhiều lớp; học viên đã tham gia lớp học phần sẽ được đánh dấu.</small>
      </div> : null}
      {cohortPreview && <section className="management-preview">
        <h3>Học viên từ lớp chuyên ngành đã chọn</h3>
        {cohortPreview.map(item => <div className="management-row" key={item.MaHV}>
          <span>{item.MaHV}{item.HoTen && ' · ' + item.HoTen}</span><small>{previewLabels[item.KetQua]}</small>
        </div>)}
        <div className="management-actions">
          <button className="secondary" onClick={() => setCohortPreview(null)}>Bỏ danh sách</button>
          <button className="primary" disabled={actions.busy || !cohortPreview.some(item => item.KetQua === 'HOP_LE')
            || cohortPreview.some(item => item.KetQua === 'TRUNG' || item.KetQua === 'SAI_MA')}
            onClick={() => actions.run(async () => {
              await api(path + '/students/cohorts', 'POST', { cohorts: selectedCohorts, preview: false })
              setCohortPreview(null)
            }, 'Đã thêm học viên từ lớp chuyên ngành.')}>Xác nhận thêm</button>
        </div>
      </section>}
      {editable && <div className="management-import">
        <label className="secondary"><FileUp size={16} /> {loadingFile ? 'Đang đọc CSV…' : 'Nhập CSV'}
          <input className="management-file-input" type="file" accept=".csv,text/csv" disabled={loadingFile || actions.busy}
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void inspect(file) }} />
        </label>
        <small>CSV một cột MaHV, tối đa 500 mã.</small>
      </div>}
      <ErrorNotice message={inputError} />
      {preview && csv && <section className="management-preview">
        <h3>{csv.name}</h3>
        {preview.map(item => <div className="management-row" key={item.Dong}>
          <span>{item.MaHV}{item.HoTen && ' · ' + item.HoTen}</span><small>{previewLabels[item.KetQua]}</small>
        </div>)}
        <div className="management-actions">
          <button className="secondary" onClick={() => { setCsv(null); setPreview(null) }}>Bỏ danh sách</button>
          <button className="primary" disabled={actions.busy || !preview.some(item => item.KetQua === 'HOP_LE')
            || preview.some(item => item.KetQua === 'TRUNG' || item.KetQua === 'SAI_MA')}
            onClick={() => actions.run(async () => {
              await api(path + '/students', 'POST', { text: csv.text, preview: false })
              setCsv(null); setPreview(null)
            }, 'Đã thêm học viên từ CSV.')}>Xác nhận nhập</button>
        </div>
      </section>}
      {roster?.students.length === 0 && <p className="management-empty">Lớp chưa có học viên.</p>}
      {roster?.students.map(item => <div className="management-row" key={item.MaHV}>
        <span><strong>{item.HoTen}</strong><small>{item.MaHV} · {date(item.NgayVaoLop)}</small></span><Status value={item.TrangThai} />
        {editable && item.TrangThai === 'DANG_THAM_GIA' && <button className="small-button" onClick={() => actions.show({
          title: 'Cho ' + item.HoTen + ' rời lớp',
          label: 'Xác nhận rời lớp',
          fields: [],
          submit: () => api(path + '/students/' + item.MaHV, 'DELETE'),
        })}>Cho rời lớp</button>}
      </div>)}
    </Panel>
  </div>
}

function CatalogPanel({ refs, actions }: { refs: TrainingReference; actions: ManagementActions }) {
  const [section, setSection] = useState<'course' | 'program'>('course')
  const [programID, setProgramID] = useState('')
  const selected = refs.programs.find(item => item.MaCTDT === programID)
  const title = section === 'course' ? 'Học phần' : 'Chương trình đào tạo'
  function create() {
    if (section === 'course') {
      actions.show({
        title: 'Tạo học phần',
        label: 'Tạo học phần',
        fields: [
          { name: 'title', label: 'Tên học phần', maxLength: 150 },
          { name: 'department', label: 'Bộ môn', choices: refs.departments.map(item => ({ id: item.MaBoMon, label: item.TenBoMon })) },
          { name: 'credits', label: 'Số tín chỉ', type: 'number', min: 1, max: 255 },
        ],
        submit: form => api('/training/courses', 'POST', { title: val(form, 'title'), department: val(form, 'department'), credits: Number(val(form, 'credits')) }),
      })
      return
    }
    actions.show({
      title: 'Tạo chương trình đào tạo',
      label: 'Tạo chương trình',
      fields: [
        { name: 'title', label: 'Tên chương trình', maxLength: 150 },
        { name: 'major', label: 'Ngành học', maxLength: 100 },
        { name: 'credits', label: 'Tổng tín chỉ', type: 'number', min: 1, max: 32767 },
      ],
      submit: form => api('/training/programs', 'POST', { title: val(form, 'title'), major: val(form, 'major'), credits: Number(val(form, 'credits')) }),
    })
  }
  return <>
    <div className="management-tabs" aria-label="Nhóm danh mục">
      <button aria-pressed={section === 'course'} onClick={() => setSection('course')}>Học phần</button>
      <button aria-pressed={section === 'program'} onClick={() => setSection('program')}>Chương trình đào tạo</button>
    </div>
    <Panel title={title} action={<button className="primary" onClick={create}><Plus size={16} /> Tạo mới</button>}>
      {section === 'course' && refs.courses.map(item => <div className="management-row" key={item.MaHocPhan}>
        <span><strong>{item.TenHocPhan}</strong><small>{item.MaHocPhan} · {item.TenBoMon}</small></span><small>{item.SoTinChi} tín chỉ</small>
      </div>)}
      {section === 'program' && refs.programs.map(item => <button className="management-row" key={item.MaCTDT}
        aria-expanded={programID === item.MaCTDT} onClick={() => setProgramID(current => current === item.MaCTDT ? '' : item.MaCTDT)}>
        <span><strong>{item.TenCTDT}</strong><small>{item.MaCTDT} · {item.NganhHoc}</small></span><small>{item.TongTinChi} tín chỉ</small><ChevronRight size={16} />
      </button>)}
    </Panel>
    {section === 'program' && selected && <Panel title={'Học phần · ' + selected.TenCTDT} action={<button className="secondary"
      onClick={() => actions.show({
        title: 'Gán học phần vào chương trình',
        label: 'Lưu học phần',
        fields: [
          { name: 'course', label: 'Học phần', choices: refs.courses.map(item => ({ id: item.MaHocPhan, label: item.TenHocPhan })) },
          { name: 'term', label: 'Học kỳ dự kiến', type: 'number', min: 1, max: 255 },
          { name: 'required', label: 'Nhóm học phần', defaultValue: 'yes', choices: [{ id: 'yes', label: 'Bắt buộc' }, { id: 'no', label: 'Tự chọn' }] },
        ],
        submit: form => api('/training/programs/' + selected.MaCTDT + '/courses', 'PUT', {
          course: val(form, 'course'),
          term: Number(val(form, 'term')),
          required: val(form, 'required') === 'yes',
        }),
      })}>Gán học phần</button>}>
      {refs.programCourses.filter(item => item.MaCTDT === selected.MaCTDT).map(item => <div className="management-row" key={item.MaHocPhan}>
        <span>{refs.courses.find(course => course.MaHocPhan === item.MaHocPhan)?.TenHocPhan ?? item.MaHocPhan}</span>
        <small>Kỳ {item.HocKyDuKien} · {item.BatBuoc ? 'Bắt buộc' : 'Tự chọn'}</small>
      </div>)}
    </Panel>}
  </>
}

function CohortsPanel({ refs, actions }: { refs: TrainingReference; actions: ManagementActions }) {
  const [query, setQuery] = useState('')
  const [selectedCohort, setSelectedCohort] = useState('')
  const normalized = query.trim().toLocaleLowerCase('vi')
  const list = refs.cohorts.filter(item => !normalized || [item.TenLop, item.MaLopCN, item.KhoaTuyenSinh]
    .some(value => value.toLocaleLowerCase('vi').includes(normalized)))
  const programOptions = refs.programs.map(item => ({ id: item.MaCTDT, label: item.TenCTDT }))
  function createCohort() {
    actions.show({
      title: 'Tạo lớp chuyên ngành',
      label: 'Tạo lớp chuyên ngành',
      fields: [
        { name: 'title', label: 'Tên lớp', maxLength: 100 },
        { name: 'program', label: 'Chương trình', choices: programOptions },
        { name: 'cohort', label: 'Khóa tuyển sinh', maxLength: 20, pattern: 'K(57|58|59|60|61|62)' },
      ],
      submit: form => api('/training/cohorts', 'POST', { title: val(form, 'title'), program: val(form, 'program'), cohort: val(form, 'cohort') }),
    })
  }
  return <>
    <div className="management-page-heading">
      <h1>Lớp chuyên ngành</h1>
      <button className="primary" onClick={createCohort}><Plus size={17} /> Tạo lớp chuyên ngành</button>
    </div>
    <ErrorNotice message={actions.dialog ? '' : actions.error} />
    <p className="notice" role="status">{actions.notice}</p>
    <Panel title="Danh sách lớp chuyên ngành" action={<label className="search management-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label="Tìm lớp chuyên ngành" placeholder="Tên lớp, mã lớp hoặc khóa"
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>}>
      {list.length === 0 && <p className="management-empty">Chưa tìm thấy lớp chuyên ngành phù hợp.</p>}
      {list.map(item => {
        const program = refs.programs.find(p => p.MaCTDT === item.MaCTDT)?.TenCTDT ?? item.MaCTDT
        const students = refs.students.filter(student => student.MaLopCN === item.MaLopCN)
        return <div className="management-cohort-item" key={item.MaLopCN}>
          <span><strong>{item.TenLop}</strong><small>{item.MaLopCN} · {item.KhoaTuyenSinh} · {program}</small></span>
          <button className="secondary" onClick={() => setSelectedCohort(current => current === item.MaLopCN ? '' : item.MaLopCN)}>
            {selectedCohort === item.MaLopCN ? 'Ẩn học viên' : 'Quản lý học viên'} ({students.length})
          </button>
          {selectedCohort === item.MaLopCN && <div className="management-roster"><Panel title="Danh sách học viên" action={<button className="secondary" onClick={() => actions.show({
            title: 'Thêm học viên vào ' + item.TenLop,
            label: 'Thêm vào lớp chuyên ngành',
            note: 'Nếu học viên đang thuộc lớp chuyên ngành khác, lớp chuyên ngành của học viên sẽ được chuyển sang lớp này.',
            fields: [{ name: 'student', label: 'Học viên', choices: refs.students
              .filter(student => student.MaLopCN !== item.MaLopCN)
              .map(student => ({ id: student.MaHV, label: student.HoTen + ' · ' + student.MaHV + (student.TenLop ? ' · ' + student.TenLop : '') })) }],
            submit: form => api('/training/cohorts/' + item.MaLopCN + '/students', 'POST', { student: val(form, 'student') }),
          })}><Plus size={16} /> Thêm học viên</button>}>
            {students.length === 0 && <p className="management-empty">Lớp chuyên ngành chưa có học viên.</p>}
            {students.map(student => <div className="management-row" key={student.MaHV}>
              <span><strong>{student.HoTen}</strong><small>{student.MaHV}</small></span>
            </div>)}
          </Panel></div>}
        </div>
      })}
    </Panel>
  </>
}

function DepartmentsPanel({ refs }: { refs: TrainingReference }) {
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLocaleLowerCase('vi')
  const list = refs.departments.filter(item => !normalized || [item.TenBoMon, item.MaBoMon]
    .some(value => value.toLocaleLowerCase('vi').includes(normalized)))
  return <>
    <div className="management-page-heading"><h1>Bộ môn</h1></div>
    <Panel title="Danh sách bộ môn" action={<label className="search management-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label="Tìm bộ môn" placeholder="Tên hoặc mã bộ môn"
        value={query} onChange={event => setQuery(event.target.value)} />
    </label>}>
      {list.length === 0 && <p className="management-empty">Chưa tìm thấy bộ môn phù hợp.</p>}
      {list.map(item => {
        const courseCount = refs.courses.filter(course => course.MaBoMon === item.MaBoMon).length
        const teacherCount = refs.teachers.filter(teacher => teacher.MaBoMon === item.MaBoMon).length
        return <div className="management-row" key={item.MaBoMon}>
          <span><strong>{item.TenBoMon}</strong><small>{item.MaBoMon}</small></span>
          <small>{courseCount} học phần · {teacherCount} giảng viên</small>
        </div>
      })}
    </Panel>
  </>
}

function AdminWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  const [page, setPage] = useState<AdminPage>('dashboard')
  const [libraryPage, setLibraryPage] = useState<LibraryPage>('dashboard')
  const [libraryRevision, setLibraryRevision] = useState(0)
  const [termID, setTermID] = useState('')
  const [roomID, setRoomID] = useState('')
  const actions = useActions()

  const needsRefs = ['classes', 'terms', 'cohorts', 'departments', 'catalog'].includes(page)
  const adminReport = useRemote<AdminDashboardSummary>(page === 'dashboard' ? '/admin/dashboard' : null, actions.revision + libraryRevision)
  const refs = useRemote<TrainingReference>(needsRefs ? '/training/reference' : null, actions.revision)
  const term = termID || refs.data?.terms[0]?.KyHocID || ''
  const rooms = useRemote<Room[]>(page === 'classes' && term ? '/training/terms/' + term + '/classes' : null, actions.revision)
  const room = rooms.data?.find(item => item.LopHPID === roomID)
  const roster = useRemote<Roster>(room && page === 'classes' ? '/training/classes/' + roomID + '/roster' : null, actions.revision)

  useEffect(() => {
    if (adminReport.unauthorized || refs.unauthorized || rooms.unauthorized || roster.unauthorized) exit()
  }, [adminReport.unauthorized, exit, refs.unauthorized, rooms.unauthorized, roster.unauthorized])

  function navigate(next: AdminPage) {
    setPage(next)
    if (isLibraryPage(next)) setLibraryPage(next)
    if (next !== 'classes') setRoomID('')
  }

  function createTerm() {
    actions.show({
      title: 'Tạo học kỳ',
      label: 'Tạo học kỳ',
      fields: [
        { name: 'year', label: 'Năm bắt đầu năm học', type: 'number', min: 2000, max: 2100 },
        { name: 'number', label: 'Số kỳ', type: 'number', min: 1, max: 3 },
        { name: 'start', label: 'Ngày bắt đầu', type: 'date' },
        { name: 'end', label: 'Ngày kết thúc', type: 'date' },
      ],
      submit: async form => {
        const saved = await api<{ KyHocID: string }>('/training/terms', 'POST', {
          year: Number(val(form, 'year')),
          number: Number(val(form, 'number')),
          start: val(form, 'start'),
          end: val(form, 'end'),
        })
        setTermID(saved.KyHocID); setRoomID('')
      },
    })
  }

  function createRoom() {
    actions.show({
      title: 'Tạo lớp học phần',
      label: 'Tạo lớp',
      fields: [
        { name: 'code', label: 'Mã lớp', maxLength: 8, pattern: 'lp(57|58|59|60|61|62)_[0-9]{3}' },
        { name: 'course', label: 'Học phần', choices: refs.data?.courses.map(item => ({ id: item.MaHocPhan, label: item.TenHocPhan })) ?? [] },
      ],
      submit: async form => {
        const saved = await api<{ LopHPID: string }>('/training/classes', 'POST', {
          term,
          course: val(form, 'course'),
          code: val(form, 'code').toLowerCase(),
        })
        setRoomID(saved.LopHPID)
      },
    })
  }

  function changeStatus(status: string, title: string) {
    actions.show({
      title: title + ' ' + room!.MaLopHP,
      label: title,
      fields: [],
      submit: () => api('/training/classes/' + roomID + '/status', 'PATCH', { status }),
    })
  }

  const navigation = <>
    <nav aria-label="Tổng quan">
      <p>Tổng quan</p>
      <button type="button" aria-pressed={page === 'dashboard'} onClick={() => navigate('dashboard')}>
        <LayoutDashboard size={17} /> Dashboard
      </button>
    </nav>
    <nav aria-label="Kho tài liệu">
      <p>Kho tài liệu</p>
      <button type="button" aria-pressed={page === 'library'} onClick={() => navigate('library')}>
        <Folder size={17} /> Quản lý tài liệu
      </button>
      <button type="button" aria-pressed={page === 'trash'} onClick={() => navigate('trash')}>
        <Archive size={17} /> Thùng rác
      </button>
    </nav>
    <nav aria-label="Đào tạo">
      <p>Đào tạo</p>
      <button type="button" aria-pressed={page === 'classes'} onClick={() => navigate('classes')}>
        <Users size={17} /> Lớp học phần
      </button>
      <button type="button" aria-pressed={page === 'terms'} onClick={() => navigate('terms')}>
        <CalendarDays size={17} /> Học kỳ
      </button>
    </nav>
    <nav aria-label="Quản trị và danh mục">
      <p>Quản trị &amp; Danh mục</p>
      <button type="button" aria-pressed={page === 'users'} onClick={() => navigate('users')}>
        <ShieldCheck size={17} /> Người dùng
      </button>
      <button type="button" aria-pressed={page === 'cohorts'} onClick={() => navigate('cohorts')}>
        <GraduationCap size={17} /> Lớp chuyên ngành
      </button>
      <button type="button" aria-pressed={page === 'departments'} onClick={() => navigate('departments')}>
        <Building2 size={17} /> Bộ môn
      </button>
      <button type="button" aria-pressed={page === 'catalog'} onClick={() => navigate('catalog')}>
        <BookOpen size={17} /> Học phần &amp; CTĐT
      </button>
    </nav>
  </>

  const managementContent = !isLibraryPage(page) ? <main className="library-content management-main">
    {page === 'users' && <UsersPanel profile={profile} actions={actions} />}

    {page === 'classes' && <>
      <div className="management-page-heading">
        <h1>{room ? room.TenHocPhan : 'Lớp học phần'}</h1>
        {!roomID && <button className="primary" disabled={!term} onClick={createRoom}><Plus size={17} /> Tạo lớp</button>}
      </div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error || rooms.error || roster.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Đang tải dữ liệu đào tạo…</p>}
      {room && <>
        <button className="management-back breadcrumb-link" onClick={() => setRoomID('')}><ArrowLeft size={16} /> Danh sách lớp</button>
        <div className="management-context">
          <span>{room.MaLopHP}</span><Status value={room.TrangThai} />
          <div className="management-actions">
            {room.TrangThai === 'CHUAN_BI' && <button className="primary" onClick={() => changeStatus('MO', 'Mở lớp')}>Mở lớp</button>}
            {room.TrangThai === 'MO' && <button className="secondary" onClick={() => changeStatus('KET_THUC', 'Kết thúc lớp')}>Kết thúc lớp</button>}
            {['CHUAN_BI', 'MO'].includes(room.TrangThai) && <button className="secondary" onClick={() => changeStatus('HUY', 'Hủy lớp')}>Hủy lớp</button>}
          </div>
        </div>
        <ClassRoster key={room.LopHPID} room={room} roster={roster.data} refs={refs.data} actions={actions} />
      </>}
      {!room && refs.data && <>
        <label className="management-term">Học kỳ
          <select value={term} onChange={event => { setTermID(event.target.value); setRoomID('') }}>
            {refs.data.terms.map(item => <option value={item.KyHocID} key={item.KyHocID}>{termName(item)}</option>)}
          </select>
        </label>
        <Panel title="Danh sách lớp">
          {rooms.loading && !rooms.data && <p className="management-empty" role="status">Đang tải lớp học phần…</p>}
          {rooms.data?.length === 0 && <p className="management-empty">Học kỳ này chưa có lớp học phần.</p>}
          {rooms.data?.map(item => <button className="management-row" key={item.LopHPID} onClick={() => setRoomID(item.LopHPID)}>
            <span><strong>{item.TenHocPhan}</strong><small>{item.MaLopHP} · {item.SoGiangVien} giảng viên · {item.SoHocVien} học viên</small></span>
            <Status value={item.TrangThai} /><ChevronRight size={16} />
          </button>)}
        </Panel>
      </>}
    </>}

    {page === 'terms' && <>
      <div className="management-page-heading">
        <h1>Học kỳ</h1>
        <button className="primary" onClick={createTerm}><Plus size={17} /> Tạo học kỳ</button>
      </div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Đang tải học kỳ…</p>}
      {refs.data && <Panel title="Các học kỳ">
        {refs.data.terms.map(item => <button className="management-row" key={item.KyHocID}
          onClick={() => { setTermID(item.KyHocID); setRoomID(''); navigate('classes') }}>
          <span><strong>{termName(item)}</strong><small>{date(item.NgayBatDau)} đến {date(item.NgayKetThuc)}</small></span>
          <ChevronRight size={16} />
        </button>)}
      </Panel>}
    </>}

    {page === 'cohorts' && <>
      {refs.error && <ErrorNotice message={refs.error} />}
      {refs.loading && !refs.data && <p className="management-empty" role="status">Đang tải lớp chuyên ngành…</p>}
      {refs.data && <CohortsPanel refs={refs.data} actions={actions} />}
    </>}

    {page === 'departments' && <>
      {refs.error && <ErrorNotice message={refs.error} />}
      {refs.loading && !refs.data && <p className="management-empty" role="status">Đang tải bộ môn…</p>}
      {refs.data && <DepartmentsPanel refs={refs.data} />}
    </>}

    {page === 'catalog' && <>
      <div className="management-page-heading"><h1>Học phần &amp; Chương trình đào tạo</h1></div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Đang tải danh mục đào tạo…</p>}
      {refs.data && <CatalogPanel refs={refs.data} actions={actions} />}
    </>}
  </main> : undefined

  const roleLabel = profile.Role === 'training' ? 'Cán bộ đào tạo' : 'Quản trị viên'

  return <ManagementFrame role={roleLabel} profile={profile} exit={exit} navigation={navigation}>
    {page === 'dashboard' && adminReport.error && (
      <div className="management-nonblocking-notice">
        <ErrorNotice message={'Không tải được số liệu tổng quan toàn trường: ' + adminReport.error} />
      </div>
    )}
    <LibraryView
      profile={profile}
      exit={exit}
      page={libraryPage}
      onPageChange={next => navigate(next)}
      onRevisionChange={setLibraryRevision}
      hideSidebar
      departmentLabel="Kho toàn trường"
      adminSummary={adminReport.data ?? null}
      customPage={managementContent}
    />
    <FormDialog actions={actions} />
  </ManagementFrame>
}

export function ManagementWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  return <AdminWorkspace profile={profile} exit={exit} />
}
