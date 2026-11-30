import { poolPromise } from "../db.js";

export const getAllBranches = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(
      "SELECT BranchID AS id, BranchName AS name FROM Branch");
    res.json({ success: true, data: result.recordset });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}