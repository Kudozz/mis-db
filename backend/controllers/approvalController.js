// backend/controllers/approvalController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, currentUserId, sendError, AppError } from "../utils/dbHelpers.js";
import { insertApproval } from "../utils/approvals.js";

// Full history. ?status=Pending|Approved|Rejected&type=Discount|Transfer|Refund|Procurement
export const getApprovals = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
      const where = applyFilters(request,
      req.user?.role === "Administrator" ? req.query : { ...req.query, requestedBy: String(req.user.id) }, {
      status: ["r.RStatus", sql.VarChar(55)],
      type: ["r.RequestType", sql.VarChar(55)],
      requestedBy: ["r.RequestedBy", sql.Int],
    });

    const result = await request.query(`
      SELECT TOP (@limit) r.RequestID AS id, r.RequestType AS type, r.RStatus AS status, r.RequestedAction AS action,
             r.Amount AS amount, r.Details AS details, r.OrderID AS orderId, r.TransferID AS transferId, r.TransactionID AS transactionId,
             ru.UserName AS requestedBy, r.RequestedAt AS requestedAt, au.UserName AS decidedBy, r.ApprovedAt AS decidedAt
      FROM ApprovalRequest r
      JOIN AppUser ru ON ru.UserID = r.RequestedBy
      LEFT JOIN AppUser au ON au.UserID = r.ApprovedBy
      ${where}
      ORDER BY r.RequestedAt DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getPendingApprovals = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("limit", sql.Int, parseLimit(req)).query(`
      SELECT TOP (@limit) RequestID AS id, RequestType AS type, RequestedAction AS action, Amount AS amount, Details AS details,
             RequestedBy AS requestedBy, RequesterRole AS requesterRole, RequestedAt AS requestedAt, HoursWaiting AS hoursWaiting
      FROM AdminPendingApprovalsView ORDER BY RequestedAt`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getPendingDiscounts = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("limit", sql.Int, parseLimit(req)).query(`
      SELECT TOP (@limit) RequestID AS id, OrderID AS orderId, CustomerName AS customer, TotalAmount AS totalAmount,
             RequestedDiscount AS requestedDiscount, ConsultantLimit AS consultantLimit, ExceedsLimitBy AS exceedsLimitBy,
             Consultant AS consultant, RequestedAt AS requestedAt
      FROM AdminPendingDiscountsView ORDER BY RequestedAt`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Booking refund request (discount / transfer / procurement requests are created by their own workflows)
// body: { transactionId (the original advance/payment), userId }
export const requestRefund = async (req, res) => {
  try {
    const { transactionId } = req.body;
    const userId = currentUserId(req);
    if (!transactionId || !userId) throw new AppError(400, "transactionId and userId are required.");

    const data = await runTx(async ({ request }) => {
      const t = await request().input("t", sql.Int, transactionId).query(`
        SELECT TransactionID, Amount, ForOrder FROM TransactionRec WITH (UPDLOCK, ROWLOCK)
        WHERE TransactionID = @t AND Category = 'Sale' AND Direction = 'Inbound' AND ForOrder IS NOT NULL`);
      if (!t.recordset.length) throw new AppError(404, "No refundable payment found with that id.");

      const dup = await request().input("t", sql.Int, transactionId).query(`
        SELECT 1 FROM TransactionRec WHERE Refund_Of = @t
        UNION ALL SELECT 1 FROM ApprovalRequest WHERE TransactionID = @t AND RequestType = 'Refund' AND RStatus IN ('Pending', 'Approved')`);
      if (dup.recordset.length) throw new AppError(409, "This payment already has a refund (or a pending refund request).");

      const { Amount, ForOrder } = t.recordset[0];
      const approvalId = await insertApproval(request, {
        action: "Refund booking advance", type: "Refund", amount: Amount, requestedBy: userId,
        transactionId, orderId: ForOrder, details: `Refund of PKR ${Amount} on order #${ForOrder}`,
      });
      return { approvalId };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

/**
 * Approve / reject. Execution happens ONLY on approval, in the same transaction as the decision:
 *  Discount    -> apply the full requested discount to the order
 *  Transfer    -> move the vehicle's inventory to the destination branch (+ transport expense if a fee was given)
 *  Refund      -> insert the outbound Refund transaction (Refund_Of = original payment)
 *  Procurement -> mark the transaction Completed (+ add stock for part purchases); rejected -> 'Rejected'
 * body: { decision: 'Approved'|'Rejected', userId }
 */
export const decideApproval = async (req, res) => {
  try {
    const { decision } = req.body;
    const userId = currentUserId(req);
    if (!["Approved", "Rejected"].includes(decision) || !userId) throw new AppError(400, "decision and userId are required.");

    await runTx(async ({ request }) => {
      const u = await request().input("u", sql.Int, userId).query(`SELECT UserRole FROM AppUser WHERE UserID = @u`);
      const role = u.recordset[0]?.UserRole;

      const r = await request().input("id", sql.Int, req.params.id).query(`
        SELECT RequestID, RequestType, RStatus, Amount, TransferID, TransactionID, OrderID, RequestedBy
        FROM ApprovalRequest WITH (UPDLOCK, ROWLOCK) WHERE RequestID = @id`);
      if (!r.recordset.length) throw new AppError(404, "Request not found.");
      const ar = r.recordset[0];
      if (ar.RStatus !== "Pending") throw new AppError(409, "This request has already been decided.");

      if (role !== "Administrator") throw new AppError(403, "Only an Administrator can approve or reject requests.");
      if (ar.RequestedBy === userId) throw new AppError(403, "You cannot decide your own request.");

      await request().input("id", sql.Int, ar.RequestID).input("s", sql.VarChar(55), decision).input("u", sql.Int, userId)
        .query(`UPDATE ApprovalRequest SET RStatus = @s, ApprovedBy = @u, ApprovedAt = GETDATE() WHERE RequestID = @id;
                INSERT INTO AuditLog(ActionType, LAction, TransactionID, RequestID)
                VALUES('Approval Request', LEFT(CONCAT(@s, ' by user ', @u, ': ', (SELECT RequestType FROM ApprovalRequest WHERE RequestID = @id), ' request #', @id), 100),
                       (SELECT TransactionID FROM ApprovalRequest WHERE RequestID = @id), @id);`);

      if (decision === "Rejected") {
        if (ar.RequestType === "Procurement")
          await request().input("t", sql.Int, ar.TransactionID).query(`UPDATE TransactionRec SET TStatus = 'Rejected' WHERE TransactionID = @t AND TStatus = 'Pending'`);
        return;
      }

      if (ar.RequestType === "Discount") {
        const d = await request().input("o", sql.Int, ar.OrderID).input("a", sql.Int, ar.Amount).query(`
          UPDATE CustomerOrder SET TotalAmount = TotalAmount + Discount - @a, Discount = @a
          WHERE OrderID = @o AND OStatus = 'Active'`);
        if (d.rowsAffected[0] === 0) throw new AppError(409, "The order is no longer Active; the discount cannot be applied.");
      } else if (ar.RequestType === "Transfer") {
        const x = await request().input("t", sql.Int, ar.TransferID).query(`
          UPDATE i SET i.BranchID = vt.TransfersTo
          FROM Inventory i JOIN VehicleTransfer vt ON vt.TransfersVehicle = i.ItemID
          WHERE vt.TransferID = @t;
          UPDATE VehicleTransfer SET TTime = GETDATE() WHERE TransferID = @t;`);
        if (x.rowsAffected[0] === 0) throw new AppError(404, "Transfer not found.");
        if (ar.Amount > 0)
          await request().input("t", sql.Int, ar.TransferID).input("a", sql.Int, ar.Amount).input("u", sql.Int, userId).query(`
            INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForBranch)
            SELECT 'Transport', 'Completed', GETDATE(), @a, 'Outbound', 'Expense', @u, vt.TransfersVehicle, vt.TransfersFrom
            FROM VehicleTransfer vt WHERE vt.TransferID = @t`);
      } else if (ar.RequestType === "Refund") {
        await request().input("t", sql.Int, ar.TransactionID).input("u", sql.Int, userId).query(`
          INSERT INTO TransactionRec(TStatus, TDate, Amount, Direction, Category, RecordedBy, Refund_Of, ForVehicle, ForOrder, ForBranch, MadeByCustomer)
          SELECT 'Completed', GETDATE(), o.Amount, 'Outbound', 'Refund', @u, o.TransactionID, o.ForVehicle, o.ForOrder, o.ForBranch, o.MadeByCustomer
          FROM TransactionRec o WHERE o.TransactionID = @t`);
      } else if (ar.RequestType === "Procurement") {
        await request().input("t", sql.Int, ar.TransactionID).query(`
          UPDATE TransactionRec SET TStatus = 'Completed' WHERE TransactionID = @t AND TStatus = 'Pending';
          UPDATE sp SET sp.Stock = sp.Stock + pp.Quantity
          FROM SparePart sp JOIN PartPurchase pp ON pp.PartID = sp.ItemID WHERE pp.TransactionID = @t;`);
      }
    });
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};