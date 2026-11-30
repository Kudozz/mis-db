// backend/routes/order.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getOrders, getCustomerBookings, createOrder, updateOrderStatus } from "../controllers/orderController.js";
const { ADMIN, SALES, FINANCE, CUSTOMER } = ROLE;
const router = express.Router();
router.use(requireAuth);
router.get("/", requireRole(SALES, FINANCE, ADMIN), getOrders);
router.get("/mine", requireRole(CUSTOMER), getCustomerBookings);
router.post("/", requireRole(CUSTOMER, SALES, ADMIN), createOrder);
router.patch("/:id/status", requireRole(SALES, ADMIN), updateOrderStatus);
export default router;