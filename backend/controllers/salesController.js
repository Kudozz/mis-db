// backend/controllers/salesController.js — everything here is scoped to the logged-in consultant
import { poolPromise } from "./../db.js";
import { sql, getConsultantBranch, sendError, AppError } from "../utils/dbHelpers.js";
import { queryCatalog } from "../utils/catalog.js";

export const getSalesProfile = async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().input("id", sql.Int, req.user.id).query(`
      SELECT sc.ConsID AS id, u.UserName AS name, sc.Specialisation AS specialisation, sc.Available AS available,
             sc.DiscountLimit AS discountLimit, sc.AssignedBranch AS branchId, b.BranchName AS branch
      FROM SaleConsultant sc
      JOIN AppUser u ON u.UserID = sc.ConsID
      LEFT JOIN Branch b ON b.BranchID = sc.AssignedBranch
      WHERE sc.ConsID = @id`);
    if (!r.recordset.length) throw new AppError(404, "Consultant record not found.");
    res.json({ success: true, data: r.recordset[0] });
  } catch (error) { sendError(res, error); }
};

// Stock of the consultant's OWN branch, every status. Purchase cost / margin are never selected.
// ?search=&status=&make=&model=&variant=&color=&vehicleType=&minPrice=&maxPrice=&sort=&page=&limit=
export const getBranchVehicles = async (req, res) => {
  try {
    const branchId = (await getConsultantBranch(req.user.id)) ?? 0;
    const scoped = { query: { ...req.query, branchId: String(branchId) } };   // client cannot choose another branch
    const data = await queryCatalog(scoped, {
      select: `v.ItemID AS id, v.VIN AS vin, v.Make AS make, v.VModel AS model, v.Variant AS variant, v.LaunchYear AS launchYear,
               v.VehicleType AS vehicleType, v.Color AS color, v.BasePrice AS basePrice, v.VehicleStatus AS status,
               i.BranchID AS branchId, b.BranchName AS branch`,
      from: `Vehicle v JOIN Inventory i ON i.ItemID = v.ItemID JOIN Branch b ON b.BranchID = i.BranchID`,
      spec: {
        branchId: ["i.BranchID", sql.Int], status: ["v.VehicleStatus", sql.VarChar(55)], make: ["v.Make", sql.VarChar(55)],
        model: ["v.VModel", sql.VarChar(55)], variant: ["v.Variant", sql.VarChar(55)], color: ["v.Color", sql.VarChar(55)],
        vehicleType: ["v.VehicleType", sql.VarChar(55)],
        minPrice: ["v.BasePrice", sql.Int, ">="], maxPrice: ["v.BasePrice", sql.Int, "<="],
      },
      searchExpr: "CONCAT(v.Make, ' ', v.VModel, ' ', v.Variant, ' ', v.Color, ' ', v.VIN)",
      sorts: { newest: "v.LaunchYear DESC, v.ItemID", price_asc: "v.BasePrice, v.ItemID", price_desc: "v.BasePrice DESC, v.ItemID",
               name: "v.Make, v.VModel, v.Variant, v.ItemID" },
      defaultSort: "newest",
    });
    res.json({ success: true, data });
  } catch (error) { sendError(res, error); }
};

// Historical sales performance of the logged-in consultant
export const getPerformance = async (req, res) => {
  try {
    const pool = await poolPromise;
    const q = text => pool.request().input("id", sql.Int, req.user.id).query(text).then(r => r.recordset);
    const [orders, leads, months] = await Promise.all([
      q(`SELECT COUNT(*) AS orders,
                SUM(CASE WHEN OStatus IN ('Delivery','Delivered') THEN 1 ELSE 0 END) AS sold,
                SUM(CASE WHEN OStatus = 'Cancelled' THEN 1 ELSE 0 END) AS cancelled,
                SUM(CASE WHEN OStatus IN ('Delivery','Delivered') THEN CAST(TotalAmount AS BIGINT) ELSE 0 END) AS revenue
         FROM CustomerOrder WHERE ConsultantID = @id`),
      q(`SELECT COUNT(*) AS total,
                SUM(CASE WHEN InquiryStatus = 'Delivered' THEN 1 ELSE 0 END) AS delivered,
                SUM(CASE WHEN InquiryStatus = 'Lost' THEN 1 ELSE 0 END) AS lost,
                SUM(CASE WHEN InquiryStatus NOT IN ('Delivered','Lost') THEN 1 ELSE 0 END) AS open_,
                AVG(CAST(DATEDIFF(DAY, TimeInquired, DateAssignedConsultant) AS FLOAT)) AS avgDaysToAssign
         FROM Inquiry WHERE AssignedConsultant = @id`),
      q(`SELECT CONVERT(CHAR(7), OrderDate, 120) AS month, COUNT(*) AS orders, SUM(CAST(TotalAmount AS BIGINT)) AS revenue
         FROM CustomerOrder
         WHERE ConsultantID = @id AND OStatus IN ('Delivery','Delivered')
           AND OrderDate >= DATEADD(MONTH, -11, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1))
         GROUP BY CONVERT(CHAR(7), OrderDate, 120) ORDER BY month`),
    ]);
    const o = orders[0], l = leads[0];
    const closed = (l.delivered ?? 0) + (l.lost ?? 0);
    res.json({ success: true, data: {
      orders: o.orders ?? 0, sold: o.sold ?? 0, cancelled: o.cancelled ?? 0, revenue: Number(o.revenue ?? 0),
      leads: l.total ?? 0, openLeads: l.open_ ?? 0, deliveredLeads: l.delivered ?? 0, lostLeads: l.lost ?? 0,
      conversion: closed ? Math.round(((l.delivered ?? 0) / closed) * 100) : null,     // % of closed leads that were delivered
      avgDaysToAssign: l.avgDaysToAssign === null ? null : Number(l.avgDaysToAssign.toFixed(1)),
      months: months.map(m => ({ month: m.month, orders: m.orders, revenue: Number(m.revenue) })),
    } });
  } catch (error) { sendError(res, error); }
};

// body: { available: 'Available' | 'Unavailable' }
export const setAvailability = async (req, res) => {
  try {
    const { available } = req.body;
    if (!["Available", "Unavailable"].includes(available)) throw new AppError(400, "Invalid availability.");
    const pool = await poolPromise;
    await pool.request().input("id", sql.Int, req.user.id).input("a", sql.VarChar(20), available)
      .query(`UPDATE SaleConsultant SET Available = @a WHERE ConsID = @id`);
    res.json({ success: true });
  } catch (error) { sendError(res, error); }
};