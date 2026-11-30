// frontend/src/pages/sales/Performance.jsx
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { Chart } from '../../components.jsx'
import { PageHeader, State } from '../../shared/ui.jsx'
import { pkr } from '../../format.js'

const Stat = ({ label, value }) => (
  <div className="card stat"><span className="muted">{label}</span><b>{value}</b></div>
)

export default function Performance() {
  const { data: p, loading, error } = useFetch(api.getSalesPerformance, [])
  return (
    <>
      <PageHeader title="My Performance" subtitle="Sales history and lead handling" />
      <State loading={loading} error={error} isEmpty={!p}>
        {p && (
          <>
            <div className="stats">
              <Stat label="Cars / items sold" value={p.sold} />
              <Stat label="Revenue" value={pkr(p.revenue)} />
              <Stat label="Orders placed" value={p.orders} />
              <Stat label="Cancelled" value={p.cancelled} />
              <Stat label="Leads handled" value={p.leads} />
              <Stat label="Open leads" value={p.openLeads} />
              <Stat label="Conversion" value={p.conversion === null ? '—' : `${p.conversion}%`} />
              <Stat label="Avg days to assign" value={p.avgDaysToAssign ?? '—'} />
            </div>
            <div className="card">
              <h2>Revenue by month (PKR millions, last 12 months)</h2>
              {p.months.length ? <Chart data={p.months.map(m => ({ name: m.month, value: +(m.revenue / 1e6).toFixed(1) }))} />
                : <p className="muted">No sales in the last 12 months.</p>}
            </div>
            <div className="card">
              <h2>Orders by month</h2>
              {p.months.length ? <Chart data={p.months.map(m => ({ name: m.month, value: m.orders }))} />
                : <p className="muted">No sales in the last 12 months.</p>}
            </div>
          </>
        )}
      </State>
    </>
  )
}