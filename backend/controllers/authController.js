// backend/controllers/authController.js
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { poolPromise } from "./../db.js";
import { sql, runTx, sendError, AppError } from "../utils/dbHelpers.js";

// Pwd is stored as  salt$SHA2_256(salt + password)  in upper-case hex (see DML)
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) throw new AppError(400, "Email and password are required.");

    const pool = await poolPromise;
    const result = await pool.request()
      .input("email", sql.VarChar(55), email)
            .query(`SELECT UserID, UserName, UserRole, Pwd FROM AppUser WHERE Email = @email AND IsActive = 1`);

    const u = result.recordset[0];
    const [salt, hash] = (u?.Pwd ?? "$").split("$");
    const ok = u && crypto.createHash("sha256").update(salt + password).digest("hex").toUpperCase() === hash;
    if (!ok) throw new AppError(401, "Invalid email or password.");
    await pool.request().input("msg", sql.VarChar(100), `User login: ${u.UserName} (${u.UserRole})`)
    .query(`INSERT INTO AuditLog(ActionType, LAction) VALUES('Other', @msg)`);


    const user = { id: u.UserID, name: u.UserName, role: u.UserRole };
    const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "8h" });
    res.json({ success: true, data: { user, token } });
  } catch (error) {
    sendError(res, error);
  }
};

// Customer self-registration: AppUser + Customer rows in ONE transaction, then logs the user in.
// body: { name, email, password, cnic, phone? }
export const register = async (req, res) => {
  try {
    const name = String(req.body.name ?? "").trim();
    const email = String(req.body.email ?? "").trim().toLowerCase();
    const password = String(req.body.password ?? "");
    const cnic = String(req.body.cnic ?? "").replace(/\D/g, "");     // "12345-1234567-1" -> 13 digits
    const phone = String(req.body.phone ?? "").trim();

    if (name.length < 2 || name.length > 55) throw new AppError(400, "Name must be 2-55 characters.");
    if (email.length > 55 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, "Enter a valid email address.");
    if (password.length < 8) throw new AppError(400, "Password must be at least 8 characters.");
    if (!/^\d{13}$/.test(cnic)) throw new AppError(400, "CNIC must be 13 digits.");
    if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) throw new AppError(400, "Enter a valid phone number.");

    const user = await runTx(async ({ request }) => {
      const dup = await request()
        .input("email", sql.VarChar(55), email).input("cnic", sql.VarChar(13), cnic)
        .query(`SELECT 1 FROM AppUser WITH (UPDLOCK, HOLDLOCK) WHERE Email = @email OR CNIC = @cnic`);
      if (dup.recordset.length) throw new AppError(409, "An account with this email or CNIC already exists.");

      // same scheme as the DML data and login():  salt$SHA256(salt + password), upper-case hex
      const salt = crypto.randomBytes(8).toString("hex").toUpperCase();
      const pwd = `${salt}$${crypto.createHash("sha256").update(salt + password).digest("hex").toUpperCase()}`;

      const ins = await request()
        .input("cnic", sql.VarChar(13), cnic).input("name", sql.VarChar(55), name)
        .input("phone", sql.VarChar(55), phone || null).input("email", sql.VarChar(55), email)
        .input("pwd", sql.VarChar(200), pwd)
        .query(`INSERT INTO AppUser(CNIC, UserName, Phone, Email, UserRole, Pwd)
                VALUES(@cnic, @name, @phone, @email, 'Customer', @pwd);
                SELECT SCOPE_IDENTITY() AS id;`);
      const id = ins.recordset[0].id;

      await request().input("id", sql.Int, id).input("cnic", sql.VarChar(13), cnic)
        .query(`INSERT INTO Customer(CustomerID, CNIC) VALUES(@id, @cnic)`);
      return { id, name, role: "Customer" };
    });

    const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "8h" });
    res.status(201).json({ success: true, data: { user, token } });
  } catch (error) {
    sendError(res, error);
  }
};