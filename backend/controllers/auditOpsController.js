// backend/controllers/auditOpsController.js — paginated audit trail
import { sql, sendError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";

// ?search=text &actionType= &transactionId= &requestId= &from= &to= &page= &limit=   -> { rows, total }
// Finance Officers only ever see financial ('Transaction') entries.
export const listAuditLogs = async (req, res) => {
  try {
    const scoped = { query: req.user?.role === "Finance Officer" ? { ...req.query, actionType: "Transaction" } : req.query };
    const data = await queryCatalog(scoped, {
      select: `l.LogID AS id, l.ActionType AS actionType, l.LAction AS action, l.TransactionID AS transactionId,
               l.RequestID AS requestId, l.LogTimestamp AS timestamp`,
      from: `AuditLog l`,
      spec: {
        actionType: ["l.ActionType", sql.VarChar(50)], transactionId: ["l.TransactionID", sql.Int], requestId: ["l.RequestID", sql.Int],
        from: ["l.LogTimestamp", sql.DateTime, ">="], to: ["l.LogTimestamp", sql.DateTime, "<="],
      },
      searchExpr: "l.LAction",
      sorts: { newest: "l.LogTimestamp DESC, l.LogID DESC", oldest: "l.LogTimestamp, l.LogID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};