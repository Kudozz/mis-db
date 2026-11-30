// backend/routes/transfer.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getTransfers, requestTransfer } from "../controllers/transferController.js";
const { ADMIN, INVENTORY } = ROLE;
const router = express.Router();
router.use(requireAuth, requireRole(INVENTORY, ADMIN));
router.get("/", getTransfers);
router.post("/", requestTransfer);
export default router;