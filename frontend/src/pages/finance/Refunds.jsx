// frontend/src/pages/finance/Refunds.jsx — request refunds (an administrator approves) and track them
import { useState } from 'react'
import * as api from '../../api.js'
import { useDebounced, useFetch } from '../../hooks.js'
import { PageHeader, TextField, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

export default function Refunds() {
  const [q, setQ] = useState('')
  const [orderId, setOrderId] = useState('')
  const dq = useDebounced(q)
  const dorder = useDebounced(orderId)
  const payments = useFetch(() => api.getSalePayments({ customer: dq ? `%${dq}%` : '', orderId: dorder, limit: 25 }), [dq, dorder])
  const requests = useFetch(() => api.getApprovals({ type: 'Refund', limit: 100 }), [], { pollMs: 15000 })
  const done = useFetch(() => api.getRefunds({ limit: 50 }), [], { pollMs: 30000 })
  const [msg, setMsg] = useState(null)

  const request = async p => {
    if (!window.confirm(`Request a refund of ${pkr(p.amount)} to ${p.customer} (order #${p.orderId})?`)) return
    setMsg(null)
    try {
      const r = await api.requestRefund(p.id)
      setMsg({ type: 'ok', text: `Refund request #${r.approvalId} sent. The money is refunded once an administrator approves it.` })
      requests.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }    // e.g. "This payment already has a refund (or a pending refund request)."
  }

  const pays = payments.data ?? [], reqs = requests.data ?? [], refunded = done.data ?? []
  return (
    <>
      <PageHeader title="Refunds" subtitle="Booking refunds need an administrator's approval before any money is returned" />

      <div className="card">
        <div className="results-head">
          <h2>Customer payments</h2>
          <div className="item-card__actions">
            <TextField label="Customer" placeholder="name…" value={q} onChange={setQ} />
            <TextField label="Order #" type="number" min="1" value={orderId} onChange={setOrderId} />
          </div>
        </div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
        <State loading={payments.loading} error={payments.error} isEmpty={pays.length === 0} emptyText="No payments found.">
          <table>
            <thead><tr><th>#</th><th>Date</th><th>Customer</th><th>Order</th><th>Type</th><th>Amount</th><th /></tr></thead>
            <tbody>
              {pays.map(p => (
                <tr key={p.id}>
                  <td>{p.id}</td><td>{fmtDate(p.date)}</td><td>{p.customer}</td><td>#{p.orderId}</td><td>{p.paymentType}</td><td>{pkr(p.amount)}</td>
                  <td><button type="button" className="btn-sm btn-ghost" onClick={() => request(p)}>Request refund</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <div className="card">
        <h2>Refund requests</h2>
        <State loading={requests.loading} error={requests.error} isEmpty={reqs.length === 0} emptyText="No refund requests.">
          <table>
            <thead><tr><th>#</th><th>Details</th><th>Amount</th><th>Requested</th><th>Status</th><th>Decided by</th><th>Decided</th></tr></thead>
            <tbody>
              {reqs.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{r.details}</td><td>{pkr(r.amount)}</td><td>{fmtDate(r.requestedAt)}</td>
                  <td><Badge value={r.status} /></td><td>{r.decidedBy ?? '—'}</td><td>{fmtDate(r.decidedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <div className="card">
        <h2>Completed refunds</h2>
        <State loading={done.loading} error={done.error} isEmpty={refunded.length === 0} emptyText="No refunds have been paid.">
          <table>
            <thead><tr><th>#</th><th>Refunded</th><th>Customer</th><th>Order</th><th>Amount</th><th>Original payment</th></tr></thead>
            <tbody>
              {refunded.map(r => (
                <tr key={r.id}>
                  <td>{r.id}</td><td>{fmtDate(r.refundDate)}</td><td>{r.customer}</td><td>#{r.orderId}</td><td>{pkr(r.amount)}</td>
                  <td>#{r.originalTransactionId} · {fmtDate(r.originalDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}