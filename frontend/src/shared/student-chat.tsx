import { Clock3, FileText, MessageCircle, PanelRightClose, PanelRightOpen, Plus, Send, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { api, errorText } from './api'
import { ErrorNotice, PreviewLink } from './ui'
import { useRemote } from './remote'
import 'katex/dist/katex.min.css'
import './student-chat.css'

type Course = { MaHocPhan: string; TenHocPhan: string }
type ChatSource = { document_id: string; file_name: string; page: number; subject_id: string; file_id: string }
type ChatMessage = { MessageId?: number; Role: 'user' | 'assistant'; Content: string; sources: ChatSource[]; CreatedAt?: string }
type Conversation = {
  ConversationId: number; SubjectId: string; TenHocPhan: string; Title: string; CreatedAt: string; UpdatedAt: string
}
type ChatReply = { answer: string; sources: ChatSource[]; conversation_id: number }
type ConversationMessage = Omit<ChatMessage, 'sources'> & { SourcesJson?: string; sources?: ChatSource[] }
type ConversationDetail = { conversation: Conversation; messages: ConversationMessage[] }

const suggestions = [
  'Tóm tắt các ý chính trong tài liệu',
  'Giải thích một khái niệm quan trọng',
  'Tìm nội dung liên quan đến bài đang học',
]

function timeLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function ChatWorkspace() {
  const courses = useRemote<Course[]>('/chat/courses')
  const [history, setHistory] = useState<Conversation[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyOpen, setHistoryOpen] = useState(true)
  const [subjectId, setSubjectId] = useState('')
  const [conversationId, setConversationId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingConversation, setLoadingConversation] = useState(false)
  const [failure, setFailure] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const selectedCourse = courses.data?.find(course => course.MaHocPhan === subjectId) ?? courses.data?.[0]

  async function refreshHistory() {
    setHistoryLoading(true)
    try {
      setHistory(await api<Conversation[]>('/chat/conversations'))
    } catch (error) {
      setFailure(errorText(error))
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => { void refreshHistory() }, [])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  function startConversation() {
    setConversationId(null)
    setMessages([])
    setQuestion('')
    setFailure('')
  }

  async function openConversation(item: Conversation) {
    setLoadingConversation(true)
    setFailure('')
    try {
      const detail = await api<ConversationDetail>(`/chat/conversations/${item.ConversationId}`)
      setConversationId(item.ConversationId)
      setSubjectId(detail.conversation.SubjectId)
      setMessages(detail.messages.map(message => ({
        ...message,
        Role: message.Role,
        sources: message.sources ?? (message.SourcesJson ? JSON.parse(message.SourcesJson) as ChatSource[] : []),
      })))
    } catch (error) {
      setFailure(errorText(error))
    } finally {
      setLoadingConversation(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = question.trim()
    if (!selectedCourse || !text || sending || loadingConversation) return
    setSending(true)
    setFailure('')
    try {
      const reply = await api<ChatReply>('/chat', 'POST', {
        subject_id: selectedCourse.MaHocPhan,
        question: text,
        conversation_id: conversationId,
      })
      setConversationId(reply.conversation_id)
      setMessages(current => [
        ...current,
        { Role: 'user', Content: text, sources: [] },
        { Role: 'assistant', Content: reply.answer, sources: reply.sources },
      ])
      setQuestion('')
      void refreshHistory()
    } catch (error) {
      setFailure(errorText(error))
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function changeCourse(value: string) {
    if (value === selectedCourse?.MaHocPhan) return
    setSubjectId(value)
    startConversation()
  }

  return <section className="chat-workspace" aria-label="Hỏi đáp tài liệu">
    <header className="chat-toolbar">
      <div className="chat-toolbar-title"><span>TRỢ LÝ HỌC TẬP</span><h1>Hỏi đáp tài liệu</h1></div>
      <div className="chat-course-picker">
        <span>Học phần</span>
        <select aria-label="Học phần" value={selectedCourse?.MaHocPhan ?? ''}
          disabled={!courses.data?.length || sending || loadingConversation}
          onChange={event => changeCourse(event.target.value)}>
          {courses.data?.map(course => <option key={course.MaHocPhan} value={course.MaHocPhan}>{course.TenHocPhan}</option>)}
        </select>
      </div>
      <div className="chat-toolbar-actions">
        <button type="button" className="chat-new-button" onClick={startConversation} disabled={!selectedCourse}>
          <Plus size={16} /> Cuộc trò chuyện mới
        </button>
        <button type="button" className="chat-history-toggle" aria-label={historyOpen ? 'Thu gọn lịch sử' : 'Mở lịch sử'}
          aria-pressed={historyOpen} onClick={() => setHistoryOpen(open => !open)}>
          {historyOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
        </button>
      </div>
    </header>

    <ErrorNotice message={failure || courses.error} />
    <div className="chat-workspace-body">
      <main className="chat-main">
        <div className="chat-messages" aria-live="polite" aria-busy={sending || loadingConversation}>
          {!messages.length && !loadingConversation && <div className="chat-welcome">
            <div className="chat-welcome-mark" aria-hidden="true"><span /><MessageCircle size={32} /><Sparkles size={15} /></div>
            <h1>Bạn muốn tìm hiểu điều gì?</h1>
            <p>Hỏi về tài liệu của {selectedCourse?.TenHocPhan ?? 'học phần'}.</p>
            <div className="chat-suggestions">
              {suggestions.map(suggestion => <button type="button" key={suggestion} disabled={!selectedCourse}
                onClick={() => setQuestion(suggestion)}>{suggestion}</button>)}
            </div>
          </div>}
          {loadingConversation && <p className="chat-loading" role="status">Đang mở cuộc trò chuyện…</p>}
          {messages.map((message, index) => <article className={'chat-message chat-message-' + message.Role}
            key={message.MessageId ?? `${index}-${message.Role}`}>
            {message.Role === 'user'
              ? <p className="chat-user-text">{message.Content}</p>
              : <div className="chat-assistant-content">
                  <div className="chat-answer-mark"><MessageCircle size={17} /></div>
                  <div className="chat-markdown"><ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{message.Content}</ReactMarkdown></div>
                  {!!message.sources.length && <div className="chat-answer-sources" aria-label="Nguồn tham khảo">
                    {message.sources.map((source, sourceIndex) => <PreviewLink key={`${source.document_id}-${source.page}-${sourceIndex}`}
                      className="chat-source-link"
                      href={`/api/chat/sources/${encodeURIComponent(source.subject_id)}/${encodeURIComponent(source.file_id)}/view#page=${source.page}`}
                      title={`${source.file_name}, trang ${source.page}`}>
                      <FileText size={14} /> {source.file_name} · tr. {source.page}
                    </PreviewLink>)}
                  </div>}
                </div>}
          </article>)}
          {sending && <div className="chat-typing" role="status"><span /><span /><span /> Đang đọc tài liệu</div>}
          <div ref={endRef} />
        </div>

        <form className="chat-composer" onSubmit={event => void submit(event)}>
          <label className="sr-only" htmlFor="chat-question">Câu hỏi về tài liệu</label>
          <textarea id="chat-question" value={question} maxLength={2000} rows={1}
            disabled={!selectedCourse || sending || loadingConversation}
            onChange={event => setQuestion(event.target.value)} onKeyDown={handleKeyDown}
            placeholder={selectedCourse ? `Hỏi về ${selectedCourse.TenHocPhan}…` : 'Chưa có học phần để hỏi đáp'} />
          <div className="chat-composer-meta"><span>Enter để gửi · Shift + Enter xuống dòng</span><small>{question.length}/2000</small></div>
          <button type="submit" aria-label="Gửi câu hỏi" disabled={!selectedCourse || !question.trim() || sending || loadingConversation}>
            <Send size={17} />
          </button>
        </form>
      </main>

      <aside className={'chat-history-panel' + (historyOpen ? '' : ' is-collapsed')}
        aria-label="Lịch sử trò chuyện" aria-hidden={!historyOpen}>
        <div className="chat-history-head"><div><h2>Lịch sử trò chuyện</h2><p>Lưu theo tài khoản của bạn</p></div>
          <Clock3 size={18} aria-hidden="true" /></div>
        {historyLoading && <p className="chat-history-state" role="status">Đang tải lịch sử…</p>}
        {!historyLoading && !history.length && <p className="chat-history-state">Các cuộc trò chuyện của bạn sẽ hiện ở đây.</p>}
        <nav className="chat-history-list">
          {history.map(item => <button type="button" key={item.ConversationId}
            className={conversationId === item.ConversationId ? 'is-active' : ''}
            aria-current={conversationId === item.ConversationId ? 'page' : undefined}
            onClick={() => void openConversation(item)}>
            <strong>{item.Title}</strong><span>{item.TenHocPhan}</span><time>{timeLabel(item.UpdatedAt)}</time>
          </button>)}
        </nav>
      </aside>
    </div>
  </section>
}
