// app.js — configura Express (sin conectarse a la base de datos ni abrir el puerto)
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const path = require("path");

const store = require("./config/store");
const productRoutes = require("./routes/productRoutes");
const cartRoutes = require("./routes/cartRoutes");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orders");

const app = express();

/* ===================== MIDDLEWARE ===================== */
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}
app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "x-session-id"],
  })
);
app.use(express.static(path.join(__dirname, "public")));

/* ===================== RUTAS API ===================== */
app.get("/api/store", (req, res) => res.json(store));
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.get("/ping", (req, res) => res.json({ message: "pong" }));

// Ruta de API inexistente
app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

// Errores no controlados (por ejemplo, JSON mal formado)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON inválido" });
  }
  console.error(err);
  res.status(500).json({ error: "Error en el servidor" });
});

module.exports = app;
