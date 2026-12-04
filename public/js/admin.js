import { api, money, toast, h, applyStoreName, STATUS_LABELS } from "./common.js";

const $ = (s) => document.querySelector(s);
const TOKEN_KEY = "papas_admin_token";
let token = sessionStorage.getItem(TOKEN_KEY);
let products = [];
let editing = null;

const call = async (path, opts = {}) => {
  try {
    return await api(path, { ...opts, token });
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      logout();
      toast("Tu sesión expiró. Inicia sesión otra vez.", "error");
    }
    throw err;
  }
};

/* ===================== SESIÓN ===================== */
function showView() {
  $("#login-view").hidden = !!token;
  $("#admin-view").hidden = !token;
  $("#logout").hidden = !token;
  if (token) {
    loadOrders();
    loadProducts();
  }
}

function logout() {
  token = null;
  sessionStorage.removeItem(TOKEN_KEY);
  showView();
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  try {
    const res = await api("/auth/login", { method: "POST", body: data });
    if (res.user.role !== "admin") {
      toast("Esta cuenta no es de administrador", "error");
      return;
    }
    token = res.token;
    sessionStorage.setItem(TOKEN_KEY, token);
    toast(`Hola, ${res.user.name}`);
    showView();
  } catch (err) {
    toast(err.message, "error");
  }
});
$("#logout").addEventListener("click", logout);

/* ===================== PESTAÑAS ===================== */
document.querySelectorAll("[data-tab]").forEach((btn) =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b === btn));
    $("#tab-orders").hidden = btn.dataset.tab !== "orders";
    $("#tab-products").hidden = btn.dataset.tab !== "products";
  })
);

/* ===================== PEDIDOS ===================== */
Object.entries(STATUS_LABELS).forEach(([k, v]) => $("#order-filter").append(h("option", { value: k }, v)));
$("#order-filter").addEventListener("change", loadOrders);
$("#orders-refresh").addEventListener("click", loadOrders);

async function loadOrders() {
  const status = $("#order-filter").value;
  try {
    const orders = await call(`/orders${status ? `?status=${status}` : ""}`);
    if (!orders.length) {
      $("#orders").replaceChildren(h("p", { class: "empty" }, "No hay pedidos con ese estado."));
      return;
    }
    $("#orders").replaceChildren(...orders.map(orderRow));
  } catch (err) {
    $("#orders").replaceChildren(h("p", { class: "warn" }, err.message));
  }
}

function orderRow(o) {
  const select = h(
    "select",
    {
      "aria-label": "Cambiar estado",
      disabled: o.status === "CANCELADO",
      onchange: async (e) => {
        try {
          await call(`/orders/${o._id}/status`, { method: "PUT", body: { status: e.target.value } });
          toast("Estado actualizado");
          loadOrders();
          loadProducts();
        } catch (err) {
          toast(err.message, "error");
          e.target.value = o.status;
        }
      },
    },
    ...Object.entries(STATUS_LABELS).map(([k, v]) => h("option", { value: k, selected: k === o.status }, v))
  );

  return h(
    "div",
    { class: "admin-row" },
    h(
      "div",
      { class: "grow" },
      h("div", {}, h("strong", {}, o.customerName), " · ", h("span", { class: "muted small" }, new Date(o.createdAt).toLocaleString("es-CL"))),
      h("div", { class: "small" }, o.items.map((i) => `${i.quantity}× ${i.name}${i.size ? ` (${i.size})` : ""}`).join(" · ")),
      h("div", { class: "muted small" }, `📍 ${o.customerAddress} · 📞 ${o.customerPhone}`),
      o.notes && h("div", { class: "small warn" }, `Nota: ${o.notes}`)
    ),
    h("div", { class: "admin-side" }, h("strong", {}, money(o.total)), h("span", { class: `status status-${o.status.toLowerCase()}` }, STATUS_LABELS[o.status]), select)
  );
}

/* ===================== PRODUCTOS ===================== */
async function loadProducts() {
  try {
    products = await call("/products");
    $("#products-admin").replaceChildren(...products.map(productRow));
  } catch (err) {
    $("#products-admin").replaceChildren(h("p", { class: "warn" }, err.message));
  }
}

function productRow(p) {
  return h(
    "div",
    { class: "admin-row" + (p.isAvailable ? "" : " dim") },
    h("img", { src: p.imageUrl || "img/papas-clasicas.svg", alt: "", width: 64, height: 48 }),
    h(
      "div",
      { class: "grow" },
      h("strong", {}, p.name),
      h("div", { class: "muted small" }, `${p.category} · ${p.sizes?.length ? p.sizes.map((s) => `${s.name} ${money(s.price)}`).join(" / ") : money(p.price)}`)
    ),
    h(
      "div",
      { class: "admin-side" },
      h("span", { class: p.stock <= 5 ? "warn small" : "small" }, `Stock: ${p.stock}`),
      h("span", { class: "small" }, p.isAvailable ? "Visible" : "Oculto"),
      h(
        "div",
        { class: "row-actions" },
        h("button", { class: "btn btn-ghost btn-sm", onclick: () => openForm(p) }, "Editar"),
        h(
          "button",
          {
            class: "btn btn-ghost btn-sm danger",
            onclick: async () => {
              if (!confirm(`¿Eliminar "${p.name}"?`)) return;
              try {
                await call(`/products/${p._id}`, { method: "DELETE" });
                toast("Producto eliminado");
                loadProducts();
              } catch (err) {
                toast(err.message, "error");
              }
            },
          },
          "Eliminar"
        )
      )
    )
  );
}

const pf = $("#product-form");
const dialog = $("#product-form-dialog");

api("/products/categories").then((cats) => cats.forEach((c) => pf.elements.category.append(h("option", { value: c }, c))));

function openForm(p = null) {
  editing = p;
  pf.reset();
  $("#product-form-title").textContent = p ? `Editar ${p.name}` : "Nuevo producto";
  if (p) {
    for (const k of ["name", "description", "category", "stock", "price", "imageUrl"]) pf.elements[k].value = p[k] ?? "";
    pf.elements.sizes.value = (p.sizes || []).map((s) => `${s.name}=${s.price}`).join("\n");
    pf.elements.tags.value = (p.tags || []).join(", ");
    pf.elements.isAvailable.checked = p.isAvailable;
  }
  dialog.showModal();
}

$("#new-product").addEventListener("click", () => openForm());
$("#product-form-cancel").addEventListener("click", () => dialog.close());

pf.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = pf.elements;
  const sizes = f.sizes.value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name, price] = l.split("=");
      return { name: (name || "").trim(), price: Number(price) };
    });
  if (sizes.some((s) => !s.name || !Number.isFinite(s.price))) {
    toast("Revisa los tamaños: usa el formato Nombre=Precio", "error");
    return;
  }
  const body = {
    name: f.name.value,
    description: f.description.value,
    category: f.category.value,
    stock: Number(f.stock.value),
    price: Number(f.price.value),
    imageUrl: f.imageUrl.value,
    sizes,
    tags: f.tags.value.split(",").map((t) => t.trim()).filter(Boolean),
    isAvailable: f.isAvailable.checked,
  };
  try {
    if (editing) await call(`/products/${editing._id}`, { method: "PUT", body });
    else await call("/products", { method: "POST", body });
    dialog.close();
    toast("Producto guardado");
    loadProducts();
  } catch (err) {
    toast(err.message, "error");
  }
});

applyStoreName();
showView();
