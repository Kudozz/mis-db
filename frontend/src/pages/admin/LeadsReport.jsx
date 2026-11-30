// frontend/src/pages/admin/LeadsReport.jsx — lead response time, conversion and delivery time
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useDebounced } from '../../hooks.js'
import { Chart } from '../../components.jsx'
import { PageHeader, TextField, Select, State } from '../../shared/ui.jsx'
import Stat from '../../shared/Stat.jsx'

const FLOW = ['New', 'Contacted', 'Test Drive', 'Negotiation', 'Booked', 'Delivered', 'Lost']
const short = s => (s ?? '').replace('DriveLine ', '')
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—')

export default function LeadsReport() {
  const [f, setF] = useState({ from: '', to: '', branchId: '', type: '' })
  const d = useDebounced(f, 300)
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const leads = useFetch(() => api.getLeadReport(d), [JSON.stringify(d)])
  const delivery = useFetch(() => api.getDeliveryReport({ from: d.from, to: d.to, branchId: d.branchId }), [JSON.stringify(d)])
  const set = patch => setF(s => ({ ...s, ...patch }))
  const l = leads.data, dv = delivery.data

  const total = l?.byBranch.reduce((n, b) => n + b.inquiries, 0) ?? 0
  const assigned = l?.byBranch.reduce((n, b) => n + b.assigned, 0) ?? 0
  const delivered = l?.byBranch.reduce((n, b) => n + b.delivered, 0) ?? 0
  const lost = l?.byBranch.reduce((n, b) => n + b.lost, 0) ?? 0
  const weighted = l?.byBranch.filter(b => b.avgDaysToAssign !== null && b.assigned)
  const avgAssign = weighted?.length ? (weighted.reduce((n, b) => n + b.avgDaysToAssign * b.assigned, 0) / weighted.reduce((n, b) => n + b.assigned, 0)).toFixed(1) : '—'
  const funnel = l ? FLOW.map(s => ({ name: s, value: l.funnel.find(x => x.status === s)?.count ?? 0 })) : []

  return (
    <>
      <PageHeader title="Lead & Delivery Analytics" subtitle="How quickly leads get a consultant, how many convert, and how long delivery takes" />
      <div className="card filters">
        <div className="filters__grid">
          <TextField label="Inquiries from" type="date" value={f.from} onChange={v => set({ from: v })} />
          <TextField label="Inquiries to" type="date" value={f.to.slice(0, 10)} onChange={v => set({ to: v ? `${v}T23:59:59` : '' })} />
          <Select label="Branch" value={f.branchId} onChange={v => set({ branchId: v })} options={branches.map(b => ({ value: b.id, label: b.name }))} />
          <Select label="Inquiry type" value={f.type} onChange={v => set({ type: v })} options={['Purchase', 'Test Drive', 'Trade-in', 'Service Appointment']} />
        </div>
      </div>

      <State loading={leads.loading} error={leads.error} isEmpty={!l}>
        {l && (
          <>
            <div className="stats">
              <Stat label="Inquiries" value={total} />
              <Stat label="Assigned to a consultant" value={pct(assigned, total)} />
              <Stat label="Avg days to assign" value={avgAssign} />
              <Stat label="Conversion (delivered of closed)" value={pct(delivered, delivered + lost)} />
              <Stat label="Lost" value={lost} />
            </div>
            <div className="card"><h2>Inquiry funnel</h2><Chart data={funnel} /></div>
            <div className="card">
              <h2>Response time by branch</h2>
              <table>
                <thead><tr><th>Branch</th><th>Inquiries</th><th>Assigned</th><th>Avg days to assign</th><th>Delivered</th><th>Lost</th><th>Conversion</th></tr></thead>
                <tbody>
                  {l.byBranch.map(b => (
                    <tr key={b.branchId}>
                      <td>{b.branch}</td><td>{b.inquiries}</td><td>{pct(b.assigned, b.inquiries)}</td><td>{b.avgDaysToAssign ?? '—'}</td>
                      <td>{b.delivered}</td><td>{b.lost}</td><td>{pct(b.delivered, b.delivered + b.lost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h2>Busiest consultants (top 30{f.branchId ? ', in this branch' : ''})</h2>
              <table>
                <thead><tr><th>Consultant</th><th>Branch</th><th>Leads</th><th>Avg days to assign</th><th>Delivered</th><th>Lost</th><th>Conversion</th></tr></thead>
                <tbody>
                  {l.byConsultant.filter(c => !f.branchId || c.branch === branches.find(b => String(b.id) === String(f.branchId))?.name).map(c => (
                    <tr key={c.id}>
                      <td>{c.consultant}</td><td>{short(c.branch)}</td><td>{c.assigned}</td><td>{c.avgDaysToAssign ?? '—'}</td>
                      <td>{c.delivered}</td><td>{c.lost}</td><td>{pct(c.delivered, c.delivered + c.lost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </State>

      <div className="card">
        <h2>Delivery time (order → delivered, in days)</h2>
        <State loading={delivery.loading} error={delivery.error} isEmpty={!dv || dv.byBranch.length === 0} emptyText="No delivered orders in this period.">
          {dv && (
            <>
              <Chart data={dv.byBranch.map(b => ({ name: short(b.branch), value: b.avgDays ?? 0 }))} />
              <table>
                <thead><tr><th>Branch</th><th>Delivered</th><th>Average days</th><th>Slowest (days)</th></tr></thead>
                <tbody>{dv.byBranch.map(b => <tr key={b.branchId}><td>{b.branch}</td><td>{b.delivered}</td><td>{b.avgDays}</td><td>{b.maxDays}</td></tr>)}</tbody>
              </table>
              {dv.slowestModels.length > 0 && (
                <>
                  <h2 style={{ marginTop: 'var(--pad)' }}>Slowest models to deliver</h2>
                  <table>
                    <thead><tr><th>Model</th><th>Delivered</th><th>Average days</th></tr></thead>
                    <tbody>{dv.slowestModels.map(m => <tr key={`${m.make}${m.model}`}><td>{m.make} {m.model}</td><td>{m.delivered}</td><td>{m.avgDays}</td></tr>)}</tbody>
                  </table>
                </>
              )}
            </>
          )}
        </State>
      </div>
    </>
  )
}