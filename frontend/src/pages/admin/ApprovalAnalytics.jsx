// frontend/src/pages/admin/ApprovalAnalytics.jsx — approval workflow report
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch, useDebounced } from '../../hooks.js'
import { PageHeader, TextField, State } from '../../shared/ui.jsx'
import StackedBars from '../../shared/StackedBars.jsx'
import Stat from '../../shared/Stat.jsx'
import { pkr } from '../../format.js'

const dur = m => (m === null ? '—' : m < 90 ? `${m} min` : m < 2880 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} d`)

export default function ApprovalAnalytics() {
  const [f, setF] = useState({ from: '', to: '' })
  const d = useDebounced(f, 300)
  const { data, loading, error } = useFetch(() => api.getApprovalReport(d), [JSON.stringify(d)])

  const sum = k => data?.byType.reduce((n, t) => n + t[k], 0) ?? 0
  const decided = sum('approved') + sum('rejected')

  return (
    <>
      <PageHeader title="Approval Analytics" subtitle="Volume, outcomes and decision times of the approval workflow" />
      <div className="card filters">
        <div className="filters__grid">
          <TextField label="Requested from" type="date" value={f.from} onChange={v => setF(s => ({ ...s, from: v }))} />
          <TextField label="Requested to" type="date" value={f.to.slice(0, 10)} onChange={v => setF(s => ({ ...s, to: v ? `${v}T23:59:59` : '' }))} />
        </div>
      </div>
      <State loading={loading} error={error} isEmpty={!data || data.byType.length === 0} emptyText="No requests in this period.">
        {data && (
          <>
            <div className="stats">
              <Stat label="Requests" value={sum('total')} />
              <Stat label="Pending" value={sum('pending')} hot={sum('pending') > 0} />
              <Stat label="Approval rate" value={decided ? `${Math.round((sum('approved') / decided) * 100)}%` : '—'} />
            </div>
            <div className="card"><h2>Requests per month</h2>
              <StackedBars data={data.monthly.map(m => ({ name: m.month, Approved: m.approved, Rejected: m.rejected, Pending: m.requests - m.approved - m.rejected }))}
                keys={['Approved', 'Rejected', 'Pending']} colors={['#14b8a6', '#f87171', '#8aa4c8']} /></div>
            <div className="card">
              <h2>By request type</h2>
              <table>
                <thead><tr><th>Type</th><th>Total</th><th>Pending</th><th>Approved</th><th>Rejected</th><th>Avg decision time</th><th>Oldest pending</th><th>Amount</th></tr></thead>
                <tbody>
                  {data.byType.map(t => (
                    <tr key={t.type}>
                      <td>{t.type}</td><td>{t.total}</td><td>{t.pending}</td><td>{t.approved}</td><td>{t.rejected}</td>
                      <td>{dur(t.avgMinutes)}</td><td className={t.oldestPendingHours > 48 ? 'low' : ''}>{t.oldestPendingHours === null ? '—' : `${t.oldestPendingHours} h`}</td><td>{pkr(t.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h2>By approver</h2>
              <table>
                <thead><tr><th>Approver</th><th>Decided</th><th>Approved</th><th>Rejected</th><th>Avg decision time</th></tr></thead>
                <tbody>{data.byApprover.map(a => <tr key={a.approver}><td>{a.approver}</td><td>{a.decided}</td><td>{a.approved}</td><td>{a.rejected}</td><td>{dur(a.avgMinutes)}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </State>
    </>
  )
}