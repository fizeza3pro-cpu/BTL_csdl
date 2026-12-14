import { Search } from 'lucide-react'
import { useState } from 'react'
import { Panel, Pagination, pageItems } from '../components/management-ui'
import type { TrainingReference } from '../workspace'

export function DepartmentsPanel({ refs }: { refs: TrainingReference }) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const normalized = query.trim().toLocaleLowerCase('vi')
  const list = refs.departments.filter(item => !normalized || [item.TenBoMon, item.MaBoMon]
    .some(value => value.toLocaleLowerCase('vi').includes(normalized)))
  return <>
    <div className="management-page-heading"><h1>Bá»™ mÃ´n</h1></div>
    <Panel title="Danh sÃ¡ch bá»™ mÃ´n" action={<label className="search management-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label="TÃ¬m bá»™ mÃ´n" placeholder="TÃªn hoáº·c mÃ£ bá»™ mÃ´n"
        value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} />
    </label>}>
      {list.length === 0 && <p className="management-empty">ChÆ°a tÃ¬m tháº¥y bá»™ mÃ´n phÃ¹ há»£p.</p>}
      {pageItems(list, page).map(item => {
        const courseCount = refs.courses.filter(course => course.MaBoMon === item.MaBoMon).length
        const teacherCount = refs.teachers.filter(teacher => teacher.MaBoMon === item.MaBoMon).length
        return <div className="management-row" key={item.MaBoMon}>
          <span><strong>{item.TenBoMon}</strong><small>{item.MaBoMon}</small></span>
          <small>{courseCount} há»c pháº§n Â· {teacherCount} giáº£ng viÃªn</small>
        </div>
      })}
      <Pagination page={page} total={list.length} onChange={setPage} />
    </Panel>
  </>
}


