// frontend/src/pages/inventory/Add.jsx — add a vehicle, spare part or accessory
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, TextField, Select, Notice } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const TABS = [['vehicle', 'Vehicle'], ['part', 'Spare part'], ['accessory', 'Accessory']]

function useForm(initial) {
  const [v, setV] = useState(initial)
  const bind = k => ({ value: v[k], onChange: val => setV(s => ({ ...s, [k]: val })) })
  return { v, bind, reset: () => setV(initial) }
}

function Submit({ busy, label, msg }) {
  return (
    <>
      <div className="form-actions"><button className="btn-sm" disabled={busy}>{busy ? 'Saving…' : label}</button></div>
      <Notice type={msg?.type}>{msg?.text}</Notice>
    </>
  )
}

const useSubmit = (fn, okText) => {
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = async onOk => {
    setBusy(true); setMsg(null)
    try { const r = await fn(); setMsg({ type: 'ok', text: okText(r) }); onOk?.() }
    catch (e) { setMsg({ type: 'err', text: api.errMsg(e) }) }
    finally { setBusy(false) }
  }
  return { msg, busy, run }
}

function VehicleForm({ branches }) {
  const { v, bind, reset } = useForm({ vin: '', make: '', model: '', variant: '', color: '', launchYear: String(new Date().getFullYear()), vehicleType: 'New', basePrice: '', purchaseCost: '', branchId: '' })
  const s = useSubmit(() => api.addVehicle({ ...v, branchId: Number(v.branchId) }), r => `Vehicle added (item #${r.id}). Its purchase was recorded as a procurement transaction.`)
  return (
    <form className="card" onSubmit={e => { e.preventDefault(); s.run(reset) }}>
      <h2>New vehicle</h2>
      <div className="form-grid">
        <TextField label="VIN (17 characters)" required maxLength={17} {...bind('vin')} />
        <Select label="Branch" required {...bind('branchId')} options={branches} placeholder="Choose a branch" />
        <TextField label="Make" required {...bind('make')} />
        <TextField label="Model" required {...bind('model')} />
        <TextField label="Variant" required {...bind('variant')} />
        <TextField label="Color" required {...bind('color')} />
        <TextField label="Launch year" required maxLength={4} {...bind('launchYear')} />
        <Select label="Type" {...bind('vehicleType')} options={['New', 'Used', 'Trade-In']} placeholder={null} />
        <TextField label="Selling price (PKR)" type="number" min="1" required {...bind('basePrice')} />
        <TextField label="Purchase cost (PKR)" type="number" min="1" required {...bind('purchaseCost')} />
      </div>
      <Submit busy={s.busy} label="Add vehicle" msg={s.msg} />
    </form>
  )
}

function PartForm({ branches }) {
  const { v, bind, reset } = useForm({ name: '', type: '', model: '', price: '', unitCost: '', quantity: '0', branchId: '' })
  const s = useSubmit(() => api.addSparePart({ ...v, branchId: Number(v.branchId) }),
    r => r.purchase?.status === 'Pending'
      ? `Part added (item #${r.id}). The opening order is large (${pkr(Number(v.quantity) * Number(v.unitCost))}), so stock is added after approval (request #${r.purchase.approvalId}).`
      : `Part added (item #${r.id}).`)
  return (
    <form className="card" onSubmit={e => { e.preventDefault(); s.run(reset) }}>
      <h2>New spare part</h2>
      <div className="form-grid">
        <TextField label="Name" required {...bind('name')} />
        <TextField label="Type (e.g. Brakes)" required {...bind('type')} />
        <TextField label="Fits model (e.g. Corolla)" required {...bind('model')} />
        <Select label="Branch" required {...bind('branchId')} options={branches} placeholder="Choose a branch" />
        <TextField label="Selling price (PKR)" type="number" min="1" step="0.01" required {...bind('price')} />
        <TextField label="Unit cost (PKR)" type="number" min="1" required {...bind('unitCost')} />
        <TextField label="Opening quantity" type="number" min="0" required {...bind('quantity')} />
      </div>
      <Submit busy={s.busy} label="Add spare part" msg={s.msg} />
    </form>
  )
}

function AccessoryForm({ branches }) {
  const { v, bind, reset } = useForm({ name: '', type: 'Floor Mat', color: '', price: '', unitCost: '', quantity: '0', description: '', dimensions: '', branchId: '' })
  const s = useSubmit(() => api.addAccessory({ ...v, branchId: Number(v.branchId) }), r => `Accessory added (item #${r.id}).`)
  return (
    <form className="card" onSubmit={e => { e.preventDefault(); s.run(reset) }}>
      <h2>New accessory</h2>
      <div className="form-grid">
        <TextField label="Name" required {...bind('name')} />
        <Select label="Type" {...bind('type')} options={['Floor Mat', 'Alloy Rim', 'Dashcam']} placeholder={null} />
        <TextField label="Color" {...bind('color')} />
        <Select label="Branch" required {...bind('branchId')} options={branches} placeholder="Choose a branch" />
        <TextField label="Selling price (PKR)" type="number" min="1" step="0.01" required {...bind('price')} />
        <TextField label="Unit cost (PKR)" type="number" min="1" required {...bind('unitCost')} />
        <TextField label="Opening quantity" type="number" min="0" required {...bind('quantity')} />
        <TextField label="Dimensions" {...bind('dimensions')} />
        <div className="span-all"><TextField label="Description" maxLength={100} {...bind('description')} /></div>
      </div>
      <Submit busy={s.busy} label="Add accessory" msg={s.msg} />
    </form>
  )
}

export default function Add() {
  const [tab, setTab] = useState('vehicle')
  const branches = (useFetch(api.getVehicleFilters, []).data?.branches ?? []).map(b => ({ value: b.id, label: b.name }))
  return (
    <>
      <PageHeader title="Add Stock" subtitle="Record newly acquired vehicles, parts and accessories" />
      <div className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={`btn-sm btn-ghost ${tab === k ? 'is-active' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      {tab === 'vehicle' && <VehicleForm branches={branches} />}
      {tab === 'part' && <PartForm branches={branches} />}
      {tab === 'accessory' && <AccessoryForm branches={branches} />}
    </>
  )
}