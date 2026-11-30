// frontend/src/pages/customer/Bookings.jsx
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, TextField, Badge, Notice, State } from '../../shared/ui.jsx'
import ItemPicker from '../../shared/ItemPicker.jsx'
import { pkr, fmtDate } from '../../format.js'

const KINDS = ['Vehicle', 'Accessory', 'Spare Part']

export default function Bookings() {
  const [sp] = useSearchParams()                       // prefilled when arriving from a browse page
  const orders = useFetch(api.getMyOrders, [], { pollMs: 15000 })
  const [tab, setTab] = useState('current')
  const [kind, setKind] = useState(KINDS.includes(sp.get('type')) ? sp.get('type') : 'Vehicle')
  const [selected, setSelected] = useState(sp.get('itemId')
    ? { id: Number(sp.get('itemId')), label: sp.get('label') || `Item #${sp.get('itemId')}`, price: sp.get('price') ? Number(sp.get('price')) : null }
    : null)
  const [qty, setQty] = useState(1)
  const [advance, setAdvance] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef(null)

  useEffect(() => { if (sp.get('itemId')) formRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [])

  const isVehicle = kind === 'Vehicle'
  const quantity = isVehicle ? 1 : Number(qty)
  const all = orders.data ?? []
  const rows = tab === 'current' ? all.filter(o => ['Active', 'Delivery'].includes(o.status)) : all

  const changeKind = k => { setKind(k); setSelected(null); setQty(1); setAdvance('') }

  const submit = async e => {
    e.preventDefault()
    if (!selected) return setMsg({ type: 'err', text: 'Choose an item first.' })
    if (!Number.isInteger(quantity) || quantity < 1) return setMsg({ type: 'err', text: 'Quantity must be a whole number of at least 1.' })
    if (!window.confirm(`Confirm ${isVehicle ? 'booking' : 'order'}: ${quantity} × ${selected.label}?`)) return
    setBusy(true); setMsg(null)
    try {
      const r = await api.createOrder({
        itemId: selected.id, quantity, advancePayment: isVehicle && advance ? Number(advance) : 0,
      })
      setMsg({ type: 'ok', text: `Order #${r.orderId} placed. Total: ${pkr(r.total)}.` })
      setSelected(null); setQty(1); setAdvance(''); orders.reload()
    } catch (err) {
      setMsg({ type: 'err', text: api.errMsg(err) })      // e.g. "Vehicle is no longer available."
    } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="My Bookings" subtitle="Track your orders and make new ones" />

      <div className="card">
        <h2>Orders</h2>
        <div className="tabs">
          {[['current', 'Current'], ['all', 'All']].map(([k, label]) => (
            <button key={k} type="button" className={`btn-sm btn-ghost ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
        <State loading={orders.loading} error={orders.error} isEmpty={rows.length === 0}
          emptyText={tab === 'current' ? 'You have no current bookings.' : 'No bookings yet.'}>
          <table>
            <thead><tr><th>#</th><th>Item</th><th>Branch</th><th>Qty</th><th>Total</th><th>Advance</th><th>Discount</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {rows.map(o => (
                <tr key={o.id}>
                  <td>{o.id}</td>
                  <td>{o.item}<br /><span className="muted">{o.details}</span></td>
                  <td>{o.branch}</td><td>{o.quantity}</td>
                  <td>{pkr(o.totalAmount)}</td><td>{pkr(o.advancePayment)}</td><td>{pkr(o.discount)}</td>
                  <td><Badge value={o.status} /></td><td>{fmtDate(o.orderDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <form className="card" ref={formRef} onSubmit={submit}>
        <h2>New booking</h2>
        <div className="form-grid">
          <Select label="What would you like?" value={kind} onChange={changeKind} options={KINDS} placeholder={null} />
          {!isVehicle && <TextField label="Quantity" type="number" min="1" value={qty} onChange={setQty} />}
          {isVehicle && <TextField label="Advance payment (PKR, optional)" type="number" min="0" value={advance} onChange={setAdvance} />}
          <div className="span-all"><ItemPicker kind={kind} selected={selected} onSelect={setSelected} /></div>
        </div>
        <div className="form-actions">
          <button className="btn-sm" disabled={busy || !selected}>{busy ? 'Placing…' : isVehicle ? 'Book vehicle' : 'Place order'}</button>
          {selected?.price != null && <span className="muted">Estimated total: {pkr(selected.price * quantity)}</span>}
        </div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>
    </>
  )
}