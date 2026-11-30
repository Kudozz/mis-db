// frontend/src/pages/finance/Dashboard.jsx
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'
import Stat from '../../shared/Stat.jsx'
import { pkr, fmtDate, fmtDateTime } from '../../format.js'

const PREVIEW = 6
const POLL = { pollMs: 30000 }
const short = s => (s ?? '').replace('DriveLine ', '')

export default function Dashboard({ user }) {
  const overview = useFetch(api.getFinanceOverview, [], POLL)
  const ledger = useFetch(() => api.listTransactions({ limit: PREVIEW }), [], POLL)
  const payments = useFetch(() => api.getSalePayments({ limit: PREVIEW }), [], POLL)
  const outflow = useFetch(() => api.listTransactions({ direction: 'Outbound', limit: PREVIEW }), [], POLL)
  const unbilled = useFetch(() => api.listUnbilledJobs({ limit: PREVIEW }), [], POLL)
  const refunds = useFetch(() => api.getRefunds({ limit: PREVIEW }), [], POLL)
  const invoices = useFetch(() => api.getInvoices({ limit: PREVIEW }), [], POLL)
  const budgets = useFetch(() => api.getBudgets({ current: 'true' }), [], POLL)
  const summary = useFetch(() => api.getMonthlySummary({ months: 6 }), [], POLL)
  const audit = useFetch(() => api.listAuditLogs({ limit: PREVIEW }), [], POLL)
  const o = overview.data

  const atRisk = budgets.data?.map(b => ({ ...b, pct: Math.round((b.spent / b.budget) * 100) })).sort((x, y) => y.pct - x.pct)
  const months = {}
  summary.data?.forEach(r => {
    const m = (months[`${r.year}-${String(r.month).padStart(2, '0')}`] ??= { in: 0, out: 0 })
    if (r.direction === 'Inbound') m.in += r.total; else m.out += r.total
  })

  return (
    <>
      <h1 className="page-title">Welcome, {user.name}</h1>
      {o && (
        <div className="stats">
          <Stat label="Inflow this month" value={pkr(o.inbound)} />
          <Stat label="Outflow this month" value={pkr(o.outbound)} />
          <Stat label="Net this month" value={pkr(o.inbound - o.outbound)} hot={o.inbound < o.outbound} />
          <Stat label="Procurement awaiting approval" value={o.pendingProcurement} hot={o.pendingProcurement > 0} />
          <Stat label="Jobs awaiting billing" value={o.unbilledJobs} hot={o.unbilledJobs > 0} />
          <Stat label="Trade-ins awaiting payout" value={o.pendingTradeIns} hot={o.pendingTradeIns > 0} />
          <Stat label="Budgets at 90%+" value={o.budgetsAtRisk} hot={o.budgetsAtRisk > 0} />
        </div>
      )}

      <div className="dash-grid">
        <DashboardCard to="/transactions" title="Transactions" subtitle={ledger.data && `${ledger.data.total} records`} error={ledger.error}
          items={ledger.data?.rows.map(t => ({ key: t.id, primary: `${t.category} · ${t.counterparty}`, secondary: `${t.direction === 'Outbound' ? '−' : '+'}${pkr(t.amount)}` }))} />

        <DashboardCard to="/payments" title="Record Payment" subtitle="Sale payments and booking balances" error={payments.error}
          emptyText="No payments yet" items={payments.data?.map(p => ({ key: p.id, primary: `${p.customer} · order #${p.orderId}`, secondary: pkr(p.amount) }))} />

        <DashboardCard to="/expenses" title="Expenses & Procurement" subtitle="Money going out" error={outflow.error}
          items={outflow.data?.rows.map(t => ({ key: t.id, primary: `${t.type} · ${short(t.branch)}`, secondary: pkr(t.amount) }))} />

        <DashboardCard to="/billing" title="Service & Trade-ins" subtitle={unbilled.data && `${unbilled.data.total} jobs to settle`} error={unbilled.error}
          emptyText="All jobs are settled" items={unbilled.data?.rows.map(j => ({ key: j.id, primary: `Job #${j.id} · ${j.vehicle}`, secondary: j.type }))} />

        <DashboardCard to="/refunds" title="Refunds" subtitle="Request and track refunds" error={refunds.error}
          emptyText="No refunds yet" items={refunds.data?.map(r => ({ key: r.id, primary: `${r.customer} · order #${r.orderId}`, secondary: pkr(r.amount) }))} />

        <DashboardCard to="/invoices" title="Invoices" subtitle={invoices.data && `${invoices.data.total} issued`} error={invoices.error}
          items={invoices.data?.rows.map(i => ({ key: i.id, primary: `#${i.id} · ${i.customer ?? '—'}`, secondary: pkr(i.amount) }))} />

        <DashboardCard to="/budgets" title="Branch Budgets" subtitle="Current period, highest usage first" error={budgets.error}
          items={atRisk?.slice(0, PREVIEW).map(b => ({ key: b.branchId, primary: short(b.branch), secondary: `${b.pct}% used` }))} />

        <DashboardCard to="/summary" title="Financial Summary" subtitle="Last 6 months, completed transactions" error={summary.error}
          items={summary.data && Object.entries(months).slice(-PREVIEW).map(([m, v]) => ({ key: m, primary: m, secondary: `net ${pkr(v.in - v.out)}` }))} />

        <DashboardCard to="/audit" title="Audit Trail" subtitle="Financial activity log" error={audit.error}
          items={audit.data?.rows.map(l => ({ key: l.id, primary: l.action, secondary: fmtDateTime(l.timestamp) }))} />
      </div>
    </>
  )
}