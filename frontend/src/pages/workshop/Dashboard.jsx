// frontend/src/pages/workshop/Dashboard.jsx
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'

const PREVIEW = 6
const POLL = { pollMs: 15000 }
const jobItem = (j, secondary) => ({ key: j.id, primary: j.vehicle?.trim() || `Job #${j.id}`, secondary })

export default function Dashboard({ user }) {
  const bays = useFetch(api.getWorkshopLoad, [], POLL)
  const ongoing = useFetch(() => api.listJobs({ status: 'Ongoing', sort: 'due', limit: PREVIEW }), [], POLL)
  const pending = useFetch(() => api.listJobs({ status: 'Pending', sort: 'escalation', limit: PREVIEW }), [], POLL)
  const late = useFetch(() => api.listJobs({ overdue: 'Yes', notStatus: 'Done', sort: 'escalation', limit: PREVIEW }), [], POLL)
  const special = useFetch(() => api.listJobs({ notStatus: 'Done', notType: 'Normal', sort: 'escalation', limit: PREVIEW }), [], POLL)
  const load = useFetch(api.getBranchLoad, [], POLL)

  const total = bays.data?.reduce((s, w) => s + w.totalBays, 0)
  const free = bays.data?.reduce((s, w) => s + w.available, 0)

  return (
    <>
      <h1 className="page-title">Welcome, {user.name}</h1>
      <div className="dash-grid">
        <DashboardCard to="/bays" title="Service Bays" subtitle={bays.data && `${free} of ${total} bays free`} error={bays.error}
          items={bays.data?.slice(0, PREVIEW).map(w => ({ key: `${w.branchId}-${w.workshop}`, primary: `${w.branch.replace('DriveLine ', '')} · W${w.workshop}`, secondary: `${w.available}/${w.totalBays} free` }))} />

        <DashboardCard to="/jobs?status=Ongoing" title="Vehicles In Service" subtitle={ongoing.data && `${ongoing.data.total} in workshops`} error={ongoing.error}
          emptyText="No vehicles in service" items={ongoing.data?.rows.map(j => jobItem(j, `W${j.workshop} · Bay ${j.bay}`))} />

        <DashboardCard to="/jobs?status=Pending" title="Pending Queue" subtitle={pending.data && `${pending.data.total} waiting for a bay`} error={pending.error}
          emptyText="Nothing waiting" items={pending.data?.rows.map(j => jobItem(j, j.type))} />

        <DashboardCard to="/escalations" title="Escalations" subtitle={late.data && `${late.data.total} overdue`} error={late.error}
          emptyText="No overdue jobs" items={late.data?.rows.map(j => jobItem(j, j.type))} />

        <DashboardCard to="/jobs?special=1" title="Urgent & Warranty" subtitle={special.data && `${special.data.total} unfinished`} error={special.error}
          emptyText="No urgent or warranty jobs" items={special.data?.rows.map(j => jobItem(j, `${j.type} · ${j.status}`))} />

        <DashboardCard to="/workload" title="Branch Workload" subtitle="Bay utilisation per branch" error={load.error}
          items={load.data?.slice(0, PREVIEW).map(b => ({ key: b.branchId, primary: b.branch.replace('DriveLine ', ''), secondary: `${b.utilization}% busy` }))} />
      </div>
    </>
  )
}