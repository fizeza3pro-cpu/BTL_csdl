import { CircleAlert, Download, Eye, Folder, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Folder size={20} /></span><span>Kho Tài liệu</span></div>
}

export function ErrorNotice({ message }: { message: string }) {
  return message ? <p className="error" role="alert"><CircleAlert size={18} />{message}</p> : null
}

export function Dialog({ title, subtitle, className, children, close }: {
  title: string; subtitle?: string; className?: string; children: ReactNode; close: () => void
}) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={ref} className={className} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-head"><div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      <button className="icon-button" type="button" aria-label="Đóng" onClick={close}><X size={21} /></button>
    </div>
    {children}
  </dialog>
}

export function VersionLinks({ id, mime }: { id: string; mime: string | null }) {
  const preview = mime && ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(mime)
  return <span className="flex flex-wrap gap-2">
    {preview ? <a className="small-button" href={'/api/versions/' + id + '?preview=true'} target="_blank" rel="noreferrer"><Eye size={16} /> Xem</a> : null}
    <a className="small-button" href={'/api/versions/' + id} download><Download size={16} /> Tải xuống</a>
  </span>
}
