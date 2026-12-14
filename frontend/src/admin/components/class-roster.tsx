import { FileUp, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, date, errorText } from '../../shared/api'
import { ErrorNotice } from '../../shared/ui/index'
import { uploadConfig } from '../../shared/config'
import { Pagination, Panel, Status, PAGE_SIZE, pageItems } from '../components/management-ui'
import type { ManagementActions } from '../pages/users-page'
import { previewLabels, val, type Preview, type Room, type Roster, type TrainingReference } from '../workspace'
export function ClassRoster({ room, roster, refs, actions }: { room: Room; roster?: Roster; refs?: TrainingReference; actions: ManagementActions }) {
  const path = '/training/classes/' + room.LopHPID
  const editable = ['CHUAN_BI', 'MO'].includes(room.TrangThai)
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null)
  const [preview, setPreview] = useState<Preview[] | null>(null)
  const [cohortPreview, setCohortPreview] = useState<Preview[] | null>(null)
  const [selectedCohorts, setSelectedCohorts] = useState<string[]>([])
  const [loadingCohorts, setLoadingCohorts] = useState(false)
  const [inputError, setInputError] = useState('')
  const [loadingFile, setLoadingFile] = useState(false)
  const [teacherPage, setTeacherPage] = useState(1)
  const [studentPage, setStudentPage] = useState(1)
  const [previewPage, setPreviewPage] = useState(1)
  const [cohortPreviewPage, setCohortPreviewPage] = useState(1)
  const teachers = roster?.teachers ?? []
  const students = roster?.students ?? []
  function addTeacher() {
    actions.show({
      title: 'PhÃ¢n cÃ´ng giáº£ng viÃªn',
      label: 'LÆ°u phÃ¢n cÃ´ng',
      fields: [
        { name: 'teacher', label: 'Giáº£ng viÃªn', choices: refs?.teachers.map(item => ({ id: item.MaGV, label: item.HoTen + ' Â· ' + item.MaGV })) ?? [] },
        { name: 'position', label: 'Vá»‹ trÃ­', defaultValue: 'Phá»¥ trÃ¡ch', maxLength: 40 },
      ],
      submit: form => api(path + '/teachers', 'PUT', { teacher: val(form, 'teacher'), position: val(form, 'position') }),
    })
  }
  function addStudent() {
    actions.show({
      title: 'ThÃªm há»c viÃªn vÃ o lá»›p',
      label: 'ThÃªm há»c viÃªn',
      fields: [
        {
          name: 'member',
          label: 'Há»c viÃªn',
          choices: refs?.students
            .filter(item => !roster?.students.some(row => row.MaHV === item.MaHV && row.TrangThai === 'DANG_THAM_GIA'))
            .map(item => ({ id: item.MaHV, label: item.HoTen + ' Â· ' + item.MaHV + ' Â· ' + item.TenLop })) ?? [],
        },
      ],
      submit: form => api(path + '/students', 'POST', { members: [val(form, 'member')], preview: false }),
    })
  }
  async function inspect(file?: File) {
    if (!file || actions.busy) return
    setInputError(''); setCsv(null); setPreview(null); setLoadingFile(true)
    try {
      if (file.size > uploadConfig.maxStudentCsvBytes) throw new Error(`Tá»‡p CSV tá»‘i Ä‘a ${uploadConfig.maxStudentCsvKilobytes} KB.`)
      const text = await file.text()
      setPreview(await api<Preview[]>(path + '/students', 'POST', { text, preview: true }))
      setPreviewPage(1)
      setCsv({ name: file.name, text })
    } catch (failure) { setInputError(errorText(failure)) }
    finally { setLoadingFile(false) }
  }
  async function previewCohorts() {
    if (!selectedCohorts.length || actions.busy) return
    setInputError(''); setCohortPreview(null); setLoadingCohorts(true)
    try {
      setCohortPreview(await api<Preview[]>(path + '/students/cohorts', 'POST', { cohorts: selectedCohorts, preview: true }))
      setCohortPreviewPage(1)
    } catch (failure) { setInputError(errorText(failure)) }
    finally { setLoadingCohorts(false) }
  }
  return <div className="management-roster">
    <Panel title="PhÃ¢n cÃ´ng giáº£ng dáº¡y" action={editable && <button className="secondary" onClick={addTeacher}><Plus size={16} /> PhÃ¢n cÃ´ng</button>}>
      {roster?.teachers.length === 0 && <p className="management-empty">Lá»›p chÆ°a cÃ³ phÃ¢n cÃ´ng.</p>}
      {pageItems(teachers, teacherPage).map(item => <div className="management-row" key={item.MaGV}>
        <span><strong>{item.HoTen}</strong><small>{item.MaGV} Â· {item.ViTri}</small></span><Status value={item.TrangThai} />
        {editable && item.TrangThai === 'HIEU_LUC' && <button className="small-button" onClick={() => actions.show({
          title: 'Káº¿t thÃºc phÃ¢n cÃ´ng cá»§a ' + item.HoTen,
          label: 'Káº¿t thÃºc phÃ¢n cÃ´ng',
          fields: [],
          submit: () => api(path + '/teachers', 'PUT', { teacher: item.MaGV, active: false }),
        })}>Káº¿t thÃºc</button>}
      </div>)}
      <Pagination page={teacherPage} total={teachers.length} onChange={setTeacherPage} />
    </Panel>
    <Panel title="Danh sÃ¡ch há»c viÃªn" action={editable && <button className="secondary" onClick={addStudent}><Plus size={16} /> ThÃªm há»c viÃªn</button>}>
      {editable && refs?.cohorts.length ? <div className="management-import management-cohort-import">
        <label>Lá»›p chuyÃªn ngÃ nh
          <select multiple value={selectedCohorts} disabled={loadingCohorts || actions.busy}
            onChange={event => { setSelectedCohorts(Array.from(event.target.selectedOptions, option => option.value)); setCohortPreview(null) }}>
            {(refs?.cohorts ?? []).map(item => <option key={item.MaLopCN} value={item.MaLopCN}>{item.TenLop} Â· {item.KhoaTuyenSinh}</option>)}
          </select>
        </label>
        <button className="secondary" disabled={!selectedCohorts.length || loadingCohorts || actions.busy} onClick={() => void previewCohorts()}>
          {loadingCohorts ? 'Äang kiá»ƒm traâ€¦' : 'Xem há»c viÃªn sáº½ thÃªm'}
        </button>
        <small>Chá»n má»™t hoáº·c nhiá»u lá»›p; há»c viÃªn Ä‘Ã£ tham gia lá»›p há»c pháº§n sáº½ Ä‘Æ°á»£c Ä‘Ã¡nh dáº¥u.</small>
      </div> : null}
      {cohortPreview && <section className="management-preview">
        <h3>Há»c viÃªn tá»« lá»›p chuyÃªn ngÃ nh Ä‘Ã£ chá»n</h3>
        {pageItems(cohortPreview, cohortPreviewPage).map(item => <div className="management-row" key={item.MaHV}>
          <span>{item.MaHV}{item.HoTen && ' Â· ' + item.HoTen}</span><small>{previewLabels[item.KetQua]}</small>
        </div>)}
        <Pagination page={cohortPreviewPage} total={cohortPreview.length} onChange={setCohortPreviewPage} />
        <div className="management-actions">
          <button className="secondary" onClick={() => setCohortPreview(null)}>Bá» danh sÃ¡ch</button>
          <button className="primary" disabled={actions.busy || !cohortPreview.some(item => item.KetQua === 'HOP_LE')
            || cohortPreview.some(item => item.KetQua === 'TRUNG' || item.KetQua === 'SAI_MA')}
            onClick={() => actions.run(async () => {
              await api(path + '/students/cohorts', 'POST', { cohorts: selectedCohorts, preview: false })
              setCohortPreview(null)
            }, 'ÄÃ£ thÃªm há»c viÃªn tá»« lá»›p chuyÃªn ngÃ nh.')}>XÃ¡c nháº­n thÃªm</button>
        </div>
      </section>}
      {editable && <div className="management-import">
        <label className="secondary"><FileUp size={16} /> {loadingFile ? 'Äang Ä‘á»c CSVâ€¦' : 'Nháº­p CSV'}
          <input className="management-file-input" type="file" accept=".csv,text/csv" disabled={loadingFile || actions.busy}
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void inspect(file) }} />
        </label>
        <small>CSV má»™t cá»™t MaHV, tá»‘i Ä‘a {uploadConfig.maxStudentsPerImport} mÃ£.</small>
      </div>}
      <ErrorNotice message={inputError} />
      {preview && csv && <section className="management-preview">
        <h3>{csv.name}</h3>
        {pageItems(preview, previewPage).map(item => <div className="management-row" key={item.Dong}>
          <span>{item.MaHV}{item.HoTen && ' Â· ' + item.HoTen}</span><small>{previewLabels[item.KetQua]}</small>
        </div>)}
        <Pagination page={previewPage} total={preview.length} onChange={setPreviewPage} />
        <div className="management-actions">
          <button className="secondary" onClick={() => { setCsv(null); setPreview(null) }}>Bá» danh sÃ¡ch</button>
          <button className="primary" disabled={actions.busy || !preview.some(item => item.KetQua === 'HOP_LE')
            || preview.some(item => item.KetQua === 'TRUNG' || item.KetQua === 'SAI_MA')}
            onClick={() => actions.run(async () => {
              await api(path + '/students', 'POST', { text: csv.text, preview: false })
              setCsv(null); setPreview(null)
            }, 'ÄÃ£ thÃªm há»c viÃªn tá»« CSV.')}>XÃ¡c nháº­n nháº­p</button>
        </div>
      </section>}
      {roster?.students.length === 0 && <p className="management-empty">Lá»›p chÆ°a cÃ³ há»c viÃªn.</p>}
      {pageItems(students, studentPage).map(item => <div className="management-row" key={item.MaHV}>
        <span><strong>{item.HoTen}</strong><small>{item.MaHV} Â· {date(item.NgayVaoLop)}</small></span><Status value={item.TrangThai} />
        {editable && item.TrangThai === 'DANG_THAM_GIA' && <button className="small-button" onClick={() => actions.show({
          title: 'Cho ' + item.HoTen + ' rá»i lá»›p',
          label: 'XÃ¡c nháº­n rá»i lá»›p',
          fields: [],
          submit: () => api(path + '/students/' + item.MaHV, 'DELETE'),
        })}>Cho rá»i lá»›p</button>}
      </div>)}
      <Pagination page={studentPage} total={students.length} onChange={setStudentPage} />
    </Panel>
  </div>
}


