// frontend/src/pages/sales/Dashboard.jsx
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'
import { Notice } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const PREVIEW = 6

export default function Dashboard({ user }) {
  const me = useFetch(api.getSalesProfile, [])
  const myLeads = useFetch(() => api.getInquiries({ consultantId: user.id, limit: 100 }), [], { pollMs: 20000 })
  const pool = useFetch(() => api.getInquiries({ unassigned: 'true', status: 'New', sort: 'priority', limit: PREVIEW }), [], { pollMs: 20000 })
  const stock = useFetch(() => api.getBranchVehicles({ limit: PREVIEW }), [], { pollMs: 30000 })
  const orders = useFetch(() => api.getOrders({ limit: 100 }), [], { pollMs: 30000 })
  const discounts = useFetch(() => api.getApprovals({ type: 'Discount', limit: 100 }), [], { pollMs: 30000 })
  const perf = useFetch(api.getSalesPerformance, [])
  const [err, setErr] = useState('')

  const open = myLeads.data?.filter(i => !['Delivered', 'Lost'].includes(i.status)) ?? []
  const activeOrders = orders.data?.filter(o => ['Active', 'Delivery'].includes(o.status)).length
  const pending = discounts.data?.filter(d => d.status === 'Pending').length

  const toggle = async () => {
    setErr('')
    try {
      await api.setAvailability(me.data.available === 'Available' ? 'Unavailable' : 'Available')
      me.reload()
    } catch (e) { setErr(api.errMsg(e)) }
  }

  return (
    <>
      <h1 className="page-title">Welcome, {user.name}</h1>

      {me.data && (
        <div className="card statusbar">
          <span><b>{me.data.branch}</b> · {me.data.specialisation}</span>
          <span>Discount limit: <b>{pkr(me.data.discountLimit)}</b></span>
          <span>Status: <b className={me.data.available === 'Available' ? '' : 'low'}>{me.data.available}</b></span>
          <button type="button" className="btn-sm btn-ghost" onClick={toggle}>
            Mark {me.data.available === 'Available' ? 'unavailable' : 'available'}
          </button>
        </div>
      )}
      <Notice type="err">{err}</Notice>

      <div className="dash-grid">
        <DashboardCard to="/leads" title="My Leads" subtitle={myLeads.data && `${open.length} open`} error={myLeads.error}
          emptyText="No leads assigned to you"
          items={myLeads.data && open.slice(0, PREVIEW).map(i => ({ key: i.id, primary: i.customer, secondary: i.status }))} />

        <DashboardCard to="/leads?tab=pool" title="Lead Pool" subtitle="Unassigned in your branch, hot first" error={pool.error}
          emptyText="No new leads right now"
          items={pool.data?.map(i => ({ key: i.id, primary: `${i.hot === 'Hot' ? 'HOT · ' : ''}${i.customer}`, secondary: i.type }))} />

        <DashboardCard to="/stock" title="Branch Stock" subtitle={stock.data && `${stock.data.total} vehicles`} error={stock.error}
          items={stock.data?.rows.map(v => ({ key: v.id, primary: `${v.make} ${v.model} ${v.variant}`, secondary: v.status }))} />

        <DashboardCard to="/bookings" title="Sales & Bookings" subtitle={orders.data && `${activeOrders} current`} error={orders.error}
          emptyText="No bookings yet"
          items={orders.data?.slice(0, PREVIEW).map(o => ({ key: o.id, primary: `${o.customer} · ${o.item}`, secondary: o.status }))} />

        <DashboardCard to="/approvals" title="Discount Requests" subtitle={discounts.data && `${pending} pending`} error={discounts.error}
          emptyText="No discount requests"
          items={discounts.data?.slice(0, PREVIEW).map(d => ({ key: d.id, primary: `Order #${d.orderId}`, secondary: `${d.status} · ${pkr(d.amount)}` }))} />

        <DashboardCard to="/performance" title="My Performance" subtitle="Your sales history" error={perf.error}
          items={perf.data && [
            { key: 's', primary: 'Cars sold', secondary: perf.data.sold },
            { key: 'r', primary: 'Revenue', secondary: pkr(perf.data.revenue) },
            { key: 'c', primary: 'Conversion', secondary: perf.data.conversion === null ? '—' : `${perf.data.conversion}%` },
            { key: 'a', primary: 'Avg days to assign', secondary: perf.data.avgDaysToAssign ?? '—' },
          ]} />
      </div>
    </>
  )
}