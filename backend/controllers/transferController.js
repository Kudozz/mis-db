// backend/controllers/transferController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, currentUserId, sendError, AppError } from "../utils/dbHelpers.js";
import { insertApproval } from "../utils/approvals.js";

// ?status=Pending|Approved|Rejected&fromBranchId=1&toBranchId=2
export const getTransfers = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      status: ["ar.RStatus", sql.VarChar(55)],
      fromBranchId: ["vt.TransfersFrom", sql.Int],
      toBranchId: ["vt.TransfersTo", sql.Int],
    });
    const result = await request.query(`
      SELECT TOP (@limit) vt.TransferID AS id, v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle,
             bf.BranchName AS fromBranch, bt.BranchName AS toBranch, vt.TTime AS time,
             ar.RequestID AS approvalId, ar.RStatus AS status, ar.Amount AS fee
      FROM VehicleTransfer vt
      JOIN Vehicle v ON v.ItemID = vt.TransfersVehicle
      JOIN Branch bf ON bf.BranchID = vt.TransfersFrom
      JOIN Branch bt ON bt.BranchID = vt.TransfersTo
      LEFT JOIN ApprovalRequest ar ON ar.TransferID = vt.TransferID
      ${where}
      ORDER BY vt.TTime DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Inter-branch transfer REQUEST: stored Pending, nothing moves until an approver approves (see decideApproval).
// body: { vehicleId, toBranchId, fee?, userId }
export const requestTransfer = async (req, res) => {
  try {
    const { vehicleId, toBranchId } = req.body;
    const fee = req.body.fee ? Math.round(Number(req.body.fee)) : null;
    const userId = currentUserId(req);
    if (!vehicleId || !toBranchId || !userId) throw new AppError(400, "vehicleId, toBranchId and userId are required.");

    const data = await runTx(async ({ request }) => {
      const v = await request().input("v", sql.Int, vehicleId).query(`
        SELECT i.BranchID, vh.VIN
        FROM Inventory i WITH (UPDLOCK, ROWLOCK)
        JOIN Vehicle vh ON vh.ItemID = i.ItemID
        WHERE i.ItemID = @v AND vh.VehicleStatus = 'Available'`);
      if (!v.recordset.length) throw new AppError(409, "Vehicle not found or not Available.");
      const { BranchID: fromBranch, VIN } = v.recordset[0];
      if (fromBranch === Number(toBranchId)) throw new AppError(400, "The vehicle is already at that branch.");

      const pending = await request().input("v", sql.Int, vehicleId).query(`
        SELECT 1 FROM VehicleTransfer vt JOIN ApprovalRequest ar ON ar.TransferID = vt.TransferID
        WHERE vt.TransfersVehicle = @v AND ar.RStatus = 'Pending'`);
      if (pending.recordset.length) throw new AppError(409, "This vehicle already has a pending transfer.");

      const t = await request().input("v", sql.Int, vehicleId).input("f", sql.Int, fromBranch).input("t", sql.Int, toBranchId)
        .query(`INSERT INTO VehicleTransfer(TransfersVehicle, TransfersFrom, TransfersTo) VALUES(@v, @f, @t); SELECT SCOPE_IDENTITY() AS id;`);
      const transferId = t.recordset[0].id;

      const approvalId = await insertApproval(request, {
        action: "Inter-branch vehicle transfer", type: "Transfer", amount: fee, requestedBy: userId, transferId,
        details: `Transfer VIN ${VIN} from branch ${fromBranch} to branch ${toBranchId}`,
      });
      return { transferId, approvalId };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};