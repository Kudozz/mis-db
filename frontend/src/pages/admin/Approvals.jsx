// frontend/src/pages/admin/Approvals.jsx — approve / reject requests and browse the history
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDateTime } from '../../format.js'

const hours = m => (m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`)

export default function Approvals({ user }) {
  const c = useCatalog(api.listAdminApprovals, { status: 'Pending', type: '', search: '', from: '', to: '', sort: 'oldest' }, { limit: 15, pollMs: 15000 })
  const { f, set, reset, data } = c
  const rows = data?.rows ?? []
  const discounts = useFetch(api.getPendingDiscounts, [], { pollMs: 15000 })       // extra context for discount requests
  const ctx = Object.fromEntries((discounts.data ?? []).map(d => [d.id, d]))
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)

  const decide = async (r, decision) => {
    if (!window.confirm(`${decision === 'Approved' ? 'Approve' : 'Reject'} ${r.type.toLowerCase()} request #${r.id} (${pkr(r.amount)})?`)) return
    setBusy(r.id); setMsg(null)
    try {
      await api.decideApproval(r.id, decision)
      setMsg({ type: 'ok', text: `Request #${r.id} ${decision.toLowerCase()}.${decision === 'Approved' ? ' The action has been carried out.' : ''}` })
      c.reload(); discounts.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }     // e.g. "You cannot decide your own request."
    finally { setBusy(null) }
  }

  return (
    <>
      <PageHeader title="Approvals" subtitle="Discounts above a consultant's limit, transfers, refunds and large procurement orders" />
      <Filters onReset={reset}>
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Pending', 'Approved', 'Rejected']} />
        <Select label="Type" value={f.type} onChange={v => set({ type: v })} options={['Discount', 'Transfer', 'Refund', 'Procurement']} />
        <TextField label="Search" placeholder="request #, details, requester" value={f.search} onChange={v => set({ search: v })} />
        <TextField label="From" type="date" value={f.from} onChange={v => set({ from: v })} />
        <TextField label="To" type="date" value={f.to.slice(0, 10)} onChange={v => set({ to: v ? `${v}T23:59:59` : '' })} />
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} placeholder={null}
          options={[{ value: 'oldest', label: 'Oldest first' }, { value: 'newest', label: 'Newest first' }]} />
      </Filters>
      <Notice type={msg?.type}>{msg?.text}</Notice>

      <div className="card">
        <p className="muted">{data ? `${data.total} requests` : ''}</p>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No requests match these filters.">
          <table>
            <thead><tr><th>#</th><th>Type</th><th>Request</th><th>Amount</th><th>Requested by</th><th>Waiting / decided</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(r => {
                const d = ctx[r.id]
                return (
                  <tr key={r.id}>
                    <td>{r.id}</td><td>{r.type}</td>
                    <td>
                      {r.details}
                      {d && <><br /><span className="muted">{d.customer} · order total {pkr(d.totalAmount)} · {d.consultant}'s limit {pkr(d.consultantLimit)}, exceeded by {pkr(d.exceedsLimitBy)}</span></>}
                      {r.orderId && !d && <><br /><span className="muted">Order #{r.orderId}</span></>}
                    </td>
                    <td>{pkr(r.amount)}</td>
                    <td>{r.requestedBy}<br /><span className="muted">{r.requesterRole}</span></td>
                    <td>{fmtDateTime(r.requestedAt)}<br /><span className={r.status === 'Pending' && r.minutes > 2880 ? 'low' : 'muted'}>
                      {r.status === 'Pending' ? `waiting ${hours(r.minutes)}` : `${r.decidedBy} · ${hours(r.minutes)}`}</span></td>
                    <td><Badge value={r.status} /></td>
                    <td>
                      {r.status === 'Pending' && (
                        <div className="item-card__actions">
                          <button type="button" className="btn-sm" disabled={busy === r.id} onClick={() => decide(r, 'Approved')}>Approve</button>
                          <button type="button" className="btn-sm btn-ghost" disabled={busy === r.id} onClick={() => decide(r, 'Rejected')}>Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}