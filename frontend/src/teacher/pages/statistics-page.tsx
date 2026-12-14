import { useRemote } from '../../shared/remote'
import { ErrorNotice } from '../../shared/ui'

type StudentRow = Record<string, unknown>

function field(row: StudentRow, ...names: string[]) {
  for (const name of names) {
    const value = row[name]
    if (value !== undefined && value !== null) return String(value)
  }
  return ''
}

export function Thongkepage() {
  const students = useRemote<StudentRow[]>('/test/test1')

  if (students.loading) return <p>Đang tải danh sách học viên...</p>
  if (students.error) return <ErrorNotice message={students.error} />

  const rows = Array.isArray(students.data) ? students.data : []

  return (
    <section className="page-section">
      <h1>Thống kê học viên</h1>
      {rows.length === 0 ? <p>Chưa có dữ liệu học viên.</p> : (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr>
              <th>Học viên</th><th>Mã học viên</th><th>Lớp học phần</th>
              <th>Học phần</th><th>Kỳ học</th><th>Trạng thái</th>
            </tr></thead>
            <tbody>{rows.map((row, index) => {
              const studentId = field(row, 'MaHocVien', 'maHocVien', 'id', 'ID')
              return <tr key={studentId || index}>
                <td>{field(row, 'HoTen', 'hoten', 'HoTenHocVien', 'name')}</td>
                <td>{studentId}</td>
                <td>{field(row, 'MaLopHP', 'maLopHP', 'idlhp', 'LopHPID')}</td>
                <td>{field(row, 'TenHocPhan', 'tenhp', 'TenHP', 'courseName')}</td>
                <td>{field(row, 'KySo', 'HocKy', 'kyHoc', 'semester')}</td>
                <td>{field(row, 'TrangThai', 'trangThai', 'Status', 'status')}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}
