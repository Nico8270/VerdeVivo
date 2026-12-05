const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");
const User = require("../models/User");
const { validate } = require("../middleware/validate");

const router = express.Router();

// Máximo 10 intentos cada 15 minutos por IP para registro y login
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Prueba de nuevo en unos minutos." },
});

// Registro de clientes. El rol siempre es "cliente": los admins no se pueden
// crear desde aquí (antes cualquiera podía registrarse como admin).
router.post(
  "/register",
  limiter,
  [
    body("name").trim().notEmpty().withMessage("Nombre requerido").isLength({ max: 60 }),
    body("email").trim().isEmail().withMessage("Email inválido").toLowerCase(),
    body("password").isLength({ min: 8 }).withMessage("La contraseña debe tener al menos 8 caracteres"),
  ],
  validate,
  async (req, res) => {
    try {
      const { name, email, password } = req.body;

      if (await User.exists({ email })) {
        return res.status(409).json({ error: "El correo ya está registrado" });
      }

      const user = await User.create({
        name,
        email,
        password: await bcrypt.hash(password, 12),
        role: "cliente",
      });

      return res.status(201).json({ message: "Usuario creado", id: user._id });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Error en el servidor" });
    }
  }
);

router.post(
  "/login",
  limiter,
  [
    body("email").trim().isEmail().withMessage("Email inválido").toLowerCase(),
    body("password").notEmpty().withMessage("Contraseña requerida"),
  ],
  validate,
  async (req, res) => {
    try {
      const { email, password } = req.body;
      const user = await User.findOne({ email });
      const ok = user && (await bcrypt.compare(password, user.password));
      if (!ok) {
        return res.status(401).json({ error: "Credenciales inválidas" });
      }

      const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: "2h",
      });

      return res.json({ token, user: { id: user._id, name: user.name, role: user.role } });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Error en el servidor" });
    }
  }
);

module.exports = router;
