// frontend/src/pages/Workshop.jsx — Workshop Manager area
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './workshop/Dashboard.jsx'
import Bays from './workshop/Bays.jsx'
import Jobs from './workshop/Jobs.jsx'
import Escalations from './workshop/Escalations.jsx'
import Workload from './workshop/Workload.jsx'

export default function Workshop({ user }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/bays" element={<Bays />} />
      <Route path="/jobs" element={<Jobs />} />
      <Route path="/escalations" element={<Escalations />} />
      <Route path="/workload" element={<Workload />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}