import { ArrowLeft, ChevronRight, Download, Eye, FileText, Folder, LayoutDashboard, LogOut, MessageCircle, Search, UserRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, dateTime, errorText, kinds, type Profile } from '../shared/api'
import { useRemote } from '../shared/remote'
import { Brand, ErrorNotice, PreviewLink } from '../shared/ui'
import { downloadConfig } from '../shared/config'
import '../shared/library.css'
import './student.css'
import { StudentDashboard, type StudentOverview } from './student-dashboard'
import { ChatWorkspace } from '../shared/student-chat'

type Class = {
  LopHPID: string; MaLopHP: string; MaHocPhan: string; TenHocPhan: string
  NamBatDau: number; KySo: number; TrangThai: string; CoTheDuyetHocLieu: boolean
}
type Bundle = { TaiLieuID: string; TenBoTaiLieu: string; LoaiTaiLieu: number; SoTep: number }
type FileEntry = {
  TepTaiLieuID: string; TenTepGoc: string; TenMucTep: string; SoPhienBan: number
  MimeType: string; ChoPhepTaiXuong: boolean
}
type Detail = Bundle & {
  MaLopHP: string; TenHocPhan: string; HetHanLuc: string; MoTa: string | null
  MaChuDe: string; TenChuDe: string; HoTenNguoiTao: string | null; files: FileEntry[]
}
type SearchResult = Pick<Bundle, 'TaiLieuID' | 'TenBoTaiLieu'> & Pick<FileEntry, 'TepTaiLieuID' | 'TenTepGoc' | 'ChoPhepTaiXuong'> & {
  LopHPID: string; SoLopDangChiaSe: number; TongKetQua: number
}
type StudentProfile = Profile & { MaHV: string; TenLopChuyenNganh: string | null }
type Page = 'dashboard' | 'classes' | 'search' | 'chat' | 'profile'
type Selection = { room: string; material: string }
const termKey = (room: Class) => room.NamBatDau + '-' + room.KySo
const termName = (room: Class) => 'Kỳ ' + room.KySo + ' · ' + room.NamBatDau + '–' + (room.NamBatDau + 1)
const supportedPreview = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
const pageSize = 20

function FileRow({ file, room, selected, selectMode, selectionDisabled, onSelect, onLongPress }: {
  file: FileEntry; room: string; selected: boolean; selectMode: boolean; selectionDisabled: boolean
  onSelect: (checked: boolean) => void; onLongPress: () => void
}) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressFired = useRef(false)
  const clearPressTimer = () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
    pressTimer.current = null
  }
  useEffect(() => () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current)
  }, [])
  const endpoint = '/api/student/classes/' + room + '/files/' + file.TepTaiLieuID
  const name = file.TenTepGoc || file.TenMucTep
  const canPreview = supportedPreview.has(file.MimeType)
  return <li className={'student-row student-file-row' + (selectMode ? ' is-selecting' : '')}
    onPointerDown={() => {
      longPressFired.current = false
      if (!selectMode) pressTimer.current = window.setTimeout(() => {
        longPressFired.current = true
        onLongPress()
      }, 550)
    }}
    onPointerUp={clearPressTimer} onPointerCancel={clearPressTimer} onPointerLeave={clearPressTimer}
    onContextMenu={event => {
      event.preventDefault(); clearPressTimer()
      if (!selectMode && !longPressFired.current) {
        longPressFired.current = true
        onLongPress()
      }
    }}>
    {selectMode && file.ChoPhepTaiXuong ? <label className="student-file-check">
      <input type="checkbox" checked={selected} disabled={!selected && selectionDisabled}
        aria-label={'Chọn ' + name} onChange={event => onSelect(event.target.checked)} />
    </label> : selectMode ? <span aria-hidden="true" /> : null}
    <span className="student-file-symbol" aria-hidden="true">
      <FileText size={19} />
      {canPreview && file.MimeType.startsWith('image/') &&
        <img src={endpoint + '/view'} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} />}
    </span>
    <span><strong>{name}</strong>
      <small>Bản {file.SoPhienBan} · {file.ChoPhepTaiXuong ? 'Xem và tải' : 'Chỉ xem'}</small>
      {!canPreview && !file.ChoPhepTaiXuong && <small>Định dạng chưa hỗ trợ xem trực tuyến.</small>}
    </span>
    <div className="student-file-actions">
      {canPreview && <PreviewLink className="small-button" href={endpoint + '/view'} title={name}><Eye size={15} /> Xem</PreviewLink>}
      {file.ChoPhepTaiXuong && <a className="small-button" href={endpoint + '/download'} download><Download size={15} /> Tải xuống</a>}
    </div>
  </li>
}

export function StudentWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  const [page, setPage] = useState<Page>('dashboard')
  const [room, setRoom] = useState('')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<string[]>([])
  const [selectionMode, setSelectionMode] = useState(false)
  const [downloadingFiles, setDownloadingFiles] = useState(false)
  const [term, setTerm] = useState('')
  const [query, setQuery] = useState('')
  const [courseFilter, setCourseFilter] = useState('')
  const [roomFilter, setRoomFilter] = useState('')
  const [topicFilter, setTopicFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [searchPage, setSearchPage] = useState(1)
  const [submitted, setSubmitted] = useState<string | null>(null)
  const [visit, setVisit] = useState(0)
  const [failure, setFailure] = useState('')
  const savedScroll = useRef(0)
  const restoring = useRef(false)
  const classes = useRemote<Class[]>('/student/classes', visit)
  const dash = useRemote<StudentOverview>(page === 'dashboard' ? '/student/dashboard' : null, visit)
  const account = useRemote<StudentProfile>(page === 'profile' ? '/student/profile' : null, visit)
  const bundles = useRemote<Bundle[]>(page === 'classes' && room ? '/student/classes/' + room + '/materials' : null, visit)
  const detail = useRemote<Detail>(selection ? '/student/classes/' + selection.room + '/materials/' + selection.material : null, visit)
  const topics = useRemote<{ MaChuDe: string; TenChuDe: string }[]>(
    page === 'search' && courseFilter ? '/student/topics?' + new URLSearchParams({
      course: courseFilter, ...(roomFilter ? { room: roomFilter } : {}),
    }) : null, visit,
  )
  const results = useRemote<SearchResult[]>(page === 'search' && submitted !== null ?
    '/student/search?' + submitted + '&page=' + searchPage : null, visit)
  const expired = [classes, dash, account, bundles, detail, topics, results].some(result => result.unauthorized)
  useEffect(() => { if (expired) exit() }, [exit, expired])
  useLayoutEffect(() => {
    window.scrollTo(0, restoring.current ? savedScroll.current : 0)
    restoring.current = false
  }, [page, room, selection])
  const allClasses = classes.data ?? []
  const terms = [...new Map(allClasses.map(item => [termKey(item), item])).values()]
  const currentTerm = allClasses.find(item => item.TrangThai === 'MO') ?? allClasses[0]
  const selectedTerm = term || (currentTerm ? termKey(currentTerm) : '')
  const activeRoom = allClasses.find(item => item.LopHPID === room)
  const courses = [...new Map(allClasses.map(item => [item.MaHocPhan, item])).values()]
  const searchTotal = results.data?.[0]?.TongKetQua ?? 0
  const downloadableFiles = detail.data?.files.filter(file => file.ChoPhepTaiXuong) ?? []
  const heading = { dashboard: 'Dashboard', classes: 'Lớp của tôi', search: 'Tìm tài liệu', chat: 'Hỏi đáp tài liệu', profile: 'Hồ sơ của tôi' }[page]
  const initials = profile.HoTen.trim().split(/\s+/).slice(-2).map(name => name[0]).join('').toUpperCase()

  function navigate(next: Page) { setPage(next); setRoom(''); setSelection(null); setSelectedFiles([]); setSelectionMode(false); setFailure(''); setVisit(value => value + 1) }
  function openMaterial(roomId: string, material: string) {
    savedScroll.current = window.scrollY
    setSelectedFiles([]); setSelectionMode(false); setFailure('')
    setSelection({ room: roomId, material })
    setVisit(value => value + 1)
  }
  function back() { restoring.current = true; setSelection(null); setSelectedFiles([]); setSelectionMode(false) }
  function beginFileSelection(file: FileEntry) {
    if (!file.ChoPhepTaiXuong) {
      window.alert('Tệp này chỉ được phép xem. Giảng viên không cho phép tải xuống.')
      return
    }
    setSelectionMode(true)
    setSelectedFiles(current => current.includes(file.TepTaiLieuID) ? current : [...current, file.TepTaiLieuID])
  }
  function cancelFileSelection() { setSelectedFiles([]); setSelectionMode(false) }
  function selectFile(file: FileEntry, checked: boolean) {
    setFailure('')
    if (!checked) { setSelectedFiles(current => current.filter(id => id !== file.TepTaiLieuID)); return }
    if (selectedFiles.includes(file.TepTaiLieuID)) return
    if (selectedFiles.length >= downloadConfig.maxFilesPerBatch) {
      setFailure(`Ch\u1ecdn t\u1ed1i \u0111a ${downloadConfig.maxFilesPerBatch} t\u00e0i li\u1ec7u m\u1ed7i l\u1ea7n.`)
      return
    }
    setSelectedFiles(current => [...current, file.TepTaiLieuID])
  }
  async function downloadSelectedFiles() {
    if (!selection || !detail.data || !selectedFiles.length || downloadingFiles) return
    setDownloadingFiles(true); setFailure('')
    try {
      const response = await fetch(`/api/student/classes/${selection.room}/materials/${selection.material}/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Kho-Action': '1' },
        body: JSON.stringify({ files: selectedFiles }),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => null)
        throw new Error(typeof result?.detail === 'string' ? result.detail : 'Kh\u00f4ng th\u1ec3 t\u1ea3i c\u00e1c t\u00e0i li\u1ec7u \u0111\u00e3 ch\u1ecdn.')
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      const filename = (detail.data.TenBoTaiLieu || 'tai-lieu').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim()
      anchor.href = url; anchor.download = (filename || 'tai-lieu') + '.zip'
      document.body.append(anchor); anchor.click(); anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setSelectedFiles([]); setSelectionMode(false)
    } catch (error) { setFailure(errorText(error)) }
    finally { setDownloadingFiles(false) }
  }
  function downloadSelectedSeparately() {
    if (!selection || !detail.data || !selectedFiles.length || downloadingFiles) return
    const selected = detail.data.files.filter(file => selectedFiles.includes(file.TepTaiLieuID) && file.ChoPhepTaiXuong)
    selected.forEach(file => {
      const anchor = document.createElement('a')
      anchor.href = `/api/student/classes/${selection.room}/files/${file.TepTaiLieuID}/download`
      anchor.download = file.TenTepGoc || file.TenMucTep || 'tai-lieu'
      document.body.append(anchor); anchor.click(); anchor.remove()
    })
    setSelectedFiles([]); setSelectionMode(false)
  }
  async function logout() {
    setFailure('')
    try { await api('/session', 'DELETE'); exit() }
    catch (error) { setFailure(errorText(error)) }
  }
  function search() {
    setSubmitted(new URLSearchParams(Object.fromEntries(Object.entries({
      q: query.trim(), room: roomFilter, course: courseFilter, topic: topicFilter, kind: typeFilter,
    }).filter(([, value]) => value !== ''))).toString())
    setSearchPage(1)
  }

  return <div className="library-frame student-frame">
    <div className="library-layout">
      <aside className="library-sidebar">
        <div className="library-sidebar-brand"><button className="sidebar-brand-button" onClick={() => navigate('dashboard')} aria-label="Về trang chủ"><Brand /></button></div>
        <nav aria-label="Điều hướng học viên">
          <button type="button" aria-pressed={page === 'dashboard'} onClick={() => navigate('dashboard')}><LayoutDashboard size={17} /> Dashboard</button>
          <button type="button" aria-pressed={page === 'classes'} onClick={() => navigate('classes')}><Folder size={17} /> Lớp của tôi</button>
          <button type="button" aria-pressed={page === 'search'} onClick={() => navigate('search')}><Search size={17} /> Tìm tài liệu</button>
          <button type="button" aria-pressed={page === 'chat'} onClick={() => navigate('chat')}><MessageCircle size={17} /> Hỏi đáp tài liệu</button>
        </nav>
        <div className="sidebar-footer student-sidebar-footer">
          <button className="student-account-button" title={profile.HoTen} aria-label="Hồ sơ của tôi" aria-pressed={page === 'profile'}
            onClick={() => navigate('profile')}><span className="avatar">{initials || <UserRound size={18} />}</span><span>{profile.HoTen}</span></button>
        </div>
      </aside>
      <main key={`${page}-${selection?.room ?? ''}-${selection?.material ?? ''}`} className={'library-content library-region page-transition student-content' + (page === 'dashboard' && !selection ? ' student-dashboard-content' : '')}>
        <ErrorNotice message={failure} />
        {selection ? <>
          <button className="student-back breadcrumb-link" onClick={back}><ArrowLeft size={16} /> {activeRoom?.TenHocPhan ?? heading}</button>
          <ErrorNotice message={detail.error} />
          {detail.loading && <p role="status" className="student-loading">Đang mở tài liệu…</p>}
          {detail.data && <>
            <h1>{detail.data.TenBoTaiLieu}</h1>
            <div className="student-material-layout">
              <aside className="student-panel student-material-info">
                <h2>Thông tin bộ tài liệu</h2>
                <dl>
                  <dt>Mã tài liệu</dt><dd>{detail.data.TaiLieuID}</dd>
                  <dt>Người tạo</dt><dd>{detail.data.HoTenNguoiTao || 'Chưa có thông tin'}</dd>
                  <dt>Học phần</dt><dd>{detail.data.TenHocPhan}</dd>
                  <dt>Chủ đề</dt><dd>{detail.data.TenChuDe || 'Chưa phân chủ đề'}</dd>
                  <dt>Loại tài liệu</dt><dd>{detail.data.LoaiTaiLieu === 0 ? 'Slide' : kinds[detail.data.LoaiTaiLieu]}</dd>
                  <dt>Lớp học phần</dt><dd>{detail.data.MaLopHP}</dd>
                  <dt>Được xem đến</dt><dd>{dateTime(detail.data.HetHanLuc)}</dd>
                </dl>
                <div className="student-description"><strong>Mô tả</strong><p>{detail.data.MoTa || 'Chưa có mô tả.'}</p></div>
              </aside>
              <section className="student-panel student-material-files">
                <header className="student-files-head">
                  <div><h2>Tệp trong bộ</h2><span>{detail.data.files.length} tệp</span></div>
                  {selectionMode && <div className="student-bulk-actions">
                    <small>{selectedFiles.length} đã chọn · {downloadableFiles.length} tệp có thể tải</small>
                    <button className="primary" type="button" disabled={!selectedFiles.length || downloadingFiles}
                      onClick={() => void downloadSelectedFiles()}>
                      <Download size={16} /> {downloadingFiles ? 'Đang đóng gói…' : `Tải ZIP (${selectedFiles.length})`}
                    </button>
                    <button className="small-button" type="button" disabled={!selectedFiles.length || downloadingFiles}
                      onClick={downloadSelectedSeparately}>
                      <Download size={16} /> Tải riêng từng tệp
                    </button>
                    <button className="small-button" type="button" disabled={downloadingFiles} onClick={cancelFileSelection}>Hủy</button>
                  </div>}
                </header>
                {!detail.data.files.length && <p className="student-loading">Bộ tài liệu chưa có tệp.</p>}
                {selectionMode && !!detail.data.files.length && <p className="student-selection-hint">Đã bật chọn tệp. Tích chọn tối đa {downloadConfig.maxFilesPerBatch} tệp; chọn ZIP hoặc tải riêng.</p>}
                <ul>{detail.data.files.map(file => <FileRow key={file.TepTaiLieuID} file={file} room={selection.room}
                  selected={selectedFiles.includes(file.TepTaiLieuID)}
                  selectMode={selectionMode}
                  selectionDisabled={selectedFiles.length >= downloadConfig.maxFilesPerBatch && !selectedFiles.includes(file.TepTaiLieuID)}
                  onSelect={checked => selectFile(file, checked)} onLongPress={() => beginFileSelection(file)} />)}</ul>
              </section>
            </div>
          </>}
        </> : <>
          {activeRoom && page === 'classes' && <button className="student-back breadcrumb-link" onClick={() => setRoom('')}><ArrowLeft size={16} /> Lớp của tôi</button>}
          {page !== 'dashboard' && page !== 'chat' && <div className="student-heading"><h1>{page === 'classes' && activeRoom ? activeRoom.TenHocPhan : heading}</h1>
            {page === 'classes' && !room && terms.length > 0 && <select aria-label="Học kỳ" value={selectedTerm} onChange={event => setTerm(event.target.value)}>
              {terms.map(item => <option key={termKey(item)} value={termKey(item)}>{termName(item)}</option>)}
            </select>}
          </div>}
          {page === 'dashboard' && <StudentDashboard data={dash.data} loading={dash.loading} error={dash.error}
            openMaterial={openMaterial} search={() => navigate('search')}
            openClass={id => { setPage('classes'); setRoom(id); setSelection(null); setFailure(''); setVisit(value => value + 1) }} />}
          {page === 'classes' && <>
            <ErrorNotice message={classes.error || bundles.error} />
            {classes.loading && <p className="student-loading" role="status">Đang tải lớp học phần…</p>}
            {!room && classes.data && <section className="student-class-grid" aria-label="Danh sách lớp học phần">
              {allClasses.filter(item => termKey(item) === selectedTerm).map(item => <button type="button"
                disabled={!item.CoTheDuyetHocLieu} className="student-class" key={item.LopHPID} onClick={() => setRoom(item.LopHPID)}>
                <Folder size={19} /><span><strong>{item.TenHocPhan}</strong><small>{item.MaLopHP} · {item.TrangThai === 'MO' ? 'Đang học'
                  : item.TrangThai === 'KET_THUC' ? 'Đã kết thúc' : 'Chưa mở tài liệu'}</small></span><ChevronRight size={16} />
              </button>)}
              {!allClasses.length && <p className="muted">Bạn chưa có lớp học phần.</p>}
            </section>}
            {room && <section className="student-panel">
              <h2>Tài liệu được chia sẻ <span>{activeRoom?.MaLopHP}</span></h2>
              {bundles.loading && !bundles.data && <p className="student-loading" role="status">Đang tải tài liệu…</p>}
              {bundles.data?.length === 0 && <p className="student-loading">Lớp chưa có bộ tài liệu còn hiệu lực.</p>}
              {bundles.data?.map(item => <button className="student-row" key={item.TaiLieuID} onClick={() => openMaterial(room, item.TaiLieuID)}>
                <FileText size={19} /><span><strong>{item.TenBoTaiLieu}</strong><small>{kinds[item.LoaiTaiLieu]} · {item.SoTep} tệp</small></span><ChevronRight size={16} />
              </button>)}
            </section>}
          </>}
          {page === 'search' && <>
            <form className="student-search" onSubmit={event => { event.preventDefault(); search() }}>
              <label className="search"><Search size={18} /><input type="search" aria-label="Tên bộ hoặc tên tệp"
                value={query} maxLength={100} onChange={event => setQuery(event.target.value)} placeholder="Tìm tên bộ hoặc tên tệp" /></label>
              <button className="primary" type="submit">Tìm tài liệu</button>
              <div className="student-filters">
                <label>Lớp<select value={roomFilter} onChange={event => { setRoomFilter(event.target.value); setTopicFilter('') }}>
                  <option value="">Tất cả lớp</option>{allClasses.filter(item => !courseFilter || item.MaHocPhan === courseFilter).map(item =>
                    <option value={item.LopHPID} key={item.LopHPID}>{item.MaLopHP} · {termName(item)}</option>)}
                </select></label>
                <label>Học phần<select value={courseFilter} onChange={event => { setCourseFilter(event.target.value); setRoomFilter(''); setTopicFilter('') }}>
                  <option value="">Tất cả học phần</option>{courses.map(item => <option key={item.MaHocPhan} value={item.MaHocPhan}>{item.TenHocPhan}</option>)}
                </select></label>
                {courseFilter && <label>Chủ đề<select value={topicFilter} onChange={event => setTopicFilter(event.target.value)}>
                  <option value="">Tất cả chủ đề</option>{topics.data?.map(item => <option key={item.MaChuDe} value={item.MaChuDe}>{item.TenChuDe}</option>)}
                </select></label>}
                <label>Loại tài liệu<select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
                  <option value="">Tất cả loại</option>{kinds.map((kind, index) => <option key={kind} value={index}>{kind}</option>)}
                </select></label>
              </div>
            </form>
            <ErrorNotice message={results.error || topics.error} />
            {submitted !== null && <section className="student-panel" aria-busy={results.loading}>
              <h2>Kết quả tìm kiếm <span>{results.data ? searchTotal + ' tệp' : ''}</span></h2>
              {results.loading && !results.data && <p className="student-loading" role="status">Đang tìm tài liệu…</p>}
              {results.data?.length === 0 && <p className="student-loading">Chưa có tài liệu khớp với bộ lọc.</p>}
              {results.data?.map(item => <button className="student-row" key={item.TepTaiLieuID}
                onClick={() => openMaterial(item.LopHPID, item.TaiLieuID)}>
                <FileText size={19} /><span><strong>{item.TenTepGoc}</strong><small>{item.TenBoTaiLieu}
                  {' · '}{allClasses.find(room => room.LopHPID === item.LopHPID)?.MaLopHP ?? item.LopHPID}
                  {item.SoLopDangChiaSe > 1 ? ' · ' + item.SoLopDangChiaSe + ' lớp' : ''}</small></span><ChevronRight size={16} />
              </button>)}
              {(searchPage > 1 || searchTotal > pageSize) && <div className="student-pagination">
                <button className="small-button" disabled={searchPage <= 1 || results.loading} onClick={() => setSearchPage(searchPage - 1)}>Trang trước</button>
                <span>Trang {searchPage}</span>
                <button className="small-button" disabled={searchPage * pageSize >= searchTotal || results.loading} onClick={() => setSearchPage(searchPage + 1)}>Trang sau</button>
              </div>}
            </section>}
          </>}
          {page === 'chat' && <ChatWorkspace />}
          {page === 'profile' && <>
            <ErrorNotice message={account.error} />
            {account.loading && <p className="student-loading" role="status">Đang tải hồ sơ…</p>}
            {account.data && <section className="student-panel student-profile">
              <h2><UserRound size={18} /> {account.data.HoTen}</h2>
              <dl><dt>Mã học viên</dt><dd>{account.data.MaHV}</dd><dt>Tên đăng nhập</dt><dd>{account.data.Username}</dd>
                <dt>Lớp chuyên ngành</dt><dd>{account.data.TenLopChuyenNganh ?? 'Chưa cập nhật'}</dd></dl>
            </section>}
            <button className="secondary student-logout" onClick={logout}><LogOut size={17} /> Đăng xuất</button>
          </>}
        </>}
      </main>
    </div>
  </div>
}
