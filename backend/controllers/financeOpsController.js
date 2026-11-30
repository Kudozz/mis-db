// backend/controllers/financeOpsController.js — Finance Officer: ledger, payments due, service billing, trade-ins, budgets, invoices, summaries
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, sendError, AppError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";

const int = v => (v === undefined || v === null || v === "" ? NaN : Math.round(Number(v)));
const NUM = v => Number(v ?? 0);                       // BIGINT sums come back from SQL Server as strings
const MAX_AMOUNT = 2000000000;

// ---------------------------------------------------------------- dashboard numbers

export const getOverview = async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(`
      SELECT
        (SELECT ISNULL(SUM(CAST(Amount AS BIGINT)), 0) FROM TransactionRec
          WHERE TStatus = 'Completed' AND Direction = 'Inbound' AND TDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AS inbound,
        (SELECT ISNULL(SUM(CAST(Amount AS BIGINT)), 0) FROM TransactionRec
          WHERE TStatus = 'Completed' AND Direction = 'Outbound' AND TDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AS outbound,
        (SELECT COUNT(*) FROM TransactionRec WHERE TStatus = 'Pending') AS pendingProcurement,
        (SELECT COUNT(*) FROM Job j WHERE j.JobStatus = 'Done'
          AND NOT EXISTS (SELECT 1 FROM TransactionRec t WHERE t.ForJob = j.JobID)) AS unbilledJobs,
        (SELECT COUNT(*) FROM Vehicle v WHERE v.VehicleType = 'Trade-In'
          AND NOT EXISTS (SELECT 1 FROM TransactionRec t WHERE t.ForVehicle = v.ItemID AND t.Category = 'Procurement')) AS pendingTradeIns,
        (SELECT COUNT(*) FROM Budget b
          WHERE CAST(GETDATE() AS DATE) BETWEEN b.PeriodStart AND b.PeriodEnd
            AND ISNULL((SELECT SUM(CAST(t.Amount AS BIGINT)) FROM TransactionRec t
                        WHERE t.ForBranch = b.BranchID AND t.Direction = 'Outbound' AND t.Category = 'Expense'
                          AND t.TDate BETWEEN b.PeriodStart AND b.PeriodEnd), 0) >= 0.9 * b.Amount) AS budgetsAtRisk`);
    const o = r.recordset[0];
    res.json({ success: true, data: { ...o, inbound: NUM(o.inbound), outbound: NUM(o.outbound) } });
  } catch (error) { sendError(res, error); }
};

// Monthly inflow / outflow by category (completed transactions only). ?months=12&branchId=
export const getMonthlySummary = async (req, res) => {
  try {
    const months = Math.min(Math.max(parseInt(req.query.months, 10) || 12, 1), 36);
    const branchId = req.query.branchId ? parseInt(req.query.branchId, 10) : null;
    const pool = await poolPromise;
    const r = await pool.request().input("m", sql.Int, months).input("b", sql.Int, branchId).query(`
      SELECT YEAR(TDate) AS year, MONTH(TDate) AS month, Direction AS direction, Category AS category,
             SUM(CAST(Amount AS BIGINT)) AS total, COUNT(*) AS count
      FROM TransactionRec
      WHERE TStatus = 'Completed'
        AND TDate >= DATEADD(MONTH, -(@m - 1), DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1))
        AND (@b IS NULL OR ForBranch = @b)
      GROUP BY YEAR(TDate), MONTH(TDate), Direction, Category
      ORDER BY YEAR(TDate), MONTH(TDate)`);
    res.json({ success: true, data: r.recordset.map(x => ({ ...x, total: NUM(x.total) })) });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- ledger (paginated; the view is only joined for the rows on the page)

// ?category= &direction= &status= &branchId= &from= &to= &id= &page= &limit=   -> { rows, total, inbound, outbound }
export const listTransactions = async (req, res) => {
  try {
    const pool = await poolPromise;
    const limit = parseLimit(req, 20, 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const spec = {
      category: ["t.Category", sql.VarChar(20)], direction: ["t.Direction", sql.VarChar(20)], status: ["t.TStatus", sql.VarChar(55)],
      branchId: ["t.ForBranch", sql.Int], from: ["t.TDate", sql.Date, ">="], to: ["t.TDate", sql.Date, "<="], id: ["t.TransactionID", sql.Int],
    };
    const build = () => { const request = pool.request(); return { request, where: applyFilters(request, req.query, spec) }; };
    const a = build(), b = build();

    const [rows, sum] = await Promise.all([
      a.request.input("offset", sql.Int, (page - 1) * limit).input("limit", sql.Int, limit).query(`
        WITH page AS (
          SELECT t.TransactionID FROM TransactionRec t ${a.where}
          ORDER BY t.TDate DESC, t.TransactionID DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY)
        SELECT v.TransactionID AS id, v.TDate AS date, v.TStatus AS status, v.Direction AS direction, v.Category AS category,
               v.TransactionType AS type, v.Amount AS amount, v.SignedAmount AS signedAmount, v.BranchName AS branch,
               v.RecordedBy AS recordedBy, v.Counterparty AS counterparty, v.Description AS description, v.HasInvoice AS hasInvoice
        FROM FoAllTransactionsView v JOIN page p ON p.TransactionID = v.TransactionID
        ORDER BY v.TDate DESC, v.TransactionID DESC`),
      b.request.query(`
        SELECT COUNT(*) AS total,
               ISNULL(SUM(CASE WHEN t.Direction = 'Inbound' THEN CAST(t.Amount AS BIGINT) END), 0) AS inbound,
               ISNULL(SUM(CASE WHEN t.Direction = 'Outbound' THEN CAST(t.Amount AS BIGINT) END), 0) AS outbound
        FROM TransactionRec t ${b.where}`),
    ]);
    const s = sum.recordset[0];
    res.json({ success: true, data: { rows: rows.recordset, total: s.total, inbound: NUM(s.inbound), outbound: NUM(s.outbound), page, limit } });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- payments due

// Orders (not cancelled). outstanding=0 -> only orders with a balance. ?search= &branchId= &status= &sort=oldest|newest
export const listOrdersDue = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `o.OrderID AS id, o.OrderDate AS orderDate, o.OStatus AS status, o.TotalAmount AS total, o.AdvancePayment AS advance,
               o.Paid AS paid, (o.TotalAmount - o.Paid) AS balance, cu.UserName AS customer, i.ItemType AS itemType, b.BranchName AS branch,
               CASE i.ItemType WHEN 'Vehicle' THEN CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant)
                               WHEN 'Accessory' THEN a.AccName WHEN 'Spare Part' THEN sp.SparePartName END AS item`,
      from: `(SELECT c.*, ISNULL((SELECT SUM(CAST(t.Amount AS BIGINT)) FROM TransactionRec t
                                  WHERE t.ForOrder = c.OrderID AND t.Category = 'Sale' AND t.Direction = 'Inbound'), 0) AS Paid
              FROM CustomerOrder c WHERE c.OStatus <> 'Cancelled') o
             JOIN AppUser cu ON cu.UserID = o.CustomerID
             JOIN Inventory i ON i.ItemID = o.OrdersItem
             JOIN Branch b ON b.BranchID = i.BranchID
             LEFT JOIN Vehicle v ON v.ItemID = i.ItemID
             LEFT JOIN Accessory a ON a.ItemID = i.ItemID
             LEFT JOIN SparePart sp ON sp.ItemID = i.ItemID`,
      spec: { branchId: ["i.BranchID", sql.Int], status: ["o.OStatus", sql.VarChar(44)], outstanding: ["(o.TotalAmount - o.Paid)", sql.Int, ">"] },
      searchExpr: "CONCAT(cu.UserName, ' ', o.OrderID)",
      sorts: { oldest: "o.OrderDate, o.OrderID", newest: "o.OrderDate DESC, o.OrderID" },
      defaultSort: "oldest",
    });
    res.json({ success: true, data: { ...data, rows: data.rows.map(r => ({ ...r, paid: NUM(r.paid) })) } });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- service billing

// Finished jobs that have no financial record yet. ?branchId= &type= &search=
export const listUnbilledJobs = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `j.JobID AS id, j.JobType AS type, j.DueDate AS dueDate, j.VehicleID AS vehicleId, v.VIN AS vin,
               CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle, b.BranchName AS branch,
               ISNULL(parts.total, 0) AS partsTotal, cu.UserName AS customer`,
      from: `(SELECT * FROM Job WHERE JobStatus = 'Done'
              AND NOT EXISTS (SELECT 1 FROM TransactionRec t WHERE t.ForJob = Job.JobID)) j
             JOIN Vehicle v ON v.ItemID = j.VehicleID
             JOIN Inventory i ON i.ItemID = j.VehicleID
             JOIN Branch b ON b.BranchID = i.BranchID
             OUTER APPLY (SELECT SUM(u.Qty * sp.Price) AS total FROM JobUsesPart u
                          JOIN SparePart sp ON sp.ItemID = u.SparePartID WHERE u.JobID = j.JobID) parts
             OUTER APPLY (SELECT TOP 1 o.CustomerID FROM CustomerOrder o
                          WHERE o.OrdersItem = j.VehicleID AND o.OStatus = 'Delivered' ORDER BY o.OrderDate DESC) own
             LEFT JOIN AppUser cu ON cu.UserID = own.CustomerID`,
      spec: { branchId: ["i.BranchID", sql.Int], type: ["j.JobType", sql.VarChar(55)] },
      searchExpr: "CONCAT(v.VIN, ' ', v.Make, ' ', v.VModel, ' ', j.JobID)",
      sorts: { newest: "j.DueDate DESC, j.JobID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data: { ...data, rows: data.rows.map(r => ({ ...r, partsTotal: NUM(r.partsTotal) })) } });
  } catch (error) { sendError(res, error); }
};

/**
 * Settle a finished job (parts used + labour):
 *  - customer-owned vehicle, normal/urgent job -> inbound service billing + invoice
 *  - warranty job, or a vehicle with no delivered owner -> outbound workshop cost
 * body: { jobId, labour }
 */
export const settleJob = async (req, res) => {
  try {
    const jobId = int(req.body.jobId);
    const labour = req.body.labour === undefined || req.body.labour === "" ? 0 : int(req.body.labour);
    if (!(jobId > 0)) throw new AppError(400, "jobId is required.");
    if (!(labour >= 0)) throw new AppError(400, "Labour must be 0 or more.");

    const data = await runTx(async ({ request }) => {
      const j = await request().input("id", sql.Int, jobId).query(`
        SELECT j.JobStatus, j.JobType, j.VehicleID, j.BranchID AS BayBranch, j.WorkshopNum, i.BranchID AS VehicleBranch
        FROM Job j WITH (UPDLOCK, ROWLOCK) JOIN Inventory i ON i.ItemID = j.VehicleID WHERE j.JobID = @id`);
      if (!j.recordset.length) throw new AppError(404, "Job not found.");
      const job = j.recordset[0];
      if (job.JobStatus !== "Done") throw new AppError(409, "Only finished jobs can be settled.");

      const done = await request().input("id", sql.Int, jobId).query(`SELECT 1 FROM TransactionRec WHERE ForJob = @id`);
      if (done.recordset.length) throw new AppError(409, "This job has already been settled.");

      const parts = await request().input("id", sql.Int, jobId).query(
        `SELECT ISNULL(SUM(u.Qty * sp.Price), 0) AS total FROM JobUsesPart u JOIN SparePart sp ON sp.ItemID = u.SparePartID WHERE u.JobID = @id`);
      const amount = Math.round(NUM(parts.recordset[0].total) + labour);
      if (!(amount > 0) || amount > MAX_AMOUNT) throw new AppError(400, "Nothing to settle: no parts were used, so enter a labour charge.");

      const owner = await request().input("v", sql.Int, job.VehicleID).query(
        `SELECT TOP 1 CustomerID FROM CustomerOrder WHERE OrdersItem = @v AND OStatus = 'Delivered' ORDER BY OrderDate DESC`);
      const customerId = owner.recordset[0]?.CustomerID ?? null;
      const branchId = job.BayBranch ?? job.VehicleBranch;
      const billCustomer = job.JobType !== "Warranty" && customerId;

      const t = await request()
        .input("type", sql.VarChar(55), billCustomer ? null : "Workshop Costs")
        .input("amount", sql.Int, amount).input("dir", sql.VarChar(20), billCustomer ? "Inbound" : "Outbound")
        .input("cat", sql.VarChar(20), billCustomer ? "Sale" : "Expense").input("user", sql.Int, req.user.id)
        .input("veh", sql.Int, job.VehicleID).input("job", sql.Int, jobId).input("ws", sql.Int, job.WorkshopNum)
        .input("branch", sql.Int, branchId).input("cust", sql.Int, billCustomer ? customerId : null)
        .query(`INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForJob, ForWorkshop, ForBranch, MadeByCustomer)
                VALUES(@type, 'Completed', GETDATE(), @amount, @dir, @cat, @user, @veh, @job, @ws, @branch, @cust);
                SELECT SCOPE_IDENTITY() AS id;`);
      const transactionId = t.recordset[0].id;

      let invoiceId = null;
      if (billCustomer) {
        const inv = await request().input("t", sql.Int, transactionId).input("amount", sql.Int, amount)
          .query(`INSERT INTO Invoice(Amount, ForTransaction) VALUES(@amount, @t); SELECT SCOPE_IDENTITY() AS id;`);
        invoiceId = inv.recordset[0].id;
      }
      return { kind: billCustomer ? "billing" : "cost", transactionId, invoiceId, amount, partsTotal: NUM(parts.recordset[0].total), labour };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- trade-in valuations

export const getPendingTradeIns = async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(`
      SELECT TOP (100) v.ItemID AS id, v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle, v.Color AS color,
             v.LaunchYear AS launchYear, b.BranchName AS branch, i.PurchaseCost AS valuation, i.DateAcquired AS dateAcquired
      FROM Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID
      WHERE v.VehicleType = 'Trade-In'
        AND NOT EXISTS (SELECT 1 FROM TransactionRec t WHERE t.ForVehicle = v.ItemID AND t.Category = 'Procurement')
      ORDER BY i.DateAcquired DESC, v.ItemID DESC`);
    res.json({ success: true, data: r.recordset });
  } catch (error) { sendError(res, error); }
};

// Pay out the agreed valuation of a trade-in vehicle. body: { vehicleId, amount? (defaults to the recorded valuation) }
export const recordTradeInPayout = async (req, res) => {
  try {
    const vehicleId = int(req.body.vehicleId);
    if (!(vehicleId > 0)) throw new AppError(400, "vehicleId is required.");
    const data = await runTx(async ({ request }) => {
      const v = await request().input("id", sql.Int, vehicleId).query(`
        SELECT i.BranchID, i.PurchaseCost FROM Vehicle v WITH (UPDLOCK, ROWLOCK)
        JOIN Inventory i ON i.ItemID = v.ItemID WHERE v.ItemID = @id AND v.VehicleType = 'Trade-In'`);
      if (!v.recordset.length) throw new AppError(404, "Trade-in vehicle not found.");
      const paid = await request().input("id", sql.Int, vehicleId)
        .query(`SELECT 1 FROM TransactionRec WHERE ForVehicle = @id AND Category = 'Procurement'`);
      if (paid.recordset.length) throw new AppError(409, "The valuation for this vehicle has already been paid.");

      const amount = req.body.amount ? int(req.body.amount) : v.recordset[0].PurchaseCost;
      if (!(amount > 0) || amount > MAX_AMOUNT) throw new AppError(400, "Enter a valid valuation amount.");
      if (amount !== v.recordset[0].PurchaseCost)
        await request().input("id", sql.Int, vehicleId).input("a", sql.Int, amount).query(`UPDATE Inventory SET PurchaseCost = @a WHERE ItemID = @id`);

      const t = await request().input("amount", sql.Int, amount).input("user", sql.Int, req.user.id)
        .input("veh", sql.Int, vehicleId).input("branch", sql.Int, v.recordset[0].BranchID)
        .query(`INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForBranch)
                VALUES('Expense', 'Completed', GETDATE(), @amount, 'Outbound', 'Procurement', @user, @veh, @branch);
                SELECT SCOPE_IDENTITY() AS id;`);
      return { transactionId: t.recordset[0].id, amount };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- budgets (spent is computed live from the ledger)

// ?branchId= &current=true
export const getBudgets = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request();
    let where = applyFilters(request, req.query, { branchId: ["b.BranchID", sql.Int] });
    if (req.query.current === "true")
      where += `${where ? " AND" : "WHERE"} CAST(GETDATE() AS DATE) BETWEEN b.PeriodStart AND b.PeriodEnd`;
    const r = await request.query(`
      SELECT b.BranchID AS branchId, br.BranchName AS branch, b.BudgetNum AS budgetNum, b.PeriodStart AS periodStart, b.PeriodEnd AS periodEnd,
             b.Amount AS budget,
             ISNULL((SELECT SUM(CAST(t.Amount AS BIGINT)) FROM TransactionRec t
                     WHERE t.ForBranch = b.BranchID AND t.Direction = 'Outbound' AND t.Category = 'Expense'
                       AND t.TDate BETWEEN b.PeriodStart AND b.PeriodEnd), 0) AS spent
      FROM Budget b JOIN Branch br ON br.BranchID = b.BranchID
      ${where}
      ORDER BY b.BranchID, b.PeriodStart`);
    res.json({ success: true, data: r.recordset.map(x => ({ ...x, spent: NUM(x.spent) })) });
  } catch (error) { sendError(res, error); }
};

// body: { branchId, amount, periodStart, periodEnd }
export const createBudget = async (req, res) => {
  try {
    const branchId = int(req.body.branchId), amount = int(req.body.amount);
    const start = String(req.body.periodStart ?? ""), end = String(req.body.periodEnd ?? "");
    if (!(branchId > 0) || !(amount > 0) || amount > MAX_AMOUNT) throw new AppError(400, "Choose a branch and enter a valid amount.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start >= end) throw new AppError(400, "Enter a valid period (start before end).");

    const data = await runTx(async ({ request }) => {
      const clash = await request().input("b", sql.Int, branchId).input("s", sql.Date, start).input("e", sql.Date, end)
        .query(`SELECT 1 FROM Budget WITH (UPDLOCK, HOLDLOCK) WHERE BranchID = @b AND PeriodStart <= @e AND PeriodEnd >= @s`);
      if (clash.recordset.length) throw new AppError(409, "This period overlaps an existing budget for the branch.");
      const next = await request().input("b", sql.Int, branchId)
        .query(`SELECT ISNULL(MAX(BudgetNum), 0) + 1 AS n FROM Budget WITH (UPDLOCK, HOLDLOCK) WHERE BranchID = @b`);
      const budgetNum = next.recordset[0].n;
      await request().input("b", sql.Int, branchId).input("n", sql.Int, budgetNum).input("a", sql.Int, amount)
        .input("s", sql.Date, start).input("e", sql.Date, end)
        .query(`INSERT INTO Budget(BranchID, BudgetNum, Amount, PeriodStart, PeriodEnd, AmountSpent) VALUES(@b, @n, @a, @s, @e, 0)`);
      return { branchId, budgetNum };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const updateBudget = async (req, res) => {
  try {
    const amount = int(req.body.amount);
    if (!(amount > 0) || amount > MAX_AMOUNT) throw new AppError(400, "Enter a valid amount.");
    const pool = await poolPromise;
    const r = await pool.request().input("b", sql.Int, req.params.branchId).input("n", sql.Int, req.params.budgetNum).input("a", sql.Int, amount)
      .query(`UPDATE Budget SET Amount = @a WHERE BranchID = @b AND BudgetNum = @n`);
    if (r.rowsAffected[0] === 0) throw new AppError(404, "Budget not found.");
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- invoices

// ?search=customer/invoice/transaction &from= &to=  -> { rows, total }
export const listInvoices = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `inv.InvoiceID AS id, inv.Amount AS amount, inv.ITime AS issuedAt, t.TransactionID AS transactionId,
               t.ForOrder AS orderId, t.ForJob AS jobId, cu.UserName AS customer, b.BranchName AS branch`,
      from: `Invoice inv JOIN TransactionRec t ON t.TransactionID = inv.ForTransaction
             LEFT JOIN AppUser cu ON cu.UserID = t.MadeByCustomer LEFT JOIN Branch b ON b.BranchID = t.ForBranch`,
      spec: { from: ["inv.ITime", sql.DateTime, ">="], to: ["inv.ITime", sql.DateTime, "<="] },
      searchExpr: "CONCAT(cu.UserName, ' ', inv.InvoiceID, ' ', t.TransactionID)",
      sorts: { newest: "inv.ITime DESC, inv.InvoiceID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const getInvoice = async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().input("id", sql.Int, req.params.id).query(`
      SELECT inv.InvoiceID AS id, inv.Amount AS amount, inv.ITime AS issuedAt, v.TransactionID AS transactionId, v.TDate AS date,
             v.Category AS category, v.Description AS description, v.Counterparty AS customer, v.BranchName AS branch, v.RecordedBy AS recordedBy
      FROM Invoice inv JOIN FoAllTransactionsView v ON v.TransactionID = inv.ForTransaction
      WHERE inv.InvoiceID = @id`);
    if (!r.recordset.length) throw new AppError(404, "Invoice not found.");
    res.json({ success: true, data: r.recordset[0] });
  } catch (error) { sendError(res, error); }
};