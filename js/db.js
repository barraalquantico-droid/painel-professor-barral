/* Armazenamento local em IndexedDB (com reserva em memória se o navegador bloquear) */
'use strict';

const DB = (() => {
  const NOME = 'painel-barral';
  const VERSAO = 1;
  const STORES = {
    turmas: [],
    alunos: ['turmaId'],
    atividades: ['turmaId'],
    entregas: ['atividadeId', 'alunoId'],
    fotos: ['entregaId'],
    config: [],
    erros: []
  };
  let db = null;
  let memoria = null; // reserva se IndexedDB não estiver disponível
  const ouvintes = [];

  function abrir() {
    return new Promise((ok) => {
      let req;
      try { req = indexedDB.open(NOME, VERSAO); } catch (e) { return ok(false); }
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const [nome, idx] of Object.entries(STORES)) {
          if (!d.objectStoreNames.contains(nome)) {
            const s = d.createObjectStore(nome, { keyPath: 'id' });
            idx.forEach(i => s.createIndex(i, i));
          }
        }
      };
      req.onsuccess = () => { db = req.result; ok(true); };
      req.onerror = () => ok(false);
      req.onblocked = () => ok(false);
      setTimeout(() => ok(!!db), 6000);
    });
  }

  async function iniciar() {
    const ok = await abrir();
    if (!ok) {
      memoria = {};
      Object.keys(STORES).forEach(s => memoria[s] = new Map());
    }
    return ok;
  }

  function tx(store, modo) {
    return db.transaction(store, modo).objectStore(store);
  }
  function p(req) {
    return new Promise((ok, erro) => { req.onsuccess = () => ok(req.result); req.onerror = () => erro(req.error); });
  }
  const clone = v => (v == null ? v : structuredClone(v));

  async function get(store, id) {
    if (memoria) return clone(memoria[store].get(id));
    return p(tx(store, 'readonly').get(id));
  }
  async function all(store) {
    if (memoria) return [...memoria[store].values()].map(clone);
    return p(tx(store, 'readonly').getAll());
  }
  async function por(store, indice, valor) {
    if (memoria) return [...memoria[store].values()].filter(r => r[indice] === valor).map(clone);
    return p(tx(store, 'readonly').index(indice).getAll(valor));
  }
  async function put(store, obj) {
    obj.atualizadoEm = Date.now();
    if (memoria) { memoria[store].set(obj.id, clone(obj)); avisar(store); return obj; }
    await new Promise((ok, erro) => {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).put(obj);
      t.oncomplete = ok; t.onerror = () => erro(t.error); t.onabort = () => erro(t.error || new Error('Gravação cancelada'));
    });
    avisar(store);
    return obj;
  }
  async function del(store, id) {
    if (memoria) { memoria[store].delete(id); avisar(store); return; }
    await new Promise((ok, erro) => {
      const t = db.transaction(store, 'readwrite');
      t.objectStore(store).delete(id);
      t.oncomplete = ok; t.onerror = () => erro(t.error);
    });
    avisar(store);
  }
  async function limparTudo() {
    for (const s of Object.keys(STORES)) {
      if (memoria) memoria[s].clear();
      else await new Promise((ok, erro) => { const t = db.transaction(s, 'readwrite'); t.objectStore(s).clear(); t.oncomplete = ok; t.onerror = () => erro(t.error); });
    }
    avisar('*');
  }
  function avisar(store) { ouvintes.forEach(f => { try { f(store); } catch (e) { /* ignora */ } }); }
  function ouvir(f) { ouvintes.push(f); }

  return { iniciar, get, all, por, put, del, limparTudo, ouvir, STORES: Object.keys(STORES), get emMemoria() { return !!memoria; } };
})();

function uid(prefixo = '') {
  const a = crypto.getRandomValues(new Uint32Array(2));
  return prefixo + Date.now().toString(36) + a[0].toString(36) + a[1].toString(36).slice(0, 4);
}
