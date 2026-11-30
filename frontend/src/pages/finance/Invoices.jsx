// frontend/src/pages/finance/Invoices.jsx — invoice list and a printable invoice
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Pagination, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDate, fmtDateTime } from '../../format.js'

function InvoiceView({ id, onClose }) {
  const { data: inv, loading, error } = useFetch(() => api.getInvoice(id), [id])
  return (
    <div className="card">
      <div className="results-head no-print">
        <h2>Invoice #{id}</h2>
        <div className="item-card__actions">
          <button type="button" className="btn-sm" onClick={() => window.print()}>Print</button>
          <button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
      <State loading={loading} error={error} isEmpty={!inv}>
        {inv && (
          <div className="invoice">
            <h2>DriveLine · Invoice #{inv.id}</h2>
            <dl>
              <dt>Issued</dt><dd>{fmtDateTime(inv.issuedAt)}</dd>
              <dt>Billed to</dt><dd>{inv.customer}</dd>
              <dt>Branch</dt><dd>{inv.branch ?? '—'}</dd>
              <dt>For</dt><dd>{inv.description}</dd>
              <dt>Transaction</dt><dd>#{inv.transactionId} · {fmtDate(inv.date)}</dd>
              <dt>Recorded by</dt><dd>{inv.recordedBy ?? '—'}</dd>
            </dl>
            <div className="invoice__total"><span>Total</span><span>{pkr(inv.amount)}</span></div>
          </div>
        )}
      </State>
    </div>
  )
}

export default function Invoices() {
  const [sp] = useSearchParams()                  // /invoices?open=12 opens an invoice directly
  const [open, setOpen] = useState(sp.get('open') ? Number(sp.get('open')) : null)
  const c = useCatalog(api.getInvoices, { search: '', from: '', to: '' }, { limit: 15 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []

  return (
    <>
      <PageHeader title="Invoices" subtitle="Generated automatically with every customer payment" />
      {open && <InvoiceView id={open} onClose={() => setOpen(null)} />}
      <Filters onReset={reset}>
        <TextField label="Search" placeholder="customer, invoice # or transaction #" value={f.search} onChange={v => set({ search: v })} />
        <TextField label="From" type="date" value={f.from} onChange={v => set({ from: v })} />
        <TextField label="To" type="date" value={f.to.slice(0, 10)} onChange={v => set({ to: v ? `${v}T23:59:59` : '' })} />
      </Filters>
      <div className="card">
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No invoices match.">
          <table>
            <thead><tr><th>#</th><th>Issued</th><th>Customer</th><th>For</th><th>Branch</th><th>Amount</th><th /></tr></thead>
            <tbody>
              {rows.map(i => (
                <tr key={i.id}>
                  <td>{i.id}</td><td>{fmtDateTime(i.issuedAt)}</td><td>{i.customer ?? '—'}</td>
                  <td>{i.orderId ? `Order #${i.orderId}` : i.jobId ? `Job #${i.jobId}` : '—'}</td><td>{i.branch ?? '—'}</td><td>{pkr(i.amount)}</td>
                  <td><button type="button" className="btn-sm btn-ghost" onClick={() => setOpen(i.id)}>Open</button></td>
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