// backend/routes/audit.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getAuditLogs } from "../controllers/auditController.js";
import { listAuditLogs } from "../controllers/auditOpsController.js";
const { ADMIN, FINANCE } = ROLE;
const router = express.Router();
router.use(requireAuth, requireRole(ADMIN, FINANCE));     // finance only sees transaction entries (controller)
router.get("/", getAuditLogs);
router.get("/logs", listAuditLogs);
export default router;