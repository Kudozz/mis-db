// frontend/src/pages/customer/Inquiries.jsx
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, Badge, Notice, State } from '../../shared/ui.jsx'
import ItemPicker from '../../shared/ItemPicker.jsx'
import { fmtDate } from '../../format.js'

const TYPES = ['Test Drive', 'Purchase', 'Trade-in', 'Service Appointment']   // exact CHECK-constraint values
const STEPS = ['New', 'Contacted', 'Test Drive', 'Negotiation', 'Booked', 'Delivered']

const Stepper = ({ status }) => {
  if (status === 'Lost') return <Badge value="Lost" />
  const at = STEPS.indexOf(status)
  return (
    <ol className="stepper">
      {STEPS.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'active' : ''}>{s}</li>)}
    </ol>
  )
}

export default function Inquiries() {
  const [sp] = useSearchParams()                       // prefilled by "Enquire" on a vehicle card
  const inquiries = useFetch(api.getMyInquiries, [], { pollMs: 10000 })
  const opts = useFetch(api.getVehicleFilters, []).data
  const branchName = id => opts?.branches.find(b => b.id === id)?.name ?? `Branch ${id}`

  const [branchId, setBranchId] = useState(sp.get('branchId') || '')
  const [type, setType] = useState(sp.get('vehicleId') ? 'Test Drive' : '')
  const [vehicle, setVehicle] = useState(sp.get('vehicleId')
    ? { id: Number(sp.get('vehicleId')), label: sp.get('label') || `Vehicle #${sp.get('vehicleId')}`, price: null } : null)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef(null)

  useEffect(() => { if (sp.get('vehicleId')) formRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [])

  const submit = async e => {
    e.preventDefault()
    if (!branchId || !type) return setMsg({ type: 'err', text: 'Choose a branch and an inquiry type.' })
    setBusy(true); setMsg(null)
    try {
      await api.createInquiry({ branchId: Number(branchId), type, vehicleId: vehicle?.id ?? null })
      setMsg({ type: 'ok', text: 'Inquiry sent. A consultant will contact you soon.' })
      setType(''); setVehicle(null); inquiries.reload()
    } catch (err) {
      setMsg({ type: 'err', text: api.errMsg(err) })
    } finally { setBusy(false) }
  }

  const rows = inquiries.data ?? []

  return (
    <>
      <PageHeader title="My Inquiries" subtitle="Follow each inquiry from first contact to delivery" />

      <div className="card">
        <h2>Your inquiries</h2>
        <State loading={inquiries.loading} error={inquiries.error} isEmpty={rows.length === 0} emptyText="You have not made any inquiries yet.">
          {rows.map(i => (
            <div className="inquiry" key={i.id}>
              <div className="inquiry__top">
                <b>#{i.id} · {i.type}</b>
                <span className="muted">{branchName(i.branchId)} · {fmtDate(i.timeInquired)}</span>
              </div>
              <span>{i.make ? `${i.make} ${i.model} ${i.variant}` : 'No specific vehicle'}</span>
              <Stepper status={i.status} />
            </div>
          ))}
        </State>
      </div>

      <form className="card" ref={formRef} onSubmit={submit}>
        <h2>New inquiry</h2>
        <div className="form-grid">
          <Select label="Preferred branch" value={branchId} onChange={setBranchId} placeholder="Choose a branch"
            options={(opts?.branches ?? []).map(b => ({ value: b.id, label: b.name }))} />
          <Select label="Inquiry type" value={type} onChange={setType} placeholder="Choose a type" options={TYPES} />
          <div className="span-all">
            <span className="muted">Vehicle of interest (optional)</span>
            <ItemPicker kind="Vehicle" selected={vehicle} onSelect={setVehicle} branchId={branchId} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn-sm" disabled={busy}>{busy ? 'Sending…' : 'Send inquiry'}</button>
        </div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>
    </>
  )
}