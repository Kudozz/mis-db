// backend/routes/approval.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getApprovals, getPendingApprovals, getPendingDiscounts, requestRefund, decideApproval,
} from "../controllers/approvalController.js";
const { ADMIN, SALES, WORKSHOP, INVENTORY, FINANCE } = ROLE;
const router = express.Router();
router.use(requireAuth);
// any staff member can list approvals (non-admins only ever see their OWN requests, enforced in the controller)
router.get("/", requireRole(ADMIN, FINANCE, SALES, INVENTORY, WORKSHOP), getApprovals);
router.get("/pending", requireRole(ADMIN), getPendingApprovals);
router.get("/pending-discounts", requireRole(ADMIN), getPendingDiscounts);
router.post("/refund", requireRole(FINANCE, ADMIN), requestRefund);
router.patch("/:id/decision", requireRole(ADMIN), decideApproval);
export default router;