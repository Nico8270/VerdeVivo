// routes/productRoutes.js
const express = require("express");
const mongoose = require("mongoose");
const { body, param } = require("express-validator");
const Product = require("../models/Product");
const { auth, role } = require("../middleware/auth");
const { validate, asyncHandler } = require("../middleware/validate");

const router = express.Router();
const isAdmin = [auth, role("admin")];
const validId = [param("id").isMongoId().withMessage("ID inválido"), validate];

const productRules = (optional) => {
  const f = (chain) => (optional ? chain.optional() : chain);
  return [
    f(body("name")).trim().notEmpty().withMessage("Nombre requerido").isLength({ max: 80 }),
    f(body("price")).isFloat({ min: 0 }).withMessage("Precio inválido").toFloat(),
    f(body("stock")).isInt({ min: 0 }).withMessage("Stock inválido").toInt(),
    body("description").optional().trim().isLength({ max: 400 }),
    body("category").optional().isIn(Product.CATEGORIES).withMessage("Categoría inválida"),
    body("imageUrl")
      .optional({ values: "falsy" })
      .trim()
      .custom((v) => /^\/img\/[\w.-]+$/.test(v) || /^https?:\/\/\S+$/i.test(v))
      .withMessage("La imagen debe ser una URL http(s) o una ruta /img/..."),
    body("isAvailable").optional().isBoolean().toBoolean(),
    body("sizes").optional().isArray({ max: 5 }),
    body("sizes.*.name").trim().notEmpty().withMessage("Nombre de tamaño requerido"),
    body("sizes.*.price").isFloat({ min: 0 }).withMessage("Precio de tamaño inválido").toFloat(),
    body("tags").optional().isArray({ max: 5 }),
    body("tags.*").trim().isLength({ min: 1, max: 20 }),
    validate,
  ];
};

const pick = (b) => {
  const fields = ["name", "price", "stock", "description", "category", "imageUrl", "isAvailable", "sizes", "tags"];
  return Object.fromEntries(fields.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
};

// GET /api/products  (catálogo público, opcionalmente filtrado por ?category=)
router.get("/", async (req, res) => {
  try {
    const filter = {};
    if (req.query.category && Product.CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }
    const products = await Product.find(filter).sort({ name: 1 });
    // Ordenar por categoría según el orden del menú (Papas, Combos, Salsas, Bebidas)
    const order = (p) => Product.CATEGORIES.indexOf(p.category);
    products.sort((a, b) => order(a) - order(b));
    return res.json(products);
  } catch (err) {
    console.error("Error al listar productos:", err);
    return res.status(500).json({ error: "Error al obtener productos" });
  }
});

router.get("/categories", (req, res) => res.json(Product.CATEGORIES));

router.get("/:id", validId, asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ error: "Producto no encontrado" });
  return res.json(product);
}));

router.post("/", isAdmin, productRules(false), async (req, res) => {
  try {
    const product = await Product.create(pick(req.body));
    return res.status(201).json(product);
  } catch (err) {
    if (err instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("Error al crear producto:", err);
    return res.status(500).json({ error: "Error al crear producto" });
  }
});

router.put("/:id", isAdmin, validId, productRules(true), async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, pick(req.body), {
      new: true,
      runValidators: true,
    });
    if (!product) return res.status(404).json({ error: "Producto no encontrado" });
    return res.json(product);
  } catch (err) {
    if (err instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("Error al actualizar producto:", err);
    return res.status(500).json({ error: "Error al actualizar producto" });
  }
});

router.delete("/:id", isAdmin, validId, asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ error: "Producto no encontrado" });
  return res.json({ message: "Producto eliminado" });
}));

module.exports = router;
