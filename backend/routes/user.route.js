// backend/routes/user.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getUsers, getConsultants, getCustomers, getMe, updateMe } from "../controllers/userController.js";
const { ADMIN, SALES } = ROLE;
const router = express.Router();
router.use(requireAuth);
router.get("/me", getMe);                                       // any logged-in user
router.patch("/me", updateMe);
router.get("/consultants", requireRole(ADMIN, SALES), getConsultants);
router.get("/customers", requireRole(SALES, ADMIN), getCustomers);
router.get("/", requireRole(ADMIN), getUsers);
export default router;