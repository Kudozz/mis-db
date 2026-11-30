// backend/routes/sales.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getSalesProfile, getBranchVehicles, getPerformance, setAvailability } from "../controllers/salesController.js";
const router = express.Router();
router.use(requireAuth, requireRole(ROLE.SALES));
router.get("/me", getSalesProfile);
router.get("/vehicles", getBranchVehicles);
router.get("/performance", getPerformance);
router.patch("/availability", setAvailability);
export default router;