// frontend/src/pages/finance/Summary.jsx — financial summaries and sales by branch / model
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, State } from '../../shared/ui.jsx'
import Stat from '../../shared/Stat.jsx'
import StackedBars from '../../shared/StackedBars.jsx'
import { pkr } from '../../format.js'

export default function Summary() {
  const [months, setMonths] = useState('12')
  const [branchId, setBranchId] = useState('')
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const summary = useFetch(() => api.getMonthlySummary({ months, branchId }), [months, branchId])
  const sales = useFetch(api.getSalesByBranchModel, [])
  const [salesBranch, setSalesBranch] = useState('')

  const byMonth = {}, byCategory = {}
  summary.data?.forEach(r => {
    const key = `${r.year}-${String(r.month).padStart(2, '0')}`
    const m = (byMonth[key] ??= { name: key, Inflow: 0, Outflow: 0 })
    m[r.direction === 'Inbound' ? 'Inflow' : 'Outflow'] += r.total
    const c = (byCategory[`${r.category}|${r.direction}`] ??= { category: r.category, direction: r.direction, total: 0, count: 0 })
    c.total += r.total; c.count += r.count
  })
  const chart = Object.values(byMonth)
  const inflow = chart.reduce((n, m) => n + m.Inflow, 0), outflow = chart.reduce((n, m) => n + m.Outflow, 0)
  const cats = Object.values(byCategory).sort((a, b) => b.total - a.total)

  const salesRows = (sales.data ?? []).filter(r => !salesBranch || r.branch === salesBranch).map(r => ({ ...r, revenue: Number(r.revenue) }))
    .sort((a, b) => b.revenue - a.revenue).slice(0, 15)
  const salesBranches = [...new Set((sales.data ?? []).map(r => r.branch))].sort()

  return (
    <>
      <PageHeader title="Financial Summary" subtitle="Completed transactions only; pending approvals are excluded">
        <div className="item-card__actions">
          <Select label="Period" value={months} onChange={setMonths} placeholder={null} options={[{ value: '6', label: 'Last 6 months' }, { value: '12', label: 'Last 12 months' }, { value: '24', label: 'Last 24 months' }]} />
          <Select label="Branch" value={branchId} onChange={setBranchId} options={branches.map(b => ({ value: b.id, label: b.name }))} />
        </div>
      </PageHeader>

      <State loading={summary.loading} error={summary.error} isEmpty={chart.length === 0} emptyText="No completed transactions in this period.">
        <div className="stats">
          <Stat label="Total inflow" value={pkr(inflow)} />
          <Stat label="Total outflow" value={pkr(outflow)} />
          <Stat label="Net" value={pkr(inflow - outflow)} hot={inflow < outflow} />
        </div>
        <div className="card"><h2>Inflow vs outflow by month</h2><StackedBars data={chart} keys={['Inflow', 'Outflow']} colors={['#14b8a6', '#f87171']} stacked={false} /></div>
        <div className="card">
          <h2>By category</h2>
          <table>
            <thead><tr><th>Category</th><th>Direction</th><th>Records</th><th>Total</th></tr></thead>
            <tbody>{cats.map(c => <tr key={`${c.category}${c.direction}`}><td>{c.category}</td><td>{c.direction}</td><td>{c.count}</td><td>{pkr(c.total)}</td></tr>)}</tbody>
          </table>
        </div>
      </State>

      <div className="card">
        <div className="results-head">
          <h2>Sales by branch and model (top 15 by revenue)</h2>
          <Select label="Branch" value={salesBranch} onChange={setSalesBranch} options={salesBranches} />
        </div>
        <State loading={sales.loading} error={sales.error} isEmpty={salesRows.length === 0}>
          <table>
            <thead><tr><th>Branch</th><th>Make</th><th>Model</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>{salesRows.map(r => <tr key={`${r.branch}${r.make}${r.model}`}><td>{r.branch}</td><td>{r.make}</td><td>{r.model}</td><td>{r.unitsSold}</td><td>{pkr(r.revenue)}</td></tr>)}</tbody>
          </table>
        </State>
      </div>
    </>
  )
}