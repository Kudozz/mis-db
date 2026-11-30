// frontend/src/pages/workshop/Jobs.jsx — job board, new job, parts issue
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, Notice, State } from '../../shared/ui.jsx'
import ItemPicker from '../../shared/ItemPicker.jsx'
import { pkr, fmtDateTime } from '../../format.js'

const SORTS = [
  { value: 'newest', label: 'Newest first' }, { value: 'due', label: 'Due soonest' },
  { value: 'due_desc', label: 'Due latest' }, { value: 'escalation', label: 'Escalation order' },
]

function JobParts({ job, onClose }) {
  const parts = useFetch(() => api.getJobParts(job.id), [job.id])
  const [part, setPart] = useState(null)
  const [qty, setQty] = useState(1)
  const [msg, setMsg] = useState(null)
  const rows = parts.data ?? []
  const total = rows.reduce((s, p) => s + Number(p.lineTotal), 0)

  const add = async e => {
    e.preventDefault()
    if (!part) return setMsg({ type: 'err', text: 'Choose a part first.' })
    setMsg(null)
    try {
      await api.addJobPart(job.id, part.id, Number(qty))
      setMsg({ type: 'ok', text: `Issued ${qty} × ${part.label}.` })
      setPart(null); setQty(1); parts.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }   // e.g. "Not enough spare-part stock."
  }

  return (
    <div className="card">
      <div className="results-head">
        <h2>Job #{job.id} · {job.vehicle}</h2>
        <button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button>
      </div>
      <State loading={parts.loading} error={parts.error} isEmpty={rows.length === 0} emptyText="No parts issued to this job yet.">
        <table>
          <thead><tr><th>Part</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
          <tbody>
            {rows.map(p => <tr key={p.partId}><td>{p.part}</td><td>{p.qty}</td><td>{pkr(p.unitPrice)}</td><td>{pkr(p.lineTotal)}</td></tr>)}
            <tr><td colSpan="3"><b>Parts total</b></td><td><b>{pkr(total)}</b></td></tr>
          </tbody>
        </table>
      </State>
      {job.status !== 'Done' && (
        <form onSubmit={add} style={{ marginTop: 'var(--pad)' }}>
          <h2>Issue a part (from {job.branch})</h2>
          <div className="form-grid">
            <TextField label="Quantity" type="number" min="1" value={qty} onChange={setQty} />
            <div className="span-all"><ItemPicker kind="Spare Part" branchId={job.branchId} selected={part} onSelect={setPart} /></div>
          </div>
          <div className="form-actions"><button className="btn-sm" disabled={!part}>Issue part</button></div>
        </form>
      )}
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </div>
  )
}

export default function Jobs() {
  const [sp] = useSearchParams()
  const special = sp.get('special') === '1'
  const initial = {
    search: '', branchId: '', status: sp.get('status') || '', type: '', overdue: '',
    notStatus: special ? 'Done' : '', notType: special ? 'Normal' : '', sort: special ? 'escalation' : 'newest',
  }
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const { f, set, reset, page, setPage, limit, data, loading, error, reload } =
    useCatalog(api.listJobs, initial, { limit: 15, pollMs: 10000 })
  const rows = data?.rows ?? []
  const [msg, setMsg] = useState(null)
  const [partsJob, setPartsJob] = useState(null)

  // new job form
  const [vehicle, setVehicle] = useState(null)
  const [jobType, setJobType] = useState('Normal')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)

  const act = async (fn, ok) => {
    setMsg(null)
    try { const r = await fn(); setMsg({ type: 'ok', text: typeof ok === 'function' ? ok(r) : ok }); reload() }
    catch (e) { setMsg({ type: 'err', text: api.errMsg(e) }) }
  }

  const create = async e => {
    e.preventDefault()
    if (!vehicle) return setMsg({ type: 'err', text: 'Choose a vehicle first.' })
    setBusy(true)
    await act(() => api.createJob({ vehicleId: vehicle.id, jobType, dueDate: due || undefined }),
      r => r.status === 'Ongoing'
        ? `Job #${r.jobId} started in Workshop ${r.bay.WorkshopNum}, Bay ${r.bay.BayNum}.`
        : `Job #${r.jobId} created, but no bay is free: it is in the pending queue.`)
    setVehicle(null); setDue(''); setBusy(false)
  }

  return (
    <>
      <PageHeader title="Jobs" subtitle="Service, urgent and warranty jobs across all branches" />

      <form className="card" onSubmit={create}>
        <h2>New job</h2>
        <div className="form-grid">
          <Select label="Job type" value={jobType} onChange={setJobType} options={['Normal', 'Urgent', 'Warranty']} placeholder={null} />
          <TextField label="Due (optional)" type="datetime-local" value={due} onChange={setDue} />
          <div className="span-all"><ItemPicker kind="Service Vehicle" selected={vehicle} onSelect={setVehicle} /></div>
        </div>
        <div className="form-actions">
          <button className="btn-sm" disabled={busy || !vehicle}>{busy ? 'Creating…' : 'Create job'}</button>
          <span className="muted">A free bay is assigned automatically (the workshop with the most free bays); otherwise the job queues as Pending.</span>
        </div>
      </form>

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="VIN, make, model…" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branches.map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Pending', 'Ongoing', 'Done']} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={['Normal', 'Urgent', 'Warranty']} />
        <Select label="Overdue" value={f.overdue} onChange={v => set({ overdue: v })} options={[{ value: 'Yes', label: 'Overdue' }, { value: 'No', label: 'On time' }]} />
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} options={SORTS} placeholder={null} />
      </Filters>
      {(f.notStatus || f.notType) && (
        <p className="muted">Showing unfinished urgent &amp; warranty jobs. <button type="button" className="btn-sm btn-ghost" onClick={() => set({ notStatus: '', notType: '' })}>Show all jobs</button></p>
      )}
      <Notice type={msg?.type}>{msg?.text}</Notice>

      {partsJob && <JobParts job={partsJob} onClose={() => setPartsJob(null)} />}

      <div className="card">
        <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No jobs match these filters.">
          <table>
            <thead><tr><th>#</th><th>Vehicle</th><th>Branch</th><th>Bay</th><th>Type</th><th>Status</th><th>Due</th><th /></tr></thead>
            <tbody>
              {rows.map(j => (
                <tr key={j.id}>
                  <td>{j.id}</td>
                  <td>{j.vehicle}<br /><span className="muted">{j.vin}</span></td>
                  <td>{j.branch}</td>
                  <td>{j.bay ? `W${j.workshop} · B${j.bay}` : '—'}</td>
                  <td><Badge value={j.type} /></td>
                  <td><Badge value={j.status} /></td>
                  <td className={j.overdue === 'Yes' && j.status !== 'Done' ? 'low' : ''}>{fmtDateTime(j.dueDate)}</td>
                  <td>
                    <div className="item-card__actions">
                      {j.status === 'Pending' && <button type="button" className="btn-sm" onClick={() => act(() => api.setJobStatus(j.id, 'Ongoing'), `Job #${j.id} started.`)}>Start</button>}
                      {j.status === 'Ongoing' && <button type="button" className="btn-sm" onClick={() => act(() => api.setJobStatus(j.id, 'Done'), `Job #${j.id} completed.`)}>Finish</button>}
                      {j.status !== 'Done' && <button type="button" className="btn-sm btn-ghost" onClick={() => act(() => api.escalateJob(j.id), r => r.started ? `Job #${j.id} escalated and started in Bay ${r.bay.bay}.` : `Job #${j.id} escalated.`)}>Escalate</button>}
                      <button type="button" className="btn-sm btn-ghost" onClick={() => setPartsJob(j)}>Parts</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={page} total={data?.total} limit={limit} onChange={setPage} />
    </>
  )
}