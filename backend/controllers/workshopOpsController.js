// backend/controllers/workshopOpsController.js — paginated job board, vehicle search, branch load, escalation
import { poolPromise } from "./../db.js";
import { sql, runTx, sendError, AppError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";
import { findFreeBay, occupyBay } from "./workshopController.js";

// ?search=VIN/make/model &status= &type= &branchId= &overdue=Yes &notStatus=Done &notType=Normal
// &sort=newest|due|due_desc|escalation &page= &limit=        -> { rows, total, page, limit }
export const listJobs = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `j.JobID AS id, j.JobType AS type, j.JobStatus AS status, j.DateInitiated AS dateInitiated, j.DueDate AS dueDate,
               i.BranchID AS branchId, b.BranchName AS branch, j.BranchID AS bayBranchId, j.WorkshopNum AS workshop, j.BayNum AS bay,
               j.Overdue AS overdue, j.VehicleID AS vehicleId, v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle`,
      from: `WmJobsView j
             LEFT JOIN Vehicle v ON v.ItemID = j.VehicleID
             LEFT JOIN Inventory i ON i.ItemID = j.VehicleID
             LEFT JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        status: ["j.JobStatus", sql.VarChar(55)], type: ["j.JobType", sql.VarChar(55)],
        branchId: ["i.BranchID", sql.Int], overdue: ["j.Overdue", sql.VarChar(3)],
        notStatus: ["j.JobStatus", sql.VarChar(55), "<>"], notType: ["j.JobType", sql.VarChar(55), "<>"],
      },
      searchExpr: "CONCAT(v.VIN, ' ', v.Make, ' ', v.VModel, ' ', v.Variant)",
      sorts: {
        newest: "j.DateInitiated DESC, j.JobID", due: "j.DueDate, j.JobID", due_desc: "j.DueDate DESC, j.JobID",
        escalation: "CASE j.JobType WHEN 'Urgent' THEN 0 WHEN 'Warranty' THEN 1 ELSE 2 END, j.DueDate, j.JobID",
      },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Vehicles that can be booked into the workshop (any status, any branch). No prices or costs. ?search=&branchId=&status=
export const searchServiceVehicles = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `v.ItemID AS id, v.VIN AS vin, v.Make AS make, v.VModel AS model, v.Variant AS variant, v.LaunchYear AS launchYear,
               v.Color AS color, v.VehicleType AS vehicleType, v.VehicleStatus AS status, i.BranchID AS branchId, b.BranchName AS branch`,
      from: `Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: { branchId: ["i.BranchID", sql.Int], status: ["v.VehicleStatus", sql.VarChar(55)] },
      searchExpr: "CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant, ' ', v.Color, ' ', v.VIN)",
      sorts: { name: "v.Make, v.VModel, v.Variant, v.ItemID" },
      defaultSort: "name",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Workload balancing across branches: bay utilisation + queue per branch
export const getBranchLoad = async (req, res) => {
  try {
    const pool = await poolPromise;
    const [bays, jobs] = await Promise.all([
      pool.request().query(`
        SELECT b.BranchID AS branchId, b.BranchName AS branch, COUNT(*) AS totalBays,
               SUM(CASE WHEN ba.BayAvailability = 'Occupied' THEN 1 ELSE 0 END) AS occupied
        FROM Branch b JOIN Bay ba ON ba.BranchID = b.BranchID
        GROUP BY b.BranchID, b.BranchName`),
      pool.request().query(`
        SELECT i.BranchID AS branchId,
               SUM(CASE WHEN j.JobStatus = 'Ongoing' THEN 1 ELSE 0 END) AS ongoing,
               SUM(CASE WHEN j.JobStatus = 'Pending' THEN 1 ELSE 0 END) AS pending,
               SUM(CASE WHEN j.DueDate < GETDATE() THEN 1 ELSE 0 END) AS overdue,
               SUM(CASE WHEN j.JobType = 'Urgent' THEN 1 ELSE 0 END) AS urgent
        FROM Job j JOIN Inventory i ON i.ItemID = j.VehicleID
        WHERE j.JobStatus <> 'Done'
        GROUP BY i.BranchID`),
    ]);
    const byBranch = Object.fromEntries(jobs.recordset.map(r => [r.branchId, r]));
    const data = bays.recordset.map(b => {
      const j = byBranch[b.branchId] ?? {};
      return {
        ...b, ongoing: j.ongoing ?? 0, pending: j.pending ?? 0, overdue: j.overdue ?? 0, urgent: j.urgent ?? 0,
        utilization: Math.round((b.occupied / b.totalBays) * 100),
      };
    }).sort((a, b) => a.branchId - b.branchId);
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

/**
 * Escalate an unfinished job: due date pulled in to at most 24h, type becomes Urgent (Warranty jobs keep their type),
 * and a Pending job is started immediately if a bay is free at its branch.
 */
export const escalateJob = async (req, res) => {
  try {
    const data = await runTx(async ({ request }) => {
      const j = await request().input("id", sql.Int, req.params.id).query(`
        SELECT j.JobStatus, j.BayNum, i.BranchID AS VehicleBranch
        FROM Job j WITH (UPDLOCK, ROWLOCK)
        JOIN Inventory i ON i.ItemID = j.VehicleID
        WHERE j.JobID = @id`);
      if (!j.recordset.length) throw new AppError(404, "Job not found.");
      const job = j.recordset[0];
      if (job.JobStatus === "Done") throw new AppError(409, "A finished job cannot be escalated.");

      await request().input("id", sql.Int, req.params.id).query(`
        UPDATE Job
        SET JobType = CASE WHEN JobType = 'Warranty' THEN 'Warranty' ELSE 'Urgent' END,
            DueDate = CASE WHEN DueDate > DATEADD(HOUR, 24, GETDATE()) THEN DATEADD(HOUR, 24, GETDATE()) ELSE DueDate END
        WHERE JobID = @id`);

      let bay = null;
      if (job.JobStatus === "Pending" && !job.BayNum) {
        bay = (await findFreeBay(request, job.VehicleBranch)).recordset[0] ?? null;
        if (bay) {
          await request().input("id", sql.Int, req.params.id)
            .input("b", sql.Int, bay.BranchID).input("w", sql.Int, bay.WorkshopNum).input("n", sql.Int, bay.BayNum)
            .query(`UPDATE Job SET BranchID = @b, WorkshopNum = @w, BayNum = @n, JobStatus = 'Ongoing' WHERE JobID = @id`);
          await occupyBay(request, bay);
        }
      }
      await request().input("msg", sql.VarChar(100), `Job ${req.params.id} escalated by user ${req.user?.id ?? "?"}`)
        .query(`INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg)`);
      return { started: !!bay, bay: bay ? { workshop: bay.WorkshopNum, bay: bay.BayNum } : null };
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};