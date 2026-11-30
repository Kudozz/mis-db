// frontend/src/pages/sales/Leads.jsx — my leads + the unassigned lead pool
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, Badge, Notice, State } from '../../shared/ui.jsx'
import { fmtDate } from '../../format.js'

const FLOW = ['New', 'Contacted', 'Test Drive', 'Negotiation', 'Booked', 'Delivered']

export default function Leads({ user }) {
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const tab = sp.get('tab') === 'pool' ? 'pool' : 'mine'
  const [status, setStatus] = useState('')
  const [hot, setHot] = useState('')
  const [msg, setMsg] = useState(null)

  const params = tab === 'mine'
    ? { consultantId: user.id, status, hot, limit: 100 }
    : { unassigned: 'true', status: 'New', hot, sort: 'priority', limit: 100 }
  const leads = useFetch(() => api.getInquiries(params), [tab, status, hot], { pollMs: 10000 })
  const rows = leads.data ?? []

  const run = async (fn, ok) => {
    setMsg(null)
    try { await fn(); setMsg({ type: 'ok', text: ok }); leads.reload() }
    catch (e) { setMsg({ type: 'err', text: api.errMsg(e) }) }   // e.g. "Consultant is not available."
  }

  // forward steps from the current status, plus Lost
  const nextOptions = s => [...FLOW.slice(FLOW.indexOf(s) + 1).filter(x => x !== 'Booked' && x !== 'Delivered'), 'Lost']

  const book = i => nav(`/bookings?${new URLSearchParams({
    customerId: i.customerId, customerName: i.customer, inquiryId: i.id,
    ...(i.vehicleId ? { type: 'Vehicle', itemId: i.vehicleId, label: i.vehicle } : {}),
  })}`)

  return (
    <>
      <PageHeader title="Leads" subtitle="Follow up your leads or pick up new ones">
        {tab === 'pool' && (
          <button type="button" className="btn-sm" onClick={() => run(() => api.assignNextInquiry(), 'Assigned you the highest-priority lead.')}>
            Pick up next lead
          </button>
        )}
      </PageHeader>

      <div className="tabs">
        <button type="button" className={`btn-sm btn-ghost ${tab === 'mine' ? 'is-active' : ''}`} onClick={() => setSp({})}>My leads</button>
        <button type="button" className={`btn-sm btn-ghost ${tab === 'pool' ? 'is-active' : ''}`} onClick={() => setSp({ tab: 'pool' })}>Lead pool</button>
      </div>

      <div className="card filters">
        <div className="filters__grid">
          {tab === 'mine' && <Select label="Status" value={status} onChange={setStatus} options={[...FLOW, 'Lost']} />}
          <Select label="Priority" value={hot} onChange={setHot} options={[{ value: 'Hot', label: 'Hot' }, { value: 'Not Hot', label: 'Not hot' }]} />
        </div>
      </div>
      <Notice type={msg?.type}>{msg?.text}</Notice>

      <div className="card">
        <State loading={leads.loading} error={leads.error} isEmpty={rows.length === 0}
          emptyText={tab === 'mine' ? 'No leads match.' : 'No unassigned leads in your branch.'}>
          <table>
            <thead><tr><th>#</th><th>Customer</th><th>Phone</th><th>Type</th><th>Vehicle</th><th>Priority</th><th>Received</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(i => (
                <tr key={i.id}>
                  <td>{i.id}</td><td>{i.customer}</td><td>{i.customerPhone}</td><td>{i.type}</td>
                  <td>{i.vehicle?.trim() || '—'}</td>
                  <td>{i.hot === 'Hot' ? <Badge value="Hot" /> : <span className="muted">Normal</span>}</td>
                  <td>{fmtDate(i.timeInquired)}</td>
                  <td><Badge value={i.status} /></td>
                  <td>
                    {tab === 'pool' && (
                      <button type="button" className="btn-sm" onClick={() => run(() => api.assignInquiry(i.id), `Lead #${i.id} is now yours.`)}>Take lead</button>
                    )}
                    {tab === 'mine' && !['Delivered', 'Lost', 'Booked'].includes(i.status) && (
                      <div className="item-card__actions">
                        <select value="" onChange={e => e.target.value && run(() => api.setInquiryStatus(i.id, e.target.value), `Lead #${i.id} → ${e.target.value}.`)}>
                          <option value="">Move to…</option>
                          {nextOptions(i.status).map(s => <option key={s}>{s}</option>)}
                        </select>
                        <button type="button" className="btn-sm btn-ghost"
                          onClick={() => run(() => api.setInquiryHot(i.id, i.hot !== 'Hot'), `Lead #${i.id} priority changed.`)}>
                          {i.hot === 'Hot' ? 'Unmark hot' : 'Mark hot'}
                        </button>
                        {['Purchase', 'Test Drive'].includes(i.type) && <button type="button" className="btn-sm" onClick={() => book(i)}>Book</button>}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}