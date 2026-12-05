import { api, money, toast, h, applyStoreName, STATUS_LABELS } from "./common.js";

const card = document.getElementById("pay-card");
const id = new URLSearchParams(location.search).get("id");

function summary(order) {
  return [
    h(
      "ul",
      { class: "summary" },
      ...order.items.map((i) =>
        h(
          "li",
          {},
          h("span", {}, `${i.quantity}× ${i.name}${i.size ? ` (${i.size})` : ""}`),
          h("span", {}, money(i.price * i.quantity))
        )
      )
    ),
    h("div", { class: "total-row" }, h("span", {}, "Total"), h("strong", {}, money(order.total))),
  ];
}

function copyButton(text) {
  return h(
    "button",
    {
      class: "btn btn-ghost btn-sm",
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast("Código copiado");
        } catch {
          toast("No se pudo copiar", "error");
        }
      },
    },
    "Copiar código"
  );
}

function renderDone(order) {
  const ok = order.status !== "CANCELADO";
  card.replaceChildren(
    h("div", { class: "big-icon" }, ok ? "🎉" : "🙁"),
    h("h1", {}, ok ? "¡Pedido confirmado!" : "Pedido cancelado"),
    h(
      "p",
      { class: "muted" },
      ok ? "Tus papas ya van a la freidora. Guarda este código para seguir tu pedido:" : "No se realizó ningún cobro."
    ),
    ok && h("div", { class: "code-box" }, h("code", {}, order._id), copyButton(order._id)),
    ...summary(order),
    h(
      "div",
      { class: "row-actions" },
      ok && h("a", { class: "btn btn-primary", href: "/#seguimiento" }, "Seguir mi pedido"),
      h("a", { class: "btn btn-ghost", href: "/" }, "Volver al menú")
    )
  );
}

function renderPending(order) {
  const payBtn = h("button", { class: "btn btn-primary btn-lg btn-block" }, `Pagar ${money(order.total)}`);
  const cancelBtn = h("button", { class: "link-btn" }, "Cancelar pedido");

  const act = async (action, btn) => {
    payBtn.disabled = cancelBtn.disabled = true;
    const label = btn.textContent;
    btn.textContent = "Procesando…";
    try {
      const updated = await api(`/orders/${encodeURIComponent(id)}/${action}`, { method: "PUT" });
      renderDone(updated);
    } catch (err) {
      toast(err.message, "error");
      payBtn.disabled = cancelBtn.disabled = false;
      btn.textContent = label;
    }
  };
  payBtn.addEventListener("click", () => act("pay", payBtn));
  cancelBtn.addEventListener("click", () => act("cancel", cancelBtn));

  card.replaceChildren(
    h("h1", {}, "Confirma tu pedido"),
    h("p", { class: "muted" }, `A nombre de ${order.customerName}`),
    ...summary(order),
    h(
      "div",
      { class: "fake-card" },
      h("span", {}, "💳 Tarjeta de prueba"),
      h("span", { class: "muted" }, "•••• 4242")
    ),
    payBtn,
    cancelBtn
  );
}

async function init() {
  applyStoreName();
  if (!id) {
    card.replaceChildren(h("h1", {}, "Falta el código del pedido"), h("a", { class: "btn btn-primary", href: "/" }, "Volver al menú"));
    return;
  }
  try {
    const order = await api(`/orders/${encodeURIComponent(id)}`);
    if (order.status === "PENDIENTE") renderPending(order);
    else if (order.status === "CANCELADO") renderDone(order);
    else {
      renderDone(order);
      card.querySelector("h1").textContent = STATUS_LABELS[order.status];
    }
  } catch (err) {
    card.replaceChildren(h("h1", {}, "No encontramos el pedido"), h("p", { class: "muted" }, err.message), h("a", { class: "btn btn-primary", href: "/" }, "Volver al menú"));
  }
}

init();
