/* Tigre de Hierro — almacenamiento local (localStorage) */
const Store = (function () {
  const KEY = 'tigre-de-hierro:v1';
  const COLLECTIONS = ['plans', 'members', 'payments', 'attendance', 'classes', 'products', 'sales', 'movements'];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function defaultPlans() {
    // Valores de ejemplo: edítalos en la pestaña "Planes".
    return [
      { id: uid(), name: 'Día', days: 1, price: 10000, active: true },
      { id: uid(), name: 'Semana', days: 7, price: 35000, active: true },
      { id: uid(), name: 'Mensual', days: 30, price: 90000, active: true },
      { id: uid(), name: 'Trimestral', days: 90, price: 240000, active: true },
      { id: uid(), name: 'Semestral', days: 180, price: 450000, active: true },
      { id: uid(), name: 'Anual', days: 365, price: 800000, active: true },
    ];
  }

  function fresh() {
    return {
      version: 1,
      settings: { gymName: 'Tigre de Hierro', reminderDays: 5, countryCode: '57' },
      plans: defaultPlans(), members: [], payments: [], attendance: [], classes: [], products: [], sales: [], movements: [],
    };
  }

  function normalize(data) {
    const base = fresh();
    const out = { version: 1, settings: Object.assign(base.settings, data.settings || {}) };
    COLLECTIONS.forEach((c) => { out[c] = Array.isArray(data[c]) ? data[c] : (c === 'plans' ? base.plans : []); });
    return out;
  }

  let db;
  try {
    const raw = localStorage.getItem(KEY);
    db = raw ? normalize(JSON.parse(raw)) : fresh();
  } catch (e) { db = fresh(); }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch (e) { alert('No se pudo guardar en este navegador (¿modo privado o sin espacio?). Descarga un respaldo desde Configuración.'); return false; }
  }

  const list = (c) => db[c].slice();
  const get = (c, id) => db[c].find((x) => x.id === id) || null;

  function upsert(c, obj) {
    if (!obj.id) { obj.id = uid(); db[c].push(obj); }
    else {
      const i = db[c].findIndex((x) => x.id === obj.id);
      if (i >= 0) db[c][i] = obj; else db[c].push(obj);
    }
    save();
    return obj;
  }
  function remove(c, id) { db[c] = db[c].filter((x) => x.id !== id); save(); }
  function removeWhere(c, fn) { db[c] = db[c].filter((x) => !fn(x)); save(); }

  const settings = () => Object.assign({}, db.settings);
  function setSettings(s) { db.settings = Object.assign(db.settings, s); save(); }

  function exportJSON() { return JSON.stringify(db, null, 2); }
  function importJSON(text) {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || !Array.isArray(data.members)) throw new Error('El archivo no parece un respaldo de Tigre de Hierro.');
    db = normalize(data);
    save();
  }
  function reset() { db = fresh(); save(); }
  function replaceAll(data) { db = normalize(data); save(); }

  return { uid, list, get, upsert, remove, removeWhere, settings, setSettings, exportJSON, importJSON, reset, replaceAll };
})();
