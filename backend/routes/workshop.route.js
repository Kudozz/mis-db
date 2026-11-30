// backend/routes/workshop.route.js
import express from "express";
import { requireAuth, requireRole, ROLE } from "../middleware/auth.js";
import {
  getWorkshops, getWorkshopLoad, getJobParts, createJob, updateJobStatus, addJobPart,
} from "../controllers/workshopController.js";
import { listJobs, searchServiceVehicles, getBranchLoad, escalateJob } from "../controllers/workshopOpsController.js";
const { ADMIN, WORKSHOP } = ROLE;
const router = express.Router();
router.use(requireAuth, requireRole(WORKSHOP, ADMIN));
router.get("/", getWorkshops);
router.get("/load", getWorkshopLoad);
router.get("/branch-load", getBranchLoad);
router.get("/vehicles", searchServiceVehicles);
router.get("/jobs", listJobs);
router.get("/jobs/:id/parts", getJobParts);
router.post("/jobs", createJob);
router.patch("/jobs/:id/status", updateJobStatus);
router.post("/jobs/:id/escalate", escalateJob);
router.post("/jobs/:id/parts", addJobPart);
export default router;