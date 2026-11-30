// frontend/src/pages/inventory/Transfers.jsx — inter-branch transfer requests
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, TextField, Badge, Notice, State } from '../../shared/ui.jsx'
import ItemPicker from '../../shared/ItemPicker.jsx'
import { pkr, fmtDateTime } from '../../format.js'

export default function Transfers() {
  const [sp] = useSearchParams()                       // prefilled from the Stock page
  const [status, setStatus] = useState('')
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const transfers = useFetch(() => api.getTransfers({ status, limit: 100 }), [status], { pollMs: 15000 })
  const [vehicle, setVehicle] = useState(sp.get('vehicleId')
    ? { id: Number(sp.get('vehicleId')), label: sp.get('label') || `Vehicle #${sp.get('vehicleId')}`, price: null } : null)
  const [fromBranch, setFromBranch] = useState('')
  const [toBranch, setToBranch] = useState('')
  const [fee, setFee] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const rows = transfers.data ?? []

  const submit = async e => {
    e.preventDefault()
    if (!vehicle || !toBranch) return setMsg({ type: 'err', text: 'Choose a vehicle and a destination branch.' })
    setBusy(true); setMsg(null)
    try {
      const r = await api.requestTransfer({ vehicleId: vehicle.id, toBranchId: Number(toBranch), fee: fee ? Number(fee) : undefined })
      setMsg({ type: 'ok', text: `Transfer requested (request #${r.approvalId}). The vehicle moves once an administrator approves.` })
      setVehicle(null); setFee(''); transfers.reload()
    } catch (err) { setMsg({ type: 'err', text: api.errMsg(err) }) }   // e.g. "This vehicle already has a pending transfer."
    finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Transfers" subtitle="Move vehicles between branches (reserve, transfer, deliver)" />

      <form className="card" onSubmit={submit}>
        <h2>Request a transfer</h2>
        <div className="form-grid">
          <Select label="Vehicle currently at" value={fromBranch} onChange={setFromBranch} options={branches.map(b => ({ value: b.id, label: b.name }))} placeholder="Any branch" />
          <Select label="Move to" value={toBranch} onChange={setToBranch} options={branches.map(b => ({ value: b.id, label: b.name }))} placeholder="Choose a branch" />
          <TextField label="Transport fee (PKR, optional)" type="number" min="0" value={fee} onChange={setFee} />
          <div className="span-all"><ItemPicker kind="Vehicle" selected={vehicle} onSelect={setVehicle} branchId={fromBranch} /></div>
        </div>
        <div className="form-actions"><button className="btn-sm" disabled={busy || !vehicle || !toBranch}>{busy ? 'Sending…' : 'Request transfer'}</button></div>
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </form>

      <div className="card">
        <div className="results-head">
          <h2>Transfer history</h2>
          <Select label="Status" value={status} onChange={setStatus} options={['Pending', 'Approved', 'Rejected']} />
        </div>
        <State loading={transfers.loading} error={transfers.error} isEmpty={rows.length === 0} emptyText="No transfers.">
          <table>
            <thead><tr><th>#</th><th>Vehicle</th><th>From</th><th>To</th><th>Fee</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id}>
                  <td>{t.id}</td><td>{t.vehicle}<br /><span className="muted">{t.vin}</span></td><td>{t.fromBranch}</td><td>{t.toBranch}</td>
                  <td>{pkr(t.fee)}</td><td>{fmtDateTime(t.time)}</td><td>{t.status ? <Badge value={t.status} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}