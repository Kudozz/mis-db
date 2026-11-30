// frontend/src/pages/finance/Transactions.jsx — the full ledger
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import Stat from '../../shared/Stat.jsx'
import { pkr, fmtDate } from '../../format.js'

const INITIAL = { id: '', category: '', direction: '', status: '', branchId: '', from: '', to: '' }

export default function Transactions() {
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const c = useCatalog(api.listTransactions, INITIAL, { limit: 20 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []

  return (
    <>
      <PageHeader title="Transactions" subtitle="Every financial record, categorised as sale, expense, procurement or refund" />
      <Filters onReset={reset}>
        <TextField label="Transaction #" type="number" min="1" value={f.id} onChange={v => set({ id: v })} />
        <Select label="Category" value={f.category} onChange={v => set({ category: v })} options={['Sale', 'Expense', 'Procurement', 'Refund']} />
        <Select label="Direction" value={f.direction} onChange={v => set({ direction: v })} options={['Inbound', 'Outbound']} />
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Completed', 'Pending', 'Rejected']} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branches.map(b => ({ value: b.id, label: b.name }))} />
        <TextField label="From" type="date" value={f.from} onChange={v => set({ from: v })} />
        <TextField label="To" type="date" value={f.to} onChange={v => set({ to: v })} />
      </Filters>

      {data && (
        <div className="stats">
          <Stat label="Matching records" value={data.total} />
          <Stat label="Inflow" value={pkr(data.inbound)} />
          <Stat label="Outflow" value={pkr(data.outbound)} />
          <Stat label="Net" value={pkr(data.inbound - data.outbound)} hot={data.inbound < data.outbound} />
        </div>
      )}

      <div className="card">
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No transactions match these filters.">
          <table>
            <thead><tr><th>#</th><th>Date</th><th>Category</th><th>Description</th><th>Counterparty</th><th>Branch</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id}>
                  <td>{t.id}</td><td>{fmtDate(t.date)}</td>
                  <td>{t.category}<br /><span className="muted">{t.type}</span></td>
                  <td>{t.description}<br /><span className="muted">by {t.recordedBy ?? '—'}</span></td>
                  <td>{t.counterparty}</td><td>{t.branch ?? '—'}</td>
                  <td className={t.direction === 'Outbound' ? 'low' : ''}>{t.direction === 'Outbound' ? '−' : '+'}{pkr(t.amount)}</td>
                  <td><Badge value={t.status} /></td><td>{t.hasInvoice}</td>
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