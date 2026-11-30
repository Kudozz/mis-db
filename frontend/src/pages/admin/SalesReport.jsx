// frontend/src/pages/admin/SalesReport.jsx — sales by branch and model, with drill-down to orders
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useDebounced, useCatalog } from '../../hooks.js'
import { Chart } from '../../components.jsx'
import { PageHeader, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import Stat from '../../shared/Stat.jsx'
import { pkr, fmtDate } from '../../format.js'

const short = s => (s ?? '').replace('DriveLine ', '')

function Drill({ sel, filters, onClose }) {
  const c = useCatalog(api.listSalesOrders, { ...filters, branchId: sel.branchId, make: sel.make, model: sel.model, sort: 'newest' }, { limit: 10 })
  const rows = c.data?.rows ?? []
  return (
    <div className="card">
      <div className="results-head">
        <h2>{sel.make} {sel.model} · {sel.branch} ({c.data?.total ?? '…'} orders)</h2>
        <button type="button" className="btn-sm btn-ghost" onClick={onClose}>Close</button>
      </div>
      <State loading={c.loading} error={c.error} isEmpty={rows.length === 0}>
        <table>
          <thead><tr><th>Order</th><th>Date</th><th>Vehicle</th><th>Customer</th><th>Consultant</th><th>Discount</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map(o => (
              <tr key={o.id}>
                <td>#{o.id}</td><td>{fmtDate(o.orderDate)}</td><td>{o.vehicle}<br /><span className="muted">{o.vin}</span></td>
                <td>{o.customer}</td><td>{o.consultant ?? '—'}</td><td>{pkr(o.discount)}</td><td>{pkr(o.total)}</td><td><Badge value={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </State>
      <Pagination page={c.page} total={c.data?.total} limit={c.limit} onChange={c.setPage} />
    </div>
  )
}

export default function SalesReport() {
  const [f, setF] = useState({ from: '', to: '', branchId: '', make: '' })
  const d = useDebounced(f, 300)
  const opts = useFetch(api.getVehicleFilters, []).data
  const report = useFetch(() => api.getSalesReport(d), [JSON.stringify(d)])
  const [sel, setSel] = useState(null)
  const r = report.data
  const set = patch => { setF(s => ({ ...s, ...patch })); setSel(null) }

  const byBranch = {}
  r?.byModel.forEach(x => { byBranch[x.branch] = (byBranch[x.branch] ?? 0) + x.revenue })

  return (
    <>
      <PageHeader title="Sales Analytics" subtitle="Vehicles sold (orders marked sold or delivered), by branch and model" />
      <div className="card filters">
        <div className="filters__grid">
          <TextField label="From" type="date" value={f.from} onChange={v => set({ from: v })} />
          <TextField label="To" type="date" value={f.to.slice(0, 10)} onChange={v => set({ to: v ? `${v}T23:59:59` : '' })} />
          <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={(opts?.branches ?? []).map(b => ({ value: b.id, label: b.name }))} />
          <Select label="Make" value={f.make} onChange={v => set({ make: v })} options={[...new Set((opts?.combos ?? []).map(c => c.make))].sort()} />
        </div>
      </div>

      <State loading={report.loading} error={report.error} isEmpty={!r}>
        {r && (
          <>
            <div className="stats">
              <Stat label="Units sold" value={r.totals.units} />
              <Stat label="Revenue" value={pkr(r.totals.revenue)} />
              <Stat label="Average sale" value={pkr(r.totals.units ? Math.round(r.totals.revenue / r.totals.units) : 0)} />
              <Stat label="Discounts given" value={pkr(r.totals.discounts)} />
            </div>
            <div className="card"><h2>Revenue by month (PKR millions)</h2>
              {r.monthly.length ? <Chart data={r.monthly.map(m => ({ name: m.month, value: +(m.revenue / 1e6).toFixed(1) }))} /> : <p className="muted">No sales in this period.</p>}</div>
            <div className="card"><h2>Revenue by branch (PKR millions)</h2>
              {Object.keys(byBranch).length ? <Chart data={Object.entries(byBranch).map(([name, v]) => ({ name: short(name), value: +(v / 1e6).toFixed(1) }))} /> : <p className="muted">No sales in this period.</p>}</div>

            {sel && <Drill sel={sel} filters={{ from: f.from, to: f.to }} onClose={() => setSel(null)} />}

            <div className="card">
              <h2>By branch and model</h2>
              <p className="muted">Click Orders to drill down into the individual sales.</p>
              <table>
                <thead><tr><th>Branch</th><th>Make</th><th>Model</th><th>Units</th><th>Revenue</th><th /></tr></thead>
                <tbody>
                  {r.byModel.slice(0, 40).map(x => (
                    <tr key={`${x.branchId}-${x.make}-${x.model}`}>
                      <td>{x.branch}</td><td>{x.make}</td><td>{x.model}</td><td>{x.units}</td><td>{pkr(x.revenue)}</td>
                      <td><button type="button" className="btn-sm btn-ghost" onClick={() => setSel(x)}>Orders</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r.byModel.length > 40 && <p className="muted">Showing the top 40 of {r.byModel.length} rows; narrow the filters to see others.</p>}
            </div>
          </>
        )}
      </State>
    </>
  )
}