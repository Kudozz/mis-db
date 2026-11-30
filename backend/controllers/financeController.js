// backend/controllers/financeController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, currentUserId, sendError, AppError } from "../utils/dbHelpers.js";
import { insertApproval } from "../utils/approvals.js";

// ?category=Sale&direction=Inbound&status=Completed&branch=DriveLine Lahore Gulberg&from=2026-01-01&to=2026-06-30
export const getTransactions = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      category: ["Category", sql.VarChar(20)],
      direction: ["Direction", sql.VarChar(20)],
      status: ["TStatus", sql.VarChar(55)],
      branch: ["BranchName", sql.VarChar(55)],
      from: ["TDate", sql.Date, ">="],
      to: ["TDate", sql.Date, "<="],
    });
    const result = await request.query(`
      SELECT TOP (@limit) TransactionID AS id, TDate AS date, TStatus AS status, Direction AS direction, Category AS category,
             TransactionType AS type, Amount AS amount, SignedAmount AS signedAmount, BranchName AS branch,
             RecordedBy AS recordedBy, Counterparty AS counterparty, Description AS description, HasInvoice AS hasInvoice
      FROM FoAllTransactionsView ${where}
      ORDER BY TDate DESC, TransactionID DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getSalePayments = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      orderId: ["OrderID", sql.Int], type: ["PaymentType", sql.VarChar(55)], customer: ["CustomerName", sql.VarChar(60), "LIKE"],
    });
    const result = await request.query(`
      SELECT TOP (@limit) TransactionID AS id, TDate AS date, TStatus AS status, Amount AS amount, CustomerName AS customer,
             OrderID AS orderId, PaymentType AS paymentType, FinancingDetails AS financingDetails, TermMonths AS termMonths, InvoiceID AS invoiceId
      FROM FoSalePaymentsView ${where} ORDER BY TDate DESC, TransactionID DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getPartPurchases = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, { status: ["TStatus", sql.VarChar(55)], branch: ["BranchName", sql.VarChar(55)] });
    const result = await request.query(`
      SELECT TOP (@limit) TransactionID AS id, TDate AS date, TStatus AS status, BranchName AS branch,
             SparePartName AS part, Quantity AS quantity, UnitCost AS unitCost, Amount AS amount
      FROM FoPartPurchasesView ${where} ORDER BY TDate DESC, TransactionID DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getRefunds = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("limit", sql.Int, parseLimit(req)).query(`
      SELECT TOP (@limit) RefundID AS id, RefundDate AS refundDate, Amount AS amount, OriginalTransactionID AS originalTransactionId,
             OriginalDate AS originalDate, OrderID AS orderId, CustomerName AS customer
      FROM FoRefundsView ORDER BY RefundDate DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getInvoices = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, { transactionId: ["inv.ForTransaction", sql.Int] });
    const result = await request.query(`
      SELECT TOP (@limit) inv.InvoiceID AS id, inv.Amount AS amount, inv.ITime AS issuedAt,
             inv.ForTransaction AS transactionId, cu.UserName AS customer
      FROM Invoice inv
      JOIN TransactionRec t ON t.TransactionID = inv.ForTransaction
      LEFT JOIN AppUser cu ON cu.UserID = t.MadeByCustomer
      ${where} ORDER BY inv.ITime DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

export const getPaymentPlans = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("limit", sql.Int, parseLimit(req)).query(`
      SELECT TOP (@limit) id, Financier AS financier, FinancierDetails AS financierDetails, TotalAmount AS totalAmount,
             TermMonths AS termMonths, TimePeriod AS timePeriod
      FROM PaymentPlan ORDER BY id DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

/**
 * Record a customer payment + SalePayment + invoice as one transaction.
 * (trg_audit_transaction writes the audit row automatically, so we do not insert one here.)
 * body: { orderId, amount, paymentType: 'Full Cash'|'Bank Lease'|'Instalment', userId,
 *         plan?: { financier:'Bank'|'None', financierDetails, totalAmount, termMonths, timePeriod } }
 */
export const recordPayment = async (req, res) => {
  try {
    const { orderId, paymentType = "Full Cash", plan = null } = req.body;
    const amount = Math.round(Number(req.body.amount));
    const userId = currentUserId(req);
    if (!orderId || !(amount > 0) || !userId) throw new AppError(400, "orderId, a positive amount and userId are required.");
    if (!["Full Cash", "Bank Lease", "Instalment"].includes(paymentType)) throw new AppError(400, "Invalid payment type.");

    const data = await runTx(async ({ request }) => {
      const o = await request().input("o", sql.Int, orderId).query(`
        SELECT o.CustomerID, o.OrdersItem, o.OStatus, o.TotalAmount, i.BranchID, i.ItemType
        FROM CustomerOrder o WITH (UPDLOCK, ROWLOCK)
        JOIN Inventory i ON i.ItemID = o.OrdersItem
        WHERE o.OrderID = @o`);
      if (!o.recordset.length) throw new AppError(404, "Order not found.");
      const ord = o.recordset[0];
      if (ord.OStatus === "Cancelled") throw new AppError(409, "Cannot take payment on a cancelled order.");

      const paid = await request().input("o", sql.Int, orderId).query(`
        SELECT ISNULL(SUM(Amount), 0) AS paid FROM TransactionRec
        WHERE ForOrder = @o AND Category = 'Sale' AND Direction = 'Inbound'`);
      if (paid.recordset[0].paid + amount > ord.TotalAmount)
        throw new AppError(409, `Payment exceeds the outstanding balance (PKR ${ord.TotalAmount - paid.recordset[0].paid}).`);

      let planId = null;
      if (plan && paymentType !== "Full Cash") {
        const pl = await request()
          .input("fin", sql.VarChar(55), plan.financier ?? (paymentType === "Bank Lease" ? "Bank" : "None"))
          .input("det", sql.VarChar(55), plan.financierDetails ?? null)
          .input("tot", sql.Int, plan.totalAmount ?? null)
          .input("term", sql.Int, plan.termMonths ?? null)
          .input("per", sql.VarChar(55), plan.timePeriod ?? null)
          .query(`INSERT INTO PaymentPlan(Financier, FinancierDetails, TotalAmount, TermMonths, TimePeriod)
                  VALUES(@fin, @det, @tot, @term, @per); SELECT SCOPE_IDENTITY() AS id;`);
        planId = pl.recordset[0].id;
      }

      const t = await request()
        .input("amount", sql.Int, amount).input("user", sql.Int, userId).input("o", sql.Int, orderId)
        .input("veh", sql.Int, ord.ItemType === "Vehicle" ? ord.OrdersItem : null)
        .input("branch", sql.Int, ord.BranchID).input("cust", sql.Int, ord.CustomerID)
        .query(`
          INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForOrder, ForBranch, MadeByCustomer)
          VALUES('Item Sale', 'Completed', GETDATE(), @amount, 'Inbound', 'Sale', @user, @veh, @o, @branch, @cust);
          SELECT SCOPE_IDENTITY() AS id;`);
      const transactionId = t.recordset[0].id;

      await request().input("t", sql.Int, transactionId).input("type", sql.VarChar(55), paymentType).input("plan", sql.Int, planId)
        .query(`INSERT INTO SalePayment(TransactionID, PaymentType, PaymentPlan) VALUES(@t, @type, @plan)`);

      const inv = await request().input("t", sql.Int, transactionId).input("amount", sql.Int, amount)
        .query(`INSERT INTO Invoice(Amount, ForTransaction) VALUES(@amount, @t); SELECT SCOPE_IDENTITY() AS id;`);

      return { transactionId, invoiceId: inv.recordset[0].id };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

/**
 * Financial entry form for outbound money: Transport, Staff Commission, Workshop Costs, Expense, Manufacture Procurement.
 * Large procurement (>= PKR 1,000,000 for parts, >= 12,000,000 for a vehicle) is stored 'Pending' with an approval request.
 * Completed part procurement increases SparePart.Stock.
 * body: { transactionType, amount, branchId, userId, vehicleId?, partId?, quantity?, unitCost?, jobId?, workshopNum? }
 */
export const createExpense = async (req, res) => {
  try {
    const { transactionType, branchId, vehicleId = null, partId = null, jobId = null, workshopNum = null } = req.body;
    const userId = currentUserId(req);
    const quantity = req.body.quantity ? parseInt(req.body.quantity, 10) : null;
    const unitCost = req.body.unitCost ? Math.round(Number(req.body.unitCost)) : null;
    const amount = partId && quantity && unitCost ? quantity * unitCost : Math.round(Number(req.body.amount));

    const types = ["Manufacture Procurement", "Transport", "Staff Commission", "Workshop Costs", "Expense"];
    if (!types.includes(transactionType) || !(amount > 0) || !branchId || !userId)
      throw new AppError(400, "A valid transactionType, positive amount, branchId and userId are required.");

    const isProcurement = transactionType === "Manufacture Procurement";
    const needsApproval = isProcurement && amount >= (vehicleId ? 12000000 : 1000000);

    const data = await runTx(async ({ request }) => {
      const t = await request()
        .input("type", sql.VarChar(55), transactionType).input("status", sql.VarChar(55), needsApproval ? "Pending" : "Completed")
        .input("amount", sql.Int, amount).input("cat", sql.VarChar(20), isProcurement ? "Procurement" : "Expense")
        .input("user", sql.Int, userId).input("veh", sql.Int, vehicleId).input("job", sql.Int, jobId)
        .input("ws", sql.Int, workshopNum).input("branch", sql.Int, branchId)
        .query(`
          INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForJob, ForWorkshop, ForBranch)
          VALUES(@type, @status, GETDATE(), @amount, 'Outbound', @cat, @user, @veh, @job, @ws, @branch);
          SELECT SCOPE_IDENTITY() AS id;`);
      const transactionId = t.recordset[0].id;

      if (isProcurement && partId) {
        await request().input("t", sql.Int, transactionId).input("q", sql.Int, quantity).input("u", sql.Int, unitCost).input("p", sql.Int, partId)
          .query(`INSERT INTO PartPurchase(TransactionID, Quantity, UnitCost, PartID) VALUES(@t, @q, @u, @p)`);
        if (!needsApproval)
          await request().input("q", sql.Int, quantity).input("p", sql.Int, partId)
            .query(`UPDATE SparePart SET Stock = Stock + @q WHERE ItemID = @p`);
      }

      let approvalId = null;
      if (needsApproval)
        approvalId = await insertApproval(request, {
          action: "Approve manufacturer procurement", type: "Procurement", amount, requestedBy: userId, transactionId,
          details: `Large procurement order PKR ${amount}`,
        });
      return { transactionId, status: needsApproval ? "Pending" : "Completed", approvalId };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};