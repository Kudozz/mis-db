// frontend/src/api.js
// One function per backend route. Every function resolves to `json.data` and rejects with an Error.
// Dev proxy: in vite.config.js map '/api' -> your backend (e.g. http://localhost:5000).

const BASE = '/api'
const USER_KEY = 'user'
const TOKEN_KEY = 'token'

// ---------------------------------------------------------------- session

export const getSession = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null }
}
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const logout = () => {
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

/** Readable message from anything that was thrown. */
export const errMsg = e => e?.message ?? String(e)

// ---------------------------------------------------------------- core helpers

/** { a: 1, b: '', c: undefined, d: 'x y' } -> '?a=1&d=x%20y'  (empty values are skipped) */
const qs = params => {
  const p = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.append(k, v)
  })
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function call(path, { method = 'GET', params, body } = {}) {
  const token = getToken()
  let res
  try {
    res = await fetch(BASE + path + qs(params), {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot reach the server')
  }
  let json
  try { json = await res.json() } catch { throw new Error(`Server error (${res.status})`) }
  if (res.status === 401 && path !== '/auth/login') {
      logout()
      window.location.reload()
    }
  if (!json.success) throw new Error(json.message || 'Request failed')
  return json.data
}

// Until requireAuth is applied on the backend, it reads the acting user from `userId`.
// These attach the logged-in user's id automatically (the server prefers the token once it is wired).
const withUser = (body = {}) => ({ userId: getSession()?.id, ...body })
const mine = (params = {}) => ({ userId: getSession()?.id, ...params })

// ---------------------------------------------------------------- auth
// Resolves to the user ({ id, name, role }) and stores the session + token.
export const login = async (email, password) => {
  const { user, token } = await call('/auth/login', { method: 'POST', body: { email, password } })
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  localStorage.setItem(TOKEN_KEY, token)
  return user
}

// Creates a Customer account, then logs in. Resolves to the user ({ id, name, role }).
export const signup = async (name, email, password, cnic, phone) => {
  const { user, token } = await call('/auth/register', { method: 'POST', body: { name, email, password, cnic, phone } })
  localStorage.setItem(USER_KEY, JSON.stringify(user))
  localStorage.setItem(TOKEN_KEY, token)
  return user
}

// ---------------------------------------------------------------- reference data
export const getBranches = () => call('/branches')

// ---------------------------------------------------------------- catalogue (params: search, branchId, make, ... page, limit)
export const getVehicles = params => call('/vehicles', { params })
export const getSpareParts = params => call('/spareParts', { params })
export const getAccessories = params => call('/accessories', { params })

// paginated browse pages -> { rows, total, page, limit }. params: search, branchId, sort, minPrice, maxPrice, page, limit, ...
export const browseVehicles = params => call('/catalog/vehicles', { params })          // make, model, variant, color, vehicleType
export const browseSpareParts = params => call('/catalog/spare-parts', { params })     // type, model, minStock
export const browseAccessories = params => call('/catalog/accessories', { params })    // type, color, minStock
// dropdown options for the filters
export const getVehicleFilters = () => call('/catalog/vehicles/filters')               // { branches, combos, colors, types, price }
export const getSparePartFilters = () => call('/catalog/spare-parts/filters')          // { branches, types, models, price }
export const getAccessoryFilters = () => call('/catalog/accessories/filters')          // { branches, types, colors, price }

// ---------------------------------------------------------------- users
export const getUsers = params => call('/users', { params })                 // admin
export const getConsultants = params => call('/users/consultants', { params })
export const getCustomers = params => call('/users/customers', { params })   // ?q=name
export const getMe = () => call('/users/me', { params: mine() })             // own profile, CNIC masked
export const updateMe = ({ name, phone, email }) =>
  call('/users/me', { method: 'PATCH', body: withUser({ name, phone, email }) })

// ---------------------------------------------------------------- inquiries
export const getInquiries = params => call('/inquiries', { params })         // status, type, hot, branchId, consultantId
export const getMyInquiries = () => call('/inquiries/mine/customer', { params: mine() })
export const getMyConsultantInquiries = () => call('/inquiries/mine/consultant', { params: mine() })
export const createInquiry = ({ branchId, type, vehicleId, isHot, customerId }) =>
  call('/inquiries', {
    method: 'POST',
    body: { customerId: customerId ?? getSession()?.id, branchId, type, vehicleId, isHot },
  })
export const setInquiryStatus = (id, status) =>
  call(`/inquiries/${id}/status`, { method: 'PATCH', body: { status } })
export const setInquiryHot = (id, isHot) =>
  call(`/inquiries/${id}/status`, { method: 'PATCH', body: { isHot } })
export const assignInquiry = (id, consultantId) =>          // consultantId optional: auto-picks one at the branch
  call(`/inquiries/${id}/assign`, { method: 'POST', body: { consultantId } })
export const assignNextInquiry = branchId =>                // highest-priority unassigned inquiry (Hot first)
  call('/inquiries/assign-next', { method: 'POST', body: { branchId } })

// ---------------------------------------------------------------- orders / bookings
export const getOrders = params => call('/orders', { params })               // status, customerId, consultantId, branchId
export const getMyOrders = () => call('/orders/mine', { params: mine() })
// vehicle, accessory or spare part: { itemId, quantity?, consultantId?, discount?, advancePayment?, inquiryId?, customerId? }
export const createOrder = ({ customerId, ...rest }) =>
  call('/orders', { method: 'POST', body: { customerId: customerId ?? getSession()?.id, ...rest } })
export const setOrderStatus = (id, status) =>
  call(`/orders/${id}/status`, { method: 'PATCH', body: { status } })       // Delivery | Delivered | Cancelled

// ---------------------------------------------------------------- finance
export const getTransactions = params => call('/finance/transactions', { params })
export const getSalePayments = params => call('/finance/sale-payments', { params })
export const getPartPurchases = params => call('/finance/part-purchases', { params })
export const getRefunds = params => call('/finance/refunds', { params })
export const getPaymentPlans = params => call('/finance/payment-plans', { params })
export const recordPayment = body => call('/finance/payments', { method: 'POST', body: withUser(body) })
export const createExpense = body => call('/finance/expenses', { method: 'POST', body: withUser(body) })

// ------------------------------------------------------------ invoice 
export const getInvoices = params => call('/finance/invoices', { params })          // { rows, total }
export const getInvoice = id => call(`/finance/invoices/${id}`)
export const listTransactions = params => call('/finance/ledger', { params })       // { rows, total, inbound, outbound }
export const getFinanceOverview = () => call('/finance/overview')
export const getMonthlySummary = params => call('/finance/summary', { params })
export const listOrdersDue = params => call('/finance/orders-due', { params })       // { rows, total }
export const listUnbilledJobs = params => call('/finance/unbilled-jobs', { params }) // { rows, total }
export const settleJob = ({ jobId, labour }) => call('/finance/service-billing', { method: 'POST', body: { jobId, labour } })
export const getPendingTradeIns = () => call('/finance/trade-ins')
export const recordTradeInPayout = ({ vehicleId, amount }) => call('/finance/trade-in-payouts', { method: 'POST', body: { vehicleId, amount } })
export const getBudgets = params => call('/finance/budgets', { params })
export const createBudget = body => call('/finance/budgets', { method: 'POST', body })
export const updateBudget = (branchId, budgetNum, amount) =>
  call(`/finance/budgets/${branchId}/${budgetNum}`, { method: 'PATCH', body: { amount } })

// ---------------------------------------------------------------- approvals
export const getApprovals = params => call('/approvals', { params })         // status, type
export const getPendingApprovals = () => call('/approvals/pending')
export const getPendingDiscounts = () => call('/approvals/pending-discounts')
export const requestRefund = transactionId =>
  call('/approvals/refund', { method: 'POST', body: withUser({ transactionId }) })
export const decideApproval = (id, decision) =>                              // 'Approved' | 'Rejected'
  call(`/approvals/${id}/decision`, { method: 'PATCH', body: withUser({ decision }) })

// ---------------------------------------------------------------- vehicle transfers
export const getTransfers = params => call('/transfers', { params })
export const requestTransfer = ({ vehicleId, toBranchId, fee }) =>
  call('/transfers', { method: 'POST', body: withUser({ vehicleId, toBranchId, fee }) })

// ---------------------------------------------------------------- workshops & jobs
export const getWorkshops = params => call('/workshops', { params })
export const getWorkshopLoad = () => call('/workshops/load')
export const listJobs = params => call('/workshops/jobs', { params })   // { rows, total }
export const getBranchLoad = () => call('/workshops/branch-load')
export const searchWorkshopVehicles = params => call('/workshops/vehicles', { params })   // { rows, total }
export const escalateJob = id => call(`/workshops/jobs/${id}/escalate`, { method: 'POST' })
export const getJobParts = id => call(`/workshops/jobs/${id}/parts`)
export const createJob = ({ vehicleId, jobType, dueDate }) =>
  call('/workshops/jobs', { method: 'POST', body: { vehicleId, jobType, dueDate } })
export const setJobStatus = (id, status) =>                                  // Ongoing | Done
  call(`/workshops/jobs/${id}/status`, { method: 'PATCH', body: { status } })
export const addJobPart = (id, partId, qty) =>
  call(`/workshops/jobs/${id}/parts`, { method: 'POST', body: { partId, qty } })

// ---------------------------------------------------------------- inventory, audit, reports
export const getInventory = params => call('/inventory', { params })         // branchId, itemType, stock='Low Stock'
export const getAudit = params => call('/audit', { params })                 // actionType, transactionId, requestId, from, to
export const listAuditLogs = params => call('/audit/logs', { params })               // { rows, total }

export const getSalesByBranchModel = () => call('/reports/sales-by-branch-model')
export const getStockAgeing = () => call('/reports/stock-ageing')
export const getLeadResponse = () => call('/reports/lead-response')
export const getApprovalSummary = () => call('/reports/approval-summary')
export const getBudgetVsSpent = () => call('/reports/budget-vs-spent')
export const getFinanceSummary = () => call('/reports/finance-summary')
export const getInquiryFunnel = () => call('/reports/inquiry-funnel')

// ---------------------------------------------------------------- sales consultant
export const getSalesProfile = () => call('/sales/me')
export const getBranchVehicles = params => call('/sales/vehicles', { params })
export const getSalesPerformance = () => call('/sales/performance')
export const setAvailability = available => call('/sales/availability', { method: 'PATCH', body: { available } })

// --------------------------------------------------------------- inventory manager
export const getInventorySummary = () => call('/inventory/summary')
export const getInventoryAlerts = params => call('/inventory/alerts', { params })
export const listInventoryVehicles = params => call('/inventory/vehicles', { params })      // { rows, total }
export const listInventoryParts = params => call('/inventory/parts', { params })            // { rows, total }
export const listInventoryAccessories = params => call('/inventory/accessories', { params })// { rows, total }
export const listAllocations = params => call('/inventory/allocations', { params })         // { rows, total }
export const addVehicle = body => call('/inventory/vehicles', { method: 'POST', body })
export const addSparePart = body => call('/inventory/parts', { method: 'POST', body })
export const addAccessory = body => call('/inventory/accessories', { method: 'POST', body })
export const restockItem = ({ itemId, quantity, unitCost }) =>
  call('/inventory/restock', { method: 'POST', body: { itemId, quantity, unitCost } })

// ---------------------------------------------------------------- administrator
export const getAdminOverview = () => call('/admin/overview')
export const listAdminApprovals = params => call('/admin/approvals', { params })   // { rows, total }
export const listAdminUsers = params => call('/admin/users', { params })           // { rows, total }
export const createUser = body => call('/admin/users', { method: 'POST', body })
export const updateUser = (id, body) => call(`/admin/users/${id}`, { method: 'PATCH', body })
export const updateConsultant = (id, body) => call(`/admin/users/${id}/consultant`, { method: 'PATCH', body })
export const resetPassword = (id, password) => call(`/admin/users/${id}/reset-password`, { method: 'POST', body: { password } })
export const getSalesReport = params => call('/admin/reports/sales', { params })            // { byModel, monthly, totals }
export const listSalesOrders = params => call('/admin/reports/sales/orders', { params })    // { rows, total }
export const getLeadReport = params => call('/admin/reports/leads', { params })             // { byBranch, byConsultant, funnel }
export const getDeliveryReport = params => call('/admin/reports/delivery', { params })      // { byBranch, monthly, slowestModels }
export const getApprovalReport = params => call('/admin/reports/approvals', { params })     // { byType, byApprover, monthly }