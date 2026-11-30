// backend\routes\vehicle.route.js
import express from "express";
import {
  getAllBranches,
  // getVehicleById,
  // createVehicle,
  // updateVehicle,
  // deleteVehicle,
  // setStatusByVin,
} from "../controllers/branchController.js";

const router = express.Router();

router.get("/", getAllBranches);

export default router;
