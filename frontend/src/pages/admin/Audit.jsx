// frontend/src/pages/admin/Audit.jsx — the complete audit log
import * as api from '../../api.js'
import { useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import { fmtDateTime } from '../../format.js'

export default function Audit() {
  const c = useCatalog(api.listAuditLogs, { search: '', actionType: '', transactionId: '', requestId: '', from: '', to: '', sort: 'newest' }, { limit: 25 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  return (
    <>
      <PageHeader title="Audit Log" subtitle="Timestamped record of transactions, approval decisions, data changes and logins" />
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="text in the entry, e.g. login, booked" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Type" value={f.actionType} onChange={v => set({ actionType: v })} options={['Transaction', 'Approval Request', 'Other']} />
        <TextField label="Transaction #" type="number" min="1" value={f.transactionId} onChange={v => set({ transactionId: v })} />
        <TextField label="Request #" type="number" min="1" value={f.requestId} onChange={v => set({ requestId: v })} />
        <TextField label="From" type="datetime-local" value={f.from} onChange={v => set({ from: v })} />
        <TextField label="To" type="datetime-local" value={f.to} onChange={v => set({ to: v })} />
        <Select label="Order" value={f.sort} onChange={v => set({ sort: v })} placeholder={null}
          options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }]} />
      </Filters>
      <div className="card">
        <p className="muted">{data ? `${data.total} entries` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No log entries match.">
          <table>
            <thead><tr><th>Time</th><th>Type</th><th>Entry</th><th>Transaction</th><th>Request</th></tr></thead>
            <tbody>
              {rows.map(l => (
                <tr key={l.id}>
                  <td>{fmtDateTime(l.timestamp)}</td><td><Badge value={l.actionType} /></td><td>{l.action}</td>
                  <td>{l.transactionId ? `#${l.transactionId}` : '—'}</td><td>{l.requestId ? `#${l.requestId}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}