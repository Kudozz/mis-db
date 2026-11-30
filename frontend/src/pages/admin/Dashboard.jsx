// frontend/src/pages/admin/Dashboard.jsx
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'
import Stat from '../../shared/Stat.jsx'
import { pkr, fmtDateTime } from '../../format.js'

const PREVIEW = 6
const POLL = { pollMs: 30000 }
const short = s => (s ?? '').replace('DriveLine ', '')

export default function Dashboard({ user }) {
  const overview = useFetch(api.getAdminOverview, [], POLL)
  const approvals = useFetch(() => api.listAdminApprovals({ status: 'Pending', sort: 'oldest', limit: PREVIEW }), [], POLL)
  const users = useFetch(() => api.listAdminUsers({ sort: 'newest', limit: PREVIEW }), [], POLL)
  const sales = useFetch(() => api.getSalesReport({}), [], POLL)
  const leads = useFetch(() => api.getLeadReport({}), [], POLL)
  const inv = useFetch(api.getInventorySummary, [], POLL)
  const ageing = useFetch(api.getStockAgeing, [], POLL)
  const fin = useFetch(() => api.getMonthlySummary({ months: 6 }), [], POLL)
  const appr = useFetch(() => api.getApprovalReport({}), [], POLL)
  const audit = useFetch(() => api.listAuditLogs({ limit: PREVIEW }), [], POLL)
  const o = overview.data

  const util = {}
  inv.data?.statusByBranch.forEach(r => {
    const u = (util[r.branchId] ??= { branch: r.branch, total: 0, allocated: 0 })
    u.total += r.count
    if (r.status !== 'Available') u.allocated += r.count
  })
  const aged = ageing.data?.filter(r => r.itemType === 'Vehicle' && r.ageBucket === 'Over 180 days').sort((a, b) => b.items - a.items)
  const months = {}
  fin.data?.forEach(r => {
    const m = (months[`${r.year}-${String(r.month).padStart(2, '0')}`] ??= { in: 0, out: 0 })
    if (r.direction === 'Inbound') m.in += r.total; else m.out += r.total
  })

  return (
    <>
      <h1 className="page-title">Welcome, {user.name}</h1>
      {o && (
        <div className="stats">
          <Stat label="Pending approvals" value={o.pendingApprovals} hot={o.pendingApprovals > 0} />
          <Stat label="Oldest pending (hours)" value={o.oldestPendingHours} hot={o.oldestPendingHours > 48} />
          <Stat label="Sales this month" value={pkr(o.salesThisMonth)} />
          <Stat label="Orders this month" value={o.ordersThisMonth} />
          <Stat label="Open leads" value={o.openLeads} />
          <Stat label="Unassigned new leads" value={o.unassignedLeads} hot={o.unassignedLeads > 0} />
          <Stat label="Overdue jobs" value={o.overdueJobs} hot={o.overdueJobs > 0} />
          <Stat label="Low-stock lines" value={o.lowStockLines} hot={o.lowStockLines > 0} />
        </div>
      )}

      <div className="dash-grid">
        <DashboardCard to="/approvals" title="Approvals" subtitle={approvals.data && `${approvals.data.total} pending`} error={approvals.error}
          emptyText="Nothing is waiting" items={approvals.data?.rows.map(r => ({ key: r.id, primary: `${r.type} · ${r.requestedBy}`, secondary: pkr(r.amount) }))} />

        <DashboardCard to="/users" title="Users & Staff" subtitle={o && `${o.staff} staff · ${o.customers} customers`} error={users.error}
          items={users.data?.rows.map(u => ({ key: u.id, primary: u.name, secondary: u.role }))} />

        <DashboardCard to="/sales" title="Sales Analytics" subtitle={sales.data && `${pkr(sales.data.totals.revenue)} revenue`} error={sales.error}
          items={sales.data?.byModel.slice(0, PREVIEW).map(r => ({ key: `${r.branchId}${r.model}`, primary: `${r.make} ${r.model} · ${short(r.branch)}`, secondary: pkr(r.revenue) }))} />

        <DashboardCard to="/leads" title="Lead & Delivery Analytics" subtitle="Response time and conversion" error={leads.error}
          items={leads.data?.byBranch.slice(0, PREVIEW).map(b => ({ key: b.branchId, primary: short(b.branch), secondary: b.avgDaysToAssign === null ? '—' : `${b.avgDaysToAssign} d to assign` }))} />

        <DashboardCard to="/utilisation" title="Inventory Utilisation" subtitle="Share of vehicles reserved, sold or delivered" error={inv.error}
          items={inv.data && Object.entries(util).slice(0, PREVIEW).map(([id, u]) => ({ key: id, primary: short(u.branch), secondary: `${Math.round((u.allocated / u.total) * 100)}% allocated` }))} />

        <DashboardCard to="/ageing" title="Stock Ageing" subtitle="Vehicles held longer than 180 days" error={ageing.error} emptyText="No aged stock"
          items={aged?.slice(0, PREVIEW).map(r => ({ key: r.branch, primary: short(r.branch), secondary: `${r.items} vehicles` }))} />

        <DashboardCard to="/finance" title="Financial Summary" subtitle="Last 6 months" error={fin.error}
          items={fin.data && Object.entries(months).slice(-PREVIEW).map(([m, v]) => ({ key: m, primary: m, secondary: `net ${pkr(v.in - v.out)}` }))} />

        <DashboardCard to="/approval-analytics" title="Approval Analytics" subtitle="Volumes and decision times" error={appr.error}
          items={appr.data?.byType.map(t => ({ key: t.type, primary: t.type, secondary: `${t.pending} pending · ${t.avgMinutes === null ? '—' : `${Math.round(t.avgMinutes / 60)} h avg`}` }))} />

        <DashboardCard to="/audit" title="Audit Log" subtitle="All user actions and data changes" error={audit.error}
          items={audit.data?.rows.map(l => ({ key: l.id, primary: l.action, secondary: fmtDateTime(l.timestamp) }))} />
      </div>
    </>
  )
}