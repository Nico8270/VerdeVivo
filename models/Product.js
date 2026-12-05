// models/Product.js
const mongoose = require("mongoose");

const CATEGORIES = ["Papas", "Combos", "Salsas", "Bebidas"];

const sizeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true }, // "Chica", "Mediana", "Grande"
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 400 },
    // Precio base: se usa cuando el producto no tiene tamaños
    price: { type: Number, required: true, min: 0 },
    sizes: { type: [sizeSchema], default: [] },
    category: { type: String, enum: CATEGORIES, default: "Papas" },
    imageUrl: { type: String, trim: true },
    tags: { type: [String], default: [] }, // "Picante", "Más vendido", etc.
    isAvailable: { type: Boolean, default: true },
    stock: { type: Number, required: true, min: 0, default: 10 },
  },
  { timestamps: true }
);

// Devuelve el precio unitario según el tamaño elegido (o null si el tamaño no existe)
productSchema.methods.priceFor = function (sizeName) {
  if (!this.sizes || this.sizes.length === 0) return sizeName ? null : this.price;
  const size = this.sizes.find((s) => s.name === sizeName);
  return size ? size.price : null;
};

productSchema.statics.CATEGORIES = CATEGORIES;

module.exports = mongoose.model("Product", productSchema);
