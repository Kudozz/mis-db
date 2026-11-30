// backend\models\sparePartModel.js
import mongoose from 'mongoose';

const sparePartSchema = new mongoose.Schema(
  {
    id: {type: Number, required: true},
    name: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    price: {type: Number, required: true}, 
    stock: {type: Number, required: true},
    type: {type: String, required: true}
  },
  { timestamps: true }
);
const sparePart = mongoose.model("sparePart", sparePartSchema);

export default sparePart;