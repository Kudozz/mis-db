// frontend/src/pages/inventory/Dashboard.jsx
import { useNavigate } from 'react-router-dom'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'
import { pkr } from '../../format.js'

const PREVIEW = 6
const POLL = { pollMs: 20000 }

export default function Dashboard({ user }) {
  const nav = useNavigate()
  const summary = useFetch(api.getInventorySummary, [], POLL)
  const alerts = useFetch(() => api.getInventoryAlerts(), [], POLL)
  const transfers = useFetch(() => api.getTransfers({ limit: PREVIEW }), [], POLL)
  const pendingTransfers = useFetch(() => api.getTransfers({ status: 'Pending', limit: 100 }), [], POLL)
  const ageing = useFetch(api.getStockAgeing, [], POLL)
  const requests = useFetch(() => api.getApprovals({ limit: 100 }), [], POLL)

  const s = summary.data
  // vehicles per branch: share that is no longer Available
  const util = {}
  s?.statusByBranch.forEach(r => {
    const u = (util[r.branchId] ??= { branch: r.branch, total: 0, allocated: 0 })
    u.total += r.count
    if (r.status !== 'Available') u.allocated += r.count
  })
  const a = alerts.data
  const alertItems = a && [
    ...a.parts.map(p => ({ key: `p${p.id}`, primary: p.name, secondary: `${p.stock} left · ${p.branch.replace('DriveLine ', '')}` })),
    ...a.accessories.map(x => ({ key: `a${x.id}`, primary: x.name, secondary: `${x.stock} left · ${x.branch.replace('DriveLine ', '')}` })),
    ...a.models.map(m => ({ key: `m${m.branchId}${m.model}`, primary: `${m.make} ${m.model}`, secondary: `${m.available} available · ${m.branch.replace('DriveLine ', '')}` })),
  ]
  const aged = ageing.data?.filter(r => r.itemType === 'Vehicle' && r.ageBucket === 'Over 180 days').sort((x, y) => y.items - x.items)
  const pendingRequests = requests.data?.filter(r => r.status === 'Pending').length

  return (
    <>
      <div className="page-head__row">
        <h1 className="page-title">Welcome, {user.name}</h1>
        <button type="button" className="btn-sm btn-addstock" onClick={() => nav('/add')}>Add stock</button>
      </div>
      <div className="dash-grid">
        <DashboardCard to="/stock" title="Stock" subtitle={s && `Stock value at cost: ${pkr(s.stockValue)}`} error={summary.error}
          items={s && [
            { key: 'v', primary: 'Vehicles', secondary: `${s.vehicles} · ${s.available} available` },
            { key: 'p', primary: 'Spare part lines', secondary: `${s.spareLines} · ${s.spareUnits} units` },
            { key: 'a', primary: 'Accessory lines', secondary: `${s.accessoryLines} · ${s.accessoryUnits} units` },
            { key: 'pi', primary: 'Parts issued to jobs', secondary: s.partsIssued },
            { key: 'pc', primary: 'Parts consumed', secondary: s.partsConsumed },
          ]} />

        <DashboardCard to="/alerts" title="Stock Alerts" subtitle={alertItems && `${alertItems.length} items need attention`} error={alerts.error}
          emptyText="Stock levels are healthy" items={alertItems?.slice(0, PREVIEW)} />

        <DashboardCard to="/transfers" title="Transfers" subtitle={pendingTransfers.data && `${pendingTransfers.data.length} pending approval`} error={transfers.error}
          emptyText="No transfers yet"
          items={transfers.data?.map(t => ({ key: t.id, primary: `${t.vehicle}`, secondary: t.status ?? '—' }))} />

        <DashboardCard to="/allocation" title="Allocation & Utilisation" subtitle="Share of vehicles reserved, sold or delivered" error={summary.error}
          items={s && Object.entries(util).slice(0, PREVIEW).map(([id, u]) => ({
            key: id, primary: u.branch.replace('DriveLine ', ''), secondary: `${Math.round((u.allocated / u.total) * 100)}% allocated` }))} />

        <DashboardCard to="/ageing" title="Stock Ageing" subtitle="Vehicles held longer than 180 days" error={ageing.error}
          emptyText="No aged stock"
          items={aged?.slice(0, PREVIEW).map(r => ({ key: r.branch, primary: r.branch.replace('DriveLine ', ''), secondary: `${r.items} vehicles` }))} />

        <DashboardCard to="/requests" title="My Requests" subtitle={requests.data && `${pendingRequests} pending`} error={requests.error}
          emptyText="No requests yet"
          items={requests.data?.slice(0, PREVIEW).map(r => ({ key: r.id, primary: `${r.type} #${r.id}`, secondary: r.status }))} />
      </div>
    </>
  )
}