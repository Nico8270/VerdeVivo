// Utilidades compartidas por todas las páginas

export const money = (n) =>
  "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");

// Id aleatorio del visitante para identificar su carrito
export function getSessionId() {
  const KEY = "papas_session";
  let sid = localStorage.getItem(KEY);
  if (!sid || !/^sess_[a-z0-9]{16,64}$/i.test(sid)) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    sid = "sess_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, sid);
  }
  return sid;
}

// fetch a la API con JSON, sesión y token. Lanza Error con el mensaje del servidor.
export async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "x-session-id": getSessionId() };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("No hay conexión con el servidor");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.message || `Error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Avisos pequeños en la esquina (reemplazan a alert())
export function toast(message, type = "ok") {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// Crea elementos sin usar innerHTML con datos del servidor (evita inyección de HTML)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const STATUS_LABELS = {
  PENDIENTE: "Pendiente de pago",
  CONFIRMADO: "Pago confirmado",
  EN_PREPARACION: "En la freidora",
  EN_RUTA: "En camino",
  FINALIZADO: "Entregado",
  CANCELADO: "Cancelado",
};

export const STATUS_STEPS = ["CONFIRMADO", "EN_PREPARACION", "EN_RUTA", "FINALIZADO"];

// Pone el nombre de la tienda en los elementos marcados con data-store-name
export async function applyStoreName() {
  try {
    const store = await api("/store");
    document.querySelectorAll("[data-store-name]").forEach((el) => (el.textContent = store.name));
    document.querySelectorAll("[data-store-tagline]").forEach((el) => (el.textContent = store.tagline));
    document.title = document.title.replace("{tienda}", store.name);
    return store;
  } catch {
    return null;
  }
}
