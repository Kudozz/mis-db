// frontend/src/pages/workshop/Escalations.jsx — overdue and urgent jobs
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, Badge, Notice, State } from '../../shared/ui.jsx'
import { fmtDateTime } from '../../format.js'

const hoursLate = d => Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 36e5))

function JobTable({ rows, onEscalate, onStart, showLate }) {
  return (
    <table>
      <thead><tr><th>#</th><th>Vehicle</th><th>Branch</th><th>Type</th><th>Status</th><th>Due</th>{showLate && <th>Overdue by</th>}<th /></tr></thead>
      <tbody>
        {rows.map(j => (
          <tr key={j.id}>
            <td>{j.id}</td><td>{j.vehicle}<br /><span className="muted">{j.vin}</span></td><td>{j.branch}</td>
            <td><Badge value={j.type} /></td><td><Badge value={j.status} /></td><td>{fmtDateTime(j.dueDate)}</td>
            {showLate && <td className="low">{hoursLate(j.dueDate)} h</td>}
            <td>
              <div className="item-card__actions">
                {j.status === 'Pending' && <button type="button" className="btn-sm" onClick={() => onStart(j)}>Start now</button>}
                {j.type !== 'Urgent' && <button type="button" className="btn-sm btn-ghost" onClick={() => onEscalate(j)}>Escalate</button>}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function Escalations() {
  const [branchId, setBranchId] = useState('')
  const [msg, setMsg] = useState(null)
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const late = useFetch(() => api.listJobs({ overdue: 'Yes', notStatus: 'Done', branchId, sort: 'escalation', limit: 100 }), [branchId], { pollMs: 10000 })
  const urgent = useFetch(() => api.listJobs({ type: 'Urgent', overdue: 'No', notStatus: 'Done', branchId, sort: 'due', limit: 100 }), [branchId], { pollMs: 10000 })

  const act = async (fn, ok) => {
    setMsg(null)
    try { const r = await fn(); setMsg({ type: 'ok', text: ok(r) }); late.reload(); urgent.reload() }
    catch (e) { setMsg({ type: 'err', text: api.errMsg(e) }) }
  }
  const escalate = j => act(() => api.escalateJob(j.id), r => r.started ? `Job #${j.id} escalated and started in Bay ${r.bay.bay}.` : `Job #${j.id} escalated (due within 24 h).`)
  const start = j => act(() => api.setJobStatus(j.id, 'Ongoing'), () => `Job #${j.id} started.`)

  return (
    <>
      <PageHeader title="Escalations" subtitle="Overdue jobs first: urgent, then warranty, then the oldest">
        <Select label="Branch" value={branchId} onChange={setBranchId} options={branches.map(b => ({ value: b.id, label: b.name }))} />
      </PageHeader>
      <Notice type={msg?.type}>{msg?.text}</Notice>

      <div className="card">
        <h2>Overdue jobs {late.data ? `(${late.data.total})` : ''}</h2>
        <State loading={late.loading} error={late.error} isEmpty={!late.data?.rows.length} emptyText="Nothing is overdue.">
          <JobTable rows={late.data?.rows ?? []} onEscalate={escalate} onStart={start} showLate />
        </State>
      </div>

      <div className="card">
        <h2>Urgent jobs still on schedule {urgent.data ? `(${urgent.data.total})` : ''}</h2>
        <State loading={urgent.loading} error={urgent.error} isEmpty={!urgent.data?.rows.length} emptyText="No urgent jobs on schedule.">
          <JobTable rows={urgent.data?.rows ?? []} onEscalate={escalate} onStart={start} />
        </State>
      </div>
    </>
  )
}