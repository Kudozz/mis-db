// backend\controllers\sparePartController.js

import {poolPromise} from "./../db.js"


// Read all
export const getAllSpareParts =  async (req, res)=>{
    try {
      const pool = await poolPromise;
      const result = await pool.request().query(`
      SELECT TOP(10) ItemID, SparePartName AS name, SparePartType AS type,
       SparePartModel AS model, Stock AS stock, Price AS price
      FROM SparePart`);
      res.json({ success: true, 
        data: result.recordset });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
} ;
