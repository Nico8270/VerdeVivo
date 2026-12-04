// Identifica el carrito del visitante. El navegador genera un id aleatorio y lo
// envía en el header "x-session-id". Rechazamos valores con formato extraño.
const SESSION_RE = /^sess_[a-z0-9]{16,64}$/i;

function session(req, res, next) {
  const sid = req.headers["x-session-id"];
  if (!sid || !SESSION_RE.test(sid)) {
    return res.status(400).json({ error: "Sesión inválida" });
  }
  req.sessionId = sid;
  next();
}

module.exports = { session, SESSION_RE };
