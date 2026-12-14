import { ArrowUpRight, BookOpen, Clock, FileText, Files, Search } from 'lucide-react'
import { dateTime } from '../../shared/api'
import { ErrorNotice } from '../../shared/ui/index'
import '../../shared/dashboard.css'
import '../student-dashboard.css'

type Shared = { TaiLieuID: string; TenBoTaiLieu: string; LopHPID: string; MaLopHP: string; TenHocPhan: string; ChiaSeLuc: string; HetHanLuc: string }
export type StudentOverview = {
  totals: { LopDangHoc: number; BoTaiLieu: number; SoTep: number; SapHetHan: number }
  recent: Shared[]; expiring: Shared[]
  classes: { LopHPID: string; MaLopHP: string; TenHocPhan: string; NamBatDau: number; KySo: number; SoBoTaiLieu: number }[]
}
const metrics = [
  { key: 'LopDangHoc', label: 'Lớp đang học', icon: BookOpen, color: 'indigo' },
  { key: 'BoTaiLieu', label: 'Bộ tài liệu được chia sẻ', icon: FileText, color: 'teal' },
  { key: 'SoTep', label: 'Tệp có thể truy cập', icon: Files, color: 'blue' },
  { key: 'SapHetHan', label: 'Chia sẻ hết hạn trong 7 ngày', icon: Clock, color: 'amber' },
] as const

export function StudentDashboard({ data, loading, error, openMaterial, openClass, search }: {
  data: StudentOverview | undefined; loading: boolean; error: string; openMaterial: (room: string, material: string) => void;
  openClass: (room: string) => void; search: () => void
}) {
  const classes = data?.classes ?? []
  const withMaterials = classes.filter(row => row.SoBoTaiLieu > 0).length
  const proportion = classes.length ? withMaterials / classes.length * 100 : 0
  const largest = Math.max(1, ...classes.map(row => row.SoBoTaiLieu))
  return <section className="student-overview" aria-busy={loading}>
    <header className="overview-heading"><div><h1>Tổng quan học tập</h1><p>Theo dõi lớp học và tài liệu giảng viên chia sẻ.</p></div>
      <button className="student-overview-search" onClick={search}><Search size={16} /> Tìm tài liệu</button></header>
    <ErrorNotice message={error} />
    {loading && !data && <p className="student-loading" role="status">Đang tải tổng quan học tập…</p>}
    <div className="overview-metrics">{metrics.map(({ key, label, icon: Icon, color }) => <section className="overview-metric" key={key}>
      <div><p>{label}</p><strong>{data?.totals[key] ?? (loading ? '…' : '—')}</strong></div><span className={'overview-icon ' + color}><Icon size={21} /></span>
    </section>)}</div>
    <div className="overview-charts">
      <section className="overview-panel"><header><h2>Tài liệu trong các lớp đang học</h2><span>{classes.length} lớp</span></header>
        <div className="course-distribution"><div className="course-ring" role="img" aria-label={`${withMaterials} trên ${classes.length} lớp có tài liệu`}
          style={{ background: `conic-gradient(#219b92 0% ${proportion}%, #edf0f6 ${proportion}% 100%)` }}><div><strong>{withMaterials}<small>/{classes.length}</small></strong><span>lớp có tài liệu</span></div></div>
          <ul className="course-legend"><li><i style={{ background: '#219b92' }} /><span>Đã có tài liệu</span><strong>{withMaterials}</strong></li><li><i style={{ background: '#dce2ed' }} /><span>Chờ giảng viên chia sẻ</span><strong>{classes.length - withMaterials}</strong></li></ul>
        </div>
      </section>
      <section className="overview-panel"><header><h2>Phân bố tài liệu theo lớp</h2><span>Bộ tài liệu còn hiệu lực</span></header>
        <div className="student-course-bars">{classes.map(row => <button key={row.LopHPID} onClick={() => openClass(row.LopHPID)}>
          <span><strong>{row.TenHocPhan}</strong><small>{row.MaLopHP}</small></span><span className="student-course-track"><i style={{ width: `${row.SoBoTaiLieu / largest * 100}%` }} /></span><b>{row.SoBoTaiLieu}</b>
        </button>)}</div>
        {data && !classes.length && <p className="overview-empty">Các lớp bạn đang học sẽ xuất hiện tại đây sau khi được thêm vào danh sách lớp.</p>}
      </section>
    </div>
    <div className="overview-bottom">
      <section className="overview-panel"><header><h2>Tài liệu mới được chia sẻ</h2><span>{data?.recent.length ?? 0} lượt gần nhất</span></header>
        {data?.recent.map(row => <button className="overview-document" key={row.TaiLieuID + row.LopHPID} onClick={() => openMaterial(row.LopHPID, row.TaiLieuID)}>
          <span className="overview-file-icon"><FileText size={19} /></span><span><strong>{row.TenBoTaiLieu}</strong><small>{row.TenHocPhan} · {row.MaLopHP}</small></span><time>{dateTime(row.ChiaSeLuc)}</time><ArrowUpRight size={16} />
        </button>)}
        {data?.recent.length === 0 && <p className="overview-empty">Tài liệu giảng viên chia sẻ cho lớp sẽ xuất hiện tại đây khi có tệp để mở.</p>}
      </section>
      <section className="overview-panel"><header><h2>Lớp đang học</h2><span>{classes.length} lớp</span></header>
        <div className="overview-class-list">{classes.map(row => <button className="overview-class student-overview-class" key={row.LopHPID} onClick={() => openClass(row.LopHPID)}>
          <span className="overview-class-icon"><BookOpen size={18} /></span><div><strong>{row.TenHocPhan}</strong><small>{row.MaLopHP} · Kỳ {row.KySo}, {row.NamBatDau}–{row.NamBatDau + 1}</small></div>
          <span className={row.SoBoTaiLieu ? 'class-share-count' : 'class-share-empty'}>{row.SoBoTaiLieu} bộ tài liệu</span><ArrowUpRight size={15} />
        </button>)}</div>
        {data && !classes.length && <p className="overview-empty">Bạn chưa tham gia lớp học phần đang mở.</p>}
      </section>
    </div>
    <section className="overview-panel overview-expiring"><header><h2><Clock size={17} /> Chia sẻ sắp hết hạn</h2><span>7 ngày tới</span></header>
      {data?.expiring.map(row => <button className="overview-document" key={row.TaiLieuID + row.LopHPID} onClick={() => openMaterial(row.LopHPID, row.TaiLieuID)}>
        <span><strong>{row.TenBoTaiLieu}</strong><small>{row.TenHocPhan} · {row.MaLopHP}</small></span><time>{dateTime(row.HetHanLuc)}</time><ArrowUpRight size={16} />
      </button>)}
      {data?.expiring.length === 0 && <p className="overview-empty">Hiện chưa có lượt chia sẻ nào hết hạn trong 7 ngày tới.</p>}
    </section>
  </section>
}
