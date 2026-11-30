// frontend/src/pages/sales/Bookings.jsx — my sales + book / order on behalf of a customer
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, TextField, Badge, Notice, State } from '../../shared/ui.jsx'
import ItemPicker from '../../shared/ItemPicker.jsx'
import CustomerPicker from '../../shared/CustomerPicker.jsx'
import { pkr, fmtDate } from '../../format.js'

const KINDS = ['Vehicle', 'Accessory', 'Spare Part']

export default function Bookings() {
  const [sp] = useSearchParams()                      // prefilled from a lead or from Branch Stock
  const me = useFetch(api.getSalesProfile, []).data
  const orders = useFetch(() => api.getOrders({ limit: 100 }), [], { pollMs: 15000 })
  const [tab, setTab] = useState('current')
  const [customer, setCustomer] = useState(sp.get('customerId') ? { id: Number(sp.get('customerId')), label: sp.get('customerName') || `Customer #${sp.get('customerId')}` } : null)
  const [kind, setKind] = useState(KINDS.includes(sp.get('type')) ? sp.get('type') : 'Vehicle')
  const [item, setItem] = useState(sp.get('itemId')
    ? { id: Number(sp.get('itemId')), label: sp.get('label') || `Item #${sp.get('itemId')}`, price: sp.get('price') ? Number(sp.get('price')) : null } : null)
  const [qty, setQty] = useState(1)
  const [discount, setDiscount] = useState('')
  const [advance, setAdvance] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef(null)
  const inquiryId = sp.get('inquiryId')

  useEffect(() => { if (sp.get('customerId') || sp.get('itemId')) formRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [])

  const isVehicle = kind === 'Vehicle'
  const quantity = isVehicle ? 1 : Number(qty)
  const limit = me?.discountLimit ?? 0
  const d = Number(discount || 0)
  const all = orders.data ?? []
  const rows = tab === 'current' ? all.filter(o => ['Active', 'Delivery'].includes(o.status)) : all

  const submit = async e => {
    e.preventDefault()
    if (!customer) return setMsg({ type: 'err', text: 'Choose a customer first.' })
    if (!item) return setMsg({ type: 'err', text: 'Choose an item first.' })
    if (!Number.isInteger(quantity) || quantity < 1) return setMsg({ type: 'err', text: 'Quantity must be a whole number of at least 1.' })
    if (!window.confirm(`Create ${isVehicle ? 'booking' : 'order'} for ${customer.label}: ${quantity} × ${item.label}?`)) return
    setBusy(true); setMsg(null)
    try {
      const r = await api.createOrder({
        customerId: customer.id, itemId: item.id, quantity, discount: d,
        advancePayment: isVehicle && advance ? Number(advance) : 0,
        inquiryId: inquiryId ? Number(inquiryId) : undefined,
      })
      setMsg({ type: 'ok', text: r.approvalId
        ? `Order #${r.orderId} created with PKR ${r.discountApplied} discount. The remainder of the discount was sent to an administrator (request #${r.approvalId}).`
        : `Order #${r.orderId} created. Total: ${pkr(r.total)}.` })
      setItem(null); setQty(1); setDiscount(''); setAdvance(''); orders.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
    finally { setBusy(false) }
  }

  const move = async (o, status) => {
    if (!window.confirm(`Mark order #${o.id} as ${status}?`)) return
    setMsg(null)
    try { await api.setOrderStatus(o.id, status); setMsg({ type: 'ok', text: `Order #${o.id} is now ${status}.` }); orders.reload() }
    catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }
  }

  return (
    <>
      <PageHeader title="Sales & Bookings" subtitle="Your orders, and booking on behalf of customers" />

      <div className="card">
        <h2>My sales</h2>
        <div className="tabs">
          {[['current', 'Current'], ['all', 'All']].map(([k, label]) => (
            <button key={k} type="button" className={`btn-sm btn-ghost ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
        <State loading={orders.loading} error={orders.error} isEmpty={rows.length === 0} emptyText="No orders.">
          <table>
            <thead><tr><th>#</th><th>Customer</th><th>Item</th><th>Qty</th><th>Total</th><th>Discount</th><th>Status</th><th>Date</th><th /></tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={o.id}>
                  <td>{o.id}</td><td>{o.customer}</td><td>{o.item}</td><td>{o.quantity}</td>
                  <td>{pkr(o.totalAmount)}</td><td>{pkr(o.discount)}</td><td><Badge value={o.status} /></td><td>{fmtDate(o.orderDate)}</td>
                  <td>
                    <div className="item-card__actions">
                      {o.status === 'Active' && <button type="button" className="btn-sm" onClick={() => move(o, 'Delivery')}>Mark sold</button>}
                      {o.status === 'Delivery' && <button type="button" className="btn-sm" onClick={() => move(o, 'Delivered')}>Mark delivered</button>}
                      {['Active', 'Delivery'].includes(o.status) && <button type="button" className="btn-sm btn-ghost" onClick={() => move(o, 'Cancelled')}>Cancel</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <form className="card" ref={formRef} onSubmit={submit}>
        <h2>New booking for a customer</h2>
        <div className="form-grid">
          <div className="span-all"><CustomerPicker selected={customer} onSelect={setCustomer} /></div>
          <Select label="What are they buying?" value={kind} onChange={k => { setKind(k); setItem(null); setQty(1) }} options={KINDS} placeholder={null} />
          {!isVehicle && <TextField label="Quantity" type="number" min="1" value={qty} onChange={setQty} />}
          <TextField label={`Discount (PKR) — your limit ${pkr(limit)}`} type="number" min="0" value={discount} onChange={setDiscount} />
          {isVehicle && <TextField label="Advance payment (PKR)" type="number" min="0" value={advance} onChange={setAdvance} />}
          <div className="span-all"><ItemPicker kind={kind} selected={item} onSelect={setItem} branchId={me?.branchId ?? ''} /></div>
        </div>
        {d > limit && <Notice type="err">PKR {limit} will be applied now; the rest needs an administrator's approval.</Notice>}
        <div className="form-actions">
          <button className="btn-sm" disabled={busy || !customer || !item}>{busy ? 'Saving…' : isVehicle ? 'Book vehicle' : 'Place order'}</button>
          {item?.price != null && <span className="muted">Estimated total: {pkr(Math.max(item.price * quantity - Math.min(d, limit), 0))}</span>}
        </div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>
    </>
  )
}