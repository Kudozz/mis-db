// frontend/src/pages/inventory/RestockForm.jsx — used by Stock and Alerts
import { useState } from 'react'
import * as api from '../../api.js'
import { TextField, Notice } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

// item: { id, name, branch, purchaseCost }
export default function RestockForm({ item, onDone, onClose }) {
  const [qty, setQty] = useState(50)
  const [cost, setCost] = useState(item.purchaseCost ?? '')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const total = Number(qty) * Number(cost)

  const submit = async e => {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const r = await api.restockItem({ itemId: item.id, quantity: Number(qty), unitCost: Number(cost) })
      setMsg({ type: 'ok', text: r.status === 'Pending'
        ? `Order of ${pkr(total)} is large, so it was sent to an administrator (request #${r.approvalId}). Stock is added once it is approved.`
        : `Stock updated (+${qty}). Purchase recorded as transaction #${r.transactionId}.` })
      onDone?.()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="results-head">
        <h2>Restock: {item.name} · {item.branch}</h2>
        <button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button>
      </div>
      <div className="form-grid">
        <TextField label="Quantity" type="number" min="1" value={qty} onChange={setQty} />
        <TextField label="Unit cost (PKR)" type="number" min="1" value={cost} onChange={setCost} />
      </div>
      <div className="form-actions">
        <button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Place order'}</button>
        {total > 0 && <span className="muted">Order value: {pkr(total)}{total >= 1000000 ? ' (needs approval)' : ''}</span>}
      </div>
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </form>
  )
}