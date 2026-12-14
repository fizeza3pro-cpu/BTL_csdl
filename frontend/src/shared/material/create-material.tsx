import { ChevronRight, FileText, Folder, Plus, Upload, X } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { accepted, api, datetimeInput, errorText, kinds, type Course, type EligibleClass, type Topic } from '../api'
import { useRemote } from '../remote'
import { ErrorNotice } from '../ui'
import { uploadConfig } from '../config'
import './create-material.css'

const extensions = new Set(accepted.split(','))
const localDate = (date: Date) => datetimeInput(date).slice(0, 10)
const fileKey = (file: File) => JSON.stringify([file.name, file.size, file.lastModified])
const countFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

function fileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return countFormat.format(bytes / (1024 * 1024)) + ' MB'
  if (bytes >= 1024) return countFormat.format(bytes / 1024) + ' KB'
  return bytes + ' byte'
}

type ClassChoice = { allowDownload: boolean; expires: string }

export function CreateMaterial({ initials, initialCourse, initialTopic, cancel, saved }: {
  initials: string; initialCourse: string; initialTopic: string; cancel: () => void
  saved: (id: string, shared: boolean) => void
}) {
  const [selectedCourse, setSelectedCourse] = useState(initialCourse)
  const [selectedTopic, setSelectedTopic] = useState(initialTopic)
  const [topicRevision, setTopicRevision] = useState(0)
  const [newTopic, setNewTopic] = useState(false)
  const [topicName, setTopicName] = useState('')
  const [attachments, setAttachments] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [shareEnabled, setShareEnabled] = useState(true)
  const [choices, setChoices] = useState<Record<string, ClassChoice>>({})
  const [commonDate, setCommonDate] = useState(() => localDate(new Date(Date.now() + 30 * 86400000)))
  const [individualDates, setIndividualDates] = useState(false)
  const [pending, setPending] = useState<'save' | 'topic' | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const courses = useRemote<Course[]>('/courses/for-creation')
  const course = courses.data?.find(item => item.MaHocPhan === selectedCourse)
  const coursePath = course ? '/courses/' + course.MaHocPhan : null
  const topics = useRemote<Topic[]>(coursePath ? coursePath + '/topics' : null, topicRevision)
  const classes = useRemote<EligibleClass[]>(coursePath && shareEnabled ? coursePath + '/eligible-classes' : null)
  const topic = topics.data?.find(item => item.MaChuDe === selectedTopic)
  const selectedClasses = (classes.data ?? []).filter(room => choices[room.LopHPID])
  const busy = pending !== null
  const today = localDate(new Date())
  const canSave = !!topic && !topics.loading && !busy

  function changeCourse(courseId: string) {
    setSelectedCourse(courseId)
    setSelectedTopic('')
    setChoices({})
    setNewTopic(false)
    setTopicName('')
    setError('')
  }

  function addFiles(incoming: File[]) {
    if (!incoming.length || busy) return
    const files = new Map(attachments.map(file => [fileKey(file), file]))
    for (const file of incoming) {
      const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      if (!extensions.has(extension) || file.name.length > uploadConfig.maxFilenameChars) {
        setError('Định dạng hoặc tên tệp không hợp lệ: ' + file.name)
        return
      }
      if (!file.size || file.size > uploadConfig.maxFileSizeBytes) {
        setError(`Mỗi tệp phải có nội dung và không vượt quá ${uploadConfig.maxFileSizeMb} MB.`)
        return
      }
      files.set(fileKey(file), file)
    }
    if (files.size > uploadConfig.maxFilesPerUpload) {
      setError(`Bạn có thể đính kèm tối đa ${uploadConfig.maxFilesPerUpload} tệp.`)
      return
    }
    setAttachments([...files.values()])
    setError('')
  }

  async function addTopic() {
    if (!coursePath || !topicName.trim() || busy) return
    setPending('topic')
    setError('')
    try {
      const created = await api<Topic>(coursePath + '/topics', 'POST', { title: topicName.trim() })
      setSelectedTopic(created.MaChuDe)
      setTopicRevision(value => value + 1)
      setNewTopic(false)
      setTopicName('')
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setPending(null)
    }
  }

  function chooseClass(id: string, checked: boolean) {
    setChoices(previous => {
      const next = { ...previous }
      if (checked) next[id] = { allowDownload: false, expires: '' }
      else delete next[id]
      return next
    })
  }

  function updateClass(id: string, changes: Partial<ClassChoice>) {
    setChoices(previous => ({ ...previous, [id]: { ...previous[id], ...changes } }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || !topic) return
    const share = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'share'
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title')).trim()
    if (!title) {
      setError('Nhập tên bộ tài liệu.')
      return
    }
    if (share && (!shareEnabled || !selectedClasses.length || !attachments.length)) {
      setError('Chọn ít nhất một lớp và đính kèm ít nhất một tệp để chia sẻ.')
      return
    }
    const shares = []
    if (share) {
      for (const room of selectedClasses) {
        const choice = choices[room.LopHPID]
        const expiry = new Date((individualDates ? choice.expires || commonDate : commonDate) + 'T23:59:59')
        if (!(expiry.getTime() > Date.now())) {
          setError('Chọn hạn chia sẻ hợp lệ cho lớp ' + room.MaLopHP + '.')
          return
        }
        shares.push({ class_id: room.LopHPID, expires_at: expiry.toISOString(), allow_download: choice.allowDownload })
      }
    }
    const data = new FormData()
    data.set('metadata', JSON.stringify({
      topic: topic.MaChuDe, title, kind: Number(fields.get('kind')),
      description: String(fields.get('description') ?? '').trim(), shares,
    }))
    for (const file of attachments) data.append('files', file)
    setPending('save')
    setError('')
    try {
      const result = await api<{ TaiLieuID: string }>('/materials/with-files', 'POST', data)
      saved(result.TaiLieuID, share)
    } catch (failure) {
      setError(errorText(failure))
      setPending(null)
    }
  }

  return <div className="create-page">
    <div className="create-shell">
      <header className="create-header">
        <button className="create-brand" type="button" onClick={cancel} disabled={busy}>
          <span><Folder size={21} /></span> Kho tài liệu
        </button>
        <span className="create-avatar" aria-hidden="true">{initials}</span>
      </header>
      <main className="create-content">
        <nav className="create-breadcrumb" aria-label="Đường dẫn">
          <button type="button" onClick={cancel} disabled={busy}>Kho tài liệu</button>
          {course ? <><ChevronRight size={15} /><span>{course.TenHocPhan}</span></> : null}
          {topic ? <><ChevronRight size={15} /><span>{topic.TenChuDe}</span></> : null}
        </nav>
        <h1>Tạo tài liệu mới</h1>
        <ErrorNotice message={error || courses.error || topics.error} />
        <form onSubmit={submit}>
          <fieldset className="create-columns" disabled={busy}>
            <div className="create-left">
              <section className="create-info" aria-labelledby="material-info">
                <h2 id="material-info">Thông tin tài liệu</h2>
                <div className="create-identity-row">
                  <label>Tên bộ tài liệu<input name="title" required maxLength={uploadConfig.maxMaterialTitleChars} placeholder="Ví dụ: Chuẩn hóa dữ liệu" /></label>
                  <label>Học phần
                    <select required value={course?.MaHocPhan ?? ''} onChange={event => changeCourse(event.target.value)}>
                      <option value="">{courses.loading ? 'Đang tải học phần…' : 'Chọn học phần thuộc bộ môn'}</option>
                      {courses.data?.map(item => <option key={item.MaHocPhan} value={item.MaHocPhan}>{item.TenHocPhan}</option>)}
                    </select>
                  </label>
                </div>
                {courses.data?.length === 0 ? <p className="muted">Bộ môn của bạn chưa có học phần.</p> : null}
                <div className="create-topic-row">
                  <label>Chủ đề
                    <select required disabled={!course || topics.loading} value={topic?.MaChuDe ?? ''}
                      onChange={event => setSelectedTopic(event.target.value)}>
                      <option value="">{topics.loading ? 'Đang tải chủ đề…' : 'Chọn chủ đề'}</option>
                      {topics.data?.map(item => <option key={item.MaChuDe} value={item.MaChuDe}>{item.TenChuDe}</option>)}
                    </select>
                  </label>
                  <button className="create-button" type="button" disabled={!course || topics.loading}
                    aria-expanded={newTopic} onClick={() => setNewTopic(open => !open)}><Plus size={17} /> Chủ đề mới</button>
                  <label>Loại tài liệu
                    <select name="kind" defaultValue="0">
                      {kinds.map((kind, index) => <option key={kind} value={index}>{kind}</option>)}
                    </select>
                  </label>
                </div>
                {newTopic ? <div className="create-topic-add">
                  <label>Tên chủ đề<input value={topicName} maxLength={uploadConfig.maxTopicTitleChars} onChange={event => setTopicName(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void addTopic() } }} /></label>
                  <button className="create-button" type="button" disabled={!topicName.trim()} onClick={addTopic}>Thêm chủ đề</button>
                </div> : null}
                <details className="create-description">
                  <summary>Mô tả (không bắt buộc)</summary>
                  <textarea aria-label="Mô tả" name="description" maxLength={uploadConfig.maxDescriptionChars} rows={3} />
                </details>
              </section>

              <section aria-labelledby="material-files">
                <h2 id="material-files">Tệp đính kèm</h2>
                <div className="create-dropzone" data-dragging={dragging}
                  onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true) }}
                  onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }}
                  onDrop={event => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files)) }}>
                  <span className="create-upload-icon"><Upload size={22} /></span>
                  <strong>Kéo thả tệp vào đây</strong>
                  <input ref={input} type="file" multiple accept={accepted} aria-label="Tệp đính kèm" hidden
                    onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
                  <button className="create-button" type="button" onClick={() => input.current?.click()}>Chọn tệp từ máy</button>
                  <small>Tối đa {uploadConfig.maxFilesPerUpload} tệp, {uploadConfig.maxFileSizeMb} MB mỗi tệp.</small>
                </div>
                {attachments.length ? <ul className="create-file-list">
                  {attachments.map(file => <li key={fileKey(file)}>
                    <FileText size={17} aria-hidden="true" /><span>{file.name}</span><small>{fileSize(file.size)}</small>
                    <button type="button" aria-label={'Bỏ tệp ' + file.name}
                      onClick={() => { setAttachments(previous => previous.filter(item => fileKey(item) !== fileKey(file))); setError('') }}>
                      <X size={16} />
                    </button>
                  </li>)}
                </ul> : null}
              </section>
            </div>

            <section className="create-share" aria-labelledby="create-share-title">
              <div className="create-share-head">
                <h2 id="create-share-title">Chia sẻ cho lớp</h2>
                <button type="button" role="switch" aria-checked={shareEnabled} aria-labelledby="create-share-title"
                  className="create-switch" onClick={() => setShareEnabled(enabled => !enabled)}><span /></button>
              </div>
              {!shareEnabled ? <p className="muted">Bộ tài liệu sẽ được lưu riêng trong kho của bạn.</p> : <>
                <p className="muted">Chọn lớp bạn đang được phân công.</p>
                <ErrorNotice message={classes.error} />
                {!course ? <p className="create-share-empty">Chọn học phần để xem các lớp.</p> : null}
                {classes.loading ? <p className="create-share-empty" role="status">Đang tải danh sách lớp…</p> : null}
                {classes.data?.length === 0 ? <p className="create-share-empty">Bạn chưa được phân công lớp đang mở cho học phần này.</p> : null}
                {classes.data?.map(room => {
                  const choice = choices[room.LopHPID]
                  return <div className="create-class" key={room.LopHPID}>
                    <label className="check-label">
                      <input type="checkbox" checked={!!choice} onChange={event => chooseClass(room.LopHPID, event.target.checked)} />
                      <span><strong>{room.MaLopHP}</strong><small>Kỳ {room.KySo}, {room.NamBatDau}–{room.NamBatDau + 1}</small></span>
                    </label>
                    <select aria-label={'Quyền của lớp ' + room.MaLopHP} disabled={!choice} value={choice?.allowDownload ? 'download' : 'view'}
                      onChange={event => updateClass(room.LopHPID, { allowDownload: event.target.value === 'download' })}>
                      <option value="view">Chỉ xem</option><option value="download">Xem và tải</option>
                    </select>
                    {individualDates && choice ? <label className="create-class-date">Hạn chia sẻ lớp {room.MaLopHP}
                      <input type="date" min={today} value={choice.expires || commonDate}
                        onChange={event => updateClass(room.LopHPID, { expires: event.target.value })} />
                    </label> : null}
                  </div>
                })}
                {classes.data?.length ? <div className="create-deadline">
                  <label>Hạn chia sẻ chung
                    <input type="date" min={today} value={commonDate} onChange={event => setCommonDate(event.target.value)} />
                  </label>
                  <button type="button" className="create-text-button" aria-pressed={individualDates}
                    onClick={() => setIndividualDates(active => !active)}>
                    {individualDates ? 'Dùng hạn chung' : 'Đặt hạn riêng từng lớp'}
                  </button>
                </div> : null}
                <p className="create-share-count" role="status">{selectedClasses.length} lớp đã chọn</p>
                {selectedClasses.length > 0 && !attachments.length ? <p className="muted">Đính kèm ít nhất một tệp để chia sẻ.</p> : null}
              </>}
            </section>
          </fieldset>
          <footer className="create-actions">
            <button className="create-button" type="button" disabled={busy} onClick={cancel}>Hủy</button>
            <button className="create-button" type="submit" formNoValidate value="private" disabled={!canSave}>Lưu vào kho</button>
            <button className="create-button create-primary" type="submit" value="share"
              disabled={!canSave || !shareEnabled || !selectedClasses.length || !attachments.length}>
              {pending === 'save' ? 'Đang lưu…' : 'Lưu và chia sẻ'}
            </button>
          </footer>
        </form>
      </main>
    </div>
  </div>
}
