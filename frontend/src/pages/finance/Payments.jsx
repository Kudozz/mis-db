// frontend/src/pages/finance/Payments.jsx — record a customer payment (+ invoice) against an order
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useDebounced, useFetch } from '../../hooks.js'
import { PageHeader, TextField, Select, Badge, Notice, State } from '../../shared/ui.jsx'
import { pkr, fmtDate } from '../../format.js'

function OrderPicker({ selected, onSelect }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const { data, loading, error } = useFetch(() => api.listOrdersDue({ search: dq, outstanding: 0, limit: 8 }), [dq])
  const rows = data?.rows ?? []
  return (
    <div className="picker">
      {selected && (
        <div className="picker__selected">
          <span>Order <b>#{selected.id}</b> · {selected.customer} · {selected.item} · balance <b>{pkr(selected.balance)}</b></span>
          <button type="button" className="btn-sm btn-ghost" onClick={() => onSelect(null)}>Clear</button>
        </div>
      )}
      <input placeholder="Search orders with a balance by customer name or order #…" value={q} onChange={e => setQ(e.target.value)} />
      {error && <p className="notice notice--err">{error}</p>}
      <ul className="picker__list">
        {!error && rows.length === 0 && <li className="muted">{loading ? 'Loading…' : 'No orders with an outstanding balance.'}</li>}
        {rows.map(o => (
          <li key={o.id}>
            <button type="button" className={`picker__row ${selected?.id === o.id ? 'is-selected' : ''}`} onClick={() => onSelect(o)}>
              <span>#{o.id} · {o.customer} · {o.item}</span>
              <span className="muted">{o.branch} · total {pkr(o.total)} · paid {pkr(o.paid)} · balance {pkr(o.balance)} · {o.status}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Payments() {
  const nav = useNavigate()
  const [order, setOrder] = useState(null)
  const [amount, setAmount] = useState('')
  const [paymentType, setPaymentType] = useState('Full Cash')
  const [plan, setPlan] = useState({ financierDetails: '', termMonths: '12', timePeriod: 'Monthly' })
  const [msg, setMsg] = useState(null)
  const [invoiceId, setInvoiceId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [cq, setCq] = useState('')
  const dcq = useDebounced(cq)
  const recent = useFetch(() => api.getSalePayments({ customer: dcq ? `%${dcq}%` : '', limit: 25 }), [dcq])

  const pick = o => { setOrder(o); setAmount(o ? String(o.balance) : ''); setMsg(null) }
  const financed = paymentType !== 'Full Cash'

  const submit = async e => {
    e.preventDefault()
    if (!order) return setMsg({ type: 'err', text: 'Choose an order first.' })
    if (!window.confirm(`Record ${pkr(Number(amount))} against order #${order.id} (${order.customer})?`)) return
    setBusy(true); setMsg(null); setInvoiceId(null)
    try {
      const r = await api.recordPayment({
        orderId: order.id, amount: Number(amount), paymentType,
        plan: financed ? {
          financier: paymentType === 'Bank Lease' ? 'Bank' : 'None', financierDetails: plan.financierDetails || undefined,
          totalAmount: order.balance, termMonths: Number(plan.termMonths) || undefined, timePeriod: plan.timePeriod,
        } : undefined,
      })
      setMsg({ type: 'ok', text: `Payment recorded (transaction #${r.transactionId}) and invoice #${r.invoiceId} generated.` })
      setInvoiceId(r.invoiceId); setOrder(null); setAmount(''); recent.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }     // e.g. "Payment exceeds the outstanding balance"
    finally { setBusy(false) }
  }

  const rows = recent.data ?? []
  return (
    <>
      <PageHeader title="Record Payment" subtitle="Booking balances, instalments and bank-lease payments. An invoice is generated automatically." />

      <form className="card" onSubmit={submit}>
        <h2>New payment</h2>
        <div className="form-grid">
          <div className="span-all"><OrderPicker selected={order} onSelect={pick} /></div>
          <TextField label="Amount (PKR)" type="number" min="1" required value={amount} onChange={setAmount} />
          <Select label="Payment type" value={paymentType} onChange={setPaymentType} options={['Full Cash', 'Bank Lease', 'Instalment']} placeholder={null} />
          {financed && (
            <>
              <TextField label={paymentType === 'Bank Lease' ? 'Bank / lease details' : 'Plan details'} value={plan.financierDetails} onChange={v => setPlan(p => ({ ...p, financierDetails: v }))} />
              <TextField label="Term (months)" type="number" min="1" value={plan.termMonths} onChange={v => setPlan(p => ({ ...p, termMonths: v }))} />
              <Select label="Instalment period" value={plan.timePeriod} onChange={v => setPlan(p => ({ ...p, timePeriod: v }))} options={['Monthly', 'Quarterly']} placeholder={null} />
            </>
          )}
        </div>
        <div className="form-actions">
          <button className="btn-sm" disabled={busy || !order}>{busy ? 'Recording…' : 'Record payment'}</button>
          {invoiceId && <button type="button" className="btn-sm btn-ghost" onClick={() => nav(`/invoices?open=${invoiceId}`)}>View invoice #{invoiceId}</button>}
        </div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>

      <div className="card">
        <div className="results-head">
          <h2>Recent payments</h2>
          <TextField label="Search by customer" placeholder="name…" value={cq} onChange={setCq} />
        </div>
        <State loading={recent.loading} error={recent.error} isEmpty={rows.length === 0} emptyText="No payments found.">
          <table>
            <thead><tr><th>#</th><th>Date</th><th>Customer</th><th>Order</th><th>Type</th><th>Financing</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead>
            <tbody>
              {rows.map(p => (
                <tr key={p.id}>
                  <td>{p.id}</td><td>{fmtDate(p.date)}</td><td>{p.customer}</td><td>#{p.orderId}</td><td>{p.paymentType}</td>
                  <td>{p.financingDetails}{p.termMonths ? ` · ${p.termMonths} mo` : ''}</td><td>{pkr(p.amount)}</td>
                  <td><Badge value={p.status} /></td>
                  <td><button type="button" className="btn-sm btn-ghost" onClick={() => nav(`/invoices?open=${p.invoiceId}`)}>#{p.invoiceId}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}