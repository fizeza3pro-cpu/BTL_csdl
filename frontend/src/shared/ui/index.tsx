import { CircleAlert, Download, Eye, Folder, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export function Brand() {
  return <div className="brand"><span className="brand-icon"><Folder size={20} /></span><span>Kho Tài liệu</span></div>
}

export function ErrorNotice({ message }: { message: string }) {
  return message ? <p className="error" role="alert"><CircleAlert size={18} />{message}</p> : null
}

export function PreviewLink({ href, title, mimeType, className, children }: {
  href: string; title: string; mimeType?: string | null; className?: string; children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [panelWidth, setPanelWidth] = useState<number | null>(null)
  const [wordStatus, setWordStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [wordError, setWordError] = useState('')
  const panelRef = useRef<HTMLElement>(null)
  const wordBodyRef = useRef<HTMLDivElement>(null)
  const wordStyleRef = useRef<HTMLDivElement>(null)
  const resizeStart = useRef<{ pointerX: number; width: number } | null>(null)
  const isDocx = mimeType === DOCX_MIME || /\.docx(?:$|[?#])/i.test(title)

  useEffect(() => {
    if (!open || !isDocx) return
    const controller = new AbortController()
    let cancelled = false
    setWordStatus('loading')
    setWordError('')

    async function loadWordDocument() {
      try {
        const response = await fetch(href, { credentials: 'same-origin', signal: controller.signal })
        if (!response.ok) {
          const problem = await response.json().catch(() => null)
          throw new Error(typeof problem?.detail === 'string' ? problem.detail : 'Không tải được tài liệu Word.')
        }
        const data = await response.arrayBuffer()
        if (cancelled || !wordBodyRef.current || !wordStyleRef.current) return
        const { renderAsync } = await import('docx-preview')
        if (cancelled || !wordBodyRef.current || !wordStyleRef.current) return
        await renderAsync(data, wordBodyRef.current, wordStyleRef.current, {
          className: 'docx',
          inWrapper: true,
          breakPages: true,
          useBase64URL: true,
        })
        if (!cancelled) setWordStatus('ready')
      } catch (error) {
        if (cancelled || controller.signal.aborted) return
        setWordStatus('error')
        setWordError(error instanceof Error ? error.message : 'Không thể hiển thị tài liệu Word này.')
      }
    }

    void loadWordDocument()
    return () => {
      cancelled = true
      controller.abort()
      wordBodyRef.current?.replaceChildren()
      wordStyleRef.current?.replaceChildren()
    }
  }, [href, isDocx, open])

  function resizeBy(delta: number) {
    const width = panelWidth ?? panelRef.current?.getBoundingClientRect().width ?? Math.min(1100, window.innerWidth * .78)
    setPanelWidth(Math.max(360, Math.min(window.innerWidth - 24, width + delta)))
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return <>
    <a className={className} href={href} aria-haspopup="dialog"
      onClick={event => { event.preventDefault(); setOpen(true) }}>{children}</a>
    {open && <div className="document-preview-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) setOpen(false)
    }}>
      <section ref={panelRef} className="document-preview" style={panelWidth ? { width: panelWidth } : undefined}
        role="dialog" aria-modal="true" aria-label={'Xem tài liệu ' + title}>
        <div className="document-preview-resize" role="separator" aria-orientation="vertical" tabIndex={0}
          aria-label="Kéo để đổi độ rộng cửa sổ xem trước"
          onPointerDown={event => {
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            resizeStart.current = { pointerX: event.clientX, width: panelRef.current?.getBoundingClientRect().width ?? 600 }
          }}
          onPointerMove={event => {
            const start = resizeStart.current
            if (start) setPanelWidth(Math.max(360, Math.min(window.innerWidth - 24, start.width + start.pointerX - event.clientX)))
          }}
          onPointerUp={event => {
            resizeStart.current = null
            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
          }}
          onPointerCancel={() => { resizeStart.current = null }}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft') { event.preventDefault(); resizeBy(32) }
            if (event.key === 'ArrowRight') { event.preventDefault(); resizeBy(-32) }
          }} />
        <header className="document-preview-head">
          <h2 title={title}>{title}</h2>
          <div>
            <a className="small-button" href={href} target="_blank" rel="noreferrer">Mở tab mới</a>
            <button className="icon-button" type="button" aria-label="Đóng xem trước" onClick={() => setOpen(false)}><X size={20} /></button>
          </div>
        </header>
        {isDocx ? <div className="document-preview-word" aria-busy={wordStatus === 'loading'}>
          {wordStatus === 'loading' && <p className="document-preview-state" role="status">Đang tải bản xem trước Word…</p>}
          {wordStatus === 'error' && <p className="document-preview-state document-preview-error" role="alert">{wordError}</p>}
          <div ref={wordStyleRef} className="document-preview-word-styles" />
          <div ref={wordBodyRef} className="document-preview-word-body" />
        </div> : <iframe src={href} title={'Xem trước: ' + title} />}
      </section>
    </div>}
  </>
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

export function VersionLinks({ id, mime, filename }: { id: string; mime: string | null; filename?: string }) {
  const isDocx = mime === DOCX_MIME || filename?.toLowerCase().endsWith('.docx')
  const preview = !!mime && ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', DOCX_MIME].includes(mime) || isDocx
  return <span className="flex flex-wrap gap-2">
    {preview ? <PreviewLink className="small-button" href={'/api/versions/' + id + '?preview=true'} title={filename || 'tài liệu'} mimeType={mime}><Eye size={16} /> Xem</PreviewLink> : null}
    <a className="small-button" href={'/api/versions/' + id} download><Download size={16} /> Tải xuống</a>
  </span>
}
