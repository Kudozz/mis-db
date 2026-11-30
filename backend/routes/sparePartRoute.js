// backend\routes\sparePartRoute.js
import express from "express";
import { getAllSpareParts } from "../controllers/sparePartController.js";

const router = express.Router();

// GET customer profile
router.get("/", getAllSpareParts);

export default router;