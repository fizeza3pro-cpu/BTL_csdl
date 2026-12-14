import { ChevronRight, Download, Ellipsis, Eye, FileImage, FileText, Pencil, Presentation, Share2, Trash2, Upload } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { accepted, api, date, errorText, kinds, type FileItem, type MaterialDetail, type Share, type Topic } from '../api'
import { FileAction, type FileMode } from '../file-action'
import { SharesDialog } from '../shares'
import { Dialog, ErrorNotice, PreviewLink } from '../ui'
import { useRemote } from '../remote'
import { uploadConfig } from '../config'

const PAGE_SIZE = 6
type Draft = { topic: string; title: string; kind: number; description: string }
type Editing = keyof Draft
type Modal = { kind: 'share' | 'upload' | 'trash' } | { kind: 'file'; file: FileItem; mode: FileMode }

function FileCard({ file, editable, openAction }: {
  file: FileItem; editable: boolean; openAction: (file: FileItem, mode: FileMode) => void
}) {
  const name = file.TenTepGoc ?? file.TenMucTep
  const type = file.TenTepGoc?.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase() ?? ''
  const isImage = file.MimeType?.startsWith('image/')
  const isDocx = file.MimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || name.toLowerCase().endsWith('.docx')
  const versionPath = '/api/versions/' + file.PhienBanTepID
  const canOpen = !!file.PhienBanTepID && file.TepCoSan
  const preview = !!file.MimeType && [
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ].includes(file.MimeType) || isDocx
  const Icon = isImage ? FileImage : ['PPTX', 'PPT'].includes(type) ? Presentation : FileText
  return <article className="library-file">
    <div className="library-file-main">
      <span className="library-file-symbol" aria-hidden="true">
        <Icon size={20} />
        {canOpen && isImage && preview && <img src={versionPath + '?preview=true'} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} />}
      </span>
      <div className="library-file-info">
        {canOpen ? preview ? <PreviewLink href={versionPath + '?preview=true'} title={name} mimeType={file.MimeType}>
          {name}<Eye size={13} />
        </PreviewLink> : <a href={versionPath} download title={name}>{name}<Download size={13} /></a>
          : <strong title={name}>{name}</strong>}
        <small>{file.SoPhienBan ? [type, 'Bản ' + file.SoPhienBan].filter(Boolean).join(' · ') : 'Chưa có bản hiện hành'}</small>
      </div>
    </div>
    {editable && <div className="library-file-actions">
      <button className="small-button" type="button" onClick={() => openAction(file, 'replace')}>Upload bản cập nhật</button>
      <details className="file-menu">
        <summary aria-label={'Thao tác cho ' + name}><Ellipsis size={16} /></summary>
        <div>
          <button type="button" onClick={() => openAction(file, 'history')}>Lịch sử phiên bản</button>
          <button type="button" onClick={() => openAction(file, 'edit')}>Sửa mục tệp</button>
          <button type="button" onClick={() => openAction(file, 'trash')}>Chuyển vào thùng rác</button>
        </div>
      </details>
    </div>}
  </article>
}

export function MaterialPage({ id, scopeLabel, close, changed, canHardDelete = false }: {
  id: string; scopeLabel: string; close: () => void; changed: (message: string) => void; canHardDelete?: boolean
}) {
  const [revision, setRevision] = useState(0)
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [modal, setModal] = useState<Modal | null>(null)
  const [chosenCount, setChosenCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const path = '/materials/' + id
  const material = useRemote<MaterialDetail>(path, revision)
  const item = material.data
  const own = item?.CoTheSua
  const shares = useRemote<Share[]>(own ? path + '/shares' : null, revision)
  const topics = useRemote<Topic[]>(item?.CoTheSua && (editing === 'topic' || draft?.topic !== undefined)
    ? '/courses/' + item.MaHocPhan + '/topics' : null)
  const original = item ? { title: item.TieuDe, topic: item.MaChuDe, kind: item.LoaiTaiLieu, description: item.MoTa ?? '' } : null
  const value = draft ?? original
  const dirty = !!draft && !!original && (draft.title !== original.title || draft.topic !== original.topic ||
    draft.kind !== original.kind || draft.description !== original.description)
  const activeShares = shares.data?.filter(share => share.DangChiaSe) ?? []
  const visibleFiles = item?.files.filter(file => file.TepCoSan || !file.PhienBanTepID) ?? []
  const lastPage = Math.max(1, Math.ceil(visibleFiles.length / PAGE_SIZE))
  const currentPage = Math.min(page, lastPage)
  const offset = (currentPage - 1) * PAGE_SIZE
  const files = visibleFiles.slice(offset, offset + PAGE_SIZE)

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await action() }
    catch (failure) { setError(errorText(failure)) }
    finally { setBusy(false) }
  }

  function updated(message: string) {
    setRevision(value => value + 1); setNotice(message); changed(message)
  }

  function showModal(next: Modal | null) {
    setError(''); setModal(next); setChosenCount(0)
  }

  function edit(field: Editing) { setEditing(field) }

  function change<Key extends Editing>(field: Key, next: Draft[Key]) {
    if (value) setDraft({ ...value, [field]: next })
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !dirty) return
    void run(async () => {
      await api(path, 'PUT', { ...draft, title: draft.title.trim(), description: draft.description.trim() })
      updated('Đã lưu thay đổi.')
      setEditing(null); setDraft(null)
    })
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const chosen = form.getAll('files') as File[]
    void run(async () => {
      if (chosen.length > uploadConfig.maxFilesPerUpload) throw new Error(`Chọn tối đa ${uploadConfig.maxFilesPerUpload} tệp mỗi lần.`)
      if (chosen.some(file => file.size > uploadConfig.maxFileSizeBytes)) throw new Error(`Mỗi tệp tối đa ${uploadConfig.maxFileSizeMb} MB.`)
      await api(path + '/files', 'POST', form)
      showModal(null); updated('Đã tải tệp lên.')
    })
  }

  function editButton(field: Editing, label: string) {
    return own && <button className="library-pencil" type="button" aria-label={'Sửa ' + label}
      aria-expanded={editing === field} onClick={() => edit(field)}><Pencil size={15} /></button>
  }

  return <main className="material-page">
    <nav className="library-breadcrumb" aria-label="Đường dẫn tài liệu">
      <button type="button" className="breadcrumb-link" onClick={close}>{scopeLabel}</button>
      {item && <><ChevronRight size={13} /><span>{item.TenHocPhan}</span><ChevronRight size={13} /><span>{item.TenChuDe}</span></>}
    </nav>
    <ErrorNotice message={material.error || (!modal ? error : '')} />
    <p className="notice" role="status">{!modal ? notice : ''}</p>
    {!item && material.loading && <p className="empty" role="status">Đang tải bộ tài liệu…</p>}
    {item && value && <form onSubmit={save}>
      <div className="material-header">
        <div className="material-name">
          {editing === 'title' ?
            <input aria-label="Tiêu đề tài liệu" value={value.title} required maxLength={uploadConfig.maxMaterialTitleChars} autoFocus
              onChange={event => change('title', event.target.value)} /> : <h1>{value.title}</h1>}
          {editing !== 'title' && editButton('title', 'tiêu đề')}
        </div>
        {own && <button type="button" className="primary" onClick={() => showModal({ kind: 'share' })}><Share2 size={17} /> Chia sẻ cho lớp</button>}
      </div>
      <div className="material-layout">
        <aside className="material-aside" aria-label="Thông tin và chia sẻ">
          <section className="material-info">
            <h2>Thông tin bộ tài liệu</h2>
            <dl>
              <div><dt>Mã tài liệu</dt><dd>{item.TaiLieuID}</dd></div>
              <div><dt>Họ tên người tạo</dt><dd>{item.HoTenNguoiTao}</dd></div>
              <div><dt>Chủ đề</dt><dd>
                {editing === 'topic' ? <select aria-label="Chủ đề" autoFocus required value={value.topic}
                  onChange={event => change('topic', event.target.value)}>
                  {(topics.data ?? [{ MaChuDe: item.MaChuDe, TenChuDe: item.TenChuDe }]).map(topic =>
                    <option key={topic.MaChuDe} value={topic.MaChuDe}>{topic.TenChuDe}</option>)}
                </select> : <span>{topics.data?.find(topic => topic.MaChuDe === value.topic)?.TenChuDe ?? item.TenChuDe}</span>}
                {editing !== 'topic' && editButton('topic', 'chủ đề')}
              </dd>{editing === 'topic' && <ErrorNotice message={topics.error} />}</div>
              <div><dt>Loại tài liệu</dt><dd>
                {editing === 'kind' ? <select aria-label="Loại tài liệu" autoFocus value={value.kind}
                  onChange={event => change('kind', Number(event.target.value))}>
                  {kinds.map((kind, index) => <option value={index} key={kind}>{kind}</option>)}
                </select> : <span>{value.kind === 0 ? 'Slide' : kinds[value.kind]}</span>}
                {editing !== 'kind' && editButton('kind', 'loại tài liệu')}
              </dd></div>
              <div><dt>Mô tả</dt><dd>
                {editing === 'description' ? <textarea aria-label="Mô tả" rows={3} maxLength={uploadConfig.maxDescriptionChars} autoFocus value={value.description}
                  onChange={event => change('description', event.target.value)} /> : <span>{value.description || 'Chưa có mô tả'}</span>}
                {editing !== 'description' && editButton('description', 'mô tả')}
              </dd></div>
            </dl>
          </section>
          {own && <section className="material-info">
            <h2>Lớp đang được chia sẻ</h2>
            <ErrorNotice message={shares.error} />
            {shares.loading && !shares.data && <p className="muted">Đang tải lớp…</p>}
            {!!shares.data && !activeShares.length && <p className="muted">Chưa chia sẻ cho lớp.</p>}
            {activeShares.map(share => <div className="material-share-summary" key={share.LopHPID}>
              <strong>{share.MaLopHP}</strong><small>Đến {date(share.HetHanLuc)}</small>
            </div>)}
          </section>}
        </aside>
        <section className="material-files" aria-label="Tệp trong bộ">
          <div className="material-files-head">
            <h2>Tệp trong bộ</h2>
            <div><span>{visibleFiles.length} tệp</span>
              {own && <button type="button" className="primary" onClick={() => showModal({ kind: 'upload' })}><Upload size={17} /> Upload tệp</button>}
            </div>
          </div>
          {files.length ? <div className="library-file-grid">
            {files.map(file => <FileCard key={file.TepTaiLieuID} file={file} editable={!!own}
              openAction={(file, mode) => showModal({ kind: 'file', file, mode })} />)}
          </div> : <div className="empty"><FileText size={28} /><p>Bộ tài liệu chưa có tệp.</p></div>}
          {!!files.length && <div className="file-pagination">
            <span>Hiển thị {offset + 1}–{offset + files.length} trong {visibleFiles.length} tệp</span>
            <div>{currentPage > 1 && <button type="button" className="small-button" onClick={() => setPage(currentPage - 1)}>Trang trước</button>}
              {currentPage < lastPage && <button type="button" className="small-button" onClick={() => setPage(currentPage + 1)}>Trang sau</button>}</div>
          </div>}
        </section>
      </div>
      {own && <footer className="material-footer">
        <button type="button" aria-label="Chuyển bộ vào thùng rác" className="icon-button material-trash" onClick={() => showModal({ kind: 'trash' })}><Trash2 size={17} /></button>
        <span>{dirty ? 'Có thay đổi chưa lưu' : ''}</span>
        {dirty && <button type="button" className="secondary" onClick={() => { setDraft(null); setEditing(null) }}>Hủy</button>}
        <button className="primary" type="submit" disabled={busy || !dirty || !value.title.trim()}>{busy && !modal ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
      </footer>}
    </form>}
    {modal?.kind === 'share' && item && <SharesDialog path={path} item={item} shares={shares} busy={busy} error={error} run={run}
      updated={updated} close={() => showModal(null)} />}
    {modal?.kind === 'upload' && item && <Dialog title="Upload tệp" subtitle={'Thêm tệp vào ' + item.TieuDe}
      className="library-dialog" close={() => { if (!busy) showModal(null) }}>
      <form className="dialog-body stack" onSubmit={upload}>
        <ErrorNotice message={error} />
        <label className="library-upload"><Upload size={30} /> Chọn tệp từ máy
          <input name="files" type="file" multiple required accept={accepted} onChange={event => setChosenCount(event.target.files?.length ?? 0)} />
          <small>Tối đa {uploadConfig.maxFilesPerUpload} tệp, mỗi tệp tối đa {uploadConfig.maxFileSizeMb} MB.</small>
        </label>
        <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={() => showModal(null)}>Hủy</button>
          <button className="primary" disabled={busy || !chosenCount}>{busy ? 'Đang tải…' : chosenCount ? 'Tải ' + chosenCount + ' tệp lên' : 'Tải tệp lên'}</button></div>
      </form>
    </Dialog>}
    {modal?.kind === 'file' && <Dialog title={modal.mode === 'replace' ? 'Upload bản cập nhật' : 'Quản lý mục tệp'}
      className="library-dialog" close={() => { if (!busy) showModal(null) }}>
      <div className="dialog-body">
        <ErrorNotice message={error} />
        <FileAction file={modal.file} mode={modal.mode} path={path + '/files/' + modal.file.TepTaiLieuID}
          busy={busy} run={run} updated={message => { showModal(null); updated(message) }} back={() => showModal(null)} />
      </div>
    </Dialog>}
    {modal?.kind === 'trash' && <Dialog title={canHardDelete ? 'Xóa bộ tài liệu?' : 'Chuyển bộ tài liệu vào thùng rác?'}
      className="library-dialog" close={() => { if (!busy) showModal(null) }}>
      <div className="dialog-body stack"><ErrorNotice message={error} />
        <p>{canHardDelete
          ? 'Bạn có thể chuyển bộ vào thùng rác (khôi phục được) hoặc xóa vĩnh viễn khỏi hệ thống.'
          : 'Bộ và các tệp sẽ được ẩn khỏi kho và các lớp đang chia sẻ.'}</p>
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => showModal(null)}>Hủy</button>
          <button className={canHardDelete ? 'secondary' : 'danger'} type="button" disabled={busy} onClick={() => run(async () => {
            await api(path, 'DELETE'); changed('Đã chuyển bộ vào thùng rác.'); close()
          })}>Chuyển vào thùng rác</button>
          {canHardDelete && <button className="danger" type="button" disabled={busy} onClick={() => run(async () => {
            await api(path + '/permanent', 'DELETE'); changed('Đã xóa vĩnh viễn bộ tài liệu.'); close()
          })}>Xóa vĩnh viễn</button>}
        </div>
      </div>
    </Dialog>}
  </main>
}
