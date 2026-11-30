// frontend/src/pages/inventory/Ageing.jsx — stock-ageing report
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, State } from '../../shared/ui.jsx'
import StackedBars from '../../shared/StackedBars.jsx'

const BUCKETS = ['0-30 days', '31-90 days', '91-180 days', 'Over 180 days']
const COLORS = ['#14b8a6', '#8aa4c8', '#e6f0ff', '#f87171']

export default function Ageing() {
  const [type, setType] = useState('Vehicle')
  const { data, loading, error } = useFetch(api.getStockAgeing, [], { pollMs: 60000 })

  const byBranch = {}
  ;(data ?? []).filter(r => r.itemType === type).forEach(r => {
    const b = (byBranch[r.branch] ??= { name: r.branch.replace('DriveLine ', ''), ...Object.fromEntries(BUCKETS.map(x => [x, 0])) })
    b[r.ageBucket] = r.items
  })
  const rows = Object.values(byBranch)
  const totals = BUCKETS.map(k => rows.reduce((n, r) => n + r[k], 0))

  return (
    <>
      <PageHeader title="Stock Ageing" subtitle="How long items have been held. Vehicles count only unsold stock; parts and accessories count stock lines.">
        <Select label="Item type" value={type} onChange={setType} options={['Vehicle', 'Spare Part', 'Accessory']} placeholder={null} />
      </PageHeader>
      <State loading={loading} error={error} isEmpty={rows.length === 0} emptyText="No stock for this item type.">
        <div className="card"><h2>Items by age and branch</h2><StackedBars data={rows} keys={BUCKETS} colors={COLORS} /></div>
        <div className="card">
          <table>
            <thead><tr><th>Branch</th>{BUCKETS.map(k => <th key={k}>{k}</th>)}<th>Total</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  {BUCKETS.map(k => <td key={k} className={k === 'Over 180 days' && r[k] ? 'low' : ''}>{r[k]}</td>)}
                  <td>{BUCKETS.reduce((n, k) => n + r[k], 0)}</td>
                </tr>
              ))}
              <tr><td><b>All branches</b></td>{totals.map((t, i) => <td key={i}><b>{t}</b></td>)}<td><b>{totals.reduce((a, b) => a + b, 0)}</b></td></tr>
            </tbody>
          </table>
        </div>
      </State>
    </>
  )
}