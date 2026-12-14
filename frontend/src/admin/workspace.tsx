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
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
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
} from './pages/users-page'
import { api, date, dateTime, errorText, type AdminDashboardSummary, type CleanupHistoryItem, type Profile } from '../shared/api'
import { LibraryView, type LibraryPage } from '../shared/library/library-view'
import { useRemote } from '../shared/remote'
import { Brand, Dialog, ErrorNotice } from '../shared/ui/index'
import { uploadConfig } from '../shared/config'
import { ChatWorkspace } from '../shared/student-chat'
import '../shared/library/library.css'
import './management.css'
import { AdminNavigation } from './navigation'
import { FormDialog, ManagementFrame, Panel, Pagination, Status, pageItems, useActions, PAGE_SIZE } from './components/management-ui'
import { ClassRoster } from './components/class-roster'
import { CatalogPanel } from './pages/catalog-page'
import { CohortsPanel } from './pages/cohorts-page'
import { DepartmentsPanel } from './pages/departments-page'

type Term = { KyHocID: string; NamBatDau: number; KySo: number; NgayBatDau: string; NgayKetThuc: string }
export type Room = { LopHPID: string; MaLopHP: string; MaHocPhan: string; TenHocPhan: string; TrangThai: string; SoHocVien: number; SoGiangVien: number }
export type TrainingReference = {
  terms: Term[]
  courses: { MaHocPhan: string; TenHocPhan: string; SoTinChi: number; MaBoMon: string; TenBoMon: string }[]
  teachers: { MaGV: string; HoTen: string; MaBoMon: string }[]
  students: { MaHV: string; HoTen: string; MaLopCN: string | null; TenLop: string | null; KhoaTuyenSinh: string | null }[]
  departments: Department[]
  programs: { MaCTDT: string; TenCTDT: string; NganhHoc: string; TongTinChi: number }[]
  cohorts: (Cohort & { MaCTDT: string; KhoaTuyenSinh: string })[]
  programCourses: { MaCTDT: string; MaHocPhan: string; HocKyDuKien: number; BatBuoc: boolean }[]
}
export type Roster = {
  teachers: { MaGV: string; HoTen: string; ViTri: string; TrangThai: string }[]
  students: { MaHV: string; HoTen: string; NgayVaoLop: string; TrangThai: string }[]
}
export type Preview = { Dong: number; MaHV: string; HoTen?: string; KetQua: 'SAI_MA' | 'TRUNG' | 'DA_CO' | 'HOP_LE' }
type AdminPage = LibraryPage | 'classes' | 'terms' | 'users' | 'cohorts' | 'departments' | 'catalog' | 'chat'

const statuses: Record<string, string> = {
  CHUAN_BI: 'Chuáº©n bá»‹',
  MO: 'Äang má»Ÿ',
  KET_THUC: 'ÄÃ£ káº¿t thÃºc',
  HUY: 'ÄÃ£ há»§y',
  HIEU_LUC: 'Äang phá»¥ trÃ¡ch',
  DANG_THAM_GIA: 'Äang tham gia',
  DA_ROI_LOP: 'ÄÃ£ rá»i lá»›p',
}
export const previewLabels = {
  SAI_MA: 'MÃ£ sai hoáº·c tÃ i khoáº£n Ä‘Ã£ khÃ³a',
  TRUNG: 'TrÃ¹ng trong CSV',
  DA_CO: 'ÄÃ£ cÃ³ trong lá»›p',
  HOP_LE: 'CÃ³ thá»ƒ thÃªm',
}
export const val = (form: FormData, name: string) => String(form.get(name) ?? '')
const termName = (term: Term) => 'Ká»³ ' + term.KySo + ' Â· ' + term.NamBatDau + 'â€“' + (term.NamBatDau + 1)
const isLibraryPage = (value: AdminPage): value is LibraryPage => value === 'dashboard' || value === 'library' || value === 'trash'
function AdminWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  const [page, setPage] = useState<AdminPage>('dashboard')
  const [libraryPage, setLibraryPage] = useState<LibraryPage>('dashboard')
  const [libraryRevision, setLibraryRevision] = useState(0)
  const [termID, setTermID] = useState('')
  const [roomID, setRoomID] = useState('')
  const [roomsPage, setRoomsPage] = useState(1)
  const [termsPage, setTermsPage] = useState(1)
  const actions = useActions()

  const needsRefs = ['classes', 'terms', 'cohorts', 'departments', 'catalog'].includes(page)
  const adminReport = useRemote<AdminDashboardSummary>(page === 'dashboard' ? '/admin/dashboard' : null, actions.revision + libraryRevision)
  const cleanupHistory = useRemote<CleanupHistoryItem[]>(page === 'dashboard' ? '/admin/cleanup-history' : null, actions.revision + libraryRevision)
  const refs = useRemote<TrainingReference>(needsRefs ? '/training/reference' : null, actions.revision)
  const term = termID || refs.data?.terms[0]?.KyHocID || ''
  const rooms = useRemote<Room[]>(page === 'classes' && term ? '/training/terms/' + term + '/classes' : null, actions.revision)
  const room = rooms.data?.find(item => item.LopHPID === roomID)
  const roster = useRemote<Roster>(room && page === 'classes' ? '/training/classes/' + roomID + '/roster' : null, actions.revision)

  useEffect(() => {
    if (adminReport.unauthorized || cleanupHistory.unauthorized || refs.unauthorized || rooms.unauthorized || roster.unauthorized) exit()
  }, [adminReport.unauthorized, cleanupHistory.unauthorized, exit, refs.unauthorized, rooms.unauthorized, roster.unauthorized])

  function navigate(next: AdminPage) {
    setPage(next)
    if (isLibraryPage(next)) setLibraryPage(next)
    if (next !== 'classes') setRoomID('')
  }

  function createTerm() {
    actions.show({
      title: 'Táº¡o há»c ká»³',
      label: 'Táº¡o há»c ká»³',
      fields: [
        { name: 'year', label: 'NÄƒm báº¯t Ä‘áº§u nÄƒm há»c', type: 'number', min: 2000, max: 2100 },
        { name: 'number', label: 'Sá»‘ ká»³', type: 'number', min: 1, max: 3 },
        { name: 'start', label: 'NgÃ y báº¯t Ä‘áº§u', type: 'date' },
        { name: 'end', label: 'NgÃ y káº¿t thÃºc', type: 'date' },
      ],
      submit: async form => {
        const saved = await api<{ KyHocID: string }>('/training/terms', 'POST', {
          year: Number(val(form, 'year')),
          number: Number(val(form, 'number')),
          start: val(form, 'start'),
          end: val(form, 'end'),
        })
        setTermID(saved.KyHocID); setRoomID(''); setRoomsPage(1)
      },
    })
  }

  function createRoom() {
    actions.show({
      title: 'Táº¡o lá»›p há»c pháº§n',
      label: 'Táº¡o lá»›p',
      fields: [
        { name: 'code', label: 'MÃ£ lá»›p', maxLength: 8, pattern: 'lp(57|58|59|60|61|62)_[0-9]{3}' },
        { name: 'course', label: 'Há»c pháº§n', choices: refs.data?.courses.map(item => ({ id: item.MaHocPhan, label: item.TenHocPhan })) ?? [] },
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

  const navigation = <AdminNavigation page={page} onNavigate={navigate} />

  const managementContent = !isLibraryPage(page) ? <main key={page} className="library-content management-main page-transition">
    {page === 'chat' && <ChatWorkspace />}
    {page === 'users' && <UsersPanel profile={profile} actions={actions} />}

    {page === 'classes' && <>
      <div className="management-page-heading">
        <h1>{room ? room.TenHocPhan : 'Lá»›p há»c pháº§n'}</h1>
        {!roomID && <button className="primary" disabled={!term} onClick={createRoom}><Plus size={17} /> Táº¡o lá»›p</button>}
      </div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error || rooms.error || roster.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Äang táº£i dá»¯ liá»‡u Ä‘Ã o táº¡oâ€¦</p>}
      {room && <>
        <button className="management-back breadcrumb-link" onClick={() => setRoomID('')}><ArrowLeft size={16} /> Danh sÃ¡ch lá»›p</button>
        <div className="management-context">
          <span>{room.MaLopHP}</span><Status value={room.TrangThai} />
          <div className="management-actions">
            {room.TrangThai === 'CHUAN_BI' && <button className="primary" onClick={() => changeStatus('MO', 'Má»Ÿ lá»›p')}>Má»Ÿ lá»›p</button>}
            {room.TrangThai === 'MO' && <button className="secondary" onClick={() => changeStatus('KET_THUC', 'Káº¿t thÃºc lá»›p')}>Káº¿t thÃºc lá»›p</button>}
            {['CHUAN_BI', 'MO'].includes(room.TrangThai) && <button className="secondary" onClick={() => changeStatus('HUY', 'Há»§y lá»›p')}>Há»§y lá»›p</button>}
          </div>
        </div>
        <ClassRoster key={room.LopHPID} room={room} roster={roster.data} refs={refs.data} actions={actions} />
      </>}
      {!room && refs.data && <>
        <label className="management-term">Há»c ká»³
          <select value={term} onChange={event => { setTermID(event.target.value); setRoomID(''); setRoomsPage(1) }}>
            {refs.data.terms.map(item => <option value={item.KyHocID} key={item.KyHocID}>{termName(item)}</option>)}
          </select>
        </label>
        <Panel title="Danh sÃ¡ch lá»›p">
          {rooms.loading && !rooms.data && <p className="management-empty" role="status">Äang táº£i lá»›p há»c pháº§nâ€¦</p>}
          {rooms.data?.length === 0 && <p className="management-empty">Há»c ká»³ nÃ y chÆ°a cÃ³ lá»›p há»c pháº§n.</p>}
          {pageItems(rooms.data ?? [], roomsPage).map(item => <button className="management-row" key={item.LopHPID} onClick={() => setRoomID(item.LopHPID)}>
            <span><strong>{item.TenHocPhan}</strong><small>{item.MaLopHP} Â· {item.SoGiangVien} giáº£ng viÃªn Â· {item.SoHocVien} há»c viÃªn</small></span>
            <Status value={item.TrangThai} /><ChevronRight size={16} />
          </button>)}
          <Pagination page={roomsPage} total={rooms.data?.length ?? 0} onChange={setRoomsPage} />
        </Panel>
      </>}
    </>}

    {page === 'terms' && <>
      <div className="management-page-heading">
        <h1>Há»c ká»³</h1>
        <button className="primary" onClick={createTerm}><Plus size={17} /> Táº¡o há»c ká»³</button>
      </div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Äang táº£i há»c ká»³â€¦</p>}
      {refs.data && <Panel title="CÃ¡c há»c ká»³">
        {pageItems(refs.data.terms, termsPage).map(item => <button className="management-row" key={item.KyHocID}
          onClick={() => { setTermID(item.KyHocID); setRoomID(''); setRoomsPage(1); navigate('classes') }}>
          <span><strong>{termName(item)}</strong><small>{date(item.NgayBatDau)} Ä‘áº¿n {date(item.NgayKetThuc)}</small></span>
          <ChevronRight size={16} />
        </button>)}
        <Pagination page={termsPage} total={refs.data.terms.length} onChange={setTermsPage} />
      </Panel>}
    </>}

    {page === 'cohorts' && <>
      {refs.error && <ErrorNotice message={refs.error} />}
      {refs.loading && !refs.data && <p className="management-empty" role="status">Äang táº£i lá»›p chuyÃªn ngÃ nhâ€¦</p>}
      {refs.data && <CohortsPanel refs={refs.data} actions={actions} />}
    </>}

    {page === 'departments' && <>
      {refs.error && <ErrorNotice message={refs.error} />}
      {refs.loading && !refs.data && <p className="management-empty" role="status">Äang táº£i bá»™ mÃ´nâ€¦</p>}
      {refs.data && <DepartmentsPanel refs={refs.data} />}
    </>}

    {page === 'catalog' && <>
      <div className="management-page-heading"><h1>Há»c pháº§n &amp; ChÆ°Æ¡ng trÃ¬nh Ä‘Ã o táº¡o</h1></div>
      <ErrorNotice message={(actions.dialog ? '' : actions.error) || refs.error} />
      <p className="notice" role="status">{actions.notice}</p>
      {refs.loading && !refs.data && <p className="management-empty" role="status">Äang táº£i danh má»¥c Ä‘Ã o táº¡oâ€¦</p>}
      {refs.data && <CatalogPanel refs={refs.data} actions={actions} />}
    </>}
  </main> : undefined

  const roleLabel = profile.Role === 'training' ? 'CÃ¡n bá»™ Ä‘Ã o táº¡o' : 'Quáº£n trá»‹ viÃªn'

  return <ManagementFrame role={roleLabel} profile={profile} exit={exit} navigation={navigation}>
    {page === 'dashboard' && adminReport.error && (
      <div className="management-nonblocking-notice">
        <ErrorNotice message={'KhÃ´ng táº£i Ä‘Æ°á»£c sá»‘ liá»‡u tá»•ng quan toÃ n trÆ°á»ng: ' + adminReport.error} />
      </div>
    )}
    {page === 'dashboard' && cleanupHistory.data && cleanupHistory.data.length > 0 && (
      <section className="management-nonblocking-notice" aria-label="Lịch sử tự động dọn dẹp">
        <h2>Tài liệu đã tự động xóa</h2>
        {cleanupHistory.error && <ErrorNotice message={cleanupHistory.error} />}
        <ul>{cleanupHistory.data.map(item => (
          <li key={item.TaiLieuID + item.XoaCungLuc}>
            <strong>{item.TieuDe}</strong> · {item.TenHocPhan ?? item.MaHocPhan ?? 'Không rõ học phần'}
            {' — '}{item.LyDo === 'QUA_HAN_LUU_TRU' ? 'Quá hạn lưu trữ' : 'Quá hạn thùng rác'}
            {' — '}{dateTime(item.XoaCungLuc)} · {item.SoTep} tệp
          </li>
        ))}</ul>
      </section>
    )}
    <LibraryView
      profile={profile}
      exit={exit}
      page={libraryPage}
      onPageChange={next => navigate(next)}
      onRevisionChange={setLibraryRevision}
      hideSidebar
      departmentLabel="Kho toÃ n trÆ°á»ng"
      adminSummary={adminReport.data ?? null}
      customPage={managementContent}
    />
    <FormDialog actions={actions} />
  </ManagementFrame>
}

export function ManagementWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  return <AdminWorkspace profile={profile} exit={exit} />
}



