// frontend/js/app.js
import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  listarColeccion,
  crearDocumento,
  actualizarDocumento,
  eliminarDocumento,
  inicializarDatosSiVacio
} from "./firebase-service.js";

let state = {
  productos: [],
  categorias: [],
  clientes: [],
  pedidos: [],
  usuarios: [],
  usuarioActual: null,
  carrito: JSON.parse(localStorage.getItem('techstore_cart') || '[]')
};

// ==========================================
// REGISTRO DE SERVICE WORKER (PWA)
// ==========================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}

let deferredPrompt;
const btnInstall = document.getElementById('btnInstall');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  btnInstall.classList.remove('hidden');
});

btnInstall.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.classList.add('hidden');
});

// ==========================================
// INICIALIZACIÓN Y SESIÓN DE FIREBASE AUTH
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  configurarNavegacion();
  cargarTodo();

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      if (state.usuarios.length === 0) {
        state.usuarios = await listarColeccion('usuarios');
      }
      const perfil = state.usuarios.find(u => u.uid === user.uid || u.correo === user.email);
      state.usuarioActual = perfil || {
        uid: user.uid,
        correo: user.email,
        nombre: user.email.split('@')[0],
        rol: user.email === 'admin@techstore.com' ? 'admin' : 'cliente'
      };
    } else {
      state.usuarioActual = null;
    }
    actualizarUIUsuario();
  });
});

function actualizarUIUsuario() {
  const btnAuth = document.getElementById('btnAuth');
  const btnTabAdmin = document.getElementById('btnTabAdmin');
  const checkoutInfo = document.getElementById('checkoutClienteInfo');

  if (state.usuarioActual) {
    btnAuth.textContent = `👤 ${state.usuarioActual.nombre} (Salir)`;
    btnAuth.onclick = cerrarSesion;

    if (state.usuarioActual.rol === 'admin') {
      btnTabAdmin.classList.remove('hidden');
    } else {
      btnTabAdmin.classList.add('hidden');
      document.getElementById('view-admin').classList.remove('active');
      document.getElementById('view-tienda').classList.add('active');
    }

    checkoutInfo.innerHTML = `<strong>${state.usuarioActual.nombre}</strong> (${state.usuarioActual.correo})`;
  } else {
    btnAuth.textContent = '👤 Ingresar';
    btnAuth.onclick = () => abrirModalAuth('login');
    btnTabAdmin.classList.add('hidden');
    document.getElementById('view-admin').classList.remove('active');
    document.getElementById('view-tienda').classList.add('active');
    checkoutInfo.textContent = 'Inicia sesión para finalizar tu compra';
  }
}

async function cerrarSesion() {
  await signOut(auth);
  toast('Sesión cerrada');
}

async function cargarTodo() {
  const statusEl = document.getElementById('apiStatus');
  statusEl.textContent = 'Conectando con Firebase...';
  try {
    await inicializarDatosSiVacio();

    const [prodList, catList, cliList, pedList, usrList] = await Promise.all([
      listarColeccion('productos'),
      listarColeccion('categorias'),
      listarColeccion('clientes'),
      listarColeccion('pedidos'),
      listarColeccion('usuarios')
    ]);

    state.productos = prodList.sort((a, b) => a.id - b.id);
    state.categorias = catList.sort((a, b) => a.id - b.id);
    state.clientes = cliList.sort((a, b) => a.id - b.id);
    state.pedidos = pedList.sort((a, b) => a.id - b.id);
    state.usuarios = usrList;

    statusEl.textContent = '● Firebase Conectado';
    statusEl.className = 'status-pill online';

    renderFiltros();
    renderCatalogo();
    renderAdmin();
    renderCarrito();
    actualizarUIUsuario();
  } catch (err) {
    console.error(err);
    statusEl.textContent = '● Error de conexión';
    statusEl.className = 'status-pill offline';
    toast('No se pudo conectar con Firebase Firestore');
  }
}

function siguienteId(lista) {
  if (!lista || lista.length === 0) return 1;
  return Math.max(...lista.map(item => Number(item.id) || 0)) + 1;
}

function configurarNavegacion() {
  document.querySelectorAll('.tab-btn[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.view === 'admin' && state.usuarioActual?.rol !== 'admin') {
        toast('Acceso solo para administradores');
        return;
      }
      document.querySelectorAll('.tab-btn[data-view]').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`view-${btn.dataset.view}`).classList.add('active');
    });
  });

  document.querySelectorAll('.subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.subtab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`admin-${btn.dataset.admin}`).classList.add('active');
    });
  });

  document.getElementById('searchInput').addEventListener('input', renderCatalogo);
  document.getElementById('categoryFilter').addEventListener('change', renderCatalogo);

  document.getElementById('btnOpenCart').addEventListener('click', () => {
    document.getElementById('cartDrawer').classList.add('open');
  });
  document.getElementById('btnCloseCart').addEventListener('click', () => {
    document.getElementById('cartDrawer').classList.remove('open');
  });
  document.getElementById('btnCheckout').addEventListener('click', procesarCompra);
}
// ==========================================
// CATÁLOGO Y CARRITO
// ==========================================
function renderFiltros() {
  const select = document.getElementById('categoryFilter');
  const valorActual = select.value;
  select.innerHTML = '<option value="">Todas las categorías</option>' +
    state.categorias
      .filter(c => c.activa)
      .map(c => `<option value="${c.nombre}">${c.nombre}</option>`)
      .join('');
  select.value = valorActual;
}

function precioConDescuento(p) {
  return p.descuento > 0 ? +(p.precio * (1 - p.descuento / 100)).toFixed(2) : p.precio;
}

function renderCatalogo() {
  const q = document.getElementById('searchInput').value.toLowerCase().trim();
  const cat = document.getElementById('categoryFilter').value;
  const grid = document.getElementById('productosGrid');

  const filtrados = state.productos.filter(p => {
    const matchCat = !cat || p.categoria === cat;
    const matchQ = !q || [p.nombre, p.marca, p.categoria, p.ingrediente, p.codigo]
      .some(campo => (campo || '').toLowerCase().includes(q));
    return matchCat && matchQ;
  });

  grid.innerHTML = filtrados.map(p => {
    const finalPrice = precioConDescuento(p);
    const sinStock = p.stock <= 0;
    return `
      <article class="product-card">
        <div class="product-img-wrap">
          <img src="${p.imagen || 'https://images.unsplash.com/photo-1518770660439-4636190af475'}" alt="${p.nombre}" />
          ${p.descuento > 0 ? `<span class="tag-discount">-${p.descuento}%</span>` : ''}
        </div>
        <div class="product-body">
          <div class="product-meta">${p.categoria} • ${p.marca} • ${p.sabor || ''}</div>
          <h3 class="product-title">${p.nombre}</h3>
          <p class="product-specs">${p.ingrediente || ''}</p>
          <small style="color:#64748b">Stock: ${p.stock} unid. (${p.tamano || 'Estándar'})</small>
          <div class="product-footer">
            <div>
              ${p.descuento > 0 ? `<span class="price-old">S/ ${Number(p.precio).toFixed(2)}</span>` : ''}
              <span class="price-now">S/ ${Number(finalPrice).toFixed(2)}</span>
            </div>
            <button class="btn-primary" ${sinStock ? 'disabled' : ''} onclick="agregarAlCarrito(${p.id})">
              ${sinStock ? 'Agotado' : '+ Agregar'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function agregarAlCarrito(productoId) {
  const prod = state.productos.find(p => p.id === productoId);
  if (!prod || prod.stock <= 0) return;

  const item = state.carrito.find(i => i.productoId === productoId);
  if (item) {
    if (item.cantidad < prod.stock) {
      item.cantidad++;
    } else {
      toast('Stock máximo alcanzado');
      return;
    }
  } else {
    state.carrito.push({ productoId, cantidad: 1 });
  }

  guardarCarrito();
  toast(`${prod.nombre} agregado al carrito`);
}

function cambiarCantidad(productoId, delta) {
  const idx = state.carrito.findIndex(i => i.productoId === productoId);
  if (idx === -1) return;
  const prod = state.productos.find(p => p.id === productoId);

  state.carrito[idx].cantidad += delta;
  if (state.carrito[idx].cantidad <= 0) {
    state.carrito.splice(idx, 1);
  } else if (prod && state.carrito[idx].cantidad > prod.stock) {
    state.carrito[idx].cantidad = prod.stock;
  }
  guardarCarrito();
}
function guardarCarrito() {
  localStorage.setItem('techstore_cart', JSON.stringify(state.carrito));
  renderCarrito();
}

function renderCarrito() {
  const container = document.getElementById('cartItems');
  const countEl = document.getElementById('cartCount');
  const totalEl = document.getElementById('cartTotal');
  let totalItems = 0;
  let totalMonto = 0;

  if (state.carrito.length === 0) {
    container.innerHTML = '<p style="color:#64748b;text-align:center;margin-top:24px;">Tu carrito está vacío.</p>';
    countEl.textContent = '0';
    totalEl.textContent = 'S/ 0.00';
    return;
  }

  container.innerHTML = state.carrito.map(item => {
    const prod = state.productos.find(p => p.id === item.productoId);
    if (!prod) return '';
    const unit = precioConDescuento(prod);
    totalItems += item.cantidad;
    totalMonto += unit * item.cantidad;

    return `
      <div class="cart-item">
        <div>
          <strong>${prod.nombre}</strong>
          <div style="font-size:0.82rem;color:#64748b;">S/ ${Number(unit).toFixed(2)} c/u</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button class="btn-sm" onclick="cambiarCantidad(${prod.id}, -1)">-</button>
          <span>${item.cantidad}</span>
          <button class="btn-sm" onclick="cambiarCantidad(${prod.id}, 1)">+</button>
        </div>
      </div>
    `;
  }).join('');

  countEl.textContent = totalItems;
  totalEl.textContent = `S/ ${totalMonto.toFixed(2)}`;
}
// ==========================================
// PROCESAR COMPRA (REQUIERE LOGIN)
// ==========================================
async function procesarCompra() {
  if (state.carrito.length === 0) {
    toast('Agrega productos antes de comprar');
    return;
  }

  if (!state.usuarioActual) {
    document.getElementById('cartDrawer').classList.remove('open');
    abrirModalAuth('login');
    toast('Inicia sesión o regístrate para completar tu compra');
    return;
  }

  let clienteObj = state.clientes.find(c => c.correo === state.usuarioActual.correo);
  let clienteId = clienteObj ? clienteObj.id : null;

  if (!clienteId) {
    clienteId = siguienteId(state.clientes);
    await crearDocumento('clientes', {
      id: clienteId,
      nombre: state.usuarioActual.nombre,
      apellido: state.usuarioActual.apellido || '',
      telefono: state.usuarioActual.telefono || 'Sin teléfono',
      correo: state.usuarioActual.correo,
      direccion: state.usuarioActual.direccion || 'Huancayo'
    });
  }

  let totalPedido = 0;
  const itemsDetalle = [];

  for (const item of state.carrito) {
    const prod = state.productos.find(p => p.id === item.productoId);
    if (!prod) continue;
    const precioUnit = precioConDescuento(prod);
    const subtotal = +(precioUnit * item.cantidad).toFixed(2);
    totalPedido += subtotal;
    itemsDetalle.push({
      productoId: prod.id,
      nombreProducto: prod.nombre,
      cantidad: item.cantidad,
      precio: precioUnit,
      subtotal,
      productoObj: prod
    });
  }

  const pedidoCreado = await crearDocumento('pedidos', {
    id: siguienteId(state.pedidos),
    clienteId,
    clienteCorreo: state.usuarioActual.correo,
    fecha: new Date().toISOString(),
    total: +totalPedido.toFixed(2),
    estado: 'Pendiente',
    detalles: itemsDetalle.map(({ productoObj, ...d }) => d)
  });
  for (const det of itemsDetalle) {
    const nuevoStock = Math.max(0, det.productoObj.stock - det.cantidad);
    await actualizarDocumento('productos', det.productoObj.firestoreId, {
      stock: nuevoStock,
      disponibilidad: nuevoStock > 0 ? 'Disponible' : 'Agotado'
    });
  }

  state.carrito = [];
  guardarCarrito();
  document.getElementById('cartDrawer').classList.remove('open');
  await cargarTodo();
  toast(`¡Pedido #${pedidoCreado.id} registrado con éxito!`);
}

// ==========================================
// PANEL ADMINISTRACIÓN (CRUD)
// ==========================================
function renderAdmin() {
  document.getElementById('tablaProductos').innerHTML = state.productos.map(p => `
    <tr>
      <td>${p.id}</td><td>${p.codigo}</td><td><strong>${p.nombre}</strong></td>
      <td>${p.categoria}</td><td>${p.marca} (${p.sabor || ''})</td>
      <td>S/ ${Number(p.precio).toFixed(2)}</td><td>${p.descuento}%</td><td>${p.stock}</td>
      <td>
        <button class="btn-sm" onclick="abrirModalProducto(${p.id})">Editar</button>
        <button class="btn-sm danger" onclick="eliminarEntidad('productos', ${p.id})">Eliminar</button>
      </td>
    </tr>
  `).join('');

  document.getElementById('tablaCategorias').innerHTML = state.categorias.map(c => `
    <tr>
      <td>${c.id}</td><td><strong>${c.nombre}</strong></td><td>${c.descripcion}</td>
      <td>${c.activa ? '✅ Activa' : '⛔ Inactiva'}</td>
      <td>
        <button class="btn-sm" onclick="abrirModalCategoria(${c.id})">Editar</button>
        <button class="btn-sm danger" onclick="eliminarEntidad('categorias', ${c.id})">Eliminar</button>
      </td>
    </tr>
  `).join('');

  document.getElementById('tablaClientes').innerHTML = state.clientes.map(c => `
    <tr>
      <td>${c.id}</td><td><strong>${c.nombre} ${c.apellido}</strong></td>
      <td>${c.telefono}</td><td>${c.correo}</td><td>${c.direccion}</td>
      <td>
        <button class="btn-sm" onclick="abrirModalCliente(${c.id})">Editar</button>
        <button class="btn-sm danger" onclick="eliminarEntidad('clientes', ${c.id})">Eliminar</button>
      </td>
    </tr>
  `).join('');

  document.getElementById('tablaPedidos').innerHTML = state.pedidos.map(p => {
    const cli = state.clientes.find(c => c.id === p.clienteId);
    const nombreCli = cli ? `${cli.nombre} ${cli.apellido}` : (p.clienteCorreo || `Cliente #${p.clienteId}`);
    return `
      <tr>
        <td>#${p.id}</td><td>${nombreCli}</td><td>${new Date(p.fecha).toLocaleDateString('es-PE')}</td>
        <td><strong>S/ ${Number(p.total).toFixed(2)}</strong></td>
        <td>
          <select onchange="cambiarEstadoPedido(${p.id}, this.value)">
            ${['Pendiente', 'Procesando', 'Enviado', 'Entregado'].map(est =>
              `<option value="${est}" ${p.estado === est ? 'selected' : ''}>${est}</option>`
            ).join('')}
          </select>
        </td>
        <td>
          <button class="btn-sm" onclick="verDetallePedido(${p.id})">Detalle</button>
          <button class="btn-sm danger" onclick="eliminarEntidad('pedidos', ${p.id})">Eliminar</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function eliminarEntidad(recurso, id) {
  if (!confirm('¿Seguro que deseas eliminar este registro?')) return;
  const item = state[recurso]?.find(x => x.id === id);
  if (!item?.firestoreId) return;
  await eliminarDocumento(recurso, item.firestoreId);
  await cargarTodo();
  toast('Registro eliminado de Firebase');
}

async function cambiarEstadoPedido(id, estado) {
  const ped = state.pedidos.find(p => p.id === id);
  if (!ped?.firestoreId) return;
  await actualizarDocumento('pedidos', ped.firestoreId, { estado });
  ped.estado = estado;
  toast(`Pedido #${id} actualizado a ${estado}`);
}

async function verDetallePedido(id) {
  const ped = state.pedidos.find(p => p.id === id);
  const filas = (ped?.detalles || []).map(d => {
    const prod = state.productos.find(p => p.id === d.productoId);
    return `<tr>
      <td>${prod ? prod.nombre : (d.nombreProducto || 'Producto #' + d.productoId)}</td>
      <td>${d.cantidad}</td>
      <td>S/ ${Number(d.precio).toFixed(2)}</td>
      <td>S/ ${Number(d.subtotal).toFixed(2)}</td>
    </tr>`;
  }).join('');

  abrirModal(`Detalle del Pedido #${id}`, `
    <table>
      <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
      <tbody>${filas || '<tr><td colspan="4">Sin detalles registrados</td></tr>'}</tbody>
    </table>
  `);
}
// ==========================================
// MODAL DE INICIO DE SESIÓN Y REGISTRO
// ==========================================
function abrirModalAuth(modo = 'login') {
  const esLogin = modo === 'login';
  abrirModal(esLogin ? 'Iniciar Sesión' : 'Crear Cuenta', `
    <form id="formAuth" class="form-grid">
      ${!esLogin ? `
        <div class="form-group"><label>Nombre</label><input name="nombre" required /></div>
        <div class="form-group"><label>Apellido</label><input name="apellido" required /></div>
        <div class="form-group"><label>Teléfono</label><input name="telefono" required /></div>
        <div class="form-group"><label>Dirección</label><input name="direccion" required /></div>
      ` : ''}
      <div class="form-group full"><label>Correo electrónico</label><input type="email" name="correo" required /></div>
      <div class="form-group full"><label>Contraseña (mín. 6 caracteres)</label><input type="password" name="password" minlength="6" required /></div>
      <div class="form-group full">
        <button type="submit" class="btn-primary full-width">
          ${esLogin ? 'Ingresar' : 'Registrarme'}
        </button>
      </div>
      <div class="form-group full" style="text-align:center;margin-top:6px;">
        ${esLogin
          ? '¿No tienes cuenta? <a href="#" onclick="event.preventDefault(); abrirModalAuth(\'registro\')">Regístrate aquí</a>'
          : '¿Ya tienes cuenta? <a href="#" onclick="event.preventDefault(); abrirModalAuth(\'login\')">Inicia sesión</a>'
        }
      </div>
    </form>
  `);

  document.getElementById('formAuth').onsubmit = async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target).entries());
    const correo = datos.correo.trim().toLowerCase();

    try {
      if (esLogin) {
        await signInWithEmailAndPassword(auth, correo, datos.password);
        cerrarModal();
        toast('¡Bienvenido de nuevo!');
      } else {
        const cred = await createUserWithEmailAndPassword(auth, correo, datos.password);
        const rol = correo === 'admin@techstore.com' ? 'admin' : 'cliente';

        const nuevoUsuario = await crearDocumento('usuarios', {
          uid: cred.user.uid,
          nombre: datos.nombre.trim(),
          apellido: datos.apellido.trim(),
          telefono: datos.telefono.trim(),
          direccion: datos.direccion.trim(),
          correo,
          rol
        });

        await crearDocumento('clientes', {
          id: siguienteId(state.clientes),
          nombre: datos.nombre.trim(),
          apellido: datos.apellido.trim(),
          telefono: datos.telefono.trim(),
          correo,
          direccion: datos.direccion.trim()
        });

        state.usuarios.push(nuevoUsuario);
        state.usuarioActual = nuevoUsuario;
        cerrarModal();
        await cargarTodo();
        toast('Cuenta creada e iniciada con éxito');
      }
    } catch (err) {
      console.error(err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        toast('Correo o contraseña incorrectos');
      } else if (err.code === 'auth/email-already-in-use') {
        toast('Ese correo ya está registrado');
      } else {
        toast('Error de autenticación: ' + err.message);
      }
    }
  };
}
// ==========================================
// MODALES CRUD
// ==========================================
function abrirModalProducto(id = null) {
  const existente = id ? state.productos.find(x => x.id === id) : null;
  const p = existente || {
    codigo: '', nombre: '', categoria: state.categorias[0]?.nombre || 'Laptops',
    presentacion: 'Caja', tamano: '', sabor: '', precio: 0, stock: 10,
    marca: '', ingrediente: '', disponibilidad: 'Disponible', descuento: 0,
    imagen: '', descripcion: ''
  };

  abrirModal(id ? `Editar Producto #${id}` : 'Nuevo Producto', `
    <form id="formProducto" class="form-grid">
      <div class="form-group"><label>Código</label><input name="codigo" value="${p.codigo}" required /></div>
      <div class="form-group"><label>Nombre</label><input name="nombre" value="${p.nombre}" required /></div>
      <div class="form-group"><label>Categoría</label>
        <select name="categoria">
          ${state.categorias.map(c => `<option value="${c.nombre}" ${p.categoria === c.nombre ? 'selected' : ''}>${c.nombre}</option>`).join('')}
        </select>
      </div>
      <div class="form-group"><label>Marca</label><input name="marca" value="${p.marca}" required /></div>
      <div class="form-group"><label>Color / Acabado</label><input name="sabor" value="${p.sabor || ''}" /></div>
      <div class="form-group"><label>Tamaño / Formato</label><input name="tamano" value="${p.tamano || ''}" /></div>
      <div class="form-group"><label>Presentación</label><input name="presentacion" value="${p.presentacion || ''}" /></div>
      <div class="form-group"><label>Precio (S/)</label><input type="number" step="0.01" name="precio" value="${p.precio}" required /></div>
      <div class="form-group"><label>Stock</label><input type="number" name="stock" value="${p.stock}" required /></div>
      <div class="form-group"><label>Descuento (%)</label><input type="number" step="0.1" name="descuento" value="${p.descuento}" /></div>
      <div class="form-group full"><label>Especificaciones Técnicas</label><input name="ingrediente" value="${p.ingrediente || ''}" /></div>
      <div class="form-group full"><label>URL de Imagen</label><input name="imagen" value="${p.imagen || ''}" /></div>
      <div class="form-group full"><label>Descripción</label><textarea name="descripcion" rows="2">${p.descripcion || ''}</textarea></div>
      <div class="form-group full"><button type="submit" class="btn-primary full-width">Guardar Producto</button></div>
    </form>
  `);

  document.getElementById('formProducto').onsubmit = async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    payload.precio = parseFloat(payload.precio);
    payload.stock = parseInt(payload.stock, 10);
    payload.descuento = parseFloat(payload.descuento || 0);
    payload.disponibilidad = payload.stock > 0 ? 'Disponible' : 'Agotado';

    if (existente) {
      await actualizarDocumento('productos', existente.firestoreId, payload);
    } else {
      payload.id = siguienteId(state.productos);
      await crearDocumento('productos', payload);
    }
    cerrarModal();
    await cargarTodo();
    toast('Producto guardado en Firebase');
  };
}

function abrirModalCategoria(id = null) {
  const existente = id ? state.categorias.find(x => x.id === id) : null;
  const c = existente || { nombre: '', descripcion: '', activa: true };

  abrirModal(id ? `Editar Categoría #${id}` : 'Nueva Categoría', `
    <form id="formCategoria" class="form-grid">
      <div class="form-group full"><label>Nombre</label><input name="nombre" value="${c.nombre}" required /></div>
      <div class="form-group full"><label>Descripción</label><input name="descripcion" value="${c.descripcion}" required /></div>
      <div class="form-group full"><label><input type="checkbox" name="activa" ${c.activa ? 'checked' : ''} /> Categoría Activa</label></div>
      <div class="form-group full"><button type="submit" class="btn-primary full-width">Guardar Categoría</button></div>
    </form>
  `);

  document.getElementById('formCategoria').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = { nombre: fd.get('nombre'), descripcion: fd.get('descripcion'), activa: fd.get('activa') === 'on' };
    if (existente) {
      await actualizarDocumento('categorias', existente.firestoreId, payload);
    } else {
      payload.id = siguienteId(state.categorias);
      await crearDocumento('categorias', payload);
    }
    cerrarModal();
    await cargarTodo();
    toast('Categoría guardada en Firebase');
  };
}

function abrirModalCliente(id = null) {
  const existente = id ? state.clientes.find(x => x.id === id) : null;
  const c = existente || { nombre: '', apellido: '', telefono: '', correo: '', direccion: '' };

  abrirModal(id ? `Editar Cliente #${id}` : 'Nuevo Cliente', `
    <form id="formCliente" class="form-grid">
      <div class="form-group"><label>Nombre</label><input name="nombre" value="${c.nombre}" required /></div>
      <div class="form-group"><label>Apellido</label><input name="apellido" value="${c.apellido}" required /></div>
      <div class="form-group"><label>Teléfono</label><input name="telefono" value="${c.telefono}" required /></div>
      <div class="form-group"><label>Correo</label><input type="email" name="correo" value="${c.correo}" required /></div>
      <div class="form-group full"><label>Dirección</label><input name="direccion" value="${c.direccion}" required /></div>
      <div class="form-group full"><button type="submit" class="btn-primary full-width">Guardar Cliente</button></div>
    </form>
  `);

  document.getElementById('formCliente').onsubmit = async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    if (existente) {
      await actualizarDocumento('clientes', existente.firestoreId, payload);
    } else {
      payload.id = siguienteId(state.clientes);
      await crearDocumento('clientes', payload);
    }
    cerrarModal();
    await cargarTodo();
    toast('Cliente guardado en Firebase');
  };
}

function abrirModal(titulo, html) {
  document.getElementById('modalTitle').textContent = titulo;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('modalBackdrop').classList.add('open');
}

function cerrarModal() {
  document.getElementById('modalBackdrop').classList.remove('open');
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2500);
}

window.abrirModalAuth = abrirModalAuth;
window.agregarAlCarrito = agregarAlCarrito;
window.cambiarCantidad = cambiarCantidad;
window.abrirModalProducto = abrirModalProducto;
window.abrirModalCategoria = abrirModalCategoria;
window.abrirModalCliente = abrirModalCliente;
window.eliminarEntidad = eliminarEntidad;
window.cambiarEstadoPedido = cambiarEstadoPedido;
window.verDetallePedido = verDetallePedido;
window.cerrarModal = cerrarModal;