// backend/controllers/workshopController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, sendError, AppError } from "../utils/dbHelpers.js";

const JOB_TYPES = ["Normal", "Urgent", "Warranty"];
const RANK = { Pending: 0, Ongoing: 1, Done: 2 };

// Workshop + bay availability. ?branchId=3
export const getWorkshops = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req, 500));
    const where = applyFilters(request, req.query, { branchId: ["BranchID", sql.Int] });
    const result = await request.query(`
      SELECT TOP (@limit) BranchID AS branchId, WorkshopNum AS workshop, TotalBays AS totalBays, TotalCapacity AS totalCapacity,
             BayNum AS bay, BayAvailability AS availability
      FROM WmWorkshopsView ${where} ORDER BY BranchID, WorkshopNum, BayNum`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Load balancing: occupied vs available bays per workshop
export const getWorkshopLoad = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT w.BranchID AS branchId, b.BranchName AS branch, w.WorkshopNum AS workshop, w.TotalBays AS totalBays,
             SUM(CASE WHEN ba.BayAvailability = 'Occupied' THEN 1 ELSE 0 END) AS occupied,
             SUM(CASE WHEN ba.BayAvailability = 'Available' THEN 1 ELSE 0 END) AS available
      FROM ServiceWorkshop w
      JOIN Branch b ON b.BranchID = w.BranchID
      JOIN Bay ba ON ba.BranchID = w.BranchID AND ba.WorkshopNum = w.WorkshopNum
      GROUP BY w.BranchID, b.BranchName, w.WorkshopNum, w.TotalBays
      ORDER BY w.BranchID, w.WorkshopNum`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

const JOB_SELECT = `
  SELECT TOP (@limit) j.JobID AS id, j.JobType AS type, j.JobStatus AS status, j.DateInitiated AS dateInitiated, j.DueDate AS dueDate,
         j.BranchID AS branchId, j.WorkshopNum AS workshop, j.BayNum AS bay, j.Overdue AS overdue,
         v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel) AS vehicle
  FROM WmJobsView j
  LEFT JOIN Vehicle v ON v.ItemID = j.VehicleID`;

// ?status=Ongoing&type=Urgent&branchId=3&overdue=Yes
export const getJobs = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      status: ["j.JobStatus", sql.VarChar(55)],
      type: ["j.JobType", sql.VarChar(55)],
      branchId: ["j.BranchID", sql.Int],
      overdue: ["j.Overdue", sql.VarChar(3)],
    });
    const result = await request.query(`${JOB_SELECT} ${where} ORDER BY j.DueDate DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Escalation queue: overdue, unfinished jobs; Urgent first, then Warranty, then oldest due date
export const getEscalations = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("limit", sql.Int, parseLimit(req)).query(`
      ${JOB_SELECT}
      WHERE j.Overdue = 'Yes'
      ORDER BY CASE j.JobType WHEN 'Urgent' THEN 0 WHEN 'Warranty' THEN 1 ELSE 2 END, j.DueDate`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getJobParts = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("id", sql.Int, req.params.id).query(`
      SELECT u.SparePartID AS partId, sp.SparePartName AS part, u.Qty AS qty, sp.Price AS unitPrice, u.Qty * sp.Price AS lineTotal
      FROM JobUsesPart u JOIN SparePart sp ON sp.ItemID = u.SparePartID
      WHERE u.JobID = @id ORDER BY sp.SparePartName`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Picks a free bay in the workshop (at the branch) that currently has the MOST free bays -> load balancing.
// READPAST skips bays another request is already claiming.
export const findFreeBay = (request, branchId) =>
  request().input("branch", sql.Int, branchId).query(`
    SELECT TOP (1) ba.BranchID, ba.WorkshopNum, ba.BayNum
    FROM Bay ba WITH (UPDLOCK, ROWLOCK, READPAST)
    WHERE ba.BranchID = @branch AND ba.BayAvailability = 'Available'
    ORDER BY (SELECT COUNT(*) FROM Bay x WITH (NOLOCK)
              WHERE x.BranchID = ba.BranchID AND x.WorkshopNum = ba.WorkshopNum AND x.BayAvailability = 'Available') DESC,
             ba.WorkshopNum, ba.BayNum`);

export const occupyBay = (request, bay) =>
  request().input("b", sql.Int, bay.BranchID).input("w", sql.Int, bay.WorkshopNum).input("n", sql.Int, bay.BayNum)
    .query(`UPDATE Bay SET BayAvailability = 'Occupied' WHERE BranchID = @b AND WorkshopNum = @w AND BayNum = @n`);

// Automated job assignment: free bay -> Ongoing + bay Occupied; no free bay -> Pending queue.
// body: { vehicleId, jobType?, dueDate? }
export const createJob = async (req, res) => {
  try {
    const { vehicleId, jobType = "Normal", dueDate = null } = req.body;
    if (!vehicleId) throw new AppError(400, "vehicleId is required.");
    if (!JOB_TYPES.includes(jobType)) throw new AppError(400, "Invalid job type.");

    const data = await runTx(async ({ request }) => {
      const v = await request().input("v", sql.Int, vehicleId)
        .query(`SELECT BranchID FROM Inventory WHERE ItemID = @v AND ItemType = 'Vehicle'`);
      if (!v.recordset.length) throw new AppError(404, "Vehicle not found.");
            const open = await request().input("v", sql.Int, vehicleId)
        .query(`SELECT 1 FROM Job WHERE VehicleID = @v AND JobStatus <> 'Done'`);
      if (open.recordset.length) throw new AppError(409, "This vehicle already has an open job.");

      const bay = (await findFreeBay(request, v.recordset[0].BranchID)).recordset[0] ?? null;
      const status = bay ? "Ongoing" : "Pending";

      const ins = await request()
        .input("bay", sql.Int, bay?.BayNum ?? null).input("branch", sql.Int, bay?.BranchID ?? null).input("ws", sql.Int, bay?.WorkshopNum ?? null)
        .input("type", sql.VarChar(55), jobType).input("due", sql.DateTime, dueDate).input("status", sql.VarChar(55), status)
        .input("v", sql.Int, vehicleId)
        .query(`
          INSERT INTO Job(BayNum, BranchID, WorkshopNum, JobType, DateInitiated, DueDate, JobStatus, VehicleID)
          VALUES(@bay, @branch, @ws, @type, GETDATE(),
                 COALESCE(@due, DATEADD(DAY, CASE WHEN @type = 'Urgent' THEN 1 ELSE 3 END, GETDATE())), @status, @v);
          SELECT SCOPE_IDENTITY() AS id;`);
      if (bay) await occupyBay(request, bay);
      return { jobId: ins.recordset[0].id, status, bay };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Pending -> Ongoing (needs a free bay) -> Done (frees the bay). body: { status }
export const updateJobStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!(status in RANK)) throw new AppError(400, "Invalid status.");

    await runTx(async ({ request }) => {
      const j = await request().input("id", sql.Int, req.params.id).query(`
        SELECT j.JobStatus, j.BranchID, j.WorkshopNum, j.BayNum, i.BranchID AS VehicleBranch
        FROM Job j WITH (UPDLOCK, ROWLOCK)
        JOIN Inventory i ON i.ItemID = j.VehicleID
        WHERE j.JobID = @id`);
      if (!j.recordset.length) throw new AppError(404, "Job not found.");
      const job = j.recordset[0];
      if (RANK[status] <= RANK[job.JobStatus]) throw new AppError(409, `Job is already ${job.JobStatus}.`);

      let bay = job.BayNum ? { BranchID: job.BranchID, WorkshopNum: job.WorkshopNum, BayNum: job.BayNum } : null;

      if (status === "Ongoing" && !bay) {
        bay = (await findFreeBay(request, job.VehicleBranch)).recordset[0] ?? null;
        if (!bay) throw new AppError(409, "No free bay available at this branch.");
        await request().input("id", sql.Int, req.params.id)
          .input("b", sql.Int, bay.BranchID).input("w", sql.Int, bay.WorkshopNum).input("n", sql.Int, bay.BayNum)
          .query(`UPDATE Job SET BranchID = @b, WorkshopNum = @w, BayNum = @n WHERE JobID = @id`);
      }
      await request().input("id", sql.Int, req.params.id).input("s", sql.VarChar(55), status)
        .query(`UPDATE Job SET JobStatus = @s WHERE JobID = @id`);

      if (status === "Ongoing" && bay) await occupyBay(request, bay);
      if (status === "Done" && bay)
        await request().input("id", sql.Int, req.params.id)
          .input("b", sql.Int, bay.BranchID).input("w", sql.Int, bay.WorkshopNum).input("n", sql.Int, bay.BayNum)
          .query(`UPDATE Bay SET BayAvailability = 'Available'
                  WHERE BranchID = @b AND WorkshopNum = @w AND BayNum = @n
                    AND NOT EXISTS (SELECT 1 FROM Job WHERE BranchID = @b AND WorkshopNum = @w AND BayNum = @n
                                    AND JobStatus = 'Ongoing' AND JobID <> @id)`);
    });
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

// Issue a spare part to a job (deducts stock; refuses to go negative). body: { partId, qty }
export const addJobPart = async (req, res) => {
  try {
    const { partId } = req.body;
    const qty = parseInt(req.body.qty, 10);
    if (!partId || !(qty > 0)) throw new AppError(400, "partId and a positive qty are required.");

    await runTx(async ({ request }) => {
      const dec = await request().input("p", sql.Int, partId).input("q", sql.Int, qty)
        .query(`UPDATE SparePart SET Stock = Stock - @q WHERE ItemID = @p AND Stock >= @q`);
      if (dec.rowsAffected[0] === 0) throw new AppError(409, "Not enough spare-part stock.");
      await request().input("j", sql.Int, req.params.id).input("p", sql.Int, partId).input("q", sql.Int, qty).query(`
        IF EXISTS (SELECT 1 FROM JobUsesPart WITH (UPDLOCK) WHERE JobID = @j AND SparePartID = @p)
          UPDATE JobUsesPart SET Qty = Qty + @q WHERE JobID = @j AND SparePartID = @p
        ELSE
          INSERT INTO JobUsesPart(JobID, SparePartID, Qty) VALUES(@j, @p, @q)`);
    });
    res.status(201).json({ success: true });
  } catch (error) { sendError(res, error); }
};