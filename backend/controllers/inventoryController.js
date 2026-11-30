// backend/controllers/inventoryController.js
import { poolPromise } from "./../db.js";
import { sql, applyFilters, parseLimit, sendError } from "../utils/dbHelpers.js";

// Inventory Manager / Admin only: ImInventoryView exposes PurchaseCost.
// ?branchId=3&itemType=Spare Part&stock=Low Stock
export const getInventory = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      branchId: ["BranchID", sql.Int],
      itemType: ["ItemType", sql.VarChar(30)],
      stock: ["LowStock", sql.VarChar(20)],
    });
    const result = await request.query(`
      SELECT TOP (@limit) ItemID AS id, ItemType AS itemType, BranchID AS branchId, DateAcquired AS dateAcquired,
             PurchaseCost AS purchaseCost, ItemName AS name, ItemDetails AS details,
             StockQty AS stockQty, VehicleStatus AS vehicleStatus, LowStock AS lowStock
      FROM ImInventoryView ${where}
      ORDER BY ItemID`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};