// backend/routes/catalog.route.js
import express from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  browseVehicles, vehicleFilters, browseSpareParts, sparePartFilters, browseAccessories, accessoryFilters,
} from "../controllers/catalogController.js";
const router = express.Router();
router.use(requireAuth);                                        // any logged-in user
router.get("/vehicles", browseVehicles);
router.get("/vehicles/filters", vehicleFilters);
router.get("/spare-parts", browseSpareParts);
router.get("/spare-parts/filters", sparePartFilters);
router.get("/accessories", browseAccessories);
router.get("/accessories/filters", accessoryFilters);
export default router;