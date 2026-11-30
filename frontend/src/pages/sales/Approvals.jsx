// frontend/src/pages/sales/Approvals.jsx — status of the consultant's own discount requests
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Badge, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

export default function Approvals() {
  const reqs = useFetch(() => api.getApprovals({ limit: 100 }), [], { pollMs: 15000 })
  const rows = reqs.data ?? []
  return (
    <>
      <PageHeader title="Discount Requests" subtitle="Discounts above your limit wait for an administrator" />
      <div className="card">
        <State loading={reqs.loading} error={reqs.error} isEmpty={rows.length === 0} emptyText="You have not made any requests.">
          <table>
            <thead><tr><th>#</th><th>Type</th><th>Order</th><th>Amount</th><th>Details</th><th>Requested</th><th>Status</th><th>Decided by</th><th>Decided</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{r.type}</td><td>{r.orderId ?? '—'}</td><td>{pkr(r.amount)}</td><td>{r.details}</td>
                  <td>{fmtDate(r.requestedAt)}</td><td><Badge value={r.status} /></td><td>{r.decidedBy ?? '—'}</td><td>{fmtDate(r.decidedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}