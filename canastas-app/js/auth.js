/**
 * auth.js — Autenticación por cédula + PIN con roles
 * Control de Canastillas TYM · Fase 1
 *
 * El login consulta la tabla `usuarios` en Supabase.
 * La sesión se guarda en sessionStorage y expira al cerrar el tab.
 * Los roles controlan qué secciones ve cada usuario.
 */

const AUTH = (() => {

  const SESSION_KEY = 'tym_canastillas_session';

  const SUPABASE_URL  = 'https://oghprxgonszqtoslreod.supabase.co';
  const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9naHByeGdvbnN6cXRvc2xyZW9kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2MzE4NjYsImV4cCI6MjEwMDIwNzg2Nn0.tXmRLkAXjXl2w2mRhm8IYgkmBm5qfoUtijLT6Mjf2j4';

  // ─── Definición de roles y sus permisos de navegación ──────────────────────
  // Cada rol tiene la lista de secciones a las que puede navegar.
  // 'configuracion' solo para administrador.
  const ROL_SECCIONES = {
    facturador:      ['dashboard', 'importar-programacion'],
    despachador:     ['dashboard', 'tablero-zonas'],
    aux_despacho:    ['dashboard', 'cargue'],
    aux_entrega:     ['dashboard', 'mis-actas'],
    aux_recibo:      ['dashboard', 'recibo-cuadre'],
    lider_descargue: ['dashboard', 'mula-alpina'],
    lider_comercial: ['dashboard', 'clientes'],
    jefe_logistico:  ['dashboard', 'tablero-zonas', 'cargue', 'recibo-cuadre',
                      'faltantes', 'clientes', 'mula-alpina', 'informes', 'movimientos'],
    gestion_humana:  ['dashboard', 'nomina', 'informes', 'movimientos'],
    administrador:   ['dashboard', 'importar-programacion', 'tablero-zonas',
                      'cargue', 'recibo-cuadre', 'faltantes', 'mula-alpina',
                      'clientes', 'nomina', 'informes', 'movimientos', 'configuracion'],
    lider_proceso:   ['dashboard', 'informes'],
  };

  // Etiquetas y orden del menú
  const MENU_ITEMS = [
    { id: 'dashboard',             label: 'Dashboard',           icon: '📊' },
    { id: 'importar-programacion', label: 'Importar programación',icon: '📂' },
    { id: 'tablero-zonas',         label: 'Zonas del día',       icon: '📍' },
    { id: 'cargue',                label: 'Cargue',              icon: '🚛' },
    { id: 'recibo-cuadre',         label: 'Recibo y cuadre',     icon: '📥' },
    { id: 'faltantes',             label: 'Faltantes',           icon: '⚠️' },
    { id: 'mula-alpina',           label: 'Mula Alpina',         icon: '🏭' },
    { id: 'clientes',              label: 'Clientes',            icon: '🏢' },
    { id: 'nomina',                label: 'Nómina',              icon: '💰' },
    { id: 'informes',              label: 'Informes',            icon: '📈' },
    { id: 'movimientos',          label: 'Movimientos',         icon: '🔄' },
    { id: 'mis-actas',             label: 'Mis actas',           icon: '📋' },
    { id: 'configuracion',         label: 'Configuración',       icon: '⚙️' },
  ];

  // ─── Login ──────────────────────────────────────────────────────────────────
  /**
   * Paso 1: buscar usuario por cédula.
   * Devuelve el nombre para mostrar en el paso del PIN.
   */
  async function buscarPorCedula(cedula) {
    const c = (cedula || '').trim();
    if (!c) throw new Error('Ingrese su cédula');

    const url = `${SUPABASE_URL}/rest/v1/usuarios` +
                `?cedula=eq.${encodeURIComponent(c)}&activo=eq.true&select=id,nombre,cargo,roles,pin`;
    let res;
    try {
      res = await fetch(url, {
        headers: {
          'apikey':        SUPABASE_ANON,
          'Authorization': 'Bearer ' + SUPABASE_ANON,
        },
      });
    } catch {
      throw new Error('No se pudo conectar con el servidor (revisa internet, VPN/firewall o la fecha/hora del equipo)');
    }
    if (!res.ok) throw new Error('Error de conexión con el servidor');
    const data = await res.json();

    if (!data || data.length === 0) {
      throw new Error('Cédula no encontrada o usuario inactivo');
    }
    return data[0]; // { id, nombre, cargo, roles, pin }
  }

  /**
   * Paso 2: validar PIN y crear sesión.
   * El PIN se guarda en la columna `pin` de la tabla `usuarios`.
   */
  async function login(cedula, pin) {
    const c   = (cedula || '').trim();
    const p   = (pin    || '').trim();
    if (!c) throw new Error('Ingrese su cédula');
    if (!p) throw new Error('Ingrese su contraseña');

    const usuario = await buscarPorCedula(c);

    // Si el usuario no tiene PIN configurado aún, se lo pedimos igual
    // (el admin debe haberlo configurado previamente)
    if (!usuario.pin) {
      throw new Error('Este usuario no tiene contraseña configurada. Pida al administrador que la asigne en Configuración → Usuarios.');
    }

    if (String(usuario.pin).trim() !== String(p).trim()) {
      throw new Error('Contraseña incorrecta');
    }

    const session = {
      id:        usuario.id,
      cedula:    c,
      nombre:    usuario.nombre,
      cargo:     usuario.cargo  || '',
      roles:     usuario.roles  || [],
      loginTime: new Date().toISOString(),
    };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  // ─── Sesión ─────────────────────────────────────────────────────────────────
  async function refrescarSesion() {
    const actual = getSession();
    if (!actual?.cedula) return null;
    try {
      const url = `${SUPABASE_URL}/rest/v1/usuarios` +
                  `?cedula=eq.${encodeURIComponent(actual.cedula)}&activo=eq.true&select=*`;
      const res = await fetch(url, {
        headers: {
          'apikey':        SUPABASE_ANON,
          'Authorization': 'Bearer ' + SUPABASE_ANON,
        },
      });
      if (!res.ok) return actual;
      const data = await res.json();
      if (!data || data.length === 0) { logout(); return null; }
      const u = data[0];
      const updated = {
        ...actual,
        id:     u.id,
        nombre: u.nombre,
        cargo:  u.cargo || '',
        roles:  u.roles || [],
      };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return actual;
    }
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function getSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function isLoggedIn() { return getSession() !== null; }

  function getCurrentUser()  { return getSession()?.nombre  || null; }
  function getCurrentUserId(){ return getSession()?.id      || null; }
  function getCurrentRoles() { return getSession()?.roles   || []; }

  // ─── Permisos ────────────────────────────────────────────────────────────────
  function tieneRol(rol) {
    return getCurrentRoles().includes(rol);
  }

  function tieneAlgunRol(...roles) {
    const actuales = getCurrentRoles();
    return roles.some(r => actuales.includes(r));
  }

  /**
   * Devuelve la lista de secciones a las que tiene acceso el usuario actual,
   * unión de todas las secciones de cada uno de sus roles.
   */
  function seccionesPermitidas() {
    const roles   = getCurrentRoles();
    const allowed = new Set();
    roles.forEach(rol => {
      (ROL_SECCIONES[rol] || []).forEach(s => allowed.add(s));
    });
    return allowed;
  }

  function puedeVer(seccion) {
    return seccionesPermitidas().has(seccion);
  }

  /**
   * Devuelve los items del menú visibles para el usuario actual,
   * en el orden definido en MENU_ITEMS.
   */
  function menuVisible() {
    const allowed = seccionesPermitidas();
    return MENU_ITEMS.filter(item => allowed.has(item.id));
  }

  return {
    login,
    buscarPorCedula,
    logout,
    refrescarSesion,
    getSession,
    isLoggedIn,
    getCurrentUser,
    getCurrentUserId,
    getCurrentRoles,
    tieneRol,
    tieneAlgunRol,
    puedeVer,
    seccionesPermitidas,
    menuVisible,
    MENU_ITEMS,
  };
})();
