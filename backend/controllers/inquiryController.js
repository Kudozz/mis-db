// backend/controllers/inquiryController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, currentUserId, queryAsUser, sendError, AppError } from "../utils/dbHelpers.js";
import { getConsultantBranch } from "../utils/dbHelpers.js";

const STATUSES = ["New", "Contacted", "Test Drive", "Negotiation", "Booked", "Delivered", "Lost"];
const TYPES = ["Test Drive", "Purchase", "Trade-in", "Service Appointment"];

// ?status=New&type=Purchase&hot=Hot&branchId=3&consultantId=7
export const getInquiries = async (req, res) => {
  try {
    const role = req.user?.role;
    const query = { ...req.query };
    if (role === "Sales Consultant")            // consultants only ever see their own branch
      query.branchId = String((await getConsultantBranch(req.user.id)) ?? 0);

    const pool = await poolPromise;
    const request = pool.request()
      .input("limit", sql.Int, parseLimit(req))
      .input("me", sql.Int, req.user?.id ?? null)
      .input("isAdmin", sql.Bit, role === "Administrator");
    let where = applyFilters(request, query, {
      status: ["q.InquiryStatus", sql.VarChar(55)],
      type: ["q.InquiryType", sql.VarChar(55)],
      hot: ["q.IsHot", sql.VarChar(10)],
      branchId: ["q.PreferredBranch", sql.Int],
      consultantId: ["q.AssignedConsultant", sql.Int],
    });
    if (query.unassigned === "true")
      where += `${where ? " AND" : "WHERE"} q.AssignedConsultant IS NULL`;
    const order = query.sort === "priority"
      ? "CASE WHEN q.IsHot = 'Hot' THEN 0 ELSE 1 END, q.TimeInquired"
      : "q.TimeInquired DESC";

    const result = await request.query(`
      SELECT TOP (@limit) q.InquiryNum AS id, q.InquiryType AS type, q.InquiryStatus AS status, q.IsHot AS hot,
             q.TimeInquired AS timeInquired, q.DateAssignedConsultant AS dateAssigned,
             q.InquiringCustomer AS customerId, q.RegardingVehicle AS vehicleId, q.PreferredBranch AS branchId,
             cu.UserName AS customer,
             CASE WHEN @isAdmin = 1 OR q.AssignedConsultant = @me THEN cu.Phone
                  ELSE CONCAT('*******', RIGHT(cu.Phone, 4)) END AS customerPhone,
             b.BranchName AS branch, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle, co.UserName AS consultant
      FROM Inquiry q
      JOIN AppUser cu ON cu.UserID = q.InquiringCustomer
      LEFT JOIN Branch b ON b.BranchID = q.PreferredBranch
      LEFT JOIN Vehicle v ON v.ItemID = q.RegardingVehicle
      LEFT JOIN AppUser co ON co.UserID = q.AssignedConsultant
      ${where}
      ORDER BY ${order}`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Consultant's own leads (ConsultantInquiriesView filters by SESSION_CONTEXT)
export const getConsultantInquiries = async (req, res) => {
  try {
    const userId = currentUserId(req);
    if (!userId) throw new AppError(401, "User not identified.");
    const result = await queryAsUser(userId, `
      SELECT TOP (100) InquiryNum AS id, InquiryType AS type, InquiryStatus AS status, IsHot AS hot,
             TimeInquired AS timeInquired, InquiringCustomer AS customerId, PreferredBranch AS branchId,
             RegardingVehicle AS vehicleId, DateAssignedConsultant AS dateAssigned
      FROM ConsultantInquiriesView ORDER BY TimeInquired DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Customer's own inquiries (CustomerInquiriesView)
export const getCustomerInquiries = async (req, res) => {
  try {
    const userId = currentUserId(req);
    if (!userId) throw new AppError(401, "User not identified.");
    const result = await queryAsUser(userId, `
      SELECT TOP (100) InquiryNum AS id, Make AS make, VModel AS model, Variant AS variant,
             InquiryType AS type, InquiryStatus AS status, TimeInquired AS timeInquired, PreferredBranch AS branchId
      FROM CustomerInquiriesView ORDER BY TimeInquired DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Customer inquiry / test-drive / trade-in / service form
export const createInquiry = async (req, res) => {
  try {
   const { branchId, type, vehicleId = null, isHot = false } = req.body;
  const customerId = req.user?.role === "Customer" ? req.user.id : req.body.customerId;
  
    if (!customerId || !branchId || !TYPES.includes(type))
      throw new AppError(400, "customerId, branchId and a valid type are required.");

    const pool = await poolPromise;
    // DateAssignedConsultant is set to NULL explicitly: the DDL default (GETDATE()) would make
    // a brand-new, unassigned inquiry look assigned and skew the lead-response report.
    const result = await pool.request()
      .input("type", sql.VarChar(55), type)
      .input("hot", sql.VarChar(10), isHot ? "Hot" : "Not Hot")
      .input("customerId", sql.Int, customerId)
      .input("branchId", sql.Int, branchId)
      .input("vehicleId", sql.Int, vehicleId)
      .query(`
        INSERT INTO Inquiry(InquiryType, InquiryStatus, IsHot, InquiringCustomer, PreferredBranch, RegardingVehicle, DateAssignedConsultant)
        VALUES(@type, 'New', @hot, @customerId, @branchId, @vehicleId, NULL);
        SELECT SCOPE_IDENTITY() AS id;`);
    res.status(201).json({ success: true, data: { id: result.recordset[0].id } });
  } catch (error) { sendError(res, error); }
};

// New -> Contacted -> Test Drive -> Negotiation -> Booked -> Delivered / Lost
// (trg_update_consultant_status_on_inquiry frees the consultant on Delivered/Lost)
export const updateInquiryStatus = async (req, res) => {
  try {
    const { status, isHot } = req.body;
    if (status !== undefined && !STATUSES.includes(status)) throw new AppError(400, "Invalid status.");
    if (status === undefined && isHot === undefined) throw new AppError(400, "Nothing to update.");

    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, req.params.id)
      .input("status", sql.VarChar(55), status ?? null)
      .input("hot", sql.VarChar(10), isHot === undefined ? null : isHot ? "Hot" : "Not Hot")
      .input("me", sql.Int, req.user?.id ?? null).input("isAdmin", sql.Bit, req.user?.role === "Administrator")
      .query(`UPDATE Inquiry
              SET InquiryStatus = COALESCE(@status, InquiryStatus), IsHot = COALESCE(@hot, IsHot)
              WHERE InquiryNum = @id AND (@isAdmin = 1 OR AssignedConsultant = @me)`);
    if (result.rowsAffected[0] === 0) throw new AppError(404, "Inquiry not found or not assigned to you.");
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

/**
 * Assign a consultant.
 *   POST /api/inquiries/:id/assign       -> that inquiry (optional body.consultantId, else auto-pick)
 *   POST /api/inquiries/assign-next      -> highest-priority unassigned inquiry (Hot first, then oldest),
 *                                           optionally limited to body.branchId
 * The consultant's Available -> Unavailable flip is done by the trigger, not here.
 */
export const assignInquiry = async (req, res) => {
  try {
    const isSales = req.user?.role === "Sales Consultant";
    const myBranch = isSales ? await getConsultantBranch(req.user.id) : null;
    const inquiryId = req.params.id ? parseInt(req.params.id, 10) : null;
    const data = await runTx(async ({ request }) => {
      const inq = await request()
        .input("id", sql.Int, inquiryId)
        .input("branchId", sql.Int, myBranch ?? req.body.branchId ?? null)
        .query(`
          SELECT TOP (1) InquiryNum, PreferredBranch
          FROM Inquiry WITH (UPDLOCK, ROWLOCK, READPAST)
          WHERE InquiryStatus = 'New' AND AssignedConsultant IS NULL
            AND (@id IS NULL OR InquiryNum = @id)
            AND (@branchId IS NULL OR PreferredBranch = @branchId)
          ORDER BY CASE WHEN IsHot = 'Hot' THEN 0 ELSE 1 END, TimeInquired`);
      if (!inq.recordset.length) throw new AppError(404, "No unassigned inquiry found (already assigned or locked).");
      const { InquiryNum, PreferredBranch } = inq.recordset[0];

      let consultantId = (isSales ? req.user.id : req.body.consultantId) ?? null
      if (!consultantId) {
        const c = await request()
          .input("branch", sql.Int, PreferredBranch)
          .query(`SELECT TOP (1) ConsID
                  FROM SaleConsultant WITH (UPDLOCK, ROWLOCK, READPAST)
                  WHERE Available = 'Available' AND AssignedBranch = @branch
                  ORDER BY ConsID`);
        if (!c.recordset.length) throw new AppError(409, "No consultant available at this branch.");
        consultantId = c.recordset[0].ConsID;
      }

      await request()
        .input("inq", sql.Int, InquiryNum)
        .input("cons", sql.Int, consultantId)
        .query(`UPDATE Inquiry SET AssignedConsultant = @cons, DateAssignedConsultant = GETDATE() WHERE InquiryNum = @inq`);
      // trigger throws 50006 (-> 409) if the consultant is not Available, rolling everything back

      await request()
        .input("msg", sql.VarChar(100), `Assigned consultant ${consultantId} to inquiry ${InquiryNum}`)
        .query(`INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg)`);
      return { inquiryId: InquiryNum, consultantId };
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};