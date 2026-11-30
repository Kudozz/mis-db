// backend/middleware/auth.js   (npm i jsonwebtoken; set JWT_SECRET in .env)
import jwt from "jsonwebtoken";

export const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, name, role }
    next();
  } catch {
    res.status(401).json({ success: false, message: "Not authenticated." });
  }
};

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role)
    ? next()
    : res.status(403).json({ success: false, message: "You do not have permission for this action." });

export const ROLE = {
  ADMIN: "Administrator", SALES: "Sales Consultant", WORKSHOP: "Workshop Manager",
  INVENTORY: "Inventory Manager", FINANCE: "Finance Officer", CUSTOMER: "Customer",
};