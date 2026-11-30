// frontend/src/pages/Inventory.jsx — Inventory Manager area
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './inventory/Dashboard.jsx'
import Stock from './inventory/Stock.jsx'
import Add from './inventory/Add.jsx'
import Alerts from './inventory/Alerts.jsx'
import Transfers from './inventory/Transfers.jsx'
import Allocation from './inventory/Allocation.jsx'
import Ageing from './inventory/Ageing.jsx'
import Requests from './inventory/Requests.jsx'

export default function Inventory({ user }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/stock" element={<Stock />} />
      <Route path="/add" element={<Add />} />
      <Route path="/alerts" element={<Alerts />} />
      <Route path="/transfers" element={<Transfers />} />
      <Route path="/allocation" element={<Allocation />} />
      <Route path="/ageing" element={<Ageing />} />
      <Route path="/requests" element={<Requests />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}