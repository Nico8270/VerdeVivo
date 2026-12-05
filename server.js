// server.js — punto de entrada: conecta MongoDB y levanta el servidor
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const User = require("./models/User");
const store = require("./config/store");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error(
    "Falta JWT_SECRET en .env (mínimo 16 caracteres). Revisa .env.example."
  );
  process.exit(1);
}

const app = require("./app");

/* ===================== ADMIN INICIAL (opcional) ===================== */
// Solo se crea si ADMIN_EMAIL y ADMIN_PASSWORD están en .env y aún no hay un admin.
async function ensureAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;

  if (ADMIN_PASSWORD.length < 8) {
    console.warn("ADMIN_PASSWORD debe tener al menos 8 caracteres. No se creó el admin.");
    return;
  }

  const hasAdmin = await User.exists({ role: "admin" });
  if (hasAdmin) return;

  await User.create({
    name: `Admin ${store.name}`,
    email: ADMIN_EMAIL,
    password: await bcrypt.hash(ADMIN_PASSWORD, 12),
    role: "admin",
  });
  console.log(`Admin inicial creado: ${ADMIN_EMAIL}`);
}

/* ===================== INICIO ===================== */
const PORT = process.env.PORT || 3000;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log("MongoDB conectado correctamente");
    await ensureAdmin();
    app.listen(PORT, () => {
      console.log(`${store.name} funcionando en http://localhost:${PORT}`);
    });
  })
  .catch((e) => {
    console.error("Error conectando a MongoDB:", e.message);
    process.exit(1);
  });
