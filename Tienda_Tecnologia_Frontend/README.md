# TechStore - Frontend PWA (Conectado a Render)

Frontend web progresivo (PWA) de **Tienda de Tecnología**, configurado para consumir directamente la API desplegada en Render:

- **API Base URL:** `https://tienda-tecnologia2-0.onrender.com/api`

## Estructura

- `frontend/index.html`: Catálogo de productos, carrito de compras y panel administrativo CRUD (Productos, Categorías, Clientes y Pedidos).
- `frontend/js/config.js`: URL de conexión hacia `https://tienda-tecnologia2-0.onrender.com/api`.
- `frontend/js/app.js`: Consumo de endpoints REST (`fetch`), gestión de carrito en `localStorage` y registro de Service Worker.
- `frontend/css/styles.css`: Estilos responsivos.
- `frontend/manifest.json`, `frontend/service-worker.js`, `frontend/offline.html`, `frontend/icons/`: Soporte PWA instalable y modo offline.
- `firebase.json`: Configuración lista para desplegar la carpeta `frontend` en Firebase Hosting (o directamente en Vercel / GitHub Pages).
