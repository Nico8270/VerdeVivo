// seed.js — carga el menú inicial de la tienda (borra los productos existentes)
require("dotenv").config();
const mongoose = require("mongoose");
const Product = require("./models/Product");

const S = (chica, mediana, grande) => [
  { name: "Chica", price: chica },
  { name: "Mediana", price: mediana },
  { name: "Grande", price: grande },
];

const productos = [
  // ---------- Papas ----------
  {
    name: "Papas Clásicas",
    category: "Papas",
    description: "Corte tradicional, doradas por fuera y suaves por dentro, con sal de mar.",
    price: 2490,
    sizes: S(2490, 3290, 3990),
    imageUrl: "/img/papas-clasicas.svg",
    tags: ["Más vendido"],
    stock: 80,
  },
  {
    name: "Papas con Queso",
    category: "Papas",
    description: "Papas clásicas bañadas en salsa de queso cheddar fundido.",
    price: 3290,
    sizes: S(3290, 4190, 4990),
    imageUrl: "/img/papas-queso.svg",
    stock: 50,
  },
  {
    name: "Papas Picantes",
    category: "Papas",
    description: "Sazonadas con paprika ahumada, ají y un toque de ajo.",
    price: 2790,
    sizes: S(2790, 3590, 4290),
    imageUrl: "/img/papas-picantes.svg",
    tags: ["Picante"],
    stock: 40,
  },
  {
    name: "Papas Rústicas",
    category: "Papas",
    description: "Gajos con cáscara, romero y ajo, horneados y luego fritos.",
    price: 3190,
    sizes: S(3190, 3990, 4790),
    imageUrl: "/img/papas-rusticas.svg",
    stock: 35,
  },
  {
    name: "Papas de Camote",
    category: "Papas",
    description: "Camote frito crujiente con un toque de sal y canela.",
    price: 3390,
    sizes: S(3390, 4290, 5090),
    imageUrl: "/img/papas-camote.svg",
    tags: ["Nuevo"],
    stock: 30,
  },
  {
    name: "Papas Cargadas",
    category: "Papas",
    description: "Papas con cheddar, tocino crocante y cebollín. Para compartir.",
    price: 5990,
    imageUrl: "/img/papas-cargadas.svg",
    tags: ["Para compartir"],
    stock: 25,
  },

  // ---------- Combos ----------
  {
    name: "Combo Clásico",
    category: "Combos",
    description: "Papas clásicas medianas + bebida + 1 salsa a elección.",
    price: 4990,
    imageUrl: "/img/combo-clasico.svg",
    tags: ["Ahorra $790"],
    stock: 40,
  },
  {
    name: "Combo Familiar",
    category: "Combos",
    description: "2 papas grandes + papas con queso medianas + 4 bebidas + 3 salsas.",
    price: 15990,
    imageUrl: "/img/combo-familiar.svg",
    tags: ["Para 4"],
    stock: 15,
  },

  // ---------- Salsas ----------
  { name: "Ketchup", category: "Salsas", description: "El clásico de siempre.", price: 490, imageUrl: "/img/salsa-ketchup.svg", stock: 200 },
  { name: "Mayonesa Casera", category: "Salsas", description: "Mayonesa hecha en casa todos los días.", price: 590, imageUrl: "/img/salsa-mayo.svg", stock: 150 },
  { name: "Mostaza Miel", category: "Salsas", description: "Mostaza suave con miel.", price: 590, imageUrl: "/img/salsa-mostaza.svg", stock: 120 },
  { name: "Salsa BBQ", category: "Salsas", description: "Barbacoa ahumada y dulce.", price: 690, imageUrl: "/img/salsa-bbq.svg", stock: 120 },
  { name: "Alioli", category: "Salsas", description: "Mayonesa de ajo con limón.", price: 690, imageUrl: "/img/salsa-ajo.svg", stock: 100 },
  { name: "Cheddar Extra", category: "Salsas", description: "Porción extra de queso fundido.", price: 890, imageUrl: "/img/salsa-cheddar.svg", stock: 100 },

  // ---------- Bebidas ----------
  { name: "Bebida Cola", category: "Bebidas", description: "Lata 350 ml bien helada.", price: 1290, imageUrl: "/img/bebida-cola.svg", stock: 100 },
  { name: "Limonada Natural", category: "Bebidas", description: "Limonada exprimida al momento, 500 ml.", price: 1990, imageUrl: "/img/bebida-limonada.svg", tags: ["Natural"], stock: 60 },
  { name: "Jugo de Naranja", category: "Bebidas", description: "Naranja natural, 500 ml.", price: 1990, imageUrl: "/img/bebida-naranja.svg", stock: 60 },
  { name: "Agua Mineral", category: "Bebidas", description: "Con o sin gas, 500 ml.", price: 990, imageUrl: "/img/bebida-agua.svg", stock: 100 },
];

async function run() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB conectado para seed");

    await Product.deleteMany({});
    await Product.insertMany(productos);
    console.log(`${productos.length} productos insertados`);
  } catch (err) {
    console.error("Error en seed:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) run();
module.exports = { productos };
