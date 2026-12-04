const { validationResult } = require("express-validator");

// Devuelve 400 con el primer error de validación, en un formato simple para el frontend
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const list = errors.array();
    return res.status(400).json({ error: list[0].msg, errors: list });
  }
  next();
}

module.exports = { validate };

// Envuelve handlers async para que los errores lleguen al manejador de errores de Express
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports.asyncHandler = asyncHandler;
