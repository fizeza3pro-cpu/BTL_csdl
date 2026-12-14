import { ChevronRight, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { api } from '../../shared/api'
import { ErrorNotice } from '../../shared/ui/index'
import { Pagination, Panel, pageItems } from '../components/management-ui'
import type { ManagementActions } from './users-page'
import { val, type TrainingReference } from '../workspace'

export function CatalogPanel({ refs, actions }: { refs: TrainingReference; actions: ManagementActions }) {
  const [section, setSection] = useState<'course' | 'program'>('course')
  const [programID, setProgramID] = useState('')
  const [page, setPage] = useState(1)
  const [programCoursesPage, setProgramCoursesPage] = useState(1)
  const selected = refs.programs.find(item => item.MaCTDT === programID)
  const courses = pageItems(refs.courses, page)
  const programs = pageItems(refs.programs, page)
  const programCourses = refs.programCourses.filter(item => item.MaCTDT === selected?.MaCTDT)
  const title = section === 'course' ? 'Há»c pháº§n' : 'ChÆ°Æ¡ng trÃ¬nh Ä‘Ã o táº¡o'
  function create() {
    if (section === 'course') {
      actions.show({
        title: 'Táº¡o há»c pháº§n',
        label: 'Táº¡o há»c pháº§n',
        fields: [
          { name: 'title', label: 'TÃªn há»c pháº§n', maxLength: 150 },
          { name: 'department', label: 'Bá»™ mÃ´n', choices: refs.departments.map(item => ({ id: item.MaBoMon, label: item.TenBoMon })) },
          { name: 'credits', label: 'Sá»‘ tÃ­n chá»‰', type: 'number', min: 1, max: 255 },
        ],
        submit: form => api('/training/courses', 'POST', { title: val(form, 'title'), department: val(form, 'department'), credits: Number(val(form, 'credits')) }),
      })
      return
    }
    actions.show({
      title: 'Táº¡o chÆ°Æ¡ng trÃ¬nh Ä‘Ã o táº¡o',
      label: 'Táº¡o chÆ°Æ¡ng trÃ¬nh',
      fields: [
        { name: 'title', label: 'TÃªn chÆ°Æ¡ng trÃ¬nh', maxLength: 150 },
        { name: 'major', label: 'NgÃ nh há»c', maxLength: 100 },
        { name: 'credits', label: 'Tá»•ng tÃ­n chá»‰', type: 'number', min: 1, max: 32767 },
      ],
      submit: form => api('/training/programs', 'POST', { title: val(form, 'title'), major: val(form, 'major'), credits: Number(val(form, 'credits')) }),
    })
  }
  return <>
    <div className="management-tabs" aria-label="NhÃ³m danh má»¥c">
      <button aria-pressed={section === 'course'} onClick={() => { setSection('course'); setPage(1) }}>Há»c pháº§n</button>
      <button aria-pressed={section === 'program'} onClick={() => { setSection('program'); setPage(1) }}>ChÆ°Æ¡ng trÃ¬nh Ä‘Ã o táº¡o</button>
    </div>
    <Panel title={title} action={<button className="primary" onClick={create}><Plus size={16} /> Táº¡o má»›i</button>}>
      {section === 'course' && courses.map(item => <div className="management-row" key={item.MaHocPhan}>
        <span><strong>{item.TenHocPhan}</strong><small>{item.MaHocPhan} Â· {item.TenBoMon}</small></span><small>{item.SoTinChi} tÃ­n chá»‰</small>
      </div>)}
      {section === 'program' && programs.map(item => <button className="management-row" key={item.MaCTDT}
        aria-expanded={programID === item.MaCTDT} onClick={() => { setProgramID(current => current === item.MaCTDT ? '' : item.MaCTDT); setProgramCoursesPage(1) }}>
        <span><strong>{item.TenCTDT}</strong><small>{item.MaCTDT} Â· {item.NganhHoc}</small></span><small>{item.TongTinChi} tÃ­n chá»‰</small><ChevronRight size={16} />
      </button>)}
      <Pagination page={page} total={section === 'course' ? refs.courses.length : refs.programs.length} onChange={setPage} />
    </Panel>
    {section === 'program' && selected && <Panel title={'Há»c pháº§n Â· ' + selected.TenCTDT} action={<button className="secondary"
      onClick={() => actions.show({
        title: 'GÃ¡n há»c pháº§n vÃ o chÆ°Æ¡ng trÃ¬nh',
        label: 'LÆ°u há»c pháº§n',
        fields: [
          { name: 'course', label: 'Há»c pháº§n', choices: refs.courses.map(item => ({ id: item.MaHocPhan, label: item.TenHocPhan })) },
          { name: 'term', label: 'Há»c ká»³ dá»± kiáº¿n', type: 'number', min: 1, max: 255 },
          { name: 'required', label: 'NhÃ³m há»c pháº§n', defaultValue: 'yes', choices: [{ id: 'yes', label: 'Báº¯t buá»™c' }, { id: 'no', label: 'Tá»± chá»n' }] },
        ],
        submit: form => api('/training/programs/' + selected.MaCTDT + '/courses', 'PUT', {
          course: val(form, 'course'),
          term: Number(val(form, 'term')),
          required: val(form, 'required') === 'yes',
        }),
      })}>GÃ¡n há»c pháº§n</button>}>
      {pageItems(programCourses, programCoursesPage).map(item => <div className="management-row" key={item.MaHocPhan}>
        <span>{refs.courses.find(course => course.MaHocPhan === item.MaHocPhan)?.TenHocPhan ?? item.MaHocPhan}</span>
        <small>Ká»³ {item.HocKyDuKien} Â· {item.BatBuoc ? 'Báº¯t buá»™c' : 'Tá»± chá»n'}</small>
      </div>)}
      <Pagination page={programCoursesPage} total={programCourses.length} onChange={setProgramCoursesPage} />
    </Panel>}
  </>
}



