/* -------------------------
  ALMACENAMIENTO y USUARIOS
-------------------------*/

const LS_USERS = 'pv_users_v1';
const LS_SESSION = 'pv_session_v1';
const LS_INVENTARIO = 'inventario';

const $ = id => document.getElementById(id);

const showMsg = txt => {
  const el = $("mensaje");
  el.innerText = txt;
  el.classList.remove('hidden');
  setTimeout(()=>el.classList.add('hidden'), 2000);
};

/* HASH en SHA-256 para seguridad de contraseñas */
async function hashPassword(pw){
  const enc = new TextEncoder().encode(pw);
  const hash = await crypto.subtle.digest('SHA-256', enc);
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

function getUsers(){ return JSON.parse(localStorage.getItem(LS_USERS) || '[]'); }
function saveUsers(arr){ localStorage.setItem(LS_USERS, JSON.stringify(arr)); }
function setSession(username){ localStorage.setItem(LS_SESSION, username); }
function clearSession(){ localStorage.removeItem(LS_SESSION); }
function getSession(){ return localStorage.getItem(LS_SESSION); }

/* Crear Admin por defecto si no existe */
async function ensureDefaultAdmin(){
  let users = getUsers();
  if(users.length === 0){
    users.push({
      username:'admin',
      passHash: await hashPassword('admin123'),
      role:'admin',
      active:true
    });
    saveUsers(users);
  }
}

/* Crear usuario nuevo */
async function createUser(username, password, role='employee', active=false){
  let users = getUsers();
  if(users.find(u=>u.username===username)) throw new Error('Ya existe ese usuario');
  const passHash = await hashPassword(password);
  users.push({ username, passHash, role, active });
  saveUsers(users);
}

/* Eliminar usuario */
function deleteUser(username){
  let users = getUsers().filter(u=>u.username!==username);
  saveUsers(users);
}

/* Cambiar estatus activo/inactivo */
function toggleActive(username){
  let users = getUsers();
  let u = users.find(x=>x.username===username);
  if(u){ u.active = !u.active; saveUsers(users); }
}

/* Resetear contraseña (admin) */
async function changePassword(username, newPass){
  let users = getUsers();
  let u = users.find(x=>x.username===username);
  if(u){
    u.passHash = await hashPassword(newPass);
    saveUsers(users);
  }
}

/* Intento de login */
async function loginAttempt(username, password){
  let users = getUsers();
  let u = users.find(x=>x.username===username);
  if(!u) throw new Error('Usuario no encontrado');
  if(!u.active) throw new Error('Cuenta desactivada. Pida autorización');
  if(u.passHash !== await hashPassword(password)) throw new Error('Contraseña incorrecta');
  setSession(u.username);
  return u;
}

/* -------------------------
  INVENTARIO
-------------------------*/
let inventario = JSON.parse(localStorage.getItem(LS_INVENTARIO) || '[]');
let ventas = [];

function saveInventario(){ localStorage.setItem(LS_INVENTARIO, JSON.stringify(inventario)); }

function renderInventario(){
  const tabla = $("tablaInventario");
  if(!tabla) return;
  
  tabla.innerHTML = inventario.map((p,i)=>`
    <tr class="hover:bg-gray-50">
      <td class="p-2">${p.codigo}</td>
      <td class="p-2">${p.nombre}</td>
      <td class="p-2">$${p.precio.toFixed(2)}</td>
      <td class="p-2">${p.stock}</td>
      <td class="p-2">
        <button onclick="eliminarProducto(${i})" class="bg-red-400 hover:bg-red-500 text-white rounded px-2">X</button>
      </td>
    </tr>
  `).join('');
}

function agregarProducto(){
  const cod = $("codigo").value.trim();
  const nom = $("nombre").value.trim();
  const pre = parseFloat($("precio").value);
  const sto = parseInt($("stock").value);

  if(!cod || !nom || isNaN(pre) || pre <= 0 || isNaN(sto) || sto < 0){
    alert("Datos inválidos. Asegúrese de que el precio y stock sean números positivos.");
    return;
  }

  let existe = inventario.find(p=>p.codigo===cod);
  if(existe){
    existe.stock += sto;
    showMsg("Stock actualizado");
  } else {
    inventario.push({codigo:cod, nombre:nom, precio:pre, stock:sto});
    showMsg("Producto agregado");
  }
  saveInventario();
  renderInventario();
  // Limpiar campos
  ['codigo','nombre','precio','stock'].forEach(id=>$(id).value='');
}

function eliminarProducto(i){
  inventario.splice(i,1);
  saveInventario();
  renderInventario();
}

/* -------------------------
  VENTAS
-------------------------*/

function agregarVenta(){
  const cod = $("codigoVenta").value.trim();
  let prod = inventario.find(p=>p.codigo===cod);

  if(!prod) return alert("Producto no encontrado");
  if(prod.stock <= 0) return alert("Producto sin stock");
  
  // Descontar del inventario
  prod.stock--;

  let v = ventas.find(x=>x.codigo===cod);

  // Agregar a la venta actual
  if(v) v.cantidad++;
  else ventas.push({codigo:prod.codigo, nombre:prod.nombre, precio:prod.precio, cantidad:1});

  saveInventario();
  renderInventario();
  renderVentas();
  showMsg("Producto añadido a la venta");
  $("codigoVenta").value = '';
}

function renderVentas(){
  let total = 0;
  const tabla = $("tablaVentas");
  if(!tabla) return;

  tabla.innerHTML = ventas.map(v=>{
    let sub = v.precio * v.cantidad;
    total += sub;
    return `
      <tr class="highlight hover:bg-gray-50">
        <td class="p-2">${v.nombre}</td>
        <td class="p-2">$${v.precio.toFixed(2)}</td>
        <td class="p-2">${v.cantidad}</td>
        <td class="p-2">$${sub.toFixed(2)}</td>
      </tr>
    `;
  }).join('');
  $("totalVenta").innerText = total.toFixed(2);
}

function generarPDF(){
  if(ventas.length === 0) return showMsg("No hay productos para generar el PDF");
  
  const {jsPDF} = window.jspdf;
  const doc = new jsPDF();
  doc.text("Ticket de Venta", 10,10);
  doc.text("---------------------------------------", 10,15);

  let y = 20, total = 0;
  ventas.forEach(v=>{
    let sub = v.precio * v.cantidad;
    total+= sub;
    doc.text(`${v.nombre} x ${v.cantidad} = $${sub.toFixed(2)}`,10,y);
    y+=6;
  });
  doc.text("---------------------------------------", 10,y);
  doc.text(`TOTAL = $${total.toFixed(2)}`,10,y+8);
  doc.text("¡Gracias por su compra!", 10,y+15);

  doc.save("ticket_venta.pdf");
  clearSales();
  showMsg("Ticket PDF generado y venta vaciada");
}

function clearSales(){
  ventas = [];
  renderVentas();
}

/* -------------------------
  ESCÁNER
-------------------------*/

// El escáner activo de esta versión usa BarcodeDetector en script.js.

/* -------------------------
  PANEL ADMIN
-------------------------*/

async function renderUsersList(){
  const users = getUsers();
  const listDiv = $("users-list");
  if(!listDiv) return;

  listDiv.innerHTML = users.map(u=>`
    <div class="border p-2 rounded flex flex-wrap justify-between items-center bg-gray-50">
      <div>
        <div class="font-bold">${u.username} <span class="text-sm ${u.role==='admin'?'text-yellow-700':'text-green-700'}">(${u.role})</span></div>
        <div class="text-xs text-gray-500">Activo: ${u.active?'Sí ✅':'No ❌'}</div>
      </div>

      <div class="flex flex-wrap gap-2 mt-2 sm:mt-0">
        ${u.username !== getSession() ? 
          `<button class="bg-yellow-300 hover:bg-yellow-400 px-2 py-1 rounded text-sm"
          onclick="toggleActive('${u.username}'); renderUsersList();">Activar/Desactivar</button>`
        : `<span class="text-xs text-gray-500">Sesión actual</span>`}

        <button class="bg-blue-300 hover:bg-blue-400 px-2 py-1 rounded text-sm"
          onclick="resetPwd('${u.username}')">Reset Pass</button>

        ${u.username !== getSession() ? 
          `<button class="bg-red-300 hover:bg-red-400 px-2 py-1 rounded text-sm"
            onclick="deleteUser('${u.username}'); renderUsersList();">Eliminar</button>`
        : ''}
      </div>
    </div>
  `).join('');
}

async function resetPwd(username){
  const np = prompt("Nueva contraseña para " + username);
  if(!np || np.length < 4) return alert("Contraseña inválida o muy corta (mínimo 4)");
  await changePassword(username, np);
  showMsg("Contraseña cambiada para " + username);
}

/* -------------------------
  LOGIN / REGISTRO / SESIÓN
-------------------------*/

function showAppForUser(u){
  $("login-screen").classList.add("hidden");
  $("register-screen").classList.add("hidden");
  $("app").classList.remove("hidden");
  $("btn-logout").classList.remove("hidden");

  $("user-badge").classList.remove("hidden");
  $("user-name-display").innerText = u.username;

  const rb = $("role-badge");
  rb.innerText = u.role === "admin" ? "Administrador" : "Empleado";
  rb.className =
    (u.role==="admin"
      ? "ml-2 px-2 py-1 rounded text-xs bg-yellow-300 text-yellow-900 font-bold"
      : "ml-2 px-2 py-1 rounded text-xs bg-green-300 text-green-900 font-bold");

  if(u.role==="admin"){
    $("admin-panel").classList.remove("hidden");
    renderUsersList();
  } else {
    $("admin-panel").classList.add("hidden");
  }
}

function logout(){
  clearSession();
  $("app").classList.add("hidden");
  $("btn-logout").classList.add("hidden");
  $("login-screen").classList.remove("hidden");
  $("login-username").value = '';
  $("login-password").value = '';
}

/* -------------------------
  INICIALIZACIÓN DE EVENTOS
-------------------------*/

window.addEventListener("DOMContentLoaded", async ()=>{

  // Asegura la existencia del administrador por defecto
  await ensureDefaultAdmin();

  // --- LOGIN ---
  const btnLogin = $("btn-login");
  if(btnLogin) {
    btnLogin.onclick = async ()=>{
      try{
        let u = await loginAttempt($("login-username").value, $("login-password").value);
        showAppForUser(u);
      }catch(e){ alert(e.message); }
    };
  }

  // --- LOGOUT ---
  const btnLogout = $("btn-logout");
  if(btnLogout) btnLogout.onclick = logout;

  // --- MOSTRAR/OCULTAR CONTRASEÑAS ---
  const setupPasswordToggle = (toggleBtnId, passwordFieldId, openEyeId, closedEyeId) => {
    const toggleBtn = $(toggleBtnId);
    const passwordField = $(passwordFieldId);
    const openEye = $(openEyeId);
    const closedEye = $(closedEyeId);

    if (toggleBtn) {
      toggleBtn.onclick = () => {
        if (passwordField.type === "password") {
          passwordField.type = "text";
          openEye.classList.add("hidden");
          closedEye.classList.remove("hidden");
        } else {
          passwordField.type = "password";
          openEye.classList.remove("hidden");
          closedEye.classList.add("hidden");
        }
      };
    }
  };

  setupPasswordToggle("toggle-login-password", "login-password", "eye-login-open", "eye-login-closed");
  setupPasswordToggle("toggle-reg-password", "reg-password", "eye-reg-open", "eye-reg-closed");
  setupPasswordToggle("toggle-reg-confirm-password", "reg-password-confirm", "eye-reg-confirm-open", "eye-reg-confirm-closed");
  setupPasswordToggle("toggle-new-password", "new-password", "eye-new-open", "eye-new-closed");


  // --- NAVEGACIÓN PANTALLAS ---
  const btnRegScreen = $("btn-register-screen");
  if(btnRegScreen) {
    btnRegScreen.onclick = () => {
      $("login-screen").classList.add("hidden");
      $("register-screen").classList.remove("hidden");
    };
  }

  const btnBackLogin = $("btn-back-login");
  if(btnBackLogin) {
    btnBackLogin.onclick = () => {
      $("register-screen").classList.add("hidden");
      $("login-screen").classList.remove("hidden");
    };
  }
  
  // --- REGISTRO USUARIO ---
  const btnRegister = $("btn-register");
  if(btnRegister) {
    btnRegister.onclick = async ()=>{
      const username = $("reg-username").value.trim();
      const pass = $("reg-password").value.trim();
      const passConfirm = $("reg-password-confirm").value.trim();
      
      if(!username || pass.length < 4) return alert('Datos incompletos o contraseña muy corta.');
      if(pass !== passConfirm) return alert('Las contraseñas no coinciden.');

      try{
        await createUser(username, pass, 'employee', false); 
        showMsg("Cuenta creada. Pida al administrador que la active.");
        $("register-screen").classList.add("hidden");
        $("login-screen").classList.remove("hidden");
      }catch(e){ alert(e.message); }
    };
  }

  // --- CREAR USUARIO (ADMIN) ---
  const btnCreateUser = $("btn-create-user");
  if(btnCreateUser){
    btnCreateUser.onclick = async ()=>{
      const username = $("new-username").value.trim();
      const pass = $("new-password").value.trim();
      const role = $("new-role").value;
      const active = $("new-active").checked;
      
      if(!username || pass.length < 4) return alert('Datos incompletos o contraseña muy corta.');

      try{
        await createUser(username, pass, role, active);
        renderUsersList();
        showMsg("Usuario de " + role + " creado");
      }catch(e){ alert(e.message); }
    };
  }

  // --- BOTONES ACCIONES PRINCIPALES ---
  const btnAddProd = $("btn-add-product");
  if(btnAddProd) btnAddProd.onclick = agregarProducto;

  const btnAddSale = $("btn-add-sale");
  if(btnAddSale) btnAddSale.onclick = agregarVenta;

  const btnGenPDF = $("btn-generate-pdf");
  if(btnGenPDF) btnGenPDF.onclick = generarPDF;

  const btnClearSales = $("btn-clear-sales");
  if(btnClearSales) btnClearSales.onclick = clearSales;

  // --- BOTONES ESCÁNER ---
  const btnScanInv = $("btn-scan-inv");
  if(btnScanInv) btnScanInv.onclick = ()=> iniciarScanner("codigo");

  const btnScanSale = $("btn-scan-sale");
  if(btnScanSale) btnScanSale.onclick = ()=> iniciarScanner("codigoVenta");

  // --- AUTOLOGIN SI HAY SESIÓN ---
  const ses = getSession();
  if(ses){
    let user = getUsers().find(u=>u.username===ses);
    if(user && user.active) showAppForUser(user);
    else clearSession();
  }

  // Render inicial de datos
  renderInventario();
  renderVentas();
});

/* Exponer funciones globales para que funcionen los onclick en el HTML */
window.eliminarProducto = eliminarProducto;
window.iniciarScanner = iniciarScanner;
window.detenerScanner = detenerScanner;
window.toggleActive = toggleActive;
window.deleteUser = deleteUser;
window.resetPwd = resetPwd;