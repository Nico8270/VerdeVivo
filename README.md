# Papas Fritas Don Miguel 🍟

Tienda online de papas fritas para llevar: menú con categorías y buscador, tamaños,
carrito lateral, pedido con pago simulado, seguimiento del pedido y panel de administración.

Hecho con **Node.js + Express**, **MongoDB (Mongoose)** y **HTML/CSS/JavaScript** sin frameworks.
Proyecto que empezó como *VerdeVivo* (Desarrollo Web Móvil) y se transformó en esta tienda.

## Cómo correrlo

1. Instala [Node.js 18+](https://nodejs.org) y MongoDB (local o [Atlas](https://www.mongodb.com/atlas)).
2. Instala las dependencias:
   ```bash
   npm install
   ```
3. Copia `.env.example` como `.env` y completa los valores. Genera un `JWT_SECRET` nuevo con:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Si pones `ADMIN_EMAIL` y `ADMIN_PASSWORD` (8+ caracteres), se crea ese admin la primera vez que arranca el servidor.
4. Carga el menú de ejemplo (borra los productos que haya):
   ```bash
   npm run seed
   ```
5. Arranca el servidor y abre http://localhost:3000
   ```bash
   npm run dev     # con recarga automática
   npm start       # normal
   ```

El panel de administración está en http://localhost:3000/admin.html.

## Funciones

**Clientes**
- Menú por categorías (Papas, Combos, Salsas, Bebidas) con buscador.
- Tamaños con precio propio (Chica, Mediana, Grande).
- Carrito lateral con cantidades; el servidor calcula precios y respeta el stock.
- Datos de entrega recordados para el próximo pedido.
- Pago simulado, código de pedido para copiar y seguimiento paso a paso.
- "Tus pedidos recientes" guardados en el navegador.

**Administración**
- Ver pedidos, filtrar por estado y avanzarlos (en la freidora, en camino, entregado).
- Crear, editar, ocultar y eliminar productos (precio, tamaños, stock, imagen, etiquetas).

## Seguridad y reglas de negocio
- `.env` y `node_modules` no se suben al repositorio.
- No existe un admin con clave por defecto; nadie puede registrarse como admin.
- Rutas de productos y de estados de pedidos protegidas con JWT de admin.
- Solo quien creó un pedido puede pagarlo o cancelarlo.
- El stock se descuenta al pagar (sin quedar negativo) y vuelve si un admin cancela un pedido pagado.
- Validación de datos en todas las rutas y límite de intentos en login/registro.
- El frontend no usa `innerHTML` con datos del servidor.

## Estructura
```
app.js              Configuración de Express y rutas
server.js           Conexión a MongoDB y arranque
seed.js             Menú de ejemplo
config/store.js     Nombre y eslogan de la tienda (cámbialos aquí)
models/             Product, Cart, Order, User
routes/             productRoutes, cartRoutes, orders, authRoutes
middleware/         auth (JWT), session (carrito), validate
public/             index.html, pago.html, admin.html, styles.css, js/, img/
test/               Pruebas de la API
```

## Pruebas
Necesitan un MongoDB corriendo. **La base indicada se borra**, usa una solo para pruebas:
```bash
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/papas_test npm test
```

## Imágenes
Las ilustraciones de `public/img` son SVG propias. Para usar fotos reales, edita el producto en el panel
de administración y pon la URL de la foto (https://...).
