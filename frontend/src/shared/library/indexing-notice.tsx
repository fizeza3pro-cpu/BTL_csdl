import { useEffect, useState } from 'react'
import { AlertCircle, Check, LoaderCircle, X } from 'lucide-react'
import { api } from '../api'

type IndexStatus = { TaiLieuID: string; TrangThai: 'DANG_XU_LY' | 'HOAN_TAT' | 'LOI' }

export function IndexingNotice() {
  const [items, setItems] = useState<IndexStatus[]>([])

  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    const refresh = async () => {
      try {
        const result = await api<IndexStatus[]>('/rag/indexing')
        if (!stopped) setItems(result)
      } catch {
        // A transient poll failure should not interrupt upload or navigation.
      } finally {
        if (!stopped) timer = window.setTimeout(refresh, 1500)
      }
    }
    void refresh()
    return () => { stopped = true; if (timer) window.clearTimeout(timer) }
  }, [])

  async function dismiss(id: string) {
    try {
      await api('/rag/indexing/' + encodeURIComponent(id), 'DELETE')
      setItems(current => current.filter(item => item.TaiLieuID !== id))
    } catch {
      // Keep the notification visible so the user can retry closing it.
    }
  }

  if (!items.length) return null
  return <div className="rag-indexing-notices" aria-label="Trạng thái lập chỉ mục tài liệu">
    {items.map(item => <div className={'rag-indexing-notice rag-indexing-' + item.TrangThai} key={item.TaiLieuID} role="status" aria-live="polite">
      {item.TrangThai === 'DANG_XU_LY' ? <LoaderCircle className="rag-indexing-spinner" size={16} />
        : item.TrangThai === 'HOAN_TAT' ? <Check size={16} /> : <AlertCircle size={16} />}
      <span>{item.TrangThai === 'DANG_XU_LY' ? 'Đang embedding tài liệu…'
        : item.TrangThai === 'HOAN_TAT' ? 'Đã embedding xong tài liệu'
          : 'Embedding tài liệu thất bại'}</span>
      {item.TrangThai !== 'DANG_XU_LY' && <button type="button" aria-label="Đóng thông báo" onClick={() => void dismiss(item.TaiLieuID)}><X size={14} /></button>}
    </div>)}
  </div>
}
