export type Profile = { NguoiDungID: string; HoTen: string; Username: string; Role?: 'teacher' | 'student' | 'training' | 'admin' }
export type TeacherProfile = Profile & {
  MaGV: string; MaBoMon: string; TenBoMon: string; MaKhoa: string; TenKhoa: string
  ChucDanh: string | null; HocHam: string | null; HocVi: string | null
}
export type Course = { MaHocPhan: string; TenHocPhan: string }
export type Topic = { MaChuDe: string; MaHocPhan: string; TenChuDe: string }
export type Material = Topic & {
  TaiLieuID: string; TieuDe: string; LoaiTaiLieu: number; TaoLuc: string; LuuDenLuc: string
}
export type MaterialSummary = Pick<Material, 'TaiLieuID' | 'TieuDe' | 'LoaiTaiLieu'> & { SoTep: number }
export type FileItem = {
  TepTaiLieuID: string; TenMucTep: string; ThuTuHienThi: number; PhienBanTepID: string | null
  SoPhienBan: number | null; TenTepGoc: string | null; MimeType: string | null; KichThuocByte: number | null
  TepCoSan: boolean
}
export type MaterialDetail = Material & {
  MoTa: string | null; TenHocPhan: string; HoTenNguoiTao: string; CoTheSua: boolean; files: FileItem[]
}
export type Version = {
  PhienBanTepID: string; SoPhienBan: number; TenTepGoc: string; MimeType: string
  TaoLuc: string; GhiChuThayDoi: string | null; ConMoDuoc: boolean; BiThayTheLuc: string | null
}
export type EligibleClass = {
  LopHPID: string; MaLopHP: string; NamBatDau: number; KySo: number
  DangChiaSe?: boolean; HetHanLuc?: string | null; ChoPhepTaiXuong?: boolean | null
}
export type Share = {
  LopHPID: string; MaLopHP: string; DangChiaSe: boolean; HetHanLuc: string
  ChoPhepTaiXuong: boolean; ThuHoiLuc: string | null
}
export type TrashItem = {
  DoiTuong: 'BO' | 'TEP'; TaiLieuID: string; TepTaiLieuID: string | null
  TieuDe: string; XoaMemLuc: string; HanKhoiPhuc: string; CoTheKhoiPhuc: boolean
}
export type AdminDashboardSummary = {
  TongTaiKhoan: number
  TaiKhoanHoatDong: number
  LopDangMo: number
  LopChuanBi: number
  TongHocPhan: number
  TongBoMon: number
  TongLopCN: number
  TongBoTaiLieu: number
}
export type CleanupHistoryItem = {
  TaiLieuID: string; TieuDe: string; MaHocPhan: string | null; TenHocPhan: string | null
  XoaMemLuc: string | null; XoaCungLuc: string; LyDo: string; SoTep: number; SoByte: number
}
export type AccountUpdate = {
  name: string
  role: string
  unit: string | null
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export async function api<T>(path: string, method = 'GET', data?: object | FormData, signal?: AbortSignal): Promise<T> {
  const headers = new Headers()
  if (method !== 'GET') headers.set('X-Kho-Action', '1')
  if (data && !(data instanceof FormData)) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method, headers, signal, body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    })
  } catch {
    throw new ApiError('Không thể kết nối với ứng dụng. Hãy thử lại.', 503)
  }
  if (response.status === 204) return undefined as T
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof result?.detail === 'string' ? result.detail : 'Kiểm tra dữ liệu và thử lại.'
    throw new ApiError(message, response.status)
  }
  return result as T
}

export const kinds = ['Slide bài giảng', 'Tài liệu ôn tập', 'Bộ câu hỏi', 'Tài liệu tham khảo']
export const date = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' }).format(new Date(value))
export const dateTime = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Đã có lỗi. Hãy thử lại.'
export { acceptedUploadTypes as accepted } from './config'

export function datetimeInput(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
