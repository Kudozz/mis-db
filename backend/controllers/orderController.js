// backend/controllers/orderController.js
import { poolPromise } from "./../db.js";
import { sql, runTx, applyFilters, parseLimit, currentUserId, queryAsUser, sendError, AppError } from "../utils/dbHelpers.js";
import { insertApproval } from "../utils/approvals.js";

// ?status=Active&customerId=5&consultantId=7&branchId=3
export const getOrders = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, { ...req.query, ...(req.user?.role === "Sales Consultant" && { consultantId: String(req.user.id) }) }, {
      status: ["o.OStatus", sql.VarChar(44)],
      customerId: ["o.CustomerID", sql.Int],
      consultantId: ["o.ConsultantID", sql.Int],
      branchId: ["i.BranchID", sql.Int],
    });
    const result = await request.query(`
      SELECT TOP (@limit) o.OrderID AS id, o.OrderDate AS orderDate, o.OStatus AS status,
             o.TotalAmount AS totalAmount, o.AdvancePayment AS advancePayment, o.Discount AS discount, o.Quantity AS quantity,
             i.ItemID AS itemId, i.ItemType AS itemType, b.BranchName AS branch,
             CASE i.ItemType WHEN 'Vehicle' THEN CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant)
                             WHEN 'Accessory' THEN a.AccName WHEN 'Spare Part' THEN sp.SparePartName END AS item,
             cu.UserName AS customer, co.UserName AS consultant
      FROM CustomerOrder o
      JOIN Inventory i ON i.ItemID = o.OrdersItem
      JOIN Branch b ON b.BranchID = i.BranchID
      LEFT JOIN Vehicle v ON v.ItemID = i.ItemID
      LEFT JOIN Accessory a ON a.ItemID = i.ItemID
      LEFT JOIN SparePart sp ON sp.ItemID = i.ItemID
      LEFT JOIN AppUser cu ON cu.UserID = o.CustomerID
      LEFT JOIN AppUser co ON co.UserID = o.ConsultantID
      ${where}
      ORDER BY o.OrderDate DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Logged-in customer's own bookings (CustomerBookingsView)
export const getCustomerBookings = async (req, res) => {
  try {
    const userId = currentUserId(req);
    if (!userId) throw new AppError(401, "User not identified.");
    const result = await queryAsUser(userId, `
      SELECT TOP (100) OrderID AS id, OrderDate AS orderDate, OStatus AS status, TotalAmount AS totalAmount,
             AdvancePayment AS advancePayment, Discount AS discount, Quantity AS quantity,
             ItemType AS itemType, ItemName AS item, ItemDetails AS details, BranchName AS branch
      FROM CustomerBookingsView ORDER BY OrderDate DESC`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

/**
 * Book a vehicle / order an accessory or part, as ONE transaction:
 * lock item row -> price -> discount-limit check -> insert order (trigger reserves vehicle / deducts stock)
 * -> optional approval request for the part of the discount above the consultant's limit
 * -> optional inquiry -> Booked -> audit line.
 * body: { customerId, itemId, quantity?, consultantId?, discount?, advancePayment?, inquiryId? }
 */
export const createOrder = async (req, res) => {
  try {
        const { itemId, inquiryId = null } = req.body;
    const role = req.user?.role;
    const customerId = role === "Customer" ? req.user.id : req.body.customerId;
    const consultantId = role === "Sales Consultant" ? req.user.id : role === "Customer" ? null : (req.body.consultantId ?? null);
    const quantity = parseInt(req.body.quantity ?? 1, 10);
    const discount = role === "Customer" ? 0 : Number(req.body.discount ?? 0);   // customers can never set a discount
    const advance = parseInt(req.body.advancePayment ?? 0, 10);
    if (!customerId || !itemId) throw new AppError(400, "customerId and itemId are required.");
    if (!(quantity > 0) || !(discount >= 0) || !(advance >= 0)) throw new AppError(400, "Invalid quantity, discount or advance.");
    if (discount > 0 && !consultantId) throw new AppError(400, "A consultant is required to apply a discount.");

    const data = await runTx(async ({ request }) => {
      const t = await request().input("id", sql.Int, itemId).query(`SELECT ItemType FROM Inventory WHERE ItemID = @id`);
      if (!t.recordset.length) throw new AppError(404, "Item not found.");
      const type = t.recordset[0].ItemType;
      if (type === "Vehicle" && quantity !== 1) throw new AppError(400, "A vehicle can only be booked with quantity 1.");

      // UPDLOCK: a concurrent booking of the same chassis waits here, then finds it Reserved and fails.
      const lockSql = {
        "Vehicle": `SELECT BasePrice AS price FROM Vehicle WITH (UPDLOCK, ROWLOCK) WHERE ItemID = @id AND VehicleStatus = 'Available'`,
        "Accessory": `SELECT Price AS price FROM Accessory WITH (UPDLOCK, ROWLOCK) WHERE ItemID = @id AND StockQty >= @qty`,
        "Spare Part": `SELECT Price AS price FROM SparePart WITH (UPDLOCK, ROWLOCK) WHERE ItemID = @id AND Stock >= @qty`,
      }[type];
      const p = await request().input("id", sql.Int, itemId).input("qty", sql.Int, quantity).query(lockSql);
      if (!p.recordset.length)
        throw new AppError(409, type === "Vehicle" ? "Vehicle is no longer available." : "Not enough stock.");

      let limit = 0;
      if (consultantId) {
        const c = await request().input("c", sql.Int, consultantId)
          .query(`SELECT DiscountLimit FROM SaleConsultant WHERE ConsID = @c`);
        if (!c.recordset.length) throw new AppError(404, "Consultant not found.");
        limit = Number(c.recordset[0].DiscountLimit ?? 0);
      }
      const applied = Math.min(discount, limit);          // only the in-limit part is applied now
      const needsApproval = discount > limit;             // the rest waits for an Administrator
      const total = Math.round(Number(p.recordset[0].price) * quantity - applied);
      if (advance > total) throw new AppError(400, "Advance cannot exceed the order total.");

      const ins = await request()
        .input("total", sql.Int, total).input("advance", sql.Int, advance)
        .input("discount", sql.Decimal(10, 2), applied).input("qty", sql.Int, quantity)
        .input("item", sql.Int, itemId).input("cust", sql.Int, customerId).input("cons", sql.Int, consultantId)
        .query(`
          INSERT INTO CustomerOrder(OStatus, TotalAmount, AdvancePayment, Discount, Quantity, OrdersItem, CustomerID, ConsultantID)
          VALUES('Active', @total, @advance, @discount, @qty, @item, @cust, @cons);
          SELECT SCOPE_IDENTITY() AS id;`);   // trigger: reserves vehicle / deducts stock, or THROWs
      const orderId = ins.recordset[0].id;

      let approvalId = null;
      if (needsApproval)
        approvalId = await insertApproval(request, {
          action: `Approve discount on order #${orderId}`, type: "Discount", amount: Math.round(discount),
          requestedBy: consultantId, orderId,
          details: `Requested discount PKR ${discount} exceeds consultant limit PKR ${limit}`,
        });

      if (inquiryId)
        await request().input("iq", sql.Int, inquiryId)
          .query(`UPDATE Inquiry SET InquiryStatus = 'Booked' WHERE InquiryNum = @iq`);

      await request()
        .input("msg", sql.VarChar(100), `Booked item ${itemId} as order ${orderId} for customer ${customerId}`)
        .query(`INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg)`);

      return { orderId, total, discountApplied: applied, approvalId };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Active -> Delivery -> Delivered, or Cancelled. Vehicle status changes are enforced by trg_update_vehicle_status_on_order.
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!["Delivery", "Delivered", "Cancelled"].includes(status)) throw new AppError(400, "Invalid status.");
    const pool = await poolPromise;
    const result = await pool.request()
      .input("id", sql.Int, req.params.id)
      .input("status", sql.VarChar(44), status)
      .input("me", sql.Int, req.user?.id ?? null)
      .input("isAdmin", sql.Bit, req.user?.role === "Administrator")
      .query(`UPDATE CustomerOrder SET OStatus = @status WHERE OrderID = @id AND (@isAdmin = 1 OR ConsultantID = @me)`);
    if (result.rowsAffected[0] === 0) throw new AppError(404, "Order not found.");
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};