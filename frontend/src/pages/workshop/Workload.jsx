// frontend/src/pages/workshop/Workload.jsx — load balancing across branches / workshops
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { Chart } from '../../components.jsx'
import { PageHeader, Badge, State } from '../../shared/ui.jsx'

const Meter = ({ pct }) => <div className={`meter ${pct >= 85 ? 'is-hot' : ''}`}><span style={{ width: `${pct}%` }} /></div>

export default function Workload() {
  const branches = useFetch(api.getBranchLoad, [], { pollMs: 15000 })
  const workshops = useFetch(api.getWorkshopLoad, [], { pollMs: 15000 })
  const rows = branches.data ?? []
  const least = rows.length ? rows.reduce((a, b) => (b.utilization < a.utilization ? b : a)) : null

  return (
    <>
      <PageHeader title="Branch Workload" subtitle="Compare bay utilisation and queues to balance work across branches" />

      <div className="card">
        <h2>Utilisation by branch (%)</h2>
        {rows.length ? <Chart data={rows.map(b => ({ name: b.branch.replace('DriveLine ', ''), value: b.utilization }))} /> : <p className="muted">Loading…</p>}
      </div>

      <div className="card">
        <h2>Branches</h2>
        <State loading={branches.loading} error={branches.error} isEmpty={!rows.length}>
          <table>
            <thead><tr><th>Branch</th><th>Bays</th><th>Busy</th><th>Utilisation</th><th>Ongoing</th><th>Pending</th><th>Overdue</th><th>Urgent</th><th /></tr></thead>
            <tbody>
              {rows.map(b => (
                <tr key={b.branchId}>
                  <td>{b.branch}</td><td>{b.totalBays}</td><td>{b.occupied}</td>
                  <td><Meter pct={b.utilization} /> <span className="muted">{b.utilization}%</span></td>
                  <td>{b.ongoing}</td><td>{b.pending}</td><td className={b.overdue ? 'low' : ''}>{b.overdue}</td><td>{b.urgent}</td>
                  <td>{least?.branchId === b.branchId && <Badge value="Least loaded" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </State>
      </div>

      <div className="card">
        <h2>Workshops</h2>
        <State loading={workshops.loading} error={workshops.error} isEmpty={!workshops.data?.length}>
          <table>
            <thead><tr><th>Branch</th><th>Workshop</th><th>Bays</th><th>Free</th><th>Utilisation</th></tr></thead>
            <tbody>
              {workshops.data?.map(w => {
                const pct = Math.round((w.occupied / w.totalBays) * 100)
                return (
                  <tr key={`${w.branchId}-${w.workshop}`}>
                    <td>{w.branch}</td><td>{w.workshop}</td><td>{w.totalBays}</td><td>{w.available}</td>
                    <td><Meter pct={pct} /> <span className="muted">{pct}%</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </State>
      </div>
    </>
  )
}