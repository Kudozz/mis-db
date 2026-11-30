// frontend/src/pages/finance/Audit.jsx — financial audit trail
import * as api from '../../api.js'
import { useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Pagination, State } from '../../shared/ui.jsx'
import { fmtDateTime } from '../../format.js'

export default function Audit() {
  const c = useCatalog(api.listAuditLogs, { search: '', transactionId: '', from: '', to: '' }, { limit: 25 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  return (
    <>
      <PageHeader title="Audit Trail" subtitle="Timestamped log of financial transactions" />
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="text in the log entry" value={f.search} onChange={v => set({ search: v })} />
        <TextField label="Transaction #" type="number" min="1" value={f.transactionId} onChange={v => set({ transactionId: v })} />
        <TextField label="From" type="datetime-local" value={f.from} onChange={v => set({ from: v })} />
        <TextField label="To" type="datetime-local" value={f.to} onChange={v => set({ to: v })} />
      </Filters>
      <div className="card">
        <p className="muted">{data ? `${data.total} entries` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No log entries match.">
          <table>
            <thead><tr><th>Time</th><th>Entry</th><th>Transaction</th></tr></thead>
            <tbody>{rows.map(l => <tr key={l.id}><td>{fmtDateTime(l.timestamp)}</td><td>{l.action}</td><td>{l.transactionId ? `#${l.transactionId}` : '—'}</td></tr>)}</tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}