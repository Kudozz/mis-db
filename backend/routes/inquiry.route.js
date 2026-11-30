// backend/routes/inquiry.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getInquiries, getConsultantInquiries, getCustomerInquiries,
  createInquiry, updateInquiryStatus, assignInquiry,
} from "../controllers/inquiryController.js";
const { ADMIN, SALES, CUSTOMER } = ROLE;
const router = express.Router();
router.use(requireAuth);
router.get("/", requireRole(SALES, ADMIN), getInquiries);
router.get("/mine/consultant", requireRole(SALES), getConsultantInquiries);
router.get("/mine/customer", requireRole(CUSTOMER), getCustomerInquiries);
router.post("/", requireRole(CUSTOMER, SALES, ADMIN), createInquiry);
router.post("/assign-next", requireRole(SALES, ADMIN), assignInquiry);
router.post("/:id/assign", requireRole(SALES, ADMIN), assignInquiry);
router.patch("/:id/status", requireRole(SALES, ADMIN), updateInquiryStatus);
export default router;