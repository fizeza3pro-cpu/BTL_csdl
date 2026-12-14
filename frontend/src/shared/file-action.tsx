import { type FormEvent } from 'react'
import { accepted, api, dateTime, type FileItem, type Version } from './api'
import { ErrorNotice, VersionLinks } from './ui'
import { useRemote } from './remote'
import { uploadConfig } from './config'

type Task = (action: () => Promise<void>) => Promise<void>
export type FileMode = 'edit' | 'replace' | 'history' | 'trash'

export function FileAction({ file, mode, path, busy, run, updated, back }: {
  file: FileItem; mode: FileMode; path: string; busy: boolean; run: Task; updated: (message: string) => void; back: () => void
}) {
  const history = useRemote<Version[]>(mode === 'history' ? path + '/versions' : null)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void run(async () => {
      if (mode === 'edit') {
        await api(path, 'PUT', { title: form.get('title'), position: Number(form.get('position')) })
        updated('Đã cập nhật mục tệp.')
      } else if (mode === 'replace') {
        if (Number((form.get('upload') as File)?.size) > uploadConfig.maxFileSizeBytes)
          throw new Error(`Mỗi tệp tối đa ${uploadConfig.maxFileSizeMb} MB.`)
        await api(path + '/versions', 'POST', form)
        updated('Đã tải lên phiên bản mới.')
      } else {
        await api(path, 'DELETE')
        updated('Đã chuyển mục tệp vào thùng rác.')
      }
    })
  }
  return <section className="file-action-body">
    <h3>{{ edit: 'Sửa mục tệp', replace: 'Upload bản cập nhật', history: 'Lịch sử phiên bản', trash: 'Chuyển mục tệp vào thùng rác' }[mode]}</h3>
    <p className="muted">{file.TenMucTep}</p>
    {mode === 'history' ? <>
      <ErrorNotice message={history.error} />
      {history.loading ? <p>Đang tải các phiên bản…</p> : null}
      {history.data?.length === 0 ? <p>Chưa có phiên bản nào.</p> : null}
      {history.data?.map(version => <div className="file-row" key={version.PhienBanTepID}>
        <div className="row-title"><strong>Bản {version.SoPhienBan}{!version.BiThayTheLuc && version.ConMoDuoc ? ' · Hiện hành' : ''}</strong>
          <small>{version.TenTepGoc} / {dateTime(version.TaoLuc)}</small>
          {version.GhiChuThayDoi ? <p>{version.GhiChuThayDoi}</p> : null}</div>
        {version.ConMoDuoc ? <VersionLinks id={version.PhienBanTepID} mime={version.MimeType} filename={version.TenTepGoc} /> : <span className="muted">Tệp đã được dọn</span>}
      </div>)}
      <button className="secondary mt-3" onClick={back}>Quay lại</button>
    </> : <form className="stack" onSubmit={submit}>
      {mode === 'edit' ? <div className="form-grid">
        <label>Tên mục tệp<input name="title" defaultValue={file.TenMucTep} required maxLength={uploadConfig.maxMaterialTitleChars} /></label>
        <label>Thứ tự hiển thị<input name="position" type="number" defaultValue={file.ThuTuHienThi} required min={1} max={2147483647} /></label>
      </div> : mode === 'replace' ? <>
        <label>Tệp mới<input name="upload" required type="file" accept={accepted} /></label>
        <label>Ghi chú thay đổi<textarea name="note" maxLength={uploadConfig.maxFileNoteChars} rows={2} /></label>
      </> : <p>Mục tệp sẽ được ẩn khỏi bộ tài liệu. Bạn có thể khôi phục trong thời hạn của thùng rác.</p>}
      <div className="actions"><button className="secondary" disabled={busy} type="button" onClick={back}>Hủy</button>
        <button className={mode === 'trash' ? 'danger' : 'primary'} disabled={busy}>
          {busy ? 'Đang xử lý…' : mode === 'trash' ? 'Chuyển vào thùng rác' : mode === 'replace' ? 'Upload bản cập nhật' : 'Lưu thay đổi'}
        </button></div>
    </form>}
  </section>
}
