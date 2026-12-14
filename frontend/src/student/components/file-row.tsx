import { Download, Eye, FileText } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { PreviewLink } from '../../shared/ui/index'
import type { FileEntry } from '../workspace'

const supportedPreview = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
export function FileRow({ file, room, selected, selectMode, selectionDisabled, onSelect, onLongPress }: {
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
  const canPreview = supportedPreview.has(file.MimeType) || name.toLowerCase().endsWith('.docx')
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
        aria-label={'Chá»n ' + name} onChange={event => onSelect(event.target.checked)} />
    </label> : selectMode ? <span aria-hidden="true" /> : null}
    <span className="student-file-symbol" aria-hidden="true">
      <FileText size={19} />
      {canPreview && file.MimeType.startsWith('image/') &&
        <img src={endpoint + '/view'} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} />}
    </span>
    <span><strong>{name}</strong>
      <small>Báº£n {file.SoPhienBan} Â· {file.ChoPhepTaiXuong ? 'Xem vÃ  táº£i' : 'Chá»‰ xem'}</small>
      {!canPreview && !file.ChoPhepTaiXuong && <small>Äá»‹nh dáº¡ng chÆ°a há»— trá»£ xem trá»±c tuyáº¿n.</small>}
    </span>
    <div className="student-file-actions">
      {canPreview && <PreviewLink className="small-button" href={endpoint + '/view'} title={name} mimeType={file.MimeType}><Eye size={15} /> Xem</PreviewLink>}
      {file.ChoPhepTaiXuong && <a className="small-button" href={endpoint + '/download'} download><Download size={15} /> Táº£i xuá»‘ng</a>}
    </div>
  </li>
}


