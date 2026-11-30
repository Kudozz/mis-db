// backend\controllers\vehicleController.js
import {poolPromise} from "./../db.js"

export const getVehicles = async (req, res) => {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT TOP (100) ItemID AS id, VIN AS vin, BranchName AS branch,
             Make AS make, VModel AS model, Variant AS variant,
             LaunchYear as launchYear, VehicleType as vehicleType, Color as color,
             BasePrice as basePrice
      FROM CustomerVehiclesView
      ORDER BY ItemID`);
    res.json({ success: true, data: result.recordset });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
























import mongoose from "mongoose";
import Vehicle from "../models/vehicle.model.js";



// const badId = (res) =>
//   res.status(400).json({ success: false, message: "Invalid ID" });

// // GET /api/vehicles
// export const getVehicles = async (req, res) => {
//   try {
//     const vehicles = await Vehicle.find().sort({ createdAt: -1 });
//     res.status(200).json({ success: true, data: vehicles });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // GET /api/vehicles/:id
// export const getVehicleById = async (req, res) => {
//   const { id } = req.params;
//   if (!mongoose.Types.ObjectId.isValid(id)) return badId(res);
//   try {
//     const vehicle = await Vehicle.findById(id);
//     if (!vehicle)
//       return res.status(404).json({ success: false, message: "Not found" });
//     res.status(200).json({ success: true, data: vehicle });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // POST /api/vehicles
// export const createVehicle = async (req, res) => {
//   try {
//     const vehicle = await Vehicle.create(req.body);
//     res.status(201).json({ success: true, data: vehicle });
//   } catch (err) {
//     res.status(400).json({ success: false, message: err.message });
//   }
// };

// // PUT /api/vehicles/:id
// export const updateVehicle = async (req, res) => {
//   const { id } = req.params;
//   if (!mongoose.Types.ObjectId.isValid(id)) return badId(res);
//   try {
//     const vehicle = await Vehicle.findByIdAndUpdate(id, req.body, {
//       new: true,
//       runValidators: true,
//     });
//     if (!vehicle)
//       return res.status(404).json({ success: false, message: "Not found" });
//     res.status(200).json({ success: true, data: vehicle });
//   } catch (err) {
//     res.status(400).json({ success: false, message: err.message });
//   }
// };

// // DELETE /api/vehicles/:id
// export const deleteVehicle = async (req, res) => {
//   const { id } = req.params;
//   if (!mongoose.Types.ObjectId.isValid(id)) return badId(res);
//   try {
//     const vehicle = await Vehicle.findByIdAndDelete(id);
//     if (!vehicle)
//       return res.status(404).json({ success: false, message: "Not found" });
//     res.status(200).json({ success: true, message: "Deleted" });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // PUT /api/vehicles/vin/:vin/status   body: { status }
// export const setStatusByVin = async (req, res) => {
//   try {
//     const vehicle = await Vehicle.findOneAndUpdate(
//       { vin: req.params.vin.toUpperCase() },
//       { status: req.body.status },
//       { new: true, runValidators: true }
//     );
//     if (!vehicle)
//       return res.status(404).json({ success: false, message: "Vehicle not found" });
//     res.status(200).json({ success: true, data: vehicle });
//   } catch (err) {
//     res.status(400).json({ success: false, message: err.message });
//   }
// };
