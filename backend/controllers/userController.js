// backend/controllers/userController.js
import { poolPromise } from "./../db.js";
import { sql, applyFilters, parseLimit, currentUserId, sendError, AppError } from "../utils/dbHelpers.js";

// Admin only (contains CNIC). Never selects Pwd.
export const getUsers = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, { role: ["UserRole", sql.VarChar(55)] });
    const result = await request.query(`
      SELECT TOP (@limit) UserID AS id, UserName AS name, UserRole AS role, Phone AS phone, Email AS email, CNIC AS cnic
      FROM AdminUsersView ${where}
      ORDER BY UserID`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// For dropdowns / lead assignment. No CNIC.
export const getConsultants = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req));
    const where = applyFilters(request, req.query, {
      branchId: ["sc.AssignedBranch", sql.Int],
      available: ["sc.Available", sql.VarChar(20)],
    });
    const result = await request.query(`
      SELECT TOP (@limit) sc.ConsID AS id, u.UserName AS name, sc.Specialisation AS specialisation,
             sc.Available AS available, sc.DiscountLimit AS discountLimit,
             sc.AssignedBranch AS branchId, b.BranchName AS branch
      FROM SaleConsultant sc
      JOIN AppUser u ON u.UserID = sc.ConsID
      JOIN Branch b ON b.BranchID = sc.AssignedBranch
      ${where}
      ORDER BY sc.ConsID`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// Customer picker for booking forms. ?q=ahmed searches by name. CNIC deliberately not returned.
export const getCustomers = async (req, res) => {
  try {
    const pool = await poolPromise;
    const request = pool.request().input("limit", sql.Int, parseLimit(req)).input("isAdmin", sql.Bit, req.user?.role === "Administrator");
    let where = "";
    if (req.query.q) {
      request.input("q", sql.VarChar(60), `%${req.query.q}%`);
      where = "WHERE u.UserName LIKE @q";
    }
    const result = await request.query(`
      SELECT TOP (@limit) c.CustomerID AS id, u.UserName AS name,
      CASE WHEN @isAdmin = 1 THEN u.Phone ELSE CONCAT('*******', RIGHT(u.Phone, 4)) END AS phone,
      CASE WHEN @isAdmin = 1 THEN u.Email END AS email
      FROM Customer c
      JOIN AppUser u ON u.UserID = c.CustomerID
      ${where}
      ORDER BY c.CustomerID`);
    res.json({ success: true, data: result.recordset });
  } catch (error) { sendError(res, error); }
};

// ---------------------------------------------------------------- own profile (any logged-in user)
const maskCnic = (c) => (c ? "*".repeat(Math.max(c.length - 4, 0)) + c.slice(-4) : null);

const readProfile = async (id) => {
  const pool = await poolPromise;
  const r = await pool.request().input("id", sql.Int, id).query(
    `SELECT UserID AS id, UserName AS name, Phone AS phone, Email AS email, CNIC AS cnic, UserRole AS role
     FROM AppUser WHERE UserID = @id`);
  if (!r.recordset.length) throw new AppError(404, "User not found.");
  const u = r.recordset[0];
  return { ...u, cnic: maskCnic(u.cnic) };   // CNIC is never sent in full
};

export const getMe = async (req, res) => {
  try {
    const id = currentUserId(req);
    if (!id) throw new AppError(401, "User not identified.");
    res.json({ success: true, data: await readProfile(id) });
  } catch (error) { sendError(res, error); }
};

// body: { name, phone, email }  (CNIC and role cannot be changed here)
export const updateMe = async (req, res) => {
  try {
    const id = currentUserId(req);
    if (!id) throw new AppError(401, "User not identified.");
    const name = String(req.body.name ?? "").trim();
    const phone = String(req.body.phone ?? "").trim();
    const email = String(req.body.email ?? "").trim();
    if (name.length < 2 || name.length > 55) throw new AppError(400, "Name must be 2-55 characters.");
    if (!/^[0-9+\-\s]{7,20}$/.test(phone)) throw new AppError(400, "Enter a valid phone number.");
    if (email.length > 55 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, "Enter a valid email address.");

    const pool = await poolPromise;
    const taken = await pool.request().input("id", sql.Int, id).input("email", sql.VarChar(55), email)
      .query(`SELECT 1 FROM AppUser WHERE Email = @email AND UserID <> @id`);
    if (taken.recordset.length) throw new AppError(409, "That email is already used by another account.");

    await pool.request()
      .input("id", sql.Int, id).input("name", sql.VarChar(55), name)
      .input("phone", sql.VarChar(55), phone).input("email", sql.VarChar(55), email)
      .input("msg", sql.VarChar(100), `User ${id} updated their profile`)
      .query(`UPDATE AppUser SET UserName = @name, Phone = @phone, Email = @email WHERE UserID = @id;
              INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg);`);
    res.json({ success: true, data: await readProfile(id) });
  } catch (error) { sendError(res, error); }
};