/* Utilitários: interface, arquivos, imagens, download */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dataBR(iso) {
  if (!iso) return '';
  if (typeof iso === 'number') iso = new Date(iso);
  if (iso instanceof Date) return iso.toLocaleDateString('pt-BR');
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : String(iso);
}
function normaliza(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function slug(s, max = 40) {
  return normaliza(s).replace(/º|ª/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '') || 'sem-nome';
}
function nomeArquivoFicha(serie, aluno, tema) {
  const s = slug(serie, 12).replace(/-/g, '');
  return `ficha-correcao-${s || 'turma'}-${slug(aluno, 40)}-${slug(tema, 30)}.pdf`;
}

/* ---------- Registro interno de erros (diagnóstico) ---------- */
async function registrarErro(contexto, erro) {
  try {
    console.warn('[Painel]', contexto, erro);
    await DB.put('erros', { id: uid('err'), quando: new Date().toISOString(), contexto, mensagem: String(erro && (erro.stack || erro.message) || erro), navegador: navigator.userAgent });
  } catch (e) { /* sem registro */ }
}

/* ---------- Avisos (toast) ---------- */
function aviso(msg, tipo = 'ok', ms = 3500) {
  const box = $('#avisos');
  const el = document.createElement('div');
  el.className = 'aviso ' + tipo;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('sai'); setTimeout(() => el.remove(), 400); }, ms);
}

/* ---------- Janelas de diálogo próprias (sem alert/confirm nativos) ---------- */
function janela({ titulo, corpo = '', botoes = [{ rot: 'Fechar', valor: null }], larga = false, aoAbrir }) {
  return new Promise(ok => {
    const fundo = document.createElement('div');
    fundo.className = 'janela-fundo';
    fundo.innerHTML = `<div class="janela ${larga ? 'larga' : ''}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <h2>${esc(titulo)}</h2><div class="janela-corpo">${corpo}</div>
      <div class="janela-botoes">${botoes.map((b, i) => `<button type="button" class="btn ${b.classe || (i === botoes.length - 1 ? 'primario' : '')}" data-i="${i}">${esc(b.rot)}</button>`).join('')}</div></div>`;
    document.body.appendChild(fundo);
    document.body.classList.add('com-janela');
    const fechar = v => { fundo.remove(); if (!$('.janela-fundo')) document.body.classList.remove('com-janela'); ok(v); };
    fundo.addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (b && b.parentElement.classList.contains('janela-botoes')) {
        const bt = botoes[+b.dataset.i];
        const valor = typeof bt.valor === 'function' ? bt.valor(fundo) : bt.valor;
        if (valor === undefined) return; // validação falhou
        fechar(valor);
      } else if (e.target === fundo) fechar(null);
    });
    fundo.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(null); });
    const foco = $('input,textarea,select', fundo) || $('.janela-botoes .primario', fundo);
    setTimeout(() => foco && foco.focus(), 30);
    aoAbrir && aoAbrir(fundo, fechar);
  });
}
function confirmar(titulo, texto, rotSim = 'Confirmar', perigo = false) {
  return janela({ titulo, corpo: `<p>${texto}</p>`, botoes: [{ rot: 'Cancelar', valor: false }, { rot: rotSim, valor: true, classe: perigo ? 'perigo' : 'primario' }] });
}
function perguntar(titulo, rotulo, valor = '', multi = false) {
  const campo = multi ? `<textarea id="jp-v" rows="4">${esc(valor)}</textarea>` : `<input id="jp-v" value="${esc(valor)}">`;
  return janela({ titulo, corpo: `<label class="campo"><span>${esc(rotulo)}</span>${campo}</label>`, botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Salvar', valor: f => $('#jp-v', f).value.trim() }] });
}

/* ---------- Arquivos ---------- */
function escolherArquivos({ aceitar = 'image/*', multiplos = false, camera = false } = {}) {
  return new Promise(ok => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = aceitar; i.multiple = multiplos;
    if (camera) i.setAttribute('capture', 'environment');
    i.style.display = 'none';
    i.addEventListener('change', () => { ok([...i.files]); i.remove(); });
    document.body.appendChild(i);
    i.click();
  });
}
function lerTexto(arquivo) {
  return new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsText(arquivo, 'utf-8'); });
}
function blobParaDataURL(blob) {
  return new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsDataURL(blob); });
}
function dataURLParaBlob(url) {
  const [cab, dados] = url.split(',');
  const tipo = (cab.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(dados);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: tipo });
}

/* ---------- Download confiável ---------- */
const urlsAtivas = new Set();
function urlTemporaria(blob) {
  const url = URL.createObjectURL(blob);
  urlsAtivas.add(url);
  // Revoga só depois de um tempo seguro (2 min), nunca imediatamente
  setTimeout(() => { URL.revokeObjectURL(url); urlsAtivas.delete(url); }, 120000);
  return url;
}
const emArtefato = () => !!(window.claude && typeof window.claude.use === 'function') && window.parent !== window;

/* Deve ser chamado diretamente no toque/clique do usuário. */
let downloadsClaude = null;
function prepararDownloadsClaude() {
  if (!emArtefato()) return;
  try { window.claude.use('downloads').then(d => { downloadsClaude = d; }).catch(() => {}); } catch (e) { /* sem capacidade */ }
}
const ERROS_CLAUDE = {
  declined: 'Download cancelado. Toque em "Baixar" de novo e confirme.',
  rate_limited: 'Já existe uma confirmação de download aberta. Confirme-a ou aguarde alguns segundos.',
  host_unavailable: 'Este aplicativo não consegue salvar arquivos. Abra o painel no navegador (Chrome) para baixar.'
};
async function baixarArquivo(blob, nome) {
  if (!blob || !blob.size) throw new Error('Arquivo vazio');
  if (emArtefato()) {
    const d = downloadsClaude || await window.claude.use('downloads');
    if (!d) throw new Error('Download indisponível nesta visualização');
    try { await d.save({ filename: nome, data: blob }); }
    catch (er) { const e2 = new Error(ERROS_CLAUDE[er && er.code] || 'O download não foi concluído.'); e2.code = er && er.code; throw e2; }
    return;
  }
  const url = urlTemporaria(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.rel = 'noopener'; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 1000);
}
function abrirArquivo(blob) {
  const url = urlTemporaria(blob);
  const w = window.open(url, '_blank');
  if (!w) {
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
}
function podeCompartilharArquivo(blob, nome) {
  try {
    if (emArtefato() || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File([blob], nome, { type: blob.type })] });
  } catch (e) { return false; }
}
async function compartilharArquivo(blob, nome, titulo) {
  const arq = new File([blob], nome, { type: blob.type });
  await navigator.share({ files: [arq], title: titulo || nome });
}

/* ---------- Imagens ---------- */
function carregarImagem(src) {
  return new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('Imagem ilegível')); i.src = src; });
}
/* Comprime fotos grandes mantendo a letra legível (lado maior até 2400 px, JPEG 0,88) */
async function processarFoto(arquivo, maxLado = 2400) {
  if (!arquivo.type.startsWith('image/') && !/\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(arquivo.name)) throw new Error('O arquivo não é uma imagem.');
  let fonte, w, h;
  try {
    fonte = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    w = fonte.width; h = fonte.height;
  } catch (e) {
    const url = URL.createObjectURL(arquivo);
    try { fonte = await carregarImagem(url); w = fonte.naturalWidth; h = fonte.naturalHeight; }
    catch (e2) { throw new Error('Não foi possível ler esta imagem. Tente tirar a foto novamente ou salvá-la como JPG.'); }
    finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  if (!w || !h) throw new Error('Imagem vazia.');
  const k = Math.min(1, maxLado / Math.max(w, h));
  const cw = Math.round(w * k), ch = Math.round(h * k);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, 0, 0, cw, ch);
  if (fonte.close) fonte.close();
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88));
  if (!blob || !blob.size) throw new Error('Falha ao comprimir a imagem.');
  return { blob, largura: cw, altura: ch };
}

/* Desenha a foto já girada e com brilho/contraste aplicados (não altera o original) */
async function fotoProcessadaCanvas(foto, maxLado = 1600) {
  const url = URL.createObjectURL(foto.blob);
  let img;
  try { img = await carregarImagem(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 3000); }
  const rot = ((foto.rotacao || 0) % 360 + 360) % 360;
  let w = img.naturalWidth, h = img.naturalHeight;
  const k = Math.min(1, maxLado / Math.max(w, h));
  w = Math.round(w * k); h = Math.round(h * k);
  const giro = rot === 90 || rot === 270;
  const c = document.createElement('canvas');
  c.width = giro ? h : w; c.height = giro ? w : h;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(rot * Math.PI / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const b = foto.brilho || 0, ct = foto.contraste || 0;
  if (b || ct) {
    const dados = ctx.getImageData(0, 0, c.width, c.height);
    const px = dados.data;
    const f = (259 * (ct + 255)) / (255 * (259 - ct));
    for (let i = 0; i < px.length; i += 4) {
      for (let j = 0; j < 3; j++) {
        let v = px[i + j] + b;
        v = f * (v - 128) + 128;
        px[i + j] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    ctx.putImageData(dados, 0, 0);
  }
  return c;
}
/* Coordenadas do marcador: guardadas em relação à foto original; exibidas conforme a rotação */
function paraTela(u, v, rot) {
  switch (((rot || 0) % 360 + 360) % 360) {
    case 90: return [1 - v, u];
    case 180: return [1 - u, 1 - v];
    case 270: return [v, 1 - u];
    default: return [u, v];
  }
}
function daTela(x, y, rot) {
  switch (((rot || 0) % 360 + 360) % 360) {
    case 90: return [y, 1 - x];
    case 180: return [1 - x, 1 - y];
    case 270: return [1 - y, x];
    default: return [x, y];
  }
}

/* ---------- CSV ---------- */
function paraCSV(linhas) {
  const cel = v => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n');
}
function lerCSV(texto) {
  texto = texto.replace(/^\ufeff/, '');
  const sep = (texto.split('\n')[0].match(/;/g) || []).length >= (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const linhas = []; let linha = [], campo = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter(l => l.some(c => c.trim()));
}

/* ---------- Armazenamento ---------- */
async function estimativaEspaco() {
  try {
    if (!navigator.storage || !navigator.storage.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return { usado: usage || 0, total: quota || 0, pct: quota ? usage / quota : 0 };
  } catch (e) { return null; }
}
function tamanhoLegivel(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(0) + ' KB';
  if (b < 1073741824) return (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
  return (b / 1073741824).toFixed(1).replace('.', ',') + ' GB';
}
