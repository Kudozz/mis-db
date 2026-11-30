// backend\routes\vehicle.route.js
import express from "express";
import { getAccessories } from "../controllers/accessoryController.js";

const router = express.Router();

router.get("/", getAccessories);

export default router;
