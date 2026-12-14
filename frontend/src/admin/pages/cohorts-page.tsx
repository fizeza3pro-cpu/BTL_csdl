import { ArrowLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../shared/api'
import { ErrorNotice } from '../../shared/ui/index'
import { Pagination, Panel, pageItems } from '../components/management-ui'
import type { ManagementActions } from './users-page'
import { val, type TrainingReference } from '../workspace'

export function CohortsPanel({ refs, actions }: { refs: TrainingReference; actions: ManagementActions }) {
  const [query, setQuery] = useState('')
  const [selectedCohort, setSelectedCohort] = useState('')
  const [cohortPage, setCohortPage] = useState(1)
  const [studentPage, setStudentPage] = useState(1)
  const [studentQuery, setStudentQuery] = useState('')
  const normalized = query.trim().toLocaleLowerCase('vi')
  const list = refs.cohorts.filter(item => !normalized || [item.TenLop, item.MaLopCN, item.KhoaTuyenSinh]
    .some(value => value.toLocaleLowerCase('vi').includes(normalized)))
  const selected = refs.cohorts.find(item => item.MaLopCN === selectedCohort)
  const students = refs.students.filter(student => student.MaLopCN === selectedCohort)
  const normalizedStudentQuery = studentQuery.trim().toLocaleLowerCase('vi')
  const visibleStudents = students.filter(student => !normalizedStudentQuery ||
    [student.HoTen, student.MaHV, student.TenLop ?? '', student.KhoaTuyenSinh ?? '']
      .some(value => value.toLocaleLowerCase('vi').includes(normalizedStudentQuery)))
  const availableStudents = refs.students.filter(student => student.MaLopCN !== selectedCohort)
  const programOptions = refs.programs.map(item => ({ id: item.MaCTDT, label: item.TenCTDT }))
  function createCohort() {
    actions.show({
      title: 'Táº¡o lá»›p chuyÃªn ngÃ nh',
      label: 'Táº¡o lá»›p chuyÃªn ngÃ nh',
      fields: [
        { name: 'title', label: 'TÃªn lá»›p', maxLength: 100 },
        { name: 'program', label: 'ChÆ°Æ¡ng trÃ¬nh', choices: programOptions },
        { name: 'cohort', label: 'KhÃ³a tuyá»ƒn sinh', maxLength: 20, pattern: 'K(57|58|59|60|61|62)' },
      ],
      submit: form => api('/training/cohorts', 'POST', { title: val(form, 'title'), program: val(form, 'program'), cohort: val(form, 'cohort') }),
    })
  }
  return <>
    <div className="management-page-heading">
      <h1>Lá»›p chuyÃªn ngÃ nh</h1>
      <button className="primary" onClick={createCohort}><Plus size={17} /> Táº¡o lá»›p chuyÃªn ngÃ nh</button>
    </div>
    <ErrorNotice message={actions.dialog ? '' : actions.error} />
    <p className="notice" role="status">{actions.notice}</p>
    {selected ? <>
      <button className="management-back breadcrumb-link" onClick={() => { setSelectedCohort(''); setStudentPage(1); setStudentQuery('') }}>
        <ArrowLeft size={16} /> Danh sÃ¡ch lá»›p chuyÃªn ngÃ nh
      </button>
      <div className="management-page-heading">
        <div><h2>{selected.TenLop}</h2><p className="muted">{selected.MaLopCN} Â· {selected.KhoaTuyenSinh}</p></div>
      </div>
      <Panel title={'Há»c viÃªn Â· ' + visibleStudents.length} action={<div className="management-toolbar cohort-student-tools">
        <label className="search management-search"><Search size={16} aria-hidden="true" />
          <input type="search" aria-label="TÃ¬m há»c viÃªn trong lá»›p" placeholder="TÃªn hoáº·c mÃ£ há»c viÃªn"
            value={studentQuery} onChange={event => { setStudentQuery(event.target.value); setStudentPage(1) }} />
        </label>
        <button className="secondary" onClick={() => actions.show({
        title: 'ThÃªm há»c viÃªn vÃ o ' + selected.TenLop,
        label: 'ThÃªm vÃ o lá»›p chuyÃªn ngÃ nh',
        note: 'Náº¿u há»c viÃªn Ä‘ang á»Ÿ lá»›p chuyÃªn ngÃ nh khÃ¡c, há»c viÃªn sáº½ Ä‘Æ°á»£c chuyá»ƒn sang lá»›p nÃ y.',
        fields: [{ name: 'student', label: 'Há»c viÃªn', choices: availableStudents
          .map(student => ({ id: student.MaHV, label: student.HoTen + ' Â· ' + student.MaHV + (student.TenLop ? ' Â· ' + student.TenLop : '') })) }],
        submit: form => api('/training/cohorts/' + selected.MaLopCN + '/students', 'POST', { student: val(form, 'student') }),
      })}><Plus size={16} /> ThÃªm há»c viÃªn</button>
      </div>}>
        {!students.length && <p className="management-empty">Lá»›p chuyÃªn ngÃ nh chÆ°a cÃ³ há»c viÃªn.</p>}
        {!!students.length && !visibleStudents.length && <p className="management-empty">KhÃ´ng tÃ¬m tháº¥y há»c viÃªn phÃ¹ há»£p.</p>}
        {pageItems(visibleStudents, studentPage).map(student => <div className="management-row" key={student.MaHV}>
          <span><strong>{student.HoTen}</strong><small>{student.MaHV} Â· {student.TenLop ?? 'ChÆ°a xáº¿p lá»›p'} Â· KhÃ³a {student.KhoaTuyenSinh ?? 'â€”'}</small></span>
        </div>)}
        <Pagination page={studentPage} total={visibleStudents.length} onChange={setStudentPage} />
      </Panel>
    </> : <Panel title="Danh sÃ¡ch lá»›p chuyÃªn ngÃ nh" action={<label className="search management-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label="TÃ¬m lá»›p chuyÃªn ngÃ nh" placeholder="TÃªn lá»›p, mÃ£ lá»›p hoáº·c khÃ³a"
        value={query} onChange={event => { setQuery(event.target.value); setCohortPage(1) }} />
    </label>}>
      {list.length === 0 && <p className="management-empty">ChÆ°a tÃ¬m tháº¥y lá»›p chuyÃªn ngÃ nh phÃ¹ há»£p.</p>}
      {pageItems(list, cohortPage).map(item => {
        const program = refs.programs.find(p => p.MaCTDT === item.MaCTDT)?.TenCTDT ?? item.MaCTDT
        const count = refs.students.filter(student => student.MaLopCN === item.MaLopCN).length
        return <button className="management-row" key={item.MaLopCN} onClick={() => { setSelectedCohort(item.MaLopCN); setStudentPage(1) }}>
          <span><strong>{item.TenLop}</strong><small>{item.MaLopCN} Â· {item.KhoaTuyenSinh} Â· {program}</small></span>
          <small>{count} há»c viÃªn</small><ChevronRight size={16} />
        </button>
      })}
      <Pagination page={cohortPage} total={list.length} onChange={setCohortPage} />
    </Panel>}
  </>
}



