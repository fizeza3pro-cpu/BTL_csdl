import { ArrowLeft, ChevronRight, Download, Eye, FileText, Folder, LogOut, Search, UserRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, dateTime, errorText, kinds, type Profile } from '../shared/api'
import { useRemote } from '../shared/remote'
import { Brand, ErrorNotice, PreviewLink } from '../shared/ui/index'
import { downloadConfig } from '../shared/config'
import '../shared/library/library.css'
import './student.css'
import { StudentDashboard, type StudentOverview } from './pages/dashboard-page'
import { ChatWorkspace } from '../shared/student-chat'
import { StudentNavigation } from './navigation'
import { FileRow } from './components/file-row'

type Class = {
  LopHPID: string; MaLopHP: string; MaHocPhan: string; TenHocPhan: string
  NamBatDau: number; KySo: number; TrangThai: string; CoTheDuyetHocLieu: boolean
}
type Bundle = { TaiLieuID: string; TenBoTaiLieu: string; LoaiTaiLieu: number; SoTep: number }
export type FileEntry = {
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
const termName = (room: Class) => 'Ká»³ ' + room.KySo + ' Â· ' + room.NamBatDau + 'â€“' + (room.NamBatDau + 1)
const pageSize = 20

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
  const heading = { dashboard: 'Dashboard', classes: 'Lá»›p cá»§a tÃ´i', search: 'TÃ¬m tÃ i liá»‡u', chat: 'Há»i Ä‘Ã¡p tÃ i liá»‡u', profile: 'Há»“ sÆ¡ cá»§a tÃ´i' }[page]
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
      window.alert('Tá»‡p nÃ y chá»‰ Ä‘Æ°á»£c phÃ©p xem. Giáº£ng viÃªn khÃ´ng cho phÃ©p táº£i xuá»‘ng.')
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
        <StudentNavigation page={page} profile={profile} initials={initials} onNavigate={navigate} />
      </aside>
      <main key={`${page}-${selection?.room ?? ''}-${selection?.material ?? ''}`} className={'library-content library-region page-transition student-content' + (page === 'dashboard' && !selection ? ' student-dashboard-content' : '')}>
        <ErrorNotice message={failure} />
        {selection ? <>
          <button className="student-back breadcrumb-link" onClick={back}><ArrowLeft size={16} /> {activeRoom?.TenHocPhan ?? heading}</button>
          <ErrorNotice message={detail.error} />
          {detail.loading && <p role="status" className="student-loading">Äang má»Ÿ tÃ i liá»‡uâ€¦</p>}
          {detail.data && <>
            <h1>{detail.data.TenBoTaiLieu}</h1>
            <div className="student-material-layout">
              <aside className="student-panel student-material-info">
                <h2>ThÃ´ng tin bá»™ tÃ i liá»‡u</h2>
                <dl>
                  <dt>MÃ£ tÃ i liá»‡u</dt><dd>{detail.data.TaiLieuID}</dd>
                  <dt>NgÆ°á»i táº¡o</dt><dd>{detail.data.HoTenNguoiTao || 'ChÆ°a cÃ³ thÃ´ng tin'}</dd>
                  <dt>Há»c pháº§n</dt><dd>{detail.data.TenHocPhan}</dd>
                  <dt>Chá»§ Ä‘á»</dt><dd>{detail.data.TenChuDe || 'ChÆ°a phÃ¢n chá»§ Ä‘á»'}</dd>
                  <dt>Loáº¡i tÃ i liá»‡u</dt><dd>{detail.data.LoaiTaiLieu === 0 ? 'Slide' : kinds[detail.data.LoaiTaiLieu]}</dd>
                  <dt>Lá»›p há»c pháº§n</dt><dd>{detail.data.MaLopHP}</dd>
                  <dt>ÄÆ°á»£c xem Ä‘áº¿n</dt><dd>{dateTime(detail.data.HetHanLuc)}</dd>
                </dl>
                <div className="student-description"><strong>MÃ´ táº£</strong><p>{detail.data.MoTa || 'ChÆ°a cÃ³ mÃ´ táº£.'}</p></div>
              </aside>
              <section className="student-panel student-material-files">
                <header className="student-files-head">
                  <div><h2>Tá»‡p trong bá»™</h2><span>{detail.data.files.length} tá»‡p</span></div>
                  {selectionMode && <div className="student-bulk-actions">
                    <small>{selectedFiles.length} Ä‘Ã£ chá»n Â· {downloadableFiles.length} tá»‡p cÃ³ thá»ƒ táº£i</small>
                    <button className="primary" type="button" disabled={!selectedFiles.length || downloadingFiles}
                      onClick={() => void downloadSelectedFiles()}>
                      <Download size={16} /> {downloadingFiles ? 'Äang Ä‘Ã³ng gÃ³iâ€¦' : `Táº£i ZIP (${selectedFiles.length})`}
                    </button>
                    <button className="small-button" type="button" disabled={!selectedFiles.length || downloadingFiles}
                      onClick={downloadSelectedSeparately}>
                      <Download size={16} /> Táº£i riÃªng tá»«ng tá»‡p
                    </button>
                    <button className="small-button" type="button" disabled={downloadingFiles} onClick={cancelFileSelection}>Há»§y</button>
                  </div>}
                </header>
                {!detail.data.files.length && <p className="student-loading">Bá»™ tÃ i liá»‡u chÆ°a cÃ³ tá»‡p.</p>}
                {selectionMode && !!detail.data.files.length && <p className="student-selection-hint">ÄÃ£ báº­t chá»n tá»‡p. TÃ­ch chá»n tá»‘i Ä‘a {downloadConfig.maxFilesPerBatch} tá»‡p; chá»n ZIP hoáº·c táº£i riÃªng.</p>}
                <ul>{detail.data.files.map(file => <FileRow key={file.TepTaiLieuID} file={file} room={selection.room}
                  selected={selectedFiles.includes(file.TepTaiLieuID)}
                  selectMode={selectionMode}
                  selectionDisabled={selectedFiles.length >= downloadConfig.maxFilesPerBatch && !selectedFiles.includes(file.TepTaiLieuID)}
                  onSelect={checked => selectFile(file, checked)} onLongPress={() => beginFileSelection(file)} />)}</ul>
              </section>
            </div>
          </>}
        </> : <>
          {activeRoom && page === 'classes' && <button className="student-back breadcrumb-link" onClick={() => setRoom('')}><ArrowLeft size={16} /> Lá»›p cá»§a tÃ´i</button>}
          {page !== 'dashboard' && page !== 'chat' && <div className="student-heading"><h1>{page === 'classes' && activeRoom ? activeRoom.TenHocPhan : heading}</h1>
            {page === 'classes' && !room && terms.length > 0 && <select aria-label="Há»c ká»³" value={selectedTerm} onChange={event => setTerm(event.target.value)}>
              {terms.map(item => <option key={termKey(item)} value={termKey(item)}>{termName(item)}</option>)}
            </select>}
          </div>}
          {page === 'dashboard' && <StudentDashboard data={dash.data} loading={dash.loading} error={dash.error}
            openMaterial={openMaterial} search={() => navigate('search')}
            openClass={id => { setPage('classes'); setRoom(id); setSelection(null); setFailure(''); setVisit(value => value + 1) }} />}
          {page === 'classes' && <>
            <ErrorNotice message={classes.error || bundles.error} />
            {classes.loading && <p className="student-loading" role="status">Äang táº£i lá»›p há»c pháº§nâ€¦</p>}
            {!room && classes.data && <section className="student-class-grid" aria-label="Danh sÃ¡ch lá»›p há»c pháº§n">
              {allClasses.filter(item => termKey(item) === selectedTerm).map(item => <button type="button"
                disabled={!item.CoTheDuyetHocLieu} className="student-class" key={item.LopHPID} onClick={() => setRoom(item.LopHPID)}>
                <Folder size={19} /><span><strong>{item.TenHocPhan}</strong><small>{item.MaLopHP} Â· {item.TrangThai === 'MO' ? 'Äang há»c'
                  : item.TrangThai === 'KET_THUC' ? 'ÄÃ£ káº¿t thÃºc' : 'ChÆ°a má»Ÿ tÃ i liá»‡u'}</small></span><ChevronRight size={16} />
              </button>)}
              {!allClasses.length && <p className="muted">Báº¡n chÆ°a cÃ³ lá»›p há»c pháº§n.</p>}
            </section>}
            {room && <section className="student-panel">
              <h2>TÃ i liá»‡u Ä‘Æ°á»£c chia sáº» <span>{activeRoom?.MaLopHP}</span></h2>
              {bundles.loading && !bundles.data && <p className="student-loading" role="status">Äang táº£i tÃ i liá»‡uâ€¦</p>}
              {bundles.data?.length === 0 && <p className="student-loading">Lá»›p chÆ°a cÃ³ bá»™ tÃ i liá»‡u cÃ²n hiá»‡u lá»±c.</p>}
              {bundles.data?.map(item => <button className="student-row" key={item.TaiLieuID} onClick={() => openMaterial(room, item.TaiLieuID)}>
                <FileText size={19} /><span><strong>{item.TenBoTaiLieu}</strong><small>{kinds[item.LoaiTaiLieu]} Â· {item.SoTep} tá»‡p</small></span><ChevronRight size={16} />
              </button>)}
            </section>}
          </>}
          {page === 'search' && <>
            <form className="student-search" onSubmit={event => { event.preventDefault(); search() }}>
              <label className="search"><Search size={18} /><input type="search" aria-label="TÃªn bá»™ hoáº·c tÃªn tá»‡p"
                value={query} maxLength={100} onChange={event => setQuery(event.target.value)} placeholder="TÃ¬m tÃªn bá»™ hoáº·c tÃªn tá»‡p" /></label>
              <button className="primary" type="submit">TÃ¬m tÃ i liá»‡u</button>
              <div className="student-filters">
                <label>Lá»›p<select value={roomFilter} onChange={event => { setRoomFilter(event.target.value); setTopicFilter('') }}>
                  <option value="">Táº¥t cáº£ lá»›p</option>{allClasses.filter(item => !courseFilter || item.MaHocPhan === courseFilter).map(item =>
                    <option value={item.LopHPID} key={item.LopHPID}>{item.MaLopHP} Â· {termName(item)}</option>)}
                </select></label>
                <label>Há»c pháº§n<select value={courseFilter} onChange={event => { setCourseFilter(event.target.value); setRoomFilter(''); setTopicFilter('') }}>
                  <option value="">Táº¥t cáº£ há»c pháº§n</option>{courses.map(item => <option key={item.MaHocPhan} value={item.MaHocPhan}>{item.TenHocPhan}</option>)}
                </select></label>
                {courseFilter && <label>Chá»§ Ä‘á»<select value={topicFilter} onChange={event => setTopicFilter(event.target.value)}>
                  <option value="">Táº¥t cáº£ chá»§ Ä‘á»</option>{topics.data?.map(item => <option key={item.MaChuDe} value={item.MaChuDe}>{item.TenChuDe}</option>)}
                </select></label>}
                <label>Loáº¡i tÃ i liá»‡u<select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
                  <option value="">Táº¥t cáº£ loáº¡i</option>{kinds.map((kind, index) => <option key={kind} value={index}>{kind}</option>)}
                </select></label>
              </div>
            </form>
            <ErrorNotice message={results.error || topics.error} />
            {submitted !== null && <section className="student-panel" aria-busy={results.loading}>
              <h2>Káº¿t quáº£ tÃ¬m kiáº¿m <span>{results.data ? searchTotal + ' tá»‡p' : ''}</span></h2>
              {results.loading && !results.data && <p className="student-loading" role="status">Äang tÃ¬m tÃ i liá»‡uâ€¦</p>}
              {results.data?.length === 0 && <p className="student-loading">ChÆ°a cÃ³ tÃ i liá»‡u khá»›p vá»›i bá»™ lá»c.</p>}
              {results.data?.map(item => <button className="student-row" key={item.TepTaiLieuID}
                onClick={() => openMaterial(item.LopHPID, item.TaiLieuID)}>
                <FileText size={19} /><span><strong>{item.TenTepGoc}</strong><small>{item.TenBoTaiLieu}
                  {' Â· '}{allClasses.find(room => room.LopHPID === item.LopHPID)?.MaLopHP ?? item.LopHPID}
                  {item.SoLopDangChiaSe > 1 ? ' Â· ' + item.SoLopDangChiaSe + ' lá»›p' : ''}</small></span><ChevronRight size={16} />
              </button>)}
              {(searchPage > 1 || searchTotal > pageSize) && <div className="student-pagination">
                <button className="small-button" disabled={searchPage <= 1 || results.loading} onClick={() => setSearchPage(searchPage - 1)}>Trang trÆ°á»›c</button>
                <span>Trang {searchPage}</span>
                <button className="small-button" disabled={searchPage * pageSize >= searchTotal || results.loading} onClick={() => setSearchPage(searchPage + 1)}>Trang sau</button>
              </div>}
            </section>}
          </>}
          {page === 'chat' && <ChatWorkspace />}
          {page === 'profile' && <>
            <ErrorNotice message={account.error} />
            {account.loading && <p className="student-loading" role="status">Äang táº£i há»“ sÆ¡â€¦</p>}
            {account.data && <section className="student-panel student-profile">
              <h2><UserRound size={18} /> {account.data.HoTen}</h2>
              <dl><dt>MÃ£ há»c viÃªn</dt><dd>{account.data.MaHV}</dd><dt>TÃªn Ä‘Äƒng nháº­p</dt><dd>{account.data.Username}</dd>
                <dt>Lá»›p chuyÃªn ngÃ nh</dt><dd>{account.data.TenLopChuyenNganh ?? 'ChÆ°a cáº­p nháº­t'}</dd></dl>
            </section>}
            <button className="secondary student-logout" onClick={logout}><LogOut size={17} /> ÄÄƒng xuáº¥t</button>
          </>}
        </>}
      </main>
    </div>
  </div>
}

