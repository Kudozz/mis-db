// frontend/src/pages/Sales.jsx — Sales Consultant area
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './sales/Dashboard.jsx'
import Leads from './sales/Leads.jsx'
import Stock from './sales/Stock.jsx'
import Bookings from './sales/Bookings.jsx'
import Approvals from './sales/Approvals.jsx'
import Performance from './sales/Performance.jsx'

export default function Sales({ user }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/leads" element={<Leads user={user} />} />
      <Route path="/stock" element={<Stock />} />
      <Route path="/bookings" element={<Bookings />} />
      <Route path="/approvals" element={<Approvals />} />
      <Route path="/performance" element={<Performance />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}