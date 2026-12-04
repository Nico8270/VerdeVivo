const express = require("express");
const { body, param } = require("express-validator");

const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { auth, role } = require("../middleware/auth");
const { session } = require("../middleware/session");
const { validate, asyncHandler } = require("../middleware/validate");

const router = express.Router();
const isAdmin = [auth, role("admin")];
const validId = [param("id").isMongoId().withMessage("ID de pedido inválido"), validate];

// Estados que significan que el stock ya fue descontado
const PAID = ["CONFIRMADO", "EN_PREPARACION", "EN_RUTA", "FINALIZADO"];

// Vista pública del pedido (para seguimiento): sin teléfono ni dirección
const publicView = (o) => ({
  _id: o._id,
  status: o.status,
  total: o.total,
  items: o.items,
  customerName: o.customerName,
  createdAt: o.createdAt,
  updatedAt: o.updatedAt,
});

// Descuenta stock de forma segura: si algún producto no alcanza, devuelve lo
// ya descontado y lanza un error con un mensaje claro.
async function takeStock(items) {
  const qtyByProduct = new Map();
  for (const it of items) {
    const id = it.product.toString();
    qtyByProduct.set(id, (qtyByProduct.get(id) || 0) + it.quantity);
  }

  const done = [];
  for (const [id, qty] of qtyByProduct) {
    const updated = await Product.findOneAndUpdate(
      { _id: id, stock: { $gte: qty } },
      { $inc: { stock: -qty } }
    );
    if (!updated) {
      for (const [doneId, doneQty] of done) {
        await Product.updateOne({ _id: doneId }, { $inc: { stock: doneQty } });
      }
      const p = await Product.findById(id);
      const err = new Error(
        p ? `No queda stock suficiente de ${p.name}` : "Un producto del pedido ya no existe"
      );
      err.status = 409;
      throw err;
    }
    done.push([id, qty]);
  }
}

async function returnStock(items) {
  for (const it of items) {
    await Product.updateOne({ _id: it.product }, { $inc: { stock: it.quantity } });
  }
}

// ======================== CREAR PEDIDO ========================
router.post(
  "/",
  session,
  [
    body("customerName").trim().isLength({ min: 2, max: 60 }).withMessage("Ingresa tu nombre"),
    body("customerPhone").trim().matches(/^\+?[0-9 ]{8,15}$/).withMessage("Teléfono inválido"),
    body("customerAddress").trim().isLength({ min: 5, max: 120 }).withMessage("Ingresa una dirección válida"),
    body("notes").optional().trim().isLength({ max: 200 }),
    validate,
  ],
  asyncHandler(async (req, res) => {
    const { customerName, customerPhone, customerAddress, notes } = req.body;

    const cart = await Cart.findOne({ sessionId: req.sessionId }).populate("items.product");
    const lines = cart ? cart.items.filter((i) => i.product && i.product.isAvailable) : [];
    if (!lines.length) {
      return res.status(400).json({ error: "Tu carrito está vacío" });
    }

    const items = lines.map((i) => {
      const price = i.product.priceFor(i.size || undefined) ?? i.product.price;
      return {
        product: i.product._id,
        name: i.product.name,
        size: i.size,
        price,
        quantity: i.quantity,
      };
    });

    for (const it of items) {
      const p = lines.find((l) => l.product._id.equals(it.product)).product;
      const totalQty = items.filter((x) => x.product.equals(it.product)).reduce((a, x) => a + x.quantity, 0);
      if (totalQty > p.stock) {
        return res.status(409).json({ error: `Solo quedan ${p.stock} unidades de ${p.name}` });
      }
    }

    const order = await Order.create({
      sessionId: req.sessionId,
      items,
      total: items.reduce((acc, it) => acc + it.price * it.quantity, 0),
      customerName,
      customerPhone,
      customerAddress,
      notes,
    });

    return res.status(201).json(publicView(order));
  })
);

// ======================== LISTAR PEDIDOS (admin) ========================
router.get(
  "/",
  isAdmin,
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status && Order.STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json(orders);
  })
);

// ======================== SEGUIMIENTO ========================
router.get(
  "/:id",
  validId,
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
    return res.json(publicView(order));
  })
);

// Solo quien creó el pedido (misma sesión) puede pagarlo o cancelarlo
async function ownPendingOrder(req, res) {
  const order = await Order.findById(req.params.id);
  if (!order || order.sessionId !== req.sessionId) {
    res.status(404).json({ error: "Pedido no encontrado" });
    return null;
  }
  if (order.status !== "PENDIENTE") {
    res.status(400).json({ error: "Este pedido ya fue procesado" });
    return null;
  }
  return order;
}

// ======================== PAGAR (simulado) ========================
router.put(
  "/:id/pay",
  session,
  validId,
  asyncHandler(async (req, res) => {
    const order = await ownPendingOrder(req, res);
    if (!order) return;

    try {
      await takeStock(order.items);
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.message });
    }

    order.status = "CONFIRMADO";
    await order.save();
    await Cart.updateOne({ sessionId: order.sessionId }, { items: [] });

    return res.json(publicView(order));
  })
);

// ======================== CANCELAR ========================
router.put(
  "/:id/cancel",
  session,
  validId,
  asyncHandler(async (req, res) => {
    const order = await ownPendingOrder(req, res);
    if (!order) return;
    order.status = "CANCELADO";
    await order.save();
    return res.json(publicView(order));
  })
);

// ======================== CAMBIAR ESTADO (admin) ========================
router.put(
  "/:id/status",
  isAdmin,
  validId,
  [body("status").isIn(Order.STATUSES).withMessage("Estado inválido"), validate],
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: "Pedido no encontrado" });

    const from = order.status;
    const to = req.body.status;
    if (from === to) return res.json(order);
    if (from === "CANCELADO") {
      return res.status(400).json({ error: "Un pedido cancelado no se puede reabrir" });
    }

    // Mantener el stock coherente al pasar de pendiente a pagado o al cancelar uno pagado
    try {
      if (from === "PENDIENTE" && PAID.includes(to)) await takeStock(order.items);
      if (PAID.includes(from) && to === "CANCELADO") await returnStock(order.items);
      if (PAID.includes(from) && to === "PENDIENTE") {
        return res.status(400).json({ error: "Un pedido pagado no puede volver a pendiente" });
      }
    } catch (err) {
      return res.status(err.status || 500).json({ error: err.message });
    }

    order.status = to;
    await order.save();
    return res.json(order);
  })
);

module.exports = router;
