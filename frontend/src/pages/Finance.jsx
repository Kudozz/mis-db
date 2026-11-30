// frontend/src/pages/Finance.jsx — Finance Officer area
import { Routes, Route, Navigate } from 'react-router-dom'
import '../customer.css'
import Dashboard from './finance/Dashboard.jsx'
import Transactions from './finance/Transactions.jsx'
import Payments from './finance/Payments.jsx'
import Expenses from './finance/Expenses.jsx'
import Billing from './finance/Billing.jsx'
import Refunds from './finance/Refunds.jsx'
import Invoices from './finance/Invoices.jsx'
import Budgets from './finance/Budgets.jsx'
import Summary from './finance/Summary.jsx'
import Audit from './finance/Audit.jsx'

export default function Finance({ user }) {
  return (
    <Routes>
      <Route path="/" element={<Dashboard user={user} />} />
      <Route path="/transactions" element={<Transactions />} />
      <Route path="/payments" element={<Payments />} />
      <Route path="/expenses" element={<Expenses />} />
      <Route path="/billing" element={<Billing />} />
      <Route path="/refunds" element={<Refunds />} />
      <Route path="/invoices" element={<Invoices />} />
      <Route path="/budgets" element={<Budgets />} />
      <Route path="/summary" element={<Summary />} />
      <Route path="/audit" element={<Audit />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}