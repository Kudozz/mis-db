import { poolPromise } from "../db.js";

export const getAccessories = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(
      `SELECT 
      ItemID AS id,
      AccName AS name, Price as price, Color as color, Dimensions as dimensions,
      StockQty as stock, AccDescription as description FROM Accessory`);
    res.json({ success: true, data: result.recordset });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}