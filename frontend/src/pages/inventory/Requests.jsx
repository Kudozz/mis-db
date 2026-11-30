// frontend/src/pages/inventory/Requests.jsx — own transfer and procurement requests
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, Badge, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

export default function Requests() {
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const reqs = useFetch(() => api.getApprovals({ type, status, limit: 100 }), [type, status], { pollMs: 15000 })
  const rows = reqs.data ?? []

  return (
    <>
      <PageHeader title="My Requests" subtitle="Transfers and large procurement orders wait for an administrator" />
      <div className="card filters">
        <div className="filters__grid">
          <Select label="Type" value={type} onChange={setType} options={['Transfer', 'Procurement']} />
          <Select label="Status" value={status} onChange={setStatus} options={['Pending', 'Approved', 'Rejected']} />
        </div>
      </div>
      <div className="card">
        <State loading={reqs.loading} error={reqs.error} isEmpty={rows.length === 0} emptyText="No requests.">
          <table>
            <thead><tr><th>#</th><th>Type</th><th>Details</th><th>Amount</th><th>Requested</th><th>Status</th><th>Decided by</th><th>Decided</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{r.type}</td><td>{r.details}</td><td>{pkr(r.amount)}</td><td>{fmtDate(r.requestedAt)}</td>
                  <td><Badge value={r.status} /></td><td>{r.decidedBy ?? '—'}</td><td>{fmtDate(r.decidedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}