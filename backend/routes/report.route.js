// backend/routes/report.route.js  (matches the GRANTs in Views.sql)
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getSalesByBranchModel, getStockAgeing, getLeadResponse, getApprovalSummary,
  getBudgetVsSpent, getFinanceSummary, getInquiryFunnel,
} from "../controllers/reportController.js";
const { ADMIN, SALES, INVENTORY, FINANCE } = ROLE;
const router = express.Router();
router.use(requireAuth);
router.get("/sales-by-branch-model", requireRole(FINANCE, ADMIN), getSalesByBranchModel);
router.get("/stock-ageing", requireRole(INVENTORY, ADMIN), getStockAgeing);
router.get("/lead-response", requireRole(ADMIN), getLeadResponse);
router.get("/approval-summary", requireRole(ADMIN), getApprovalSummary);
router.get("/budget-vs-spent", requireRole(FINANCE, ADMIN), getBudgetVsSpent);
router.get("/finance-summary", requireRole(FINANCE, ADMIN), getFinanceSummary);
router.get("/inquiry-funnel", requireRole(SALES, ADMIN), getInquiryFunnel);
export default router;