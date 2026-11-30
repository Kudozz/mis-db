// backend/controllers/adminController.js — Administrator: overview, approvals, user management, MIS reports
import crypto from "crypto";
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, sendError, AppError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";

const STAFF_ROLES = ["Administrator", "Sales Consultant", "Workshop Manager", "Inventory Manager", "Finance Officer"];
const SPECIALISATIONS = ["New Cars", "Used Cars", "Commercial Vehicles", "Car Financing"];
const NUM = v => Number(v ?? 0);                         // BIGINT sums arrive as strings
const text = (v, max) => String(v ?? "").trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[0-9+\-\s]{7,20}$/;
const maskCnic = c => (c ? "*".repeat(Math.max(c.length - 4, 0)) + c.slice(-4) : null);
const hashPassword = pw => {
  const salt = crypto.randomBytes(8).toString("hex").toUpperCase();      // same scheme as the seed data and login()
  return `${salt}$${crypto.createHash("sha256").update(salt + pw).digest("hex").toUpperCase()}`;
};
const and = (where, cond) => `${where ? where + " AND" : "WHERE"} ${cond}`;
const audit = (request, msg) =>
  request().input("msg", sql.VarChar(100), msg.slice(0, 100)).query(`INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg)`);

// ---------------------------------------------------------------- overview

export const getAdminOverview = async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM ApprovalRequest WHERE RStatus = 'Pending') AS pendingApprovals,
        (SELECT ISNULL(DATEDIFF(HOUR, MIN(RequestedAt), GETDATE()), 0) FROM ApprovalRequest WHERE RStatus = 'Pending') AS oldestPendingHours,
        (SELECT COUNT(*) FROM AppUser WHERE UserRole <> 'Customer') AS staff,
        (SELECT COUNT(*) FROM AppUser WHERE UserRole = 'Customer') AS customers,
        (SELECT ISNULL(SUM(CAST(TotalAmount AS BIGINT)), 0) FROM CustomerOrder
          WHERE OStatus IN ('Delivery', 'Delivered') AND OrderDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AS salesThisMonth,
        (SELECT COUNT(*) FROM CustomerOrder
          WHERE OStatus IN ('Delivery', 'Delivered') AND OrderDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)) AS ordersThisMonth,
        (SELECT COUNT(*) FROM Inquiry WHERE InquiryStatus NOT IN ('Delivered', 'Lost')) AS openLeads,
        (SELECT COUNT(*) FROM Inquiry WHERE InquiryStatus = 'New' AND AssignedConsultant IS NULL) AS unassignedLeads,
        (SELECT COUNT(*) FROM Job WHERE JobStatus <> 'Done' AND DueDate < GETDATE()) AS overdueJobs,
        (SELECT COUNT(*) FROM SparePart WHERE Stock < 5) + (SELECT COUNT(*) FROM Accessory WHERE StockQty < 10) AS lowStockLines`);
    const o = r.recordset[0];
    res.json({ success: true, data: { ...o, salesThisMonth: NUM(o.salesThisMonth) } });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- approvals (full history, paginated)

// ?status=Pending &type= &search= &from= &to= &sort=oldest|newest &page= &limit=
export const listApprovals = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `r.RequestID AS id, r.RequestType AS type, r.RStatus AS status, r.RequestedAction AS action, r.Amount AS amount, r.Details AS details,
               r.OrderID AS orderId, r.TransferID AS transferId, r.TransactionID AS transactionId,
               ru.UserName AS requestedBy, ru.UserRole AS requesterRole, r.RequestedAt AS requestedAt,
               au.UserName AS decidedBy, r.ApprovedAt AS decidedAt,
               DATEDIFF(MINUTE, r.RequestedAt, ISNULL(r.ApprovedAt, GETDATE())) AS minutes`,
      from: `ApprovalRequest r JOIN AppUser ru ON ru.UserID = r.RequestedBy LEFT JOIN AppUser au ON au.UserID = r.ApprovedBy`,
      spec: {
        status: ["r.RStatus", sql.VarChar(55)], type: ["r.RequestType", sql.VarChar(55)],
        from: ["r.RequestedAt", sql.DateTime, ">="], to: ["r.RequestedAt", sql.DateTime, "<="],
      },
      searchExpr: "CONCAT(r.RequestID, ' ', r.Details, ' ', ru.UserName)",
      sorts: { oldest: "r.RequestedAt, r.RequestID", newest: "r.RequestedAt DESC, r.RequestID DESC" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- users

// ?search= &role= &active=1|0 &sort=newest|name|role &page= &limit=     (password hash is never selected; CNIC is masked)
export const listUsers = async (req, res) => {
  try {
    // tedious treats the string "0" as true for BIT parameters, so send a real number
    const a = req.query.active;
    const scoped = { query: { ...req.query, active: a === undefined || a === "" ? "" : a === "1" ? 1 : 0 } };
    const data = await queryCatalog(scoped, {
      select: `u.UserID AS id, u.UserName AS name, u.UserRole AS role, u.Phone AS phone, u.Email AS email, u.CNIC AS cnic, u.IsActive AS isActive,
               sc.Specialisation AS specialisation, sc.DiscountLimit AS discountLimit, sc.Available AS available,
               sc.AssignedBranch AS branchId, b.BranchName AS branch`,
      from: `AppUser u LEFT JOIN SaleConsultant sc ON sc.ConsID = u.UserID LEFT JOIN Branch b ON b.BranchID = sc.AssignedBranch`,
      spec: { role: ["u.UserRole", sql.VarChar(55)], active: ["u.IsActive", sql.Bit] },
      searchExpr: "CONCAT(u.UserName, ' ', u.Email, ' ', u.UserRole)",
      sorts: { newest: "u.UserID DESC", name: "u.UserName, u.UserID", role: "u.UserRole, u.UserName, u.UserID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data: { ...data, rows: data.rows.map(r => ({ ...r, cnic: maskCnic(r.cnic) })) } });
  } catch (error) { sendError(res, error); }
};

// body: { name, email, phone, cnic, role, password, specialisation?, discountLimit?, branchId? }  (consultant fields for Sales Consultant)
export const createUser = async (req, res) => {
  try {
    const b = req.body;
    const name = text(b.name, 55), email = text(b.email, 55).toLowerCase(), phone = text(b.phone, 55);
    const cnic = String(b.cnic ?? "").replace(/\D/g, ""), password = String(b.password ?? ""), role = b.role;
    if (name.length < 2) throw new AppError(400, "Name must be at least 2 characters.");
    if (!EMAIL.test(email)) throw new AppError(400, "Enter a valid email address.");
    if (phone && !PHONE.test(phone)) throw new AppError(400, "Enter a valid phone number.");
    if (!/^\d{13}$/.test(cnic)) throw new AppError(400, "CNIC must be 13 digits.");
    if (password.length < 8) throw new AppError(400, "Password must be at least 8 characters.");
    if (!STAFF_ROLES.includes(role)) throw new AppError(400, "Choose a staff role.");
    const isConsultant = role === "Sales Consultant";
    const limit = Number(b.discountLimit ?? 0), branchId = parseInt(b.branchId, 10);
    if (isConsultant) {
      if (!SPECIALISATIONS.includes(b.specialisation)) throw new AppError(400, "Choose a specialisation.");
      if (!(branchId > 0)) throw new AppError(400, "Choose the consultant's branch.");
      if (!(limit >= 0)) throw new AppError(400, "Enter a valid discount limit.");
    }

    const data = await runTx(async ({ request }) => {
      const dup = await request().input("e", sql.VarChar(55), email).input("c", sql.VarChar(13), cnic)
        .query(`SELECT 1 FROM AppUser WITH (UPDLOCK, HOLDLOCK) WHERE Email = @e OR CNIC = @c`);
      if (dup.recordset.length) throw new AppError(409, "A user with this email or CNIC already exists.");
      const ins = await request().input("cnic", sql.VarChar(13), cnic).input("name", sql.VarChar(55), name)
        .input("phone", sql.VarChar(55), phone || null).input("email", sql.VarChar(55), email)
        .input("role", sql.VarChar(55), role).input("pwd", sql.VarChar(200), hashPassword(password))
        .query(`INSERT INTO AppUser(CNIC, UserName, Phone, Email, UserRole, Pwd) VALUES(@cnic, @name, @phone, @email, @role, @pwd);
                SELECT SCOPE_IDENTITY() AS id;`);
      const id = ins.recordset[0].id;
      if (isConsultant)
        await request().input("id", sql.Int, id).input("spec", sql.VarChar(55), b.specialisation)
          .input("limit", sql.Decimal(10, 2), limit).input("branch", sql.Int, branchId)
          .query(`INSERT INTO SaleConsultant(ConsID, Specialisation, Available, DiscountLimit, AssignedBranch)
                  VALUES(@id, @spec, 'Available', @limit, @branch)`);
      await audit(request, `Admin ${req.user.id} created ${role} account #${id}`);
      return { id };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// body: any of { name, phone, email, isActive }
export const updateUser = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const b = req.body;
    const name = b.name === undefined ? null : text(b.name, 55);
    const phone = b.phone === undefined ? null : text(b.phone, 55);
    const email = b.email === undefined ? null : text(b.email, 55).toLowerCase();
    const isActive = b.isActive === undefined ? null : !!b.isActive;
    if (name !== null && name.length < 2) throw new AppError(400, "Name must be at least 2 characters.");
    if (phone !== null && !PHONE.test(phone)) throw new AppError(400, "Enter a valid phone number.");
    if (email !== null && !EMAIL.test(email)) throw new AppError(400, "Enter a valid email address.");
    if (isActive === false && id === req.user.id) throw new AppError(400, "You cannot deactivate your own account.");

    await runTx(async ({ request }) => {
      if (email) {
        const taken = await request().input("id", sql.Int, id).input("e", sql.VarChar(55), email)
          .query(`SELECT 1 FROM AppUser WHERE Email = @e AND UserID <> @id`);
        if (taken.recordset.length) throw new AppError(409, "That email is already used by another account.");
      }
      const r = await request().input("id", sql.Int, id).input("name", sql.VarChar(55), name).input("phone", sql.VarChar(55), phone)
        .input("email", sql.VarChar(55), email).input("active", sql.Bit, isActive)
        .query(`UPDATE AppUser SET UserName = COALESCE(@name, UserName), Phone = COALESCE(@phone, Phone),
                  Email = COALESCE(@email, Email), IsActive = COALESCE(@active, IsActive) WHERE UserID = @id`);
      if (r.rowsAffected[0] === 0) throw new AppError(404, "User not found.");
      await audit(request, `Admin ${req.user.id} updated user #${id}${isActive === null ? "" : isActive ? " (activated)" : " (deactivated)"}`);
    });
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

// body: any of { specialisation, discountLimit, branchId }
export const updateConsultant = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const b = req.body;
    const spec = b.specialisation === undefined ? null : b.specialisation;
    const limit = b.discountLimit === undefined ? null : Number(b.discountLimit);
    const branch = b.branchId === undefined ? null : parseInt(b.branchId, 10);
    if (spec !== null && !SPECIALISATIONS.includes(spec)) throw new AppError(400, "Invalid specialisation.");
    if (limit !== null && !(limit >= 0)) throw new AppError(400, "Enter a valid discount limit.");
    if (branch !== null && !(branch > 0)) throw new AppError(400, "Choose a branch.");

    await runTx(async ({ request }) => {
      const r = await request().input("id", sql.Int, id).input("spec", sql.VarChar(55), spec)
        .input("limit", sql.Decimal(10, 2), limit).input("branch", sql.Int, branch)
        .query(`UPDATE SaleConsultant SET Specialisation = COALESCE(@spec, Specialisation), DiscountLimit = COALESCE(@limit, DiscountLimit),
                  AssignedBranch = COALESCE(@branch, AssignedBranch) WHERE ConsID = @id`);
      if (r.rowsAffected[0] === 0) throw new AppError(404, "Consultant not found.");
      await audit(request, `Admin ${req.user.id} updated consultant #${id} settings`);
    });
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

// body: { password }
export const resetPassword = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const password = String(req.body.password ?? "");
    if (password.length < 8) throw new AppError(400, "Password must be at least 8 characters.");
    await runTx(async ({ request }) => {
      const r = await request().input("id", sql.Int, id).input("pwd", sql.VarChar(200), hashPassword(password))
        .query(`UPDATE AppUser SET Pwd = @pwd WHERE UserID = @id`);
      if (r.rowsAffected[0] === 0) throw new AppError(404, "User not found.");
      await audit(request, `Admin ${req.user.id} reset the password of user #${id}`);
    });
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- MIS: sales

const SALES_FILTERS = {
  from: ["o.OrderDate", sql.DateTime, ">="], to: ["o.OrderDate", sql.DateTime, "<="],
  branchId: ["i.BranchID", sql.Int], make: ["v.Make", sql.VarChar(55)],
};
const SALES_FROM = `FROM CustomerOrder o JOIN Vehicle v ON v.ItemID = o.OrdersItem
                    JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID`;

// Vehicle sales (orders marked Delivery / Delivered). ?from= &to= &branchId= &make=
export const getSalesReport = async (req, res) => {
  try {
    const pool = await poolPromise;
    const build = () => {
      const request = pool.request();
      return { request, where: and(applyFilters(request, req.query, SALES_FILTERS), "o.OStatus IN ('Delivery', 'Delivered')") };
    };
    const [a, m, t] = [build(), build(), build()];
    const [byModel, monthly, totals] = await Promise.all([
      a.request.query(`
        SELECT b.BranchID AS branchId, b.BranchName AS branch, v.Make AS make, v.VModel AS model,
               SUM(o.Quantity) AS units, SUM(CAST(o.TotalAmount AS BIGINT)) AS revenue
        ${SALES_FROM} ${a.where}
        GROUP BY b.BranchID, b.BranchName, v.Make, v.VModel ORDER BY SUM(CAST(o.TotalAmount AS BIGINT)) DESC`),
      m.request.query(`
        SELECT CONVERT(CHAR(7), o.OrderDate, 120) AS month, SUM(o.Quantity) AS units, SUM(CAST(o.TotalAmount AS BIGINT)) AS revenue
        ${SALES_FROM} ${m.where} GROUP BY CONVERT(CHAR(7), o.OrderDate, 120) ORDER BY month`),
      t.request.query(`SELECT ISNULL(SUM(o.Quantity), 0) AS units, ISNULL(SUM(CAST(o.TotalAmount AS BIGINT)), 0) AS revenue,
                              ISNULL(SUM(CAST(o.Discount AS BIGINT)), 0) AS discounts ${SALES_FROM} ${t.where}`),
    ]);
    res.json({ success: true, data: {
      byModel: byModel.recordset.map(r => ({ ...r, revenue: NUM(r.revenue) })),
      monthly: monthly.recordset.map(r => ({ ...r, revenue: NUM(r.revenue) })),
      totals: { units: totals.recordset[0].units, revenue: NUM(totals.recordset[0].revenue), discounts: NUM(totals.recordset[0].discounts) },
    } });
  } catch (error) { sendError(res, error); }
};

// Drill-down: the orders behind one branch/make/model row. ?branchId= &make= &model= &from= &to= &page= &limit=
export const listSalesOrders = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `o.OrderID AS id, o.OrderDate AS orderDate, o.OStatus AS status, o.TotalAmount AS total, o.Discount AS discount,
               v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle, b.BranchName AS branch,
               cu.UserName AS customer, co.UserName AS consultant`,
      from: `(SELECT * FROM CustomerOrder WHERE OStatus IN ('Delivery', 'Delivered')) o
             JOIN Vehicle v ON v.ItemID = o.OrdersItem JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID
             LEFT JOIN AppUser cu ON cu.UserID = o.CustomerID LEFT JOIN AppUser co ON co.UserID = o.ConsultantID`,
      spec: { ...SALES_FILTERS, model: ["v.VModel", sql.VarChar(55)] },
      searchExpr: "CONCAT(v.VIN, ' ', cu.UserName, ' ', o.OrderID)",
      sorts: { newest: "o.OrderDate DESC, o.OrderID", amount_desc: "o.TotalAmount DESC, o.OrderID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- MIS: leads and delivery time

// Lead response (days from inquiry to consultant assignment) and conversion. ?from= &to= &branchId= &type=
export const getLeadReport = async (req, res) => {
  try {
    const pool = await poolPromise;
    const spec = {
      from: ["q.TimeInquired", sql.DateTime, ">="], to: ["q.TimeInquired", sql.DateTime, "<="],
      branchId: ["q.PreferredBranch", sql.Int], type: ["q.InquiryType", sql.VarChar(55)],
    };
    const build = (extra) => {
      const request = pool.request();
      let where = applyFilters(request, req.query, spec);
      if (extra) where = and(where, extra);
      return { request, where };
    };
    const [a, c, f] = [build(), build("q.AssignedConsultant IS NOT NULL"), build()];
    const [byBranch, byConsultant, funnel] = await Promise.all([
      a.request.query(`
        SELECT b.BranchID AS branchId, b.BranchName AS branch, COUNT(*) AS inquiries,
               SUM(CASE WHEN q.AssignedConsultant IS NOT NULL THEN 1 ELSE 0 END) AS assigned,
               AVG(CASE WHEN q.DateAssignedConsultant IS NOT NULL THEN CAST(DATEDIFF(DAY, q.TimeInquired, q.DateAssignedConsultant) AS FLOAT) END) AS avgDaysToAssign,
               SUM(CASE WHEN q.InquiryStatus = 'Delivered' THEN 1 ELSE 0 END) AS delivered,
               SUM(CASE WHEN q.InquiryStatus = 'Lost' THEN 1 ELSE 0 END) AS lost
        FROM Inquiry q JOIN Branch b ON b.BranchID = q.PreferredBranch ${a.where}
        GROUP BY b.BranchID, b.BranchName ORDER BY b.BranchID`),
      c.request.query(`
        SELECT TOP (30) u.UserID AS id, u.UserName AS consultant, b.BranchName AS branch, COUNT(*) AS assigned,
               AVG(CAST(DATEDIFF(DAY, q.TimeInquired, q.DateAssignedConsultant) AS FLOAT)) AS avgDaysToAssign,
               SUM(CASE WHEN q.InquiryStatus = 'Delivered' THEN 1 ELSE 0 END) AS delivered,
               SUM(CASE WHEN q.InquiryStatus = 'Lost' THEN 1 ELSE 0 END) AS lost
        FROM Inquiry q JOIN AppUser u ON u.UserID = q.AssignedConsultant
        JOIN SaleConsultant sc ON sc.ConsID = u.UserID JOIN Branch b ON b.BranchID = sc.AssignedBranch ${c.where}
        GROUP BY u.UserID, u.UserName, b.BranchName ORDER BY COUNT(*) DESC`),
      f.request.query(`SELECT q.InquiryStatus AS status, COUNT(*) AS count FROM Inquiry q ${f.where} GROUP BY q.InquiryStatus`),
    ]);
    const fix = r => ({ ...r, avgDaysToAssign: r.avgDaysToAssign === null ? null : Number(Number(r.avgDaysToAssign).toFixed(1)) });
    res.json({ success: true, data: { byBranch: byBranch.recordset.map(fix), byConsultant: byConsultant.recordset.map(fix), funnel: funnel.recordset } });
  } catch (error) { sendError(res, error); }
};

// Order-to-delivery time. Needs CustomerOrder.DeliveredAt (see admin_schema_changes.sql). ?from= &to= &branchId=
export const getDeliveryReport = async (req, res) => {
  try {
    const pool = await poolPromise;
    const spec = { from: ["o.DeliveredAt", sql.DateTime, ">="], to: ["o.DeliveredAt", sql.DateTime, "<="], branchId: ["i.BranchID", sql.Int] };
    const build = () => {
      const request = pool.request();
      return { request, where: and(applyFilters(request, req.query, spec), "o.OStatus = 'Delivered' AND o.DeliveredAt IS NOT NULL") };
    };
    const [a, m, d] = [build(), build(), build()];
    const DAYS = "DATEDIFF(DAY, o.OrderDate, o.DeliveredAt)";
    const [byBranch, monthly, byModel] = await Promise.all([
      a.request.query(`SELECT b.BranchID AS branchId, b.BranchName AS branch, COUNT(*) AS delivered,
                              AVG(CAST(${DAYS} AS FLOAT)) AS avgDays, MAX(${DAYS}) AS maxDays
                       ${SALES_FROM} ${a.where} GROUP BY b.BranchID, b.BranchName ORDER BY b.BranchID`),
      m.request.query(`SELECT CONVERT(CHAR(7), o.DeliveredAt, 120) AS month, COUNT(*) AS delivered, AVG(CAST(${DAYS} AS FLOAT)) AS avgDays
                       ${SALES_FROM} ${m.where} GROUP BY CONVERT(CHAR(7), o.DeliveredAt, 120) ORDER BY month`),
      d.request.query(`SELECT TOP (10) v.Make AS make, v.VModel AS model, COUNT(*) AS delivered, AVG(CAST(${DAYS} AS FLOAT)) AS avgDays
                       ${SALES_FROM} ${d.where} GROUP BY v.Make, v.VModel HAVING COUNT(*) >= 3 ORDER BY AVG(CAST(${DAYS} AS FLOAT)) DESC`),
    ]);
    const fix = r => ({ ...r, avgDays: r.avgDays === null ? null : Number(Number(r.avgDays).toFixed(1)) });
    res.json({ success: true, data: { byBranch: byBranch.recordset.map(fix), monthly: monthly.recordset.map(fix), slowestModels: byModel.recordset.map(fix) } });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- MIS: approval workflow

// ?from= &to=  (on the request date)
export const getApprovalReport = async (req, res) => {
  try {
    const pool = await poolPromise;
    const spec = { from: ["r.RequestedAt", sql.DateTime, ">="], to: ["r.RequestedAt", sql.DateTime, "<="] };
    const build = extra => {
      const request = pool.request();
      let where = applyFilters(request, req.query, spec);
      if (extra) where = and(where, extra);
      return { request, where };
    };
    const [a, p, m] = [build(), build("r.ApprovedBy IS NOT NULL"), build()];
    const [byType, byApprover, monthly] = await Promise.all([
      a.request.query(`
        SELECT r.RequestType AS type, COUNT(*) AS total,
               SUM(CASE WHEN r.RStatus = 'Pending' THEN 1 ELSE 0 END) AS pending,
               SUM(CASE WHEN r.RStatus = 'Approved' THEN 1 ELSE 0 END) AS approved,
               SUM(CASE WHEN r.RStatus = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
               AVG(CASE WHEN r.ApprovedAt IS NOT NULL THEN CAST(DATEDIFF(MINUTE, r.RequestedAt, r.ApprovedAt) AS FLOAT) END) AS avgMinutes,
               MAX(CASE WHEN r.RStatus = 'Pending' THEN DATEDIFF(HOUR, r.RequestedAt, GETDATE()) END) AS oldestPendingHours,
               SUM(CAST(ISNULL(r.Amount, 0) AS BIGINT)) AS totalAmount
        FROM ApprovalRequest r ${a.where} GROUP BY r.RequestType ORDER BY r.RequestType`),
      p.request.query(`
        SELECT u.UserName AS approver, COUNT(*) AS decided,
               SUM(CASE WHEN r.RStatus = 'Approved' THEN 1 ELSE 0 END) AS approved,
               SUM(CASE WHEN r.RStatus = 'Rejected' THEN 1 ELSE 0 END) AS rejected,
               AVG(CAST(DATEDIFF(MINUTE, r.RequestedAt, r.ApprovedAt) AS FLOAT)) AS avgMinutes
        FROM ApprovalRequest r JOIN AppUser u ON u.UserID = r.ApprovedBy ${p.where}
        GROUP BY u.UserName ORDER BY COUNT(*) DESC`),
      m.request.query(`
        SELECT CONVERT(CHAR(7), r.RequestedAt, 120) AS month, COUNT(*) AS requests,
               SUM(CASE WHEN r.RStatus = 'Approved' THEN 1 ELSE 0 END) AS approved,
               SUM(CASE WHEN r.RStatus = 'Rejected' THEN 1 ELSE 0 END) AS rejected
        FROM ApprovalRequest r ${m.where} GROUP BY CONVERT(CHAR(7), r.RequestedAt, 120) ORDER BY month`),
    ]);
    const mins = r => ({ ...r, avgMinutes: r.avgMinutes === null ? null : Math.round(r.avgMinutes) });
    res.json({ success: true, data: {
      byType: byType.recordset.map(r => ({ ...mins(r), totalAmount: NUM(r.totalAmount) })),
      byApprover: byApprover.recordset.map(mins), monthly: monthly.recordset,
    } });
  } catch (error) { sendError(res, error); }
};