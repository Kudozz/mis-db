// backend/routes/admin.route.js — Administrator only
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getAdminOverview, listApprovals, listUsers, createUser, updateUser, updateConsultant, resetPassword,
  getSalesReport, listSalesOrders, getLeadReport, getDeliveryReport, getApprovalReport,
} from "../controllers/adminController.js";
const router = express.Router();
router.use(requireAuth, requireRole(ROLE.ADMIN));
router.get("/overview", getAdminOverview);
router.get("/approvals", listApprovals);
router.get("/users", listUsers);
router.post("/users", createUser);
router.patch("/users/:id", updateUser);
router.patch("/users/:id/consultant", updateConsultant);
router.post("/users/:id/reset-password", resetPassword);
router.get("/reports/sales", getSalesReport);
router.get("/reports/sales/orders", listSalesOrders);
router.get("/reports/leads", getLeadReport);
router.get("/reports/delivery", getDeliveryReport);
router.get("/reports/approvals", getApprovalReport);
export default router;