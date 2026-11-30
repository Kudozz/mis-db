// backend/controllers/catalogController.js
// Customer-facing browse endpoints. Vehicles come from CustomerVehiclesView (Available only, no purchase cost);
// parts / accessories never select Inventory.PurchaseCost.
import { poolPromise } from "./../db.js";
import { sql, sendError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";

const DEC = sql.Decimal(10, 2);
const rowsOf = (pool, text) => pool.request().query(text).then((r) => r.recordset);
const valuesOf = (pool, text) => rowsOf(pool, text).then((rs) => rs.map((r) => r.v));
const BRANCHES = `SELECT BranchID AS id, BranchName AS name FROM Branch ORDER BY BranchID`;

// ?search=&branchId=&make=&model=&variant=&color=&vehicleType=&minPrice=&maxPrice=&sort=newest|price_asc|price_desc|name&page=&limit=
export const browseVehicles = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `ItemID AS id, VIN AS vin, Make AS make, VModel AS model, Variant AS variant, LaunchYear AS launchYear,
               VehicleType AS vehicleType, Color AS color, BasePrice AS basePrice, BranchID AS branchId, BranchName AS branch`,
      from: "CustomerVehiclesView",
      spec: {
        branchId: ["BranchID", sql.Int], make: ["Make", sql.VarChar(55)], model: ["VModel", sql.VarChar(55)],
        variant: ["Variant", sql.VarChar(55)], color: ["Color", sql.VarChar(55)], vehicleType: ["VehicleType", sql.VarChar(55)],
        minPrice: ["BasePrice", sql.Int, ">="], maxPrice: ["BasePrice", sql.Int, "<="],
      },
      searchExpr: "CONCAT(Make, ' ', VModel, ' ', Variant, ' ', Color, ' ', VIN)",
      sorts: {
        newest: "LaunchYear DESC, ItemID", price_asc: "BasePrice, ItemID", price_desc: "BasePrice DESC, ItemID",
        name: "Make, VModel, Variant, ItemID",
      },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const vehicleFilters = async (req, res) => {
  try {
    const pool = await poolPromise;
    const [branches, combos, colors, types, price] = await Promise.all([
      rowsOf(pool, BRANCHES),
      rowsOf(pool, `SELECT DISTINCT Make AS make, VModel AS model, Variant AS variant FROM CustomerVehiclesView ORDER BY Make, VModel, Variant`),
      valuesOf(pool, `SELECT DISTINCT Color AS v FROM CustomerVehiclesView WHERE Color IS NOT NULL ORDER BY Color`),
      valuesOf(pool, `SELECT DISTINCT VehicleType AS v FROM CustomerVehiclesView WHERE VehicleType IS NOT NULL ORDER BY VehicleType`),
      rowsOf(pool, `SELECT MIN(BasePrice) AS min, MAX(BasePrice) AS max FROM CustomerVehiclesView`),
    ]);
    res.json({ success: true, data: { branches, combos, colors, types, price: price[0] } });
  } catch (error) { sendError(res, error); }
};

// ?search=&branchId=&type=&model=&minPrice=&maxPrice=&minStock=1&sort=name|price_asc|price_desc
export const browseSpareParts = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `sp.ItemID AS id, sp.SparePartName AS name, sp.SparePartType AS type, sp.SparePartModel AS model,
               sp.Price AS price, sp.Stock AS stock, i.BranchID AS branchId, b.BranchName AS branch`,
      from: `SparePart sp JOIN Inventory i ON i.ItemID = sp.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], type: ["sp.SparePartType", sql.VarChar(55)], model: ["sp.SparePartModel", sql.VarChar(55)],
        minPrice: ["sp.Price", DEC, ">="], maxPrice: ["sp.Price", DEC, "<="], minStock: ["sp.Stock", sql.Int, ">="],
      },
      searchExpr: "CONCAT(sp.SparePartName, ' ', sp.SparePartType, ' ', sp.SparePartModel)",
      sorts: { name: "sp.SparePartName, sp.ItemID", price_asc: "sp.Price, sp.ItemID", price_desc: "sp.Price DESC, sp.ItemID" },
      defaultSort: "name",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const sparePartFilters = async (req, res) => {
  try {
    const pool = await poolPromise;
    const [branches, types, models, price] = await Promise.all([
      rowsOf(pool, BRANCHES),
      valuesOf(pool, `SELECT DISTINCT SparePartType AS v FROM SparePart WHERE SparePartType IS NOT NULL ORDER BY SparePartType`),
      valuesOf(pool, `SELECT DISTINCT SparePartModel AS v FROM SparePart WHERE SparePartModel IS NOT NULL ORDER BY SparePartModel`),
      rowsOf(pool, `SELECT MIN(Price) AS min, MAX(Price) AS max FROM SparePart`),
    ]);
    res.json({ success: true, data: { branches, types, models, price: price[0] } });
  } catch (error) { sendError(res, error); }
};

// ?search=&branchId=&type=&color=&minPrice=&maxPrice=&minStock=1&sort=name|price_asc|price_desc
export const browseAccessories = async (req, res) => {
  try {
    const data = await queryCatalog(req, {
      select: `a.ItemID AS id, a.AccName AS name, a.AccType AS type, a.Price AS price, a.Color AS color, a.StockQty AS stock,
               a.AccDescription AS description, a.Dimensions AS dimensions, i.BranchID AS branchId, b.BranchName AS branch`,
      from: `Accessory a JOIN Inventory i ON i.ItemID = a.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], type: ["a.AccType", sql.VarChar(55)], color: ["a.Color", sql.VarChar(55)],
        minPrice: ["a.Price", DEC, ">="], maxPrice: ["a.Price", DEC, "<="], minStock: ["a.StockQty", sql.Int, ">="],
      },
      searchExpr: "CONCAT(a.AccName, ' ', a.AccType, ' ', a.Color, ' ', a.AccDescription)",
      sorts: { name: "a.AccName, a.ItemID", price_asc: "a.Price, a.ItemID", price_desc: "a.Price DESC, a.ItemID" },
      defaultSort: "name",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

export const accessoryFilters = async (req, res) => {
  try {
    const pool = await poolPromise;
    const [branches, types, colors, price] = await Promise.all([
      rowsOf(pool, BRANCHES),
      valuesOf(pool, `SELECT DISTINCT AccType AS v FROM Accessory WHERE AccType IS NOT NULL ORDER BY AccType`),
      valuesOf(pool, `SELECT DISTINCT Color AS v FROM Accessory WHERE Color IS NOT NULL ORDER BY Color`),
      rowsOf(pool, `SELECT MIN(Price) AS min, MAX(Price) AS max FROM Accessory`),
    ]);
    res.json({ success: true, data: { branches, types, colors, price: price[0] } });
  } catch (error) { sendError(res, error); }
};