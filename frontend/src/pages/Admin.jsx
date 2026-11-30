// frontend/src/pages/Admin.jsx — Administrator area
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './admin/Dashboard.jsx'
import Approvals from './admin/Approvals.jsx'
import Users from './admin/Users.jsx'
import SalesReport from './admin/SalesReport.jsx'
import LeadsReport from './admin/LeadsReport.jsx'
import ApprovalAnalytics from './admin/ApprovalAnalytics.jsx'
import Audit from './admin/Audit.jsx'
import Allocation from './inventory/Allocation.jsx'      // inventory utilisation (reused)
import Ageing from './inventory/Ageing.jsx'              // stock ageing (reused)
import Summary from './finance/Summary.jsx'              // financial summaries (reused)

export default function Admin({ user }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/approvals" element={<Approvals />} />
      <Route path="/users" element={<Users user={user} />} />
      <Route path="/sales" element={<SalesReport />} />
      <Route path="/leads" element={<LeadsReport />} />
      <Route path="/utilisation" element={<Allocation />} />
      <Route path="/ageing" element={<Ageing />} />
      <Route path="/finance" element={<Summary />} />
      <Route path="/approval-analytics" element={<ApprovalAnalytics />} />
      <Route path="/audit" element={<Audit />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}