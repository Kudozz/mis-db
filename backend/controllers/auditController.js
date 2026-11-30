// backend/controllers/auditController.js
import { poolPromise } from "./../db.js";
import { sql, applyFilters, parseLimit, sendError } from "../utils/dbHelpers.js";

// ?actionType=Transaction&transactionId=5&requestId=9&from=2026-01-01&to=2026-12-31
export const getAuditLogs = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.user?.role === "Finance Officer" ? { ...req.query, actionType: "Transaction" } : req.query, {
      actionType: ["ActionType", sql.VarChar(50)],
      transactionId: ["TransactionID", sql.Int],
      requestId: ["RequestID", sql.Int],
      from: ["LogTimestamp", sql.DateTime, ">="],
      to: ["LogTimestamp", sql.DateTime, "<="],
    });
    const result = await request.query(`
      SELECT TOP (@limit) LogID AS id, ActionType AS actionType, LAction AS action,
             TransactionID AS transactionId, RequestID AS requestId, LogTimestamp AS timestamp
      FROM AuditLog ${where}
      ORDER BY LogTimestamp DESC, LogID DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};