// backend\models\consultantModel.js
import mongoose from 'mongoose';

const inquirySchema = new mongoose.Schema(
  {
    preferredShowroomBranch: {type: String, required: true},
    inquiryType: { type: String, required: true, trim: true },
    carModel: { type: String, required: true, trim: true },
    carVariant: {type: Number, required: true}, 
    timeInquiry: {type: Number, required: true},
    status: {type: String, enum: ["New", "Contacted", "Test Drive", "Negotiation", "Booked", "Delivered / Lost"], required: true}
  },
  { timestamps: true }
);
const inquiry = mongoose.model("inquiry", inquirySchema);

export default inquiry;