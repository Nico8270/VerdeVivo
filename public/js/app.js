import { api, money, toast, h, applyStoreName, STATUS_LABELS, STATUS_STEPS } from "./common.js";

const $ = (s) => document.querySelector(s);

const state = {
  products: [],
  category: "Todo",
  search: "",
  cart: { items: [], count: 0, total: 0 },
};

/* ===================== MENÚ ===================== */
const CATEGORY_ICONS = { Todo: "⭐", Papas: "🍟", Combos: "🎁", Salsas: "🥫", Bebidas: "🥤" };

function minPrice(p) {
  return p.sizes && p.sizes.length ? Math.min(...p.sizes.map((s) => s.price)) : p.price;
}
const inStock = (p) => p.isAvailable && p.stock > 0;

function renderCategories() {
  const cats = ["Todo", ...new Set(state.products.map((p) => p.category))];
  $("#categories").replaceChildren(
    ...cats.map((c) =>
      h(
        "button",
        {
          class: "chip" + (c === state.category ? " active" : ""),
          role: "tab",
          "aria-selected": String(c === state.category),
          onclick: () => {
            state.category = c;
            renderCategories();
            renderProducts();
          },
        },
        `${CATEGORY_ICONS[c] || ""} ${c}`
      )
    )
  );
}

function renderProducts() {
  const q = state.search.trim().toLowerCase();
  const list = state.products.filter(
    (p) =>
      (state.category === "Todo" || p.category === state.category) &&
      (!q || p.name.toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q))
  );

  if (!list.length) {
    $("#products").replaceChildren(h("p", { class: "empty" }, "No encontramos nada con ese nombre. ¿Probamos con “papas”?"));
    return;
  }

  $("#products").replaceChildren(
    ...list.map((p) => {
      const available = inStock(p);
      return h(
        "article",
        { class: "card" + (available ? "" : " sold-out") },
        h(
          "button",
          { class: "card-media", onclick: () => openProduct(p), "aria-label": `Ver ${p.name}` },
          h("img", { src: p.imageUrl || "img/papas-clasicas.svg", alt: "", loading: "lazy", width: 600, height: 450 }),
          ...(p.tags || []).slice(0, 1).map((t) => h("span", { class: "tag" }, t)),
          !available && h("span", { class: "tag tag-dark" }, "Agotado")
        ),
        h(
          "div",
          { class: "card-body" },
          h("h3", {}, p.name),
          h("p", { class: "muted small clamp" }, p.description || ""),
          h(
            "div",
            { class: "card-foot" },
            h("span", { class: "price" }, (p.sizes?.length ? "desde " : "") + money(minPrice(p))),
            h(
              "button",
              {
                class: "btn btn-primary btn-sm",
                disabled: !available,
                onclick: () => (p.sizes?.length ? openProduct(p) : addToCart(p, "", 1)),
              },
              p.sizes?.length ? "Elegir" : "Agregar"
            )
          )
        )
      );
    })
  );
}

async function loadProducts() {
  try {
    state.products = await api("/products");
    renderCategories();
    renderProducts();
  } catch (err) {
    $("#products").replaceChildren(
      h("p", { class: "empty" }, `No pudimos cargar el menú: ${err.message}. `),
      h("button", { class: "btn btn-ghost", onclick: loadProducts }, "Reintentar")
    );
  }
}

/* ===================== DETALLE DE PRODUCTO ===================== */
function openProduct(p) {
  const dialog = $("#product-dialog");
  let size = p.sizes?.length ? p.sizes[Math.min(1, p.sizes.length - 1)].name : "";
  let qty = 1;
  const unit = () => (size ? p.sizes.find((s) => s.name === size).price : p.price);

  const addBtn = h("button", { class: "btn btn-primary btn-block btn-lg", disabled: !inStock(p) });
  const qtyEl = h("span", { class: "qty-val" }, "1");
  const refresh = () => {
    qtyEl.textContent = qty;
    addBtn.textContent = inStock(p) ? `Agregar ${qty} · ${money(unit() * qty)}` : "Agotado";
  };

  const sizePicker = p.sizes?.length
    ? h(
        "fieldset",
        { class: "sizes" },
        h("legend", {}, "Tamaño"),
        ...p.sizes.map((s) =>
          h(
            "label",
            { class: "size" },
            h("input", {
              type: "radio",
              name: "size",
              value: s.name,
              checked: s.name === size,
              onchange: () => {
                size = s.name;
                refresh();
              },
            }),
            h("span", {}, s.name),
            h("small", {}, money(s.price))
          )
        )
      )
    : null;

  addBtn.addEventListener("click", async () => {
    if (await addToCart(p, size, qty)) dialog.close();
  });

  $("#product-detail").replaceChildren(
    h("img", { class: "detail-img", src: p.imageUrl || "img/papas-clasicas.svg", alt: p.name }),
    h(
      "div",
      { class: "detail-body" },
      h("p", { class: "eyebrow" }, p.category),
      h("h2", {}, p.name),
      h("p", { class: "muted" }, p.description || ""),
      p.stock > 0 && p.stock <= 10 && h("p", { class: "warn small" }, `¡Quedan solo ${p.stock}!`),
      sizePicker,
      h(
        "div",
        { class: "qty-row" },
        h("span", {}, "Cantidad"),
        h(
          "div",
          { class: "stepper" },
          h("button", { type: "button", "aria-label": "Menos", onclick: () => { qty = Math.max(1, qty - 1); refresh(); } }, "−"),
          qtyEl,
          h("button", { type: "button", "aria-label": "Más", onclick: () => { qty = Math.min(20, p.stock, qty + 1); refresh(); } }, "+")
        )
      ),
      addBtn
    )
  );
  refresh();
  dialog.showModal();
}

$("#product-dialog").addEventListener("click", (e) => {
  if (e.target.id === "product-dialog") e.target.close(); // clic fuera
});

/* ===================== CARRITO ===================== */
async function addToCart(p, size, quantity) {
  try {
    state.cart = await api("/cart/item", { method: "POST", body: { productId: p._id, size, quantity, mode: "add" } });
    renderCart();
    bumpBadge();
    toast(`${p.name}${size ? ` (${size})` : ""} agregado al carrito`);
    return true;
  } catch (err) {
    toast(err.message, "error");
    return false;
  }
}

async function setQty(item, quantity) {
  try {
    state.cart = await api("/cart/item", {
      method: "POST",
      body: { productId: item.productId, size: item.size, quantity, mode: "set" },
    });
    renderCart();
  } catch (err) {
    toast(err.message, "error");
  }
}

async function loadCart() {
  try {
    state.cart = await api("/cart");
    renderCart();
  } catch (err) {
    console.error(err);
  }
}

function bumpBadge() {
  const b = $("#cart-count");
  b.classList.remove("bump");
  void b.offsetWidth;
  b.classList.add("bump");
}

function renderCart() {
  const { items, count, total } = state.cart;
  const badge = $("#cart-count");
  badge.textContent = count;
  badge.hidden = count === 0;
  $("#cart-total").textContent = money(total);
  $("#cart-footer").hidden = items.length === 0;

  if (!items.length) {
    $("#cart-items").replaceChildren(
      h(
        "div",
        { class: "cart-empty" },
        h("img", { src: "img/papas-clasicas.svg", alt: "", width: 120 }),
        h("p", {}, "Tu carrito está vacío"),
        h("button", { class: "btn btn-primary", onclick: () => { closeDrawer(); location.hash = "menu"; } }, "Ver el menú")
      )
    );
    return;
  }

  $("#cart-items").replaceChildren(
    ...items.map((it) =>
      h(
        "div",
        { class: "cart-item" },
        h("img", { src: it.imageUrl || "img/papas-clasicas.svg", alt: "", width: 64, height: 48 }),
        h(
          "div",
          { class: "cart-info" },
          h("strong", {}, it.name),
          it.size && h("span", { class: "muted small" }, it.size),
          h("span", { class: "small" }, money(it.unitPrice))
        ),
        h(
          "div",
          { class: "cart-side" },
          h(
            "div",
            { class: "stepper stepper-sm" },
            h("button", { "aria-label": "Menos", onclick: () => setQty(it, it.quantity - 1) }, it.quantity === 1 ? "🗑" : "−"),
            h("span", { class: "qty-val" }, it.quantity),
            h("button", { "aria-label": "Más", disabled: it.quantity >= Math.min(20, it.stock), onclick: () => setQty(it, it.quantity + 1) }, "+")
          ),
          h("strong", { class: "small" }, money(it.subtotal))
        )
      )
    )
  );
}

function openDrawer() {
  $("#drawer").classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawer-backdrop").hidden = false;
  document.body.classList.add("no-scroll");
  $("#cart-close").focus();
}
function closeDrawer() {
  $("#drawer").classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawer-backdrop").hidden = true;
  document.body.classList.remove("no-scroll");
}

$("#cart-open").addEventListener("click", openDrawer);
$("#cart-close").addEventListener("click", closeDrawer);
$("#drawer-backdrop").addEventListener("click", closeDrawer);
document.addEventListener("keydown", (e) => e.key === "Escape" && closeDrawer());

$("#cart-clear").addEventListener("click", async () => {
  try {
    state.cart = await api("/cart", { method: "DELETE" });
    renderCart();
    toast("Carrito vaciado");
  } catch (err) {
    toast(err.message, "error");
  }
});

/* ===================== CHECKOUT ===================== */
const CHECKOUT_KEY = "papas_checkout";
const form = $("#checkout-form");

// Recordar los datos de entrega para la próxima vez
try {
  const saved = JSON.parse(localStorage.getItem(CHECKOUT_KEY) || "{}");
  for (const [k, v] of Object.entries(saved)) if (form.elements[k]) form.elements[k].value = v;
} catch { /* nada guardado */ }

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!form.reportValidity()) return;

  const data = Object.fromEntries(new FormData(form));
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "Creando pedido…";

  try {
    const order = await api("/orders", { method: "POST", body: data });
    const { customerName, customerPhone, customerAddress } = data;
    localStorage.setItem(CHECKOUT_KEY, JSON.stringify({ customerName, customerPhone, customerAddress }));
    rememberOrder(order._id);
    location.href = `/pago.html?id=${encodeURIComponent(order._id)}`;
  } catch (err) {
    toast(err.message, "error");
    btn.disabled = false;
    btn.textContent = "Ir a pagar";
  }
});

/* ===================== SEGUIMIENTO ===================== */
const ORDERS_KEY = "papas_orders";
function myOrders() {
  try {
    return JSON.parse(localStorage.getItem(ORDERS_KEY) || "[]");
  } catch {
    return [];
  }
}
function rememberOrder(id) {
  const list = [id, ...myOrders().filter((x) => x !== id)].slice(0, 5);
  localStorage.setItem(ORDERS_KEY, JSON.stringify(list));
}

function orderCard(order) {
  const stepIndex = STATUS_STEPS.indexOf(order.status);
  return h(
    "div",
    { class: "order-card" },
    h(
      "div",
      { class: "order-top" },
      h("span", { class: `status status-${order.status.toLowerCase()}` }, STATUS_LABELS[order.status] || order.status),
      h("strong", {}, money(order.total))
    ),
    h("p", { class: "muted small" }, `Pedido ${order._id} · ${new Date(order.createdAt).toLocaleString("es-CL")}`),
    order.status !== "CANCELADO" && order.status !== "PENDIENTE" &&
      h(
        "ol",
        { class: "steps" },
        ...STATUS_STEPS.map((s, i) => h("li", { class: i <= stepIndex ? "done" : "" }, STATUS_LABELS[s]))
      ),
    order.status === "PENDIENTE" &&
      h("a", { class: "btn btn-primary btn-sm", href: `/pago.html?id=${encodeURIComponent(order._id)}` }, "Completar pago"),
    h("p", { class: "small" }, order.items.map((i) => `${i.quantity}× ${i.name}${i.size ? ` (${i.size})` : ""}`).join(" · "))
  );
}

$("#track-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("#track-id").value.trim();
  const out = $("#track-result");
  try {
    const order = await api(`/orders/${encodeURIComponent(id)}`);
    out.replaceChildren(orderCard(order));
  } catch (err) {
    out.replaceChildren(h("p", { class: "warn" }, err.status === 404 || err.status === 400 ? "No encontramos un pedido con ese código." : err.message));
  }
});

async function loadMyOrders() {
  const ids = myOrders();
  if (!ids.length) return;
  const orders = (await Promise.all(ids.map((id) => api(`/orders/${id}`).catch(() => null)))).filter(Boolean);
  if (!orders.length) return;
  $("#my-orders").replaceChildren(h("h3", {}, "Tus pedidos recientes"), ...orders.map(orderCard));
}

/* ===================== INICIO ===================== */
$("#search").addEventListener("input", (e) => {
  state.search = e.target.value;
  renderProducts();
});

applyStoreName();
loadProducts();
loadCart();
loadMyOrders();
