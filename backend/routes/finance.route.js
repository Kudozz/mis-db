// backend/routes/finance.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getTransactions, getSalePayments, getPartPurchases, getRefunds, getPaymentPlans, recordPayment, createExpense,
} from "../controllers/financeController.js";
import {
  getOverview, getMonthlySummary, listTransactions, listOrdersDue, listUnbilledJobs, settleJob,
  getPendingTradeIns, recordTradeInPayout, getBudgets, createBudget, updateBudget, listInvoices, getInvoice,
} from "../controllers/financeOpsController.js";
const { ADMIN, FINANCE } = ROLE;
const router = express.Router();
router.use(requireAuth, requireRole(FINANCE, ADMIN));
router.get("/overview", getOverview);
router.get("/summary", getMonthlySummary);
router.get("/ledger", listTransactions);
router.get("/transactions", getTransactions);
router.get("/sale-payments", getSalePayments);
router.get("/part-purchases", getPartPurchases);
router.get("/refunds", getRefunds);
router.get("/payment-plans", getPaymentPlans);
router.get("/orders-due", listOrdersDue);
router.get("/unbilled-jobs", listUnbilledJobs);
router.get("/trade-ins", getPendingTradeIns);
router.get("/budgets", getBudgets);
router.get("/invoices", listInvoices);
router.get("/invoices/:id", getInvoice);
router.post("/payments", recordPayment);
router.post("/expenses", createExpense);
router.post("/service-billing", settleJob);
router.post("/trade-in-payouts", recordTradeInPayout);
router.post("/budgets", createBudget);
router.patch("/budgets/:branchId/:budgetNum", updateBudget);
export default router;