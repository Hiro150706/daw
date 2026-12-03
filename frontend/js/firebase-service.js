// frontend/js/firebase-service.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
};

export async function listarColeccion(nombre) {
  const snap = await getDocs(collection(db, nombre));
  return snap.docs.map(d => ({
    firestoreId: d.id,
    ...d.data()
  }));
}

export async function crearDocumento(nombre, data) {
  const docRef = await addDoc(collection(db, nombre), data);
  return { firestoreId: docRef.id, ...data };
}

export async function actualizarDocumento(nombre, firestoreId, data) {
  const ref = doc(db, nombre, firestoreId);
  const { firestoreId: _, ...limpio } = data;
  await updateDoc(ref, limpio);
}

export async function eliminarDocumento(nombre, firestoreId) {
  await deleteDoc(doc(db, nombre, firestoreId));
}

export async function inicializarDatosSiVacio() {
  const prods = await listarColeccion("productos");
  if (prods.length > 0) return;

  const categoriasIniciales = [
    { id: 1, nombre: "Laptops", descripcion: "Laptops gamer, oficina y diseño", activa: true },
    { id: 2, nombre: "Periféricos", descripcion: "Teclados, mouse y audífonos", activa: true },
    { id: 3, nombre: "Monitores", descripcion: "Monitores IPS, curvos y 144Hz", activa: true },
    { id: 4, nombre: "Componentes", descripcion: "RAM, SSD, tarjetas gráficas", activa: true }
  ];

  const productosIniciales = [
    {
      id: 1,
      codigo: "T001",
      nombre: "Laptop ASUS VivoBook 15",
      categoria: "Laptops",
      presentacion: "Caja sellada",
      tamano: "15.6 pulgadas",
      sabor: "Plata",
      precio: 2450.00,
      stock: 12,
      marca: "ASUS",
      ingrediente: "Intel Core i5-1335U, 16GB RAM, 512GB SSD NVMe",
      disponibilidad: "Disponible",
      descuento: 10,
      imagen: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600",
      descripcion: "Laptop ultradelgada ideal para universidad y trabajo profesional."
    },
    {
      id: 2,
      codigo: "T002",
      nombre: "Mouse Gamer Logitech G502 Hero",
      categoria: "Periféricos",
      presentacion: "Blíster",
      tamano: "Estándar",
      sabor: "Negro",
      precio: 220.00,
      stock: 30,
      marca: "Logitech",
      ingrediente: "Sensor HERO 25K, 11 botones programables, RGB",
      disponibilidad: "Disponible",
      descuento: 5,
      imagen: "https://images.unsplash.com/photo-1527814050087-3793815479db?w=600",
      descripcion: "Mouse ergonómico de alta precisión para gaming competitivo."
    },
    {
      id: 3,
      codigo: "T003",
      nombre: "Teclado Mecánico Redragon Kumara",
      categoria: "Periféricos",
      presentacion: "Caja",
      tamano: "TKL 80%",
      sabor: "Negro",
      precio: 185.00,
      stock: 25,
      marca: "Redragon",
      ingrediente: "Switches Outemu Blue, retroiluminación RGB, anti-ghosting",
      disponibilidad: "Disponible",
      descuento: 0,
      imagen: "https://images.unsplash.com/photo-1511467687858-23d96c32e4ae?w=600",
      descripcion: "Teclado mecánico compacto con estructura reforzada."
    },
    {
      id: 4,
      codigo: "T004",
      nombre: "Monitor Samsung Odyssey G3 24\"",
      categoria: "Monitores",
      presentacion: "Caja",
      tamano: "24 pulgadas",
      sabor: "Negro",
      precio: 690.00,
      stock: 15,
      marca: "Samsung",
      ingrediente: "Panel VA 144Hz, 1ms MPRT, Full HD, AMD FreeSync",
      disponibilidad: "Disponible",
      descuento: 10,
      imagen: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=600",
      descripcion: "Monitor gamer fluido con base ajustable en altura."
    }
  ];

  const clientesIniciales = [
    { id: 1, nombre: "María", apellido: "García", telefono: "964123456", correo: "maria.garcia@correo.com", direccion: "Av. Giráldez 420, Huancayo" },
    { id: 2, nombre: "Carlos", apellido: "Mendoza", telefono: "954987654", correo: "carlos.m@correo.com", direccion: "Jr. Puno 315, Huancayo" }
  ];

  for (const c of categoriasIniciales) await crearDocumento("categorias", c);
  for (const p of productosIniciales) await crearDocumento("productos", p);
  for (const cl of clientesIniciales) await crearDocumento("clientes", cl);
}