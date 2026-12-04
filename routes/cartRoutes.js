const express = require("express");
const { body } = require("express-validator");
const Cart = require("../models/Cart");
const Product = require("../models/Product");
const { session } = require("../middleware/session");
const { validate, asyncHandler } = require("../middleware/validate");

const router = express.Router();
router.use(session);

const MAX_PER_ITEM = 20;

// Construye la respuesta del carrito: quita productos borrados o sin stock y
// calcula precios y total en el servidor (el navegador no decide los precios).
async function cartView(cart) {
  await cart.populate("items.product");

  const before = cart.items.length;
  cart.items = cart.items.filter((i) => i.product && i.product.isAvailable);
  if (cart.items.length !== before) await cart.save();

  const items = cart.items.map((i) => {
    const unitPrice = i.product.priceFor(i.size || undefined) ?? i.product.price;
    return {
      productId: i.product._id,
      name: i.product.name,
      imageUrl: i.product.imageUrl,
      category: i.product.category,
      size: i.size,
      quantity: i.quantity,
      stock: i.product.stock,
      unitPrice,
      subtotal: unitPrice * i.quantity,
    };
  });

  return {
    items,
    count: items.reduce((a, i) => a + i.quantity, 0),
    total: items.reduce((a, i) => a + i.subtotal, 0),
  };
}

async function getCart(sessionId) {
  return (
    (await Cart.findOne({ sessionId })) ||
    (await Cart.create({ sessionId, items: [] }))
  );
}

const sameLine = (productId, size) => (i) =>
  i.product.toString() === productId && (i.size || "") === (size || "");

// GET /api/cart
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const cart = await getCart(req.sessionId);
    res.json(await cartView(cart));
  })
);

// POST /api/cart/item  { productId, size?, quantity, mode?: "set" | "add" }
router.post(
  "/item",
  [
    body("productId").isMongoId().withMessage("Producto inválido"),
    body("size").optional().isString().trim(),
    body("quantity").isInt({ min: 0, max: MAX_PER_ITEM }).withMessage(`La cantidad debe estar entre 0 y ${MAX_PER_ITEM}`).toInt(),
    body("mode").optional().isIn(["set", "add"]),
    validate,
  ],
  asyncHandler(async (req, res) => {
    const { productId, quantity } = req.body;
    const size = req.body.size || "";
    const mode = req.body.mode || "set";

    const product = await Product.findById(productId);
    if (!product || !product.isAvailable) {
      return res.status(404).json({ error: "Producto no disponible" });
    }
    if (product.priceFor(size || undefined) === null) {
      return res.status(400).json({ error: "Elige un tamaño válido" });
    }

    const cart = await getCart(req.sessionId);
    const index = cart.items.findIndex(sameLine(productId, size));
    const current = index >= 0 ? cart.items[index].quantity : 0;
    const next = mode === "add" ? current + quantity : quantity;

    // El stock es por producto, sumando todos sus tamaños en el carrito
    const otherLines = cart.items
      .filter((i, idx) => idx !== index && i.product.toString() === productId)
      .reduce((a, i) => a + i.quantity, 0);

    if (next + otherLines > product.stock) {
      return res.status(400).json({ error: `Solo quedan ${product.stock} unidades de ${product.name}` });
    }
    if (next > MAX_PER_ITEM) {
      return res.status(400).json({ error: `Máximo ${MAX_PER_ITEM} unidades por producto` });
    }

    if (next <= 0) {
      if (index >= 0) cart.items.splice(index, 1);
    } else if (index >= 0) {
      cart.items[index].quantity = next;
    } else {
      cart.items.push({ product: productId, size, quantity: next });
    }

    await cart.save();
    res.json(await cartView(cart));
  })
);

// DELETE /api/cart/item?productId=...&size=...
router.delete(
  "/item",
  asyncHandler(async (req, res) => {
    const productId = String(req.query.productId || "");
    const size = String(req.query.size || "");
    const cart = await getCart(req.sessionId);
    cart.items = cart.items.filter((i) => !sameLine(productId, size)(i));
    await cart.save();
    res.json(await cartView(cart));
  })
);

// DELETE /api/cart  (vaciar)
router.delete(
  "/",
  asyncHandler(async (req, res) => {
    const cart = await getCart(req.sessionId);
    cart.items = [];
    await cart.save();
    res.json(await cartView(cart));
  })
);

module.exports = router;
module.exports.cartView = cartView;
