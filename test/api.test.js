// Pruebas de la API completa. Necesitan un MongoDB corriendo.
// Uso:  TEST_MONGODB_URI=mongodb://127.0.0.1:27017/papas_test npm test
// ¡Ojo! La base de datos indicada se borra al empezar.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "secreto-solo-para-pruebas-123456";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const app = require("../app");
const Product = require("../models/Product");
const User = require("../models/User");
const { productos } = require("../seed");

const URI = process.env.TEST_MONGODB_URI;
let server, base, adminToken;
const SID = "sess_" + "a1b2c3d4e5f6a7b8c9d0";
const SID2 = "sess_" + "ffffeeeeddddccccbbbb";

async function req(path, { method = "GET", body, sid = SID, token } = {}) {
  const headers = { "x-session-id": sid };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}

before(async () => {
  if (!URI) return;
  await mongoose.connect(URI);
  await mongoose.connection.dropDatabase();
  await Product.insertMany(productos);
  await User.create({ name: "Admin", email: "admin@test.cl", password: await bcrypt.hash("clave-admin-123", 4), role: "admin" });
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (!URI) return;
  server.close();
  await mongoose.disconnect();
});

const t = (name, fn) => test(name, { skip: !URI && "Define TEST_MONGODB_URI para correr estas pruebas" }, fn);

t("lista el menú", async () => {
  const r = await req("/products");
  assert.equal(r.status, 200);
  assert.equal(r.body.length, productos.length);
});

t("no permite registrarse como admin", async () => {
  const r = await req("/auth/register", { method: "POST", body: { name: "Malo", email: "malo@test.cl", password: "12345678", role: "admin" } });
  assert.equal(r.status, 201);
  const u = await User.findOne({ email: "malo@test.cl" });
  assert.equal(u.role, "cliente");
});

t("login de admin", async () => {
  const bad = await req("/auth/login", { method: "POST", body: { email: "admin@test.cl", password: "x" } });
  assert.equal(bad.status, 401);
  const r = await req("/auth/login", { method: "POST", body: { email: "admin@test.cl", password: "clave-admin-123" } });
  assert.equal(r.status, 200);
  adminToken = r.body.token;
});

t("rutas de admin requieren token", async () => {
  assert.equal((await req("/products", { method: "POST", body: { name: "X", price: 1, stock: 1 } })).status, 401);
  assert.equal((await req("/orders")).status, 401);
});

t("rechaza sesiones con formato inválido", async () => {
  assert.equal((await req("/cart", { sid: "demo-session" })).status, 400);
});

t("carrito: tamaños, precios del servidor y límite de stock", async () => {
  const papas = await Product.findOne({ name: "Papas Clásicas" });

  const noSize = await req("/cart/item", { method: "POST", body: { productId: papas.id, quantity: 1 } });
  assert.equal(noSize.status, 400);

  let r = await req("/cart/item", { method: "POST", body: { productId: papas.id, size: "Grande", quantity: 2, mode: "add" } });
  assert.equal(r.status, 200);
  r = await req("/cart/item", { method: "POST", body: { productId: papas.id, size: "Grande", quantity: 1, mode: "add" } });
  assert.equal(r.body.items[0].quantity, 3);
  assert.equal(r.body.total, 3 * 3990);

  await Product.updateOne({ _id: papas.id }, { stock: 4 });
  const over = await req("/cart/item", { method: "POST", body: { productId: papas.id, size: "Chica", quantity: 2 } });
  assert.equal(over.status, 400, "3 grandes + 2 chicas supera el stock de 4");
  await Product.updateOne({ _id: papas.id }, { stock: 80 });
});

t("pedido: crear, pagar descuenta stock y vacía carrito", async () => {
  const papas = await Product.findOne({ name: "Papas Clásicas" });
  const bad = await req("/orders", { method: "POST", body: { customerName: "A", customerPhone: "1", customerAddress: "x" } });
  assert.equal(bad.status, 400);

  const r = await req("/orders", {
    method: "POST",
    body: { customerName: "Ana", customerPhone: "+56 9 1234 5678", customerAddress: "Calle Falsa 123" },
  });
  assert.equal(r.status, 201);
  assert.equal(r.body.total, 3 * 3990);
  assert.equal(r.body.customerPhone, undefined, "el seguimiento público no muestra el teléfono");

  // Otra sesión no puede pagar este pedido
  assert.equal((await req(`/orders/${r.body._id}/pay`, { method: "PUT", sid: SID2 })).status, 404);

  const paid = await req(`/orders/${r.body._id}/pay`, { method: "PUT" });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.status, "CONFIRMADO");
  assert.equal((await Product.findById(papas.id)).stock, 77);
  assert.equal((await req("/cart")).body.items.length, 0);

  // No se puede pagar dos veces
  assert.equal((await req(`/orders/${r.body._id}/pay`, { method: "PUT" })).status, 400);

  // Admin cancela un pedido pagado: el stock vuelve
  const c = await req(`/orders/${r.body._id}/status`, { method: "PUT", token: adminToken, body: { status: "CANCELADO" } });
  assert.equal(c.status, 200);
  assert.equal((await Product.findById(papas.id)).stock, 80);
});

t("pagar falla si se acabó el stock mientras tanto", async () => {
  const salsa = await Product.findOne({ name: "Ketchup" });
  await req("/cart/item", { method: "POST", body: { productId: salsa.id, quantity: 5 }, sid: SID2 });
  const o = await req("/orders", {
    method: "POST",
    sid: SID2,
    body: { customerName: "Beto", customerPhone: "912345678", customerAddress: "Av. Siempre Viva 742" },
  });
  await Product.updateOne({ _id: salsa.id }, { stock: 2 });
  const pay = await req(`/orders/${o.body._id}/pay`, { method: "PUT", sid: SID2 });
  assert.equal(pay.status, 409);
  assert.equal((await Product.findById(salsa.id)).stock, 2);
});

t("admin crea, edita y borra productos", async () => {
  const c = await req("/products", {
    method: "POST",
    token: adminToken,
    body: { name: "Papas Trufadas", price: 4990, stock: 10, category: "Papas", imageUrl: "/img/papas-clasicas.svg" },
  });
  assert.equal(c.status, 201);
  const bad = await req(`/products/${c.body._id}`, { method: "PUT", token: adminToken, body: { imageUrl: "javascript:alert(1)" } });
  assert.equal(bad.status, 400);
  const u = await req(`/products/${c.body._id}`, { method: "PUT", token: adminToken, body: { stock: 3 } });
  assert.equal(u.body.stock, 3);
  assert.equal((await req(`/products/${c.body._id}`, { method: "DELETE", token: adminToken })).status, 200);
});
