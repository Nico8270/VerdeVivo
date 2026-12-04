const mongoose = require("mongoose");
const { Schema } = mongoose;

const STATUSES = [
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PREPARACION",
  "EN_RUTA",
  "FINALIZADO",
  "CANCELADO",
];

const orderItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: String,
    size: String,
    price: Number,
    quantity: Number,
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    sessionId: { type: String, required: true, index: true },
    items: [orderItemSchema],
    total: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: "PENDIENTE" },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, required: true, trim: true },
    customerAddress: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

orderSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model("Order", orderSchema);
