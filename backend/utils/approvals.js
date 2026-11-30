// backend/utils/approvals.js
import { sql } from "./dbHelpers.js";

/** Inserts a Pending ApprovalRequest + its audit line. Call inside runTx. Returns the new RequestID. */
export const insertApproval = async (request, { action, type, amount = null, requestedBy,
                                                  details = "", transferId = null, transactionId = null, orderId = null }) => {
  const r = await request()
    .input("action", sql.VarChar(100), action.slice(0, 100))
    .input("type", sql.VarChar(55), type)
    .input("amount", sql.Int, amount)
    .input("by", sql.Int, requestedBy)
    .input("details", sql.VarChar(120), details.slice(0, 120))
    .input("transferId", sql.Int, transferId)
    .input("transactionId", sql.Int, transactionId)
    .input("orderId", sql.Int, orderId)
    .query(`
      INSERT INTO ApprovalRequest(RequestedAction, TransferID, TransactionID, OrderID, RequestType, RStatus, Amount, RequestedBy, Details)
      VALUES(@action, @transferId, @transactionId, @orderId, @type, 'Pending', @amount, @by, @details);
      DECLARE @id INT = SCOPE_IDENTITY();
      INSERT INTO AuditLog(ActionType, LAction, TransactionID, RequestID)
      VALUES('Approval Request', LEFT(CONCAT(@type, ' request #', @id, ' submitted'), 100), @transactionId, @id);
      SELECT @id AS id;`);
  return r.recordset[0].id;
};