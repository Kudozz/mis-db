// backend/utils/dbHelpers.js
import sql from "mssql";
import { poolPromise } from "../db.js";

export { sql };

/** Throw this for expected business/validation failures: new AppError(409, "Vehicle is no longer available.") */
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Logs the real error server-side, sends a safe message to the client. */
export const sendError = (res, error) => {
  console.error(error);
  if (error instanceof AppError)
    return res.status(error.status).json({ success: false, message: error.message });
  // THROW 50000-50999 from our triggers / T-SQL: our own messages, safe to show
  if (error.number >= 50000 && error.number < 51000)
    return res.status(409).json({ success: false, message: error.message });
  // CHECK / FK / UNIQUE violations
  if ([547, 2601, 2627].includes(error.number))
    return res.status(400).json({ success: false, message: "The data violates a database rule (invalid reference, duplicate or out-of-range value)." });
  res.status(500).json({ success: false, message: "Internal server error." });
};

export const parseLimit = (req, def = 100, max = 500) => {
  const n = parseInt(req.query.limit, 10);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : def;
};

/** Until requireAuth is applied, the user id may come from the body/query. */
export const currentUserId = (req) => {
  const n = parseInt(req.user?.id ?? req.body?.userId ?? req.query?.userId, 10);
  return Number.isInteger(n) ? n : null;
};

/**
 * Builds a parameterised WHERE clause from query-string params.
 * spec = { paramName: [columnExpression, sql.Type, operator = "="] }
 * Column names only ever come from the spec (never from the client), so this is injection-safe.
 */
export const applyFilters = (request, query, spec) => {
  const clauses = [];
  for (const [param, [column, type, op = "="]] of Object.entries(spec)) {
    const value = query[param];
    if (value === undefined || value === "") continue;
    request.input(param, type, value);
    clauses.push(`${column} ${op} @${param}`);
  }
  return clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
};

/**
 * Runs `work` inside one ACID transaction (REPEATABLE READ, as in Transactions.sql).
 * work receives { request } where request() creates a Request bound to the transaction.
 * Commits on success, rolls back on any error.
 */
export const runTx = async (work, isolation = sql.ISOLATION_LEVEL.REPEATABLE_READ) => {
  const pool = await poolPromise;
  const tx = new sql.Transaction(pool);
  await tx.begin(isolation);
  try {
    const result = await work({ request: () => new sql.Request(tx) });
    await tx.commit();
    return result;
  } catch (err) {
    try { await tx.rollback(); } catch { /* already rolled back by the server */ }
    throw err;
  }
};

/**
 * Runs a query with SESSION_CONTEXT('UserID') set on the SAME connection,
 * which the role views (ConsultantInquiriesView, CustomerBookingsView, ...) depend on.
 * inputs = { name: [sql.Type, value] }
 */
export const queryAsUser = async (userId, text, inputs = {}) => {
  const pool = await poolPromise;
  const request = pool.request().input("uid", sql.Int, userId);
  for (const [name, [type, value]] of Object.entries(inputs)) request.input(name, type, value);
  return request.query(`EXEC sp_set_session_context N'UserID', @uid; ${text}`);
};

export const getConsultantBranch = async (userId) => {
  const pool = await poolPromise;
  const r = await pool.request().input("id", sql.Int, userId)
    .query(`SELECT AssignedBranch FROM SaleConsultant WHERE ConsID = @id`);
  return r.recordset[0]?.AssignedBranch ?? null;
};