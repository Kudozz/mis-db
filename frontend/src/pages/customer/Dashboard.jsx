// frontend/src/pages/customer/Dashboard.jsx
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import DashboardCard from '../../shared/DashboardCard.jsx'
import { pkr } from '../../format.js'

const PREVIEW = 6

export default function Dashboard({ user }) {
    const vehicles = useFetch(() => 
        api.browseVehicles({ 
            limit: PREVIEW 
        }), [], { pollMs: 30000 }
    )

    const parts = useFetch(() => 
        api.browseSpareParts({ 
            limit: PREVIEW, minStock: 1 
        }), [], { pollMs: 30000 })

    const accessories = useFetch(() => 
        api.browseAccessories({ 
            limit: PREVIEW, minStock: 1 
        }), [], { pollMs: 30000 })
        
    const orders = useFetch(api.getMyOrders, [], { pollMs: 30000 })
    const inquiries = useFetch(api.getMyInquiries, [], { pollMs: 30000 })
    const me = useFetch(api.getMe, [])

    const activeOrders = orders.data?.filter(o => ['Active', 'Delivery'].includes(o.status)).length
    const openInquiries = inquiries.data?.filter(i => !['Delivered', 'Lost'].includes(i.status)).length

  return (
    <>
      <h1 className="page-title">Welcome, {user.name}</h1>
      <div className="dash-grid">
        <DashboardCard to="/vehicles" title="Browse Vehicles"
          subtitle={vehicles.data && `${vehicles.data.total} available`} error={vehicles.error}
          items={vehicles.data?.rows.map(v => ({ key: v.id, primary: `${v.make} ${v.model} ${v.variant}`, secondary: pkr(v.basePrice) }))} />

        <DashboardCard to="/spare-parts" title="Browse Spare Parts"
          subtitle={parts.data && `${parts.data.total} in stock`} error={parts.error}
          items={parts.data?.rows.map(p => ({ key: p.id, primary: p.name, secondary: pkr(p.price) }))} />

        <DashboardCard to="/accessories" title="Browse Accessories"
          subtitle={accessories.data && `${accessories.data.total} in stock`} error={accessories.error}
          items={accessories.data?.rows.map(a => ({ key: a.id, primary: a.name, secondary: pkr(a.price) }))} />

        <DashboardCard to="/bookings" title="My Bookings"
          subtitle={orders.data && `${activeOrders} current`} error={orders.error} emptyText="No bookings yet"
          items={orders.data?.slice(0, PREVIEW).map(o => ({ key: o.id, primary: o.item, secondary: o.status }))} />

        <DashboardCard to="/inquiries" title="My Inquiries"
          subtitle={inquiries.data && `${openInquiries} open`} error={inquiries.error} emptyText="No inquiries yet"
          items={inquiries.data?.slice(0, PREVIEW).map(i => ({
            key: i.id, primary: i.make ? `${i.make} ${i.model}` : i.type, secondary: i.status }))} />

        <DashboardCard to="/profile" title="My Profile" subtitle="Your account details" error={me.error}
          items={me.data && [
            { key: 'n', primary: 'Name', secondary: me.data.name },
            { key: 'e', primary: 'Email', secondary: me.data.email },
            { key: 'p', primary: 'Phone', secondary: me.data.phone },
            { key: 'c', primary: 'CNIC', secondary: me.data.cnic },
          ]} />
      </div>
    </>
  )
}