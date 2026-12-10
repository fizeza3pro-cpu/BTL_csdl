import { ArrowUpRight, BookOpen, Clock, FileText, Files, Layers3, Users, UsersRound } from 'lucide-react'
import { useEffect } from 'react'
import { dateTime, type AdminDashboardSummary } from './api'
import { useRemote } from './remote'
import { ErrorNotice } from './ui'
import './dashboard.css'

export type DashboardProps = {
  revision?: number
  open?: (id: string) => void
  visible?: boolean
  adminSummary?: AdminDashboardSummary | null
  title?: string
  subtitle?: string
  onUnauthorized?: () => void
}

type DashboardData = {
  totals: { BoTaiLieu: number; TepHienHanh: number; LopDangChiaSe: number; SapHetHan: number }
  recent: { TaiLieuID: string; TieuDe: string; TenHocPhan: string; CapNhatLuc: string }[]
  expiring: { TaiLieuID: string; TieuDe: string; LopHPID: string; MaLopHP: string; HetHanLuc: string }[]
  courses: { TenHocPhan: string; SoBo: number }[]
  uploads: { Thang: string; SoLanTaiLen: number }[]
  classes: { LopHPID: string; MaLopHP: string; TenHocPhan: string; NamBatDau: number; KySo: number; SoHocVien: number; SoBoChiaSe: number }[]
}
const metrics = [
  { key: 'BoTaiLieu', label: 'Bộ tài liệu của tôi', icon: FileText, color: 'indigo' },
  { key: 'TepHienHanh', label: 'Tệp hiện hành trong kho', icon: Files, color: 'teal' },
  { key: 'LopDangChiaSe', label: 'Lớp đang được chia sẻ', icon: UsersRound, color: 'blue' },
  { key: 'SapHetHan', label: 'Chia sẻ hết hạn trong 7 ngày', icon: Clock, color: 'amber' },
] as const
const colors = ['#5451bb', '#219b92', '#78a9db', '#d9ac59', '#9a88ca', '#8eb8b0']

export function Dashboard({
  revision = 0,
  open,
  visible = true,
  adminSummary,
  title = 'Tổng quan giảng dạy',
  subtitle = 'Tài liệu, lớp học và hoạt động chia sẻ của bạn.',
  onUnauthorized,
}: DashboardProps) {
  const report = useRemote<DashboardData>(visible ? '/dashboard' : null, revision)
  useEffect(() => {
    if (report.unauthorized) onUnauthorized?.()
  }, [onUnauthorized, report.unauthorized])
  const data = report.data
  const courses = data?.courses ?? []
  const total = courses.reduce((sum, course) => sum + course.SoBo, 0)
  let cumulative = 0
  const segments = courses.map((course, index) => {
    const start = cumulative
    cumulative += total ? course.SoBo / total * 100 : 0
    return `${colors[index % colors.length]} ${start}% ${cumulative}%`
  })
  const uploads = data?.uploads ?? []
  const maximum = Math.max(1, ...uploads.map(row => row.SoLanTaiLen))
  const openMaterial = (id: string) => open?.(id)
  return <main className="library-content teacher-dashboard" aria-busy={report.loading}>
    <header className="overview-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>
      <span className="overview-date">{new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span>
    </header>
    <ErrorNotice message={report.error} />
    {adminSummary && <div className="overview-metrics" aria-label="Thống kê hệ thống">
      <section className="overview-metric">
        <div><p>Tài khoản ({adminSummary.TaiKhoanHoatDong} hoạt động)</p><strong>{adminSummary.TongTaiKhoan}</strong></div>
        <span className="overview-icon indigo"><Users size={21} aria-hidden="true" /></span>
      </section>
      <section className="overview-metric">
        <div><p>Lớp đang mở / chuẩn bị</p><strong>{adminSummary.LopDangMo} / {adminSummary.LopChuanBi}</strong></div>
        <span className="overview-icon teal"><BookOpen size={21} aria-hidden="true" /></span>
      </section>
      <section className="overview-metric">
        <div><p>Học phần · Bộ môn · Lớp CN</p><strong>{adminSummary.TongHocPhan} · {adminSummary.TongBoMon} · {adminSummary.TongLopCN}</strong></div>
        <span className="overview-icon blue"><Layers3 size={21} aria-hidden="true" /></span>
      </section>
      <section className="overview-metric">
        <div><p>Tổng bộ tài liệu hệ thống</p><strong>{adminSummary.TongBoTaiLieu}</strong></div>
        <span className="overview-icon amber"><FileText size={21} aria-hidden="true" /></span>
      </section>
    </div>}
    <div className="overview-metrics">
      {metrics.map(({ key, label, icon: Icon, color }) => <section className="overview-metric" key={key}>
        <div><p>{label}</p><strong>{data?.totals[key] ?? (report.loading ? '…' : '—')}</strong></div>
        <span className={'overview-icon ' + color}><Icon size={21} aria-hidden="true" /></span>
      </section>)}
    </div>
    <div className="overview-charts">
      <section className="overview-panel"><header><h2>Tài liệu theo học phần</h2><span>{courses.length} học phần</span></header>
        {total > 0 ? <div className="course-distribution"><div className="course-ring" role="img" aria-label={courses.map(row => row.TenHocPhan + ': ' + row.SoBo + ' bộ').join(', ')}
          style={{ background: `conic-gradient(${segments.join(',')})` }}><div><strong>{total}</strong><span>bộ tài liệu</span></div></div>
          <ul className="course-legend">{courses.map((row, index) => <li key={row.TenHocPhan}><i style={{ background: colors[index % colors.length] }} /><span>{row.TenHocPhan}</span><strong>{row.SoBo}</strong></li>)}</ul>
        </div> : <p className="overview-empty">Tạo bộ tài liệu đầu tiên để xem phân bố theo học phần.</p>}
      </section>
      <section className="overview-panel"><header><h2>Hoạt động tải tệp</h2><span>6 tháng gần nhất</span></header>
        <div className="upload-summary"><strong>{uploads.reduce((sum, row) => sum + row.SoLanTaiLen, 0)}</strong><span>lượt tải lên trong kho hiện có</span><i /> <span>Tệp tải lên</span></div>
        <div className="upload-chart" role="img" aria-label={uploads.map(row => row.Thang + ': ' + row.SoLanTaiLen + ' lượt').join(', ')}>
          {uploads.map(row => <div className="upload-column" key={row.Thang}><div className="upload-track"><span>{row.SoLanTaiLen}</span><div style={{ height: `${row.SoLanTaiLen / maximum * 100}%` }} /></div><small>{row.Thang.slice(5)}/{row.Thang.slice(2, 4)}</small></div>)}
        </div>
      </section>
    </div>
    <div className="overview-bottom">
      <section className="overview-panel"><header><h2>Tài liệu cập nhật gần đây</h2><span>{data?.recent.length ?? 0} bộ</span></header>
        {data?.recent.map(row => <button className="overview-document" key={row.TaiLieuID} onClick={() => openMaterial(row.TaiLieuID)}><span className="overview-file-icon"><FileText size={19} /></span>
          <span><strong>{row.TieuDe}</strong><small>{row.TenHocPhan}</small></span><time>{dateTime(row.CapNhatLuc)}</time><ArrowUpRight size={16} /></button>)}
        {data?.recent.length === 0 && <p className="overview-empty">Các tài liệu bạn tạo sẽ xuất hiện tại đây.</p>}
      </section>
      <section className="overview-panel"><header><h2>Lớp đang giảng dạy</h2><span>{data?.classes.length ?? 0} lớp</span></header>
        <div className="overview-class-list">{data?.classes.map(row => <div className="overview-class" key={row.LopHPID}><span className="overview-class-icon"><BookOpen size={18} /></span><div><strong>{row.TenHocPhan}</strong><small>{row.MaLopHP} · Kỳ {row.KySo}, {row.NamBatDau}–{row.NamBatDau + 1}</small></div><span><strong>{row.SoHocVien}</strong><small>học viên</small></span><span className={row.SoBoChiaSe ? 'class-share-count' : 'class-share-empty'}>{row.SoBoChiaSe} bộ chia sẻ</span></div>)}</div>
        {data?.classes.length === 0 && <p className="overview-empty">Các lớp được phân công giảng dạy sẽ xuất hiện tại đây.</p>}
      </section>
    </div>
    <section className="overview-panel overview-expiring"><header><h2><Clock size={17} /> Chia sẻ sắp hết hạn</h2><span>7 ngày tới</span></header>
      {data?.expiring.map(row => <button className="overview-document" key={row.TaiLieuID + row.LopHPID} onClick={() => openMaterial(row.TaiLieuID)}><span><strong>{row.TieuDe}</strong><small>{row.MaLopHP}</small></span><time>{dateTime(row.HetHanLuc)}</time><ArrowUpRight size={16} /></button>)}
      {data?.expiring.length === 0 && <p className="overview-empty">Các lượt chia sẻ hiện tại chưa cần gia hạn trong 7 ngày tới.</p>}
    </section>
  </main>
}
