// backend\server.js
import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import dotenv from "dotenv";
import {sql, poolPromise} from "./db.js"
import vehicleRoutes from "./routes/vehicleRoute.js"
import branchRoutes from "./routes/branchRoute.js"
import sparePartRoutes from "./routes/sparePartRoute.js"
import accessoryRoutes from "./routes/accessoryRoute.js"
import approvalRoutes from "./routes/approval.route.js"
import auditRoutes from "./routes/audit.route.js"
import financeRoutes from "./routes/finance.route.js"
import inquiryRoutes from "./routes/inquiry.route.js"
import inventoryRoutes from "./routes/inventory.route.js"
import orderRoutes from "./routes/order.route.js"
import reportRoutes from "./routes/report.route.js"
import transferRoutes from "./routes/transfer.route.js"
import userRoutes from "./routes/user.route.js"
import catalogRouter from "./routes/catalog.route.js";
import workshopRoutes from "./routes/workshop.route.js"
import authRouter from "./routes/auth.route.js";
import salesRoutes from "./routes/sale.route.js"
import { requireAuth } from "./middleware/auth.js";
import adminRoutes from "./routes/admin.route.js"

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(bodyParser.json());


const PORT = process.env.PORT || 5000;

app.listen(PORT, ()=> console.log('Server is running on ', process.env.PORT) );

app.use("/api/vehicles",  vehicleRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/spareParts", sparePartRoutes);
app.use("/api/accessories", accessoryRoutes);
app.use("/api/approvals", requireAuth, approvalRoutes)
app.use("/api/finance", requireAuth,financeRoutes)
app.use("/api/audit", requireAuth, auditRoutes)
app.use("/api/inventory", requireAuth, inventoryRoutes)
app.use("/api/inquiries", requireAuth, inquiryRoutes)
app.use("/api/orders", requireAuth, orderRoutes)
app.use("/api/reports", requireAuth, reportRoutes)
app.use("/api/transfers", requireAuth, transferRoutes)
app.use("/api/users", requireAuth, userRoutes)
app.use("/api/workshops", requireAuth, workshopRoutes)
app.use("/api/auth", authRouter);
app.use("/api/catalog", catalogRouter);
app.use("/api/sales", salesRoutes);

app.use("/api/admin", adminRoutes);