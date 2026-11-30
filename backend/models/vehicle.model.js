// backend\models\vehicle.model.js
import mongoose from "mongoose";

export const STATUSES = ["Available", "Reserved", "Sold", "Delivered"];

const vehicleSchema = new mongoose.Schema(
  {
    vin: { type: String, required: true, unique: true, trim: true, uppercase: true },
    branch: { type: String, required: true, trim: true },
    make: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    variant: { type: String, default: "", trim: true },
    status: { type: String, enum: STATUSES, default: "Available" },
    image: { type: String, default: "" }, // optional, used by the card
  },
  { timestamps: true }
);

const Vehicle = mongoose.model("Vehicle", vehicleSchema);
export default Vehicle;
