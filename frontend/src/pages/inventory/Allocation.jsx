// frontend/src/pages/inventory/Allocation.jsx — allocated vs sold/delivered, parts issued vs consumed
import * as api from '../../api.js'
import { useFetch, useCatalog } from '../../hooks.js'
import { PageHeader, Filters, TextField, Select, Pagination, Badge, State } from '../../shared/ui.jsx'
import StackedBars from '../../shared/StackedBars.jsx'
import { pkr, fmtDate } from '../../format.js'

const STATUSES = ['Available', 'Reserved', 'Sold', 'Delivered']
const COLORS = ['#14b8a6', '#8aa4c8', '#e6f0ff', '#1c3a63']
const Stat = ({ label, value }) => <div className="card stat"><span className="muted">{label}</span><b>{value}</b></div>

export default function Allocation() {
  const summary = useFetch(api.getInventorySummary, [], { pollMs: 20000 })
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const c = useCatalog(api.listAllocations, { search: '', branchId: '', status: '', sort: 'oldest' }, { limit: 15, pollMs: 15000 })
  const { f, set, reset, data } = c
  const s = summary.data

  const byBranch = {}
  s?.statusByBranch.forEach(r => {
    const b = (byBranch[r.branchId] ??= { name: r.branch.replace('DriveLine ', ''), ...Object.fromEntries(STATUSES.map(x => [x, 0])) })
    b[r.status] = r.count
  })
  const chart = Object.values(byBranch)
  const rows = data?.rows ?? []

  return (
    <>
      <PageHeader title="Allocation & Utilisation" subtitle="Where each vehicle is in the reserve → sold → delivered pipeline" />
      <State loading={summary.loading} error={summary.error} isEmpty={!s}>
        {s && (
          <>
            <div className="stats">
              <Stat label="Vehicles" value={s.vehicles} />
              <Stat label="Available" value={s.available} />
              <Stat label="Utilisation" value={`${Math.round(((s.vehicles - s.available) / s.vehicles) * 100)}%`} />
              <Stat label="Stock value (cost, available)" value={pkr(s.stockValue)} />
              <Stat label="Parts issued to open jobs" value={s.partsIssued} />
              <Stat label="Parts consumed (finished jobs)" value={s.partsConsumed} />
            </div>
            <div className="card">
              <h2>Vehicles by status and branch</h2>
              <StackedBars data={chart} keys={STATUSES} colors={COLORS} />
            </div>
            <div className="card">
              <table>
                <thead><tr><th>Branch</th>{STATUSES.map(x => <th key={x}>{x}</th>)}<th>Total</th><th>Utilisation</th></tr></thead>
                <tbody>
                  {chart.map(b => {
                    const total = STATUSES.reduce((n, x) => n + b[x], 0)
                    return (
                      <tr key={b.name}>
                        <td>{b.name}</td>{STATUSES.map(x => <td key={x}>{b[x]}</td>)}<td>{total}</td>
                        <td>{Math.round(((total - b.Available) / total) * 100)}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </State>

      <Filters onReset={reset}>
        <TextField label="Search" placeholder="vehicle, VIN or customer" value={f.search} onChange={v => set({ search: v })} />
        <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branches.map(b => ({ value: b.id, label: b.name }))} />
        <Select label="Status" value={f.status} onChange={v => set({ status: v })} options={['Reserved', 'Sold']} />
        <Select label="Sort by" value={f.sort} onChange={v => set({ sort: v })} placeholder={null}
          options={[{ value: 'oldest', label: 'Longest allocated first' }, { value: 'newest', label: 'Newest first' }]} />
      </Filters>
      <div className="card">
        <h2>Allocated vehicles {data ? `(${data.total})` : ''}</h2>
        <State loading={c.loading} error={c.error} isEmpty={rows.length === 0} emptyText="No vehicles are allocated.">
          <table>
            <thead><tr><th>Vehicle</th><th>Branch</th><th>Status</th><th>Order</th><th>Customer</th><th>Consultant</th><th>Ordered</th><th>Days</th></tr></thead>
            <tbody>
              {rows.map(v => (
                <tr key={`${v.id}-${v.orderId}`}>
                  <td>{v.vehicle}<br /><span className="muted">{v.vin}</span></td><td>{v.branch}</td><td><Badge value={v.status} /></td>
                  <td>#{v.orderId} <Badge value={v.orderStatus} /></td><td>{v.customer}</td><td>{v.consultant ?? '—'}</td>
                  <td>{fmtDate(v.orderDate)}</td><td className={v.daysAllocated > 30 ? 'low' : ''}>{v.daysAllocated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>
      <Pagination page={c.page} total={data?.total} limit={c.limit} onChange={c.setPage} />
    </>
  )
}