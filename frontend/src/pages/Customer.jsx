// frontend/src/pages/Customer.jsx — customer area: dashboard + one page per feature
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './customer/Dashboard.jsx'
import Vehicles from './customer/Vehicles.jsx'
import SpareParts from './customer/SpareParts.jsx'
import Accessories from './customer/Accessories.jsx'
import Bookings from './customer/Bookings.jsx'
import Inquiries from './customer/Inquiries.jsx'
import Profile from './customer/Profile.jsx'

export default function Customer({ user, onUserUpdate }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/vehicles" element={<Vehicles />} />
      <Route path="/spare-parts" element={<SpareParts />} />
      <Route path="/accessories" element={<Accessories />} />
      <Route path="/bookings" element={<Bookings />} />
      <Route path="/inquiries" element={<Inquiries />} />
      <Route path="/profile" element={<Profile user={user} onUserUpdate={onUserUpdate} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}