// frontend/src/pages/inventory/Alerts.jsx — threshold alerts
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, State } from '../../shared/ui.jsx'
import RestockForm from './RestockForm.jsx'

export default function Alerts() {
  const nav = useNavigate()
  const [branchId, setBranchId] = useState('')
  const [threshold, setThreshold] = useState('2')
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const alerts = useFetch(() => api.getInventoryAlerts({ modelThreshold: threshold }), [threshold], { pollMs: 20000 })
  const [item, setItem] = useState(null)

  const inBranch = r => !branchId || String(r.branchId) === String(branchId)
  const a = alerts.data
  const parts = a?.parts.filter(inBranch) ?? [], acc = a?.accessories.filter(inBranch) ?? [], models = a?.models.filter(inBranch) ?? []

  return (
    <>
      <PageHeader title="Stock Alerts" subtitle="Parts under 5 units, accessories under 10, and popular models running low">
        <Select label="Branch" value={branchId} onChange={setBranchId} options={branches.map(b => ({ value: b.id, label: b.name }))} />
      </PageHeader>
      {item && <RestockForm item={item} onDone={alerts.reload} onClose={() => setItem(null)} />}

      <State loading={alerts.loading} error={alerts.error} isEmpty={!a}>
        <div className="card">
          <h2>Low spare parts ({parts.length})</h2>
          {parts.length === 0 ? <p className="muted">No parts are running low.</p> : (
            <table>
              <thead><tr><th>Part</th><th>Fits</th><th>Branch</th><th>Left</th><th /></tr></thead>
              <tbody>{parts.map(p => (
                <tr key={p.id}><td>{p.name}</td><td>{p.model}</td><td>{p.branch}</td><td className="low">{p.stock}</td>
                  <td><button type="button" className="btn-sm" onClick={() => setItem(p)}>Restock</button></td></tr>
              ))}</tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h2>Low accessories ({acc.length})</h2>
          {acc.length === 0 ? <p className="muted">No accessories are running low.</p> : (
            <table>
              <thead><tr><th>Accessory</th><th>Type</th><th>Branch</th><th>Left</th><th /></tr></thead>
              <tbody>{acc.map(x => (
                <tr key={x.id}><td>{x.name}</td><td>{x.type}</td><td>{x.branch}</td><td className="low">{x.stock}</td>
                  <td><button type="button" className="btn-sm" onClick={() => setItem(x)}>Restock</button></td></tr>
              ))}</tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div className="results-head">
            <h2>Popular models running low ({models.length})</h2>
            <Select label="Alert at or below" value={threshold} onChange={setThreshold} placeholder={null}
              options={['0', '1', '2', '3', '5'].map(n => ({ value: n, label: `${n} available` }))} />
          </div>
          <p className="muted">The ten most-ordered models, compared with the cars currently Available at each branch.</p>
          {models.length === 0 ? <p className="muted">No popular model is running low.</p> : (
            <table>
              <thead><tr><th>Model</th><th>Branch</th><th>Available</th><th /></tr></thead>
              <tbody>{models.map(m => (
                <tr key={`${m.branchId}-${m.model}`}><td>{m.make} {m.model}</td><td>{m.branch}</td><td className="low">{m.available}</td>
                  <td><button type="button" className="btn-sm btn-ghost" onClick={() => nav('/transfers')}>Transfer in</button></td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </State>
    </>
  )
}