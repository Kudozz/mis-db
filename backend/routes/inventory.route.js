// backend/routes/inventory.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import { getInventory } from "../controllers/inventoryController.js";
import {
  listVehicles, listParts, listAccessories, listAllocations, getSummary, getAlerts,
  addVehicle, addSparePart, addAccessory, restock,
} from "../controllers/inventoryOpsController.js";
const { ADMIN, INVENTORY } = ROLE;
const router = express.Router();
router.use(requireAuth, requireRole(INVENTORY, ADMIN));   // exposes purchase cost
router.get("/", getInventory);
router.get("/summary", getSummary);
router.get("/alerts", getAlerts);
router.get("/vehicles", listVehicles);
router.get("/parts", listParts);
router.get("/accessories", listAccessories);
router.get("/allocations", listAllocations);
router.post("/vehicles", addVehicle);
router.post("/parts", addSparePart);
router.post("/accessories", addAccessory);
router.post("/restock", restock);
export default router;