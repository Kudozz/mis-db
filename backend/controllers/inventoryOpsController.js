// backend/controllers/inventoryOpsController.js — Inventory Manager (sees purchase cost; never exposed to consultants/customers)
import { poolPromise } from "../db.js";
import { sql, runTx, sendError, AppError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";
import { insertApproval } from "../utils/approvals.js";

const PART_LOW = 5;            // same thresholds as ImInventoryView
const ACCESSORY_LOW = 10;
const LARGE_PROCUREMENT = 1000000;   // same rule as the finance expense form
const MAX_AMOUNT = 2000000000;       // TransactionRec.Amount is an INT

const num = v => (v === undefined || v === null || v === "" ? NaN : Math.round(Number(v)));
const text = (v, max) => String(v ?? "").trim().slice(0, max);

// ---------------------------------------------------------------- lists (paginated, filterable)

// ?search= &branchId= &status= &make= &model= &variant= &color= &vehicleType= &minPrice= &maxPrice= &sort=newest|oldest|price_asc|price_desc|name
export const listVehicles = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `v.ItemID AS id, v.VIN AS vin, v.Make AS make, v.VModel AS model, v.Variant AS variant, v.LaunchYear AS launchYear,
               v.VehicleType AS vehicleType, v.Color AS color, v.BasePrice AS basePrice, v.VehicleStatus AS status,
               i.PurchaseCost AS purchaseCost, i.DateAcquired AS dateAcquired, DATEDIFF(DAY, i.DateAcquired, GETDATE()) AS ageDays,
               i.BranchID AS branchId, b.BranchName AS branch`,
      from: `Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], status: ["v.VehicleStatus", sql.VarChar(55)], make: ["v.Make", sql.VarChar(55)],
        model: ["v.VModel", sql.VarChar(55)], variant: ["v.Variant", sql.VarChar(55)], color: ["v.Color", sql.VarChar(55)],
        vehicleType: ["v.VehicleType", sql.VarChar(55)],
        minPrice: ["v.BasePrice", sql.Int, ">="], maxPrice: ["v.BasePrice", sql.Int, "<="],
      },
      searchExpr: "CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant, ' ', v.Color, ' ', v.VIN)",
      sorts: { newest: "i.DateAcquired DESC, v.ItemID", oldest: "i.DateAcquired, v.ItemID", price_asc: "v.BasePrice, v.ItemID",
               price_desc: "v.BasePrice DESC, v.ItemID", name: "v.Make, v.VModel, v.Variant, v.ItemID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// issued = on jobs not finished yet, consumed = on finished jobs, sold = customer orders (not cancelled)
// ?search= &branchId= &type= &model= &minStock= &maxStock= &sort=name|stock_asc|stock_desc|price_asc|price_desc
export const listParts = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `sp.ItemID AS id, sp.SparePartName AS name, sp.SparePartType AS type, sp.SparePartModel AS model, sp.Price AS price,
               sp.Stock AS stock, i.PurchaseCost AS purchaseCost, i.BranchID AS branchId, b.BranchName AS branch,
               (SELECT ISNULL(SUM(u.Qty), 0) FROM JobUsesPart u JOIN Job j ON j.JobID = u.JobID
                 WHERE u.SparePartID = sp.ItemID AND j.JobStatus <> 'Done') AS issued,
               (SELECT ISNULL(SUM(u.Qty), 0) FROM JobUsesPart u JOIN Job j ON j.JobID = u.JobID
                 WHERE u.SparePartID = sp.ItemID AND j.JobStatus = 'Done') AS consumed,
               (SELECT ISNULL(SUM(o.Quantity), 0) FROM CustomerOrder o
                 WHERE o.OrdersItem = sp.ItemID AND o.OStatus <> 'Cancelled') AS sold`,
      from: `SparePart sp JOIN Inventory i ON i.ItemID = sp.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], type: ["sp.SparePartType", sql.VarChar(55)], model: ["sp.SparePartModel", sql.VarChar(55)],
        minStock: ["sp.Stock", sql.Int, ">="], maxStock: ["sp.Stock", sql.Int, "<="],
      },
      searchExpr: "CONCAT(sp.SparePartName, ' ', sp.SparePartType, ' ', sp.SparePartModel)",
      sorts: { name: "sp.SparePartName, sp.ItemID", stock_asc: "sp.Stock, sp.ItemID", stock_desc: "sp.Stock DESC, sp.ItemID",
               price_asc: "sp.Price, sp.ItemID", price_desc: "sp.Price DESC, sp.ItemID" },
      defaultSort: "name",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const listAccessories = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `a.ItemID AS id, a.AccName AS name, a.AccType AS type, a.Color AS color, a.Price AS price, a.StockQty AS stock,
               i.PurchaseCost AS purchaseCost, i.BranchID AS branchId, b.BranchName AS branch,
               (SELECT ISNULL(SUM(o.Quantity), 0) FROM CustomerOrder o
                 WHERE o.OrdersItem = a.ItemID AND o.OStatus <> 'Cancelled') AS sold`,
      from: `Accessory a JOIN Inventory i ON i.ItemID = a.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], type: ["a.AccType", sql.VarChar(55)], color: ["a.Color", sql.VarChar(55)],
        minStock: ["a.StockQty", sql.Int, ">="], maxStock: ["a.StockQty", sql.Int, "<="],
      },
      searchExpr: "CONCAT(a.AccName, ' ', a.AccType, ' ', a.Color)",
      sorts: { name: "a.AccName, a.ItemID", stock_asc: "a.StockQty, a.ItemID", stock_desc: "a.StockQty DESC, a.ItemID",
               price_asc: "a.Price, a.ItemID", price_desc: "a.Price DESC, a.ItemID" },
      defaultSort: "name",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Reserve -> sold -> delivery tracking: vehicles currently allocated to an open order
// ?branchId= &status=Reserved|Sold &search= &sort=oldest|newest
export const listAllocations = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `v.ItemID AS id, v.VIN AS vin, CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant) AS vehicle, v.VehicleStatus AS status,
               b.BranchName AS branch, o.OrderID AS orderId, o.OStatus AS orderStatus, cu.UserName AS customer, co.UserName AS consultant,
               o.OrderDate AS orderDate, DATEDIFF(DAY, o.OrderDate, GETDATE()) AS daysAllocated`,
      from: `Vehicle v
             JOIN Inventory i ON i.ItemID = v.ItemID
             JOIN Branch b ON b.BranchID = i.BranchID
             JOIN CustomerOrder o ON o.OrdersItem = v.ItemID AND o.OStatus IN ('Active', 'Delivery')
             LEFT JOIN AppUser cu ON cu.UserID = o.CustomerID
             LEFT JOIN AppUser co ON co.UserID = o.ConsultantID`,
      spec: { branchId: ["i.BranchID", sql.Int], status: ["v.VehicleStatus", sql.VarChar(55)] },
      searchExpr: "CONCAT(v.Make, ' ', v.VModel, ' ', v.VIN, ' ', cu.UserName)",
      sorts: { oldest: "o.OrderDate, o.OrderID", newest: "o.OrderDate DESC, o.OrderID" },
      defaultSort: "oldest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- dashboard numbers

export const getSummary = async (req, res) => {
  try {
    const pool = await poolPromise;
    const [totals, byBranch] = await Promise.all([
      pool.request().query(`
        SELECT (SELECT COUNT(*) FROM Vehicle) AS vehicles,
               (SELECT COUNT(*) FROM Vehicle WHERE VehicleStatus = 'Available') AS available,
               (SELECT COUNT(*) FROM SparePart) AS spareLines, (SELECT ISNULL(SUM(Stock), 0) FROM SparePart) AS spareUnits,
               (SELECT COUNT(*) FROM Accessory) AS accessoryLines, (SELECT ISNULL(SUM(StockQty), 0) FROM Accessory) AS accessoryUnits,
               (SELECT COUNT(*) FROM SparePart WHERE Stock < ${PART_LOW}) AS lowParts,
               (SELECT COUNT(*) FROM Accessory WHERE StockQty < ${ACCESSORY_LOW}) AS lowAccessories,
               (SELECT ISNULL(SUM(CAST(i.PurchaseCost AS BIGINT)), 0) FROM Inventory i JOIN Vehicle v ON v.ItemID = i.ItemID
                 WHERE v.VehicleStatus = 'Available') AS stockValue,
               (SELECT ISNULL(SUM(u.Qty), 0) FROM JobUsesPart u JOIN Job j ON j.JobID = u.JobID WHERE j.JobStatus <> 'Done') AS partsIssued,
               (SELECT ISNULL(SUM(u.Qty), 0) FROM JobUsesPart u JOIN Job j ON j.JobID = u.JobID WHERE j.JobStatus = 'Done') AS partsConsumed`),
      pool.request().query(`
        SELECT b.BranchID AS branchId, b.BranchName AS branch, v.VehicleStatus AS status, COUNT(*) AS count
        FROM Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID
        GROUP BY b.BranchID, b.BranchName, v.VehicleStatus ORDER BY b.BranchID`),
    ]);
    res.json({ success: true, data: { ...totals.recordset[0], stockValue: Number(totals.recordset[0].stockValue), statusByBranch: byBranch.recordset } });
  } catch (error) { sendError(res, error); }
};

// Threshold alerts: low parts, low accessories, popular models running out of available cars at a branch
// ?modelThreshold=2  (alert when a popular model has this many or fewer Available cars at a branch)
export const getAlerts = async (req, res) => {
  try {
    const n = parseInt(req.query.modelThreshold, 10);
    const threshold = Number.isInteger(n) ? Math.min(Math.max(n, 0), 10) : 2;
    const pool = await poolPromise;
    const [parts, accessories, models] = await Promise.all([
      pool.request().query(`
        SELECT TOP (100) sp.ItemID AS id, sp.SparePartName AS name, sp.SparePartType AS type, sp.SparePartModel AS model, sp.Stock AS stock,
               i.PurchaseCost AS purchaseCost, i.BranchID AS branchId, b.BranchName AS branch
        FROM SparePart sp JOIN Inventory i ON i.ItemID = sp.ItemID JOIN Branch b ON b.BranchID = i.BranchID
        WHERE sp.Stock < ${PART_LOW} ORDER BY sp.Stock, sp.ItemID`),
      pool.request().query(`
        SELECT TOP (100) a.ItemID AS id, a.AccName AS name, a.AccType AS type, a.StockQty AS stock,
               i.PurchaseCost AS purchaseCost, i.BranchID AS branchId, b.BranchName AS branch
        FROM Accessory a JOIN Inventory i ON i.ItemID = a.ItemID JOIN Branch b ON b.BranchID = i.BranchID
        WHERE a.StockQty < ${ACCESSORY_LOW} ORDER BY a.StockQty, a.ItemID`),
      pool.request().input("t", sql.Int, threshold).query(`
        WITH pop AS (
          SELECT TOP (10) v.Make, v.VModel
          FROM CustomerOrder o JOIN Vehicle v ON v.ItemID = o.OrdersItem
          WHERE o.OStatus <> 'Cancelled' GROUP BY v.Make, v.VModel ORDER BY COUNT(*) DESC),
        av AS (
          SELECT v.Make, v.VModel, i.BranchID FROM Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID WHERE v.VehicleStatus = 'Available')
        SELECT b.BranchID AS branchId, b.BranchName AS branch, p.Make AS make, p.VModel AS model, COUNT(av.BranchID) AS available
        FROM Branch b CROSS JOIN pop p
        LEFT JOIN av ON av.BranchID = b.BranchID AND av.Make = p.Make AND av.VModel = p.VModel
        GROUP BY b.BranchID, b.BranchName, p.Make, p.VModel
        HAVING COUNT(av.BranchID) <= @t
        ORDER BY COUNT(av.BranchID), b.BranchID`),
    ]);
    res.json({ success: true, data: { parts: parts.recordset, accessories: accessories.recordset, models: models.recordset, threshold } });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- adding stock

// Purchase of spare parts: transaction + PartPurchase; stock rises now, or after approval for large orders.
const procurePart = async (request, { partId, branchId, quantity, unitCost, userId }) => {
  const amount = quantity * unitCost;
  if (amount > MAX_AMOUNT) throw new AppError(400, "Order value is too large.");
  const large = amount >= LARGE_PROCUREMENT;
  const t = await request()
    .input("status", sql.VarChar(55), large ? "Pending" : "Completed").input("amount", sql.Int, amount)
    .input("user", sql.Int, userId).input("branch", sql.Int, branchId)
    .query(`INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForBranch)
            VALUES('Manufacture Procurement', @status, GETDATE(), @amount, 'Outbound', 'Procurement', @user, @branch);
            SELECT SCOPE_IDENTITY() AS id;`);
  const transactionId = t.recordset[0].id;
  await request().input("t", sql.Int, transactionId).input("q", sql.Int, quantity).input("u", sql.Int, unitCost).input("p", sql.Int, partId)
    .query(`INSERT INTO PartPurchase(TransactionID, Quantity, UnitCost, PartID) VALUES(@t, @q, @u, @p)`);
  let approvalId = null;
  if (large) {
    approvalId = await insertApproval(request, {
      action: "Approve manufacturer procurement", type: "Procurement", amount, requestedBy: userId, transactionId,
      details: `Restock ${quantity} x part #${partId}: PKR ${amount}`,
    });   // decideApproval adds the stock when it is approved
  } else {
    await request().input("q", sql.Int, quantity).input("p", sql.Int, partId)
      .query(`UPDATE SparePart SET Stock = Stock + @q WHERE ItemID = @p`);
  }
  return { transactionId, status: large ? "Pending" : "Completed", approvalId };
};

const accessoryPurchase = (request, { branchId, quantity, unitCost, userId }) =>
  request().input("amount", sql.Int, quantity * unitCost).input("user", sql.Int, userId).input("branch", sql.Int, branchId)
    .query(`INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForBranch)
            VALUES('Manufacture Procurement', 'Completed', GETDATE(), @amount, 'Outbound', 'Procurement', @user, @branch);
            SELECT SCOPE_IDENTITY() AS id;`).then(r => r.recordset[0].id);

// body: { vin, make, model, variant, color, launchYear, vehicleType, basePrice, purchaseCost, branchId }
export const addVehicle = async (req, res) => {
  try {
    const b = req.body;
    const vin = text(b.vin, 40).toUpperCase();
    const make = text(b.make, 55), model = text(b.model, 55), variant = text(b.variant, 55), color = text(b.color, 55);
    const launchYear = text(b.launchYear, 4);
    const basePrice = num(b.basePrice), purchaseCost = num(b.purchaseCost), branchId = num(b.branchId);
    
    if (!/^[A-Z0-9]{17}$/.test(vin)) 
      throw new AppError(400, "VIN must be exactly 17 letters or digits.");
    if (!make || !model || !variant || !color) 
      throw new AppError(400, "Make, model, variant and color are required.");
    if (!/^\d{4}$/.test(launchYear) || +launchYear < 1990 || +launchYear > new Date().getFullYear() + 1) 
      throw new AppError(400, "Enter a valid launch year.");
    if (!["New", "Used", "Trade-In"].includes(b.vehicleType)) 
      throw new AppError(400, "Invalid vehicle type.");
    if (!(basePrice > 0) || !(purchaseCost > 0) || purchaseCost > MAX_AMOUNT || basePrice > MAX_AMOUNT) 
      throw new AppError(400, "Enter a valid price and purchase cost.");
    if (!(branchId > 0)) 
      throw new AppError(400, "Choose a branch.");

    const data = await runTx(async ({ request }) => {
      const dup = await request().input("vin", sql.VarChar(17), vin).query(`SELECT 1 FROM Vehicle WITH (UPDLOCK, HOLDLOCK) WHERE VIN = @vin`);
      if (dup.recordset.length) throw new AppError(409, "A vehicle with this VIN already exists.");

      const inv = await request().input("branch", sql.Int, branchId).input("cost", sql.Int, purchaseCost)
        .query(`INSERT INTO Inventory(ItemType, BranchID, PurchaseCost) VALUES('Vehicle', @branch, @cost); SELECT SCOPE_IDENTITY() AS id;`);
      const id = inv.recordset[0].id;

      await request().input("id", sql.Int, id).input("vin", sql.VarChar(17), vin).input("color", sql.VarChar(55), color)
        .input("make", sql.VarChar(55), make).input("year", sql.VarChar(55), launchYear).input("price", sql.Int, basePrice)
        .input("variant", sql.VarChar(55), variant).input("model", sql.VarChar(55), model).input("type", sql.VarChar(55), b.vehicleType)
        .query(`INSERT INTO Vehicle(ItemID, VIN, VehicleStatus, Color, Make, LaunchYear, BasePrice, Variant, VModel, VehicleType)
                VALUES(@id, @vin, 'Available', @color, @make, @year, @price, @variant, @model, @type)`);

      // acquisition cost as a procurement transaction (same convention as the sample data).
      // Trade-ins are skipped: Finance records the valuation payout (Finance > Service & Trade-ins).
           // Trade-ins: Finance records the valuation payout (Finance > Service & Trade-ins)
      if (b.vehicleType !== "Trade-In") await request().input("type", sql.VarChar(55), b.vehicleType === "New" ? "Manufacture Procurement" : "Expense")
        .input("amount", sql.Int, purchaseCost).input("user", sql.Int, req.user.id).input("veh", sql.Int, id).input("branch", sql.Int, branchId)
        .query(`INSERT INTO TransactionRec(TransactionType, TStatus, TDate, Amount, Direction, Category, RecordedBy, ForVehicle, ForBranch)
                VALUES(@type, 'Completed', GETDATE(), @amount, 'Outbound', 'Procurement', @user, @veh, @branch)`);
      return { id };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// body: { name, type, model, price, quantity, unitCost, branchId }
export const addSparePart = async (req, res) => {
  try {
    const b = req.body;
    const name = text(b.name, 55), type = text(b.type, 55), model = text(b.model, 55);
    const price = Number(b.price), quantity = num(b.quantity), unitCost = num(b.unitCost), branchId = num(b.branchId);
    if (!name || !type || !model) throw new AppError(400, "Name, type and model are required.");
    if (!(price > 0) || !(unitCost > 0)) throw new AppError(400, "Enter a valid selling price and unit cost.");
    if (!Number.isInteger(quantity) || quantity < 0) throw new AppError(400, "Quantity must be 0 or more.");
    if (!(branchId > 0)) throw new AppError(400, "Choose a branch.");

    const data = await runTx(async ({ request }) => {
      const inv = await request().input("branch", sql.Int, branchId).input("cost", sql.Int, unitCost)
        .query(`INSERT INTO Inventory(ItemType, BranchID, PurchaseCost) VALUES('Spare Part', @branch, @cost); SELECT SCOPE_IDENTITY() AS id;`);
      const id = inv.recordset[0].id;
      await request().input("id", sql.Int, id).input("name", sql.VarChar(55), name).input("type", sql.VarChar(55), type)
        .input("model", sql.VarChar(55), model).input("price", sql.Decimal(10, 2), price)
        .query(`INSERT INTO SparePart(ItemID, SparePartName, SparePartType, SparePartModel, Price, Stock) VALUES(@id, @name, @type, @model, @price, 0)`);
      const purchase = quantity > 0 ? await procurePart(request, { partId: id, branchId, quantity, unitCost, userId: req.user.id }) : null;
      return { id, purchase };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// body: { name, type: 'Floor Mat'|'Alloy Rim'|'Dashcam', color, price, quantity, unitCost, description, dimensions, branchId }
export const addAccessory = async (req, res) => {
  try {
    const b = req.body;
    const name = text(b.name, 55), color = text(b.color, 55), description = text(b.description, 100), dimensions = text(b.dimensions, 55);
    const price = Number(b.price), quantity = num(b.quantity), unitCost = num(b.unitCost), branchId = num(b.branchId);
    if (!name) throw new AppError(400, "Name is required.");
    if (!["Floor Mat", "Alloy Rim", "Dashcam"].includes(b.type)) throw new AppError(400, "Invalid accessory type.");
    if (!(price > 0) || !(unitCost > 0)) throw new AppError(400, "Enter a valid selling price and unit cost.");
    if (!Number.isInteger(quantity) || quantity < 0) throw new AppError(400, "Quantity must be 0 or more.");
    if (quantity * unitCost > MAX_AMOUNT) throw new AppError(400, "Order value is too large.");
    if (!(branchId > 0)) throw new AppError(400, "Choose a branch.");

    const data = await runTx(async ({ request }) => {
      const inv = await request().input("branch", sql.Int, branchId).input("cost", sql.Int, unitCost)
        .query(`INSERT INTO Inventory(ItemType, BranchID, PurchaseCost) VALUES('Accessory', @branch, @cost); SELECT SCOPE_IDENTITY() AS id;`);
      const id = inv.recordset[0].id;
      await request().input("id", sql.Int, id).input("name", sql.VarChar(55), name).input("type", sql.VarChar(55), b.type)
        .input("price", sql.Decimal(10, 2), price).input("color", sql.VarChar(55), color || null).input("qty", sql.Int, quantity)
        .input("desc", sql.VarChar(100), description || null).input("dim", sql.VarChar(55), dimensions || null)
        .query(`INSERT INTO Accessory(ItemID, AccName, AccType, Price, Color, StockQty, AccDescription, Dimensions)
                VALUES(@id, @name, @type, @price, @color, @qty, @desc, @dim)`);
      if (quantity > 0) await accessoryPurchase(request, { branchId, quantity, unitCost, userId: req.user.id });
      return { id };
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Restock an existing spare part or accessory. body: { itemId, quantity, unitCost? (defaults to the item's purchase cost) }
// Spare-part orders of PKR 1,000,000 or more wait for approval; the stock is added when an administrator approves.
export const restock = async (req, res) => {
  try {
    const itemId = num(req.body.itemId), quantity = num(req.body.quantity);
    if (!(itemId > 0)) throw new AppError(400, "itemId is required.");
    if (!Number.isInteger(quantity) || quantity < 1) throw new AppError(400, "Quantity must be at least 1.");

    const data = await runTx(async ({ request }) => {
      const it = await request().input("id", sql.Int, itemId)
        .query(`SELECT ItemType, BranchID, PurchaseCost FROM Inventory WITH (UPDLOCK, ROWLOCK) WHERE ItemID = @id`);
      if (!it.recordset.length) throw new AppError(404, "Item not found.");
      const { ItemType, BranchID, PurchaseCost } = it.recordset[0];
      const unitCost = req.body.unitCost ? num(req.body.unitCost) : PurchaseCost;
      if (!(unitCost > 0)) throw new AppError(400, "Enter a valid unit cost.");
      const args = { branchId: BranchID, quantity, unitCost, userId: req.user.id };

      if (ItemType === "Spare Part") return procurePart(request, { partId: itemId, ...args });
      if (ItemType === "Accessory") {
        if (quantity * unitCost > MAX_AMOUNT) throw new AppError(400, "Order value is too large.");
        await request().input("id", sql.Int, itemId).input("q", sql.Int, quantity)
          .query(`UPDATE Accessory SET StockQty = StockQty + @q WHERE ItemID = @id`);
        const transactionId = await accessoryPurchase(request, args);
        return { transactionId, status: "Completed", approvalId: null };
      }
      throw new AppError(400, "Vehicles cannot be restocked; add the vehicle instead.");
    });
    res.status(201).json({ success: true, data });
  } catch (error) { sendError(res, error); }
};