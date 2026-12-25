/* Painel de Correção de Redações — Professor Barral */
'use strict';
{
/* ======================== Estado ======================== */
const S = { turmas: [], alunos: [], atividades: [], entregas: [], cfg: null, logoURL: 'img/logo-professor-barral.png' };
const tela = $('#tela');

const ic = {
  turma: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M19 8v6M16 11h6"/></svg>',
  redacao: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M15 3v4h4"/></svg>',
  foto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  caneta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
  baixar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 14h6M9 17h4"/></svg>'
};

/* ======================== Inicialização ======================== */
async function iniciar() {
  prepararDownloadsClaude();
  const ok = await DB.iniciar();
  S.cfg = await DB.get('config', 'cfg');
  if (!S.cfg) {
    S.cfg = { id: 'cfg', frases: [...PADRAO.frases], rubrica: structuredClone(PADRAO.rubrica), escala: [...PADRAO.escala], comentarios: [...PADRAO.comentarios],
      checklist: [...PADRAO.checklist], generos: [...PADRAO.generos], ultimaFrase: -1, logoBlob: null, criadoEm: Date.now() };
    await DB.put('config', S.cfg);
  }
  // a foto não vai mais impressa por padrão: atualiza o item antigo do checklist
  const iVelho = (S.cfg.checklist || []).indexOf('Corrigi os pontos marcados na foto da minha redação.');
  if (iVelho >= 0) { S.cfg.checklist[iVelho] = PADRAO.checklist[1]; await DB.put('config', S.cfg); }
  await recarregar();
  if (S.cfg.logoBlob) S.logoURL = URL.createObjectURL(S.cfg.logoBlob);
  atualizarLogoTopo();
  if (!ok) aviso('Atenção: este navegador bloqueou o armazenamento. Os dados só ficam até fechar a página. Faça backup.', 'erro', 9000);
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* opcional */ }
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !emArtefato()) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.addEventListener('hashchange', rotear);
  rotear();
  verificarEspaco();
}
async function recarregar() {
  [S.turmas, S.alunos, S.atividades, S.entregas] = await Promise.all(['turmas', 'alunos', 'atividades', 'entregas'].map(s => DB.all(s)));
}
function atualizarLogoTopo() { $('#logo-topo').src = S.logoURL; }
async function verificarEspaco() {
  const e = await estimativaEspaco();
  if (e && e.pct > 0.8) aviso(`O armazenamento do aparelho está quase cheio (${Math.round(e.pct * 100)}%). Faça um backup e apague turmas antigas.`, 'erro', 9000);
}

/* ======================== Acesso aos dados ======================== */
const turma = id => S.turmas.find(t => t.id === id);
const aluno = id => S.alunos.find(a => a.id === id);
const atividade = id => S.atividades.find(a => a.id === id);
const entrega = id => S.entregas.find(e => e.id === id);
const alunosDa = turmaId => S.alunos.filter(a => a.turmaId === turmaId).sort((a, b) => a.ordem - b.ordem);
const atividadesDa = turmaId => S.atividades.filter(a => a.turmaId === turmaId).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
const nomeTurma = t => t ? `${t.serie} ${t.nome}`.trim() : '';
const nomeAtv = a => a ? (a.titulo || (a.tema ? (a.tema.length > 50 ? a.tema.slice(0, 48).trim() + '…' : a.tema) : 'Redação sem título')) : '';

async function salvar(store, obj) {
  await DB.put(store, obj);
  const lista = { turmas: S.turmas, alunos: S.alunos, atividades: S.atividades, entregas: S.entregas }[store];
  if (lista) { const i = lista.findIndex(x => x.id === obj.id); if (i >= 0) lista[i] = obj; else lista.push(obj); }
  if (store === 'config') S.cfg = obj;
  return obj;
}
async function apagar(store, id) {
  await DB.del(store, id);
  const lista = { turmas: S.turmas, alunos: S.alunos, atividades: S.atividades, entregas: S.entregas }[store];
  if (lista) { const i = lista.findIndex(x => x.id === id); if (i >= 0) lista.splice(i, 1); }
}
/* Garante uma entrega para cada aluno da turma */
async function garantirEntregas(atv) {
  for (const al of alunosDa(atv.turmaId)) {
    if (!S.entregas.some(e => e.atividadeId === atv.id && e.alunoId === al.id)) {
      await salvar('entregas', novaEntrega(atv.id, al.id));
    }
  }
}
function novaEntrega(atividadeId, alunoId) {
  return { id: uid('e'), atividadeId, alunoId, status: 'aguardando_foto', fotoIds: [], marcadores: [], rubrica: {}, nota: '', pontoForte: '', metas: ['', ''], tarefa: '', frase: '', criadoEm: Date.now() };
}
const entregasDa = atvId => S.entregas.filter(e => e.atividadeId === atvId && aluno(e.alunoId))
  .sort((a, b) => aluno(a.alunoId).ordem - aluno(b.alunoId).ordem);
const ehExemplo = obj => { const t = turma(obj.turmaId || (atividade(obj.atividadeId) || {}).turmaId); return !!(t && t.exemplo); };
const reescritaPendente = e => e.status === 'devolvida' && !(e.reescrita && e.reescrita.registrada);

/* ======================== Rotas ======================== */
let saindo = null; // função de limpeza da tela atual
async function rotear() {
  if (saindo) { try { await saindo(); } catch (e) { /* */ } saindo = null; }
  const h = (location.hash || '#inicio').slice(1);
  const [rota, ...resto] = h.split('-');
  const id = resto.join('-');
  $$('.nav a').forEach(a => a.classList.toggle('ativo', a.dataset.nav === ({ turma: 'turmas', atividade: 'turmas', aluno: 'turmas', corrigir: 'fila', enviar: 'turmas', frases: 'ajustes', corrigidas: 'corrigidas' }[rota] || rota)));
  const telas = { inicio: telaInicio, turmas: telaTurmas, turma: telaTurma, atividade: telaAtividade, enviar: telaEnviar, corrigir: telaCorrigir, fila: telaFila, corrigidas: telaCorrigidas, aluno: telaAluno, ajustes: telaAjustes, frases: telaFrases, ajuda: telaAjuda };
  try {
    await (telas[rota] || telaInicio)(id);
  } catch (e) {
    registrarErro('tela ' + h, e);
    tela.innerHTML = `<div class="alerta vermelho"><b>Algo deu errado ao abrir esta tela.</b><p>Seus dados continuam salvos. Toque em "Voltar ao início" e tente de novo.</p><a class="btn" href="#inicio">Voltar ao início</a></div>`;
  }
  window.scrollTo(0, 0);
}
const ir = h => { if (location.hash === '#' + h) rotear(); else location.hash = h; };

/* ======================== Tela inicial ======================== */
function contagens(entregas) {
  const c = { aguardando_foto: 0, aguardando_correcao: 0, em_correcao: 0, corrigida: 0, ficha_gerada: 0, devolvida: 0, reescrita: 0 };
  entregas.forEach(e => { c[e.status]++; if (reescritaPendente(e)) c.reescrita++; });
  return c;
}
async function telaInicio() {
  const reais = S.entregas.filter(e => !ehExemplo(e) && aluno(e.alunoId) && atividade(e.atividadeId));
  const c = contagens(reais);
  const exemplo = S.turmas.find(t => t.exemplo);
  const atvs = S.atividades.filter(a => !ehExemplo(a) && a.status !== 'concluida').sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
  const card = (cls, n, rot, cor, fundo, href) => `<a class="numero" href="${href}" style="background:${fundo};border-color:${cor}33"><b style="color:${cor}">${n}</b><span>${rot}</span></a>`;
  tela.innerHTML = `
    <h1>Olá, Professor Barral!</h1>
    <p class="dica">Laboratório de Escrita — seu painel de correção de redações.</p>
    <div class="atalhos">
      <a class="atalho a1" href="#turmas" data-acao="nova-turma">${ic.turma}Nova turma<small>Cole a lista de alunos</small></a>
      <button class="atalho a2" data-acao="nova-redacao">${ic.redacao}Nova redação<small>Crie a atividade</small></button>
      <button class="atalho a3" data-acao="enviar-fotos">${ic.foto}Enviar fotos<small>Uma ou várias de uma vez</small></button>
      <button class="atalho a4" data-acao="corrigir-agora">${ic.caneta}Corrigir agora<small>${c.aguardando_correcao + c.em_correcao} na fila</small></button>
    </div>
    <h2>Resumo</h2>
    <div class="numeros">
      ${card('', c.aguardando_correcao, 'Aguardando correção', STATUS.aguardando_correcao.cor, STATUS.aguardando_correcao.fundo, '#fila')}
      ${card('', c.em_correcao, 'Em andamento', STATUS.em_correcao.cor, STATUS.em_correcao.fundo, '#fila')}
      ${card('', c.corrigida + c.ficha_gerada, 'Fichas prontas para baixar', STATUS.ficha_gerada.cor, STATUS.ficha_gerada.fundo, '#corrigidas')}
      ${card('', c.devolvida, 'Fichas devolvidas', STATUS.devolvida.cor, STATUS.devolvida.fundo, '#corrigidas')}
      ${card('', c.aguardando_foto, 'Ainda não entregaram', STATUS.aguardando_foto.cor, STATUS.aguardando_foto.fundo, '#fila')}
    </div>
    <label class="campo"><span>Busca rápida</span><input id="busca" type="search" placeholder="Aluno, turma, gênero ou tema" autocomplete="off"></label>
    <div id="resultado-busca"></div>
    <h2>Redações em andamento</h2>
    ${atvs.length ? `<div class="cartao"><ul class="lista">${atvs.map(itemAtividade).join('')}</ul></div>` :
      `<div class="cartao vazio">Nenhuma redação em andamento.<br>${S.turmas.filter(t => !t.exemplo).length ? 'Toque em <b>Nova redação</b> para começar.' : 'Comece criando uma <b>Nova turma</b>.'}</div>`}
    <h2>Exemplo fictício</h2>
    <div class="cartao">
      ${exemplo ? `<p><span class="chip ex">Exemplo fictício</span> Há uma turma de demonstração com nomes inventados, separada dos seus dados reais.</p>
        <div class="linha-btns"><a class="btn" href="#turma-${exemplo.id}">Abrir exemplo</a><button class="btn perigo" data-acao="apagar-exemplo">Apagar exemplo</button></div>`
      : `<p class="dica">Quer ver como tudo funciona antes de usar com alunos reais? Crie um exemplo com 30 alunos inventados e uma redação já corrigida. Ele fica separado e pode ser apagado a qualquer momento.</p>
        <button class="btn" data-acao="criar-exemplo">Criar exemplo fictício</button>`}
    </div>`;
  tela.onclick = async e => {
    const b = e.target.closest('[data-acao]'); if (!b) return;
    const a = b.dataset.acao;
    if (a === 'nova-turma') { e.preventDefault(); novaTurma(); }
    if (a === 'nova-redacao') novaAtividade();
    if (a === 'enviar-fotos') escolherAtividade('Enviar fotos para qual redação?', id => ir('enviar-' + id));
    if (a === 'corrigir-agora') corrigirAgora();
    if (a === 'criar-exemplo') criarExemplo();
    if (a === 'apagar-exemplo') apagarExemplo();
  };
  $('#busca').oninput = e => buscar(e.target.value);
}
function itemAtividade(a) {
  const es = entregasDa(a.id), c = contagens(es), t = es.length || 1;
  const feitas = c.corrigida + c.ficha_gerada + c.devolvida;
  const tm = turma(a.turmaId);
  return `<li><a class="item" href="#atividade-${a.id}">
    <span class="princ"><b>${esc(nomeAtv(a))}</b><small>${esc(nomeTurma(tm))}${a.genero ? ' · ' + esc(a.genero) : ''} · ${feitas} de ${es.length} corrigidas</small>
    <span class="barra" style="margin-top:6px" aria-hidden="true"><i style="width:${c.devolvida / t * 100}%;background:${STATUS.devolvida.cor}"></i><i style="width:${(c.corrigida + c.ficha_gerada) / t * 100}%;background:var(--esm)"></i><i style="width:${c.em_correcao / t * 100}%;background:var(--azu)"></i><i style="width:${c.aguardando_correcao / t * 100}%;background:var(--cor)"></i></span></span>
    ${tm && tm.exemplo ? '<span class="chip ex">Exemplo fictício</span>' : ''}
    <span class="chip" style="background:var(--fMar);color:var(--mar)">${esc(STATUS_ATIVIDADE[a.status] || '')}</span></a></li>`;
}
function buscar(q) {
  const alvo = $('#resultado-busca');
  const n = normaliza(q);
  if (n.length < 2) { alvo.innerHTML = ''; return; }
  const al = S.alunos.filter(a => normaliza(a.nome).includes(n)).slice(0, 12);
  const tu = S.turmas.filter(t => normaliza(nomeTurma(t) + ' ' + t.anoLetivo).includes(n));
  const at = S.atividades.filter(a => normaliza(a.titulo + ' ' + a.genero + ' ' + a.tema).includes(n)).slice(0, 12);
  alvo.innerHTML = `<div class="cartao"><ul class="lista">
    ${tu.map(t => `<li><a class="item" href="#turma-${t.id}"><span class="princ"><b>${esc(nomeTurma(t))}</b><small>Turma · ${esc(t.anoLetivo)}</small></span></a></li>`).join('')}
    ${al.map(a => `<li><a class="item" href="#aluno-${a.id}"><span class="num">${a.ordem}</span><span class="princ"><b>${esc(a.nome)}</b><small>Aluno · ${esc(nomeTurma(turma(a.turmaId)))}</small></span></a></li>`).join('')}
    ${at.map(a => `<li><a class="item" href="#atividade-${a.id}"><span class="princ"><b>${esc(nomeAtv(a))}</b><small>Redação${a.genero ? ' · ' + esc(a.genero) : ''}${a.tema ? ' · ' + esc(a.tema) : ''}</small></span></a></li>`).join('')}
    ${!tu.length && !al.length && !at.length ? '<li class="vazio">Nada encontrado.</li>' : ''}</ul></div>`;
}
async function corrigirAgora() {
  const fila = S.entregas.filter(e => ['em_correcao', 'aguardando_correcao'].includes(e.status) && aluno(e.alunoId) && atividade(e.atividadeId))
    .sort((a, b) => (a.status === 'em_correcao' ? -1 : 0) - (b.status === 'em_correcao' ? -1 : 0) || (ehExemplo(a) - ehExemplo(b)) || aluno(a.alunoId).ordem - aluno(b.alunoId).ordem);
  if (!fila.length) { aviso('Nenhuma redação aguardando correção. Envie fotos primeiro.', 'info'); return; }
  ir('corrigir-' + fila[0].id);
}

/* ======================== Turmas ======================== */
async function telaTurmas() {
  const ativas = S.turmas.filter(t => !t.arquivada).sort((a, b) => (a.exemplo - b.exemplo) || nomeTurma(a).localeCompare(nomeTurma(b), 'pt'));
  const arquivadas = S.turmas.filter(t => t.arquivada);
  const li = t => `<li><a class="item" href="#turma-${t.id}"><span class="num">${alunosDa(t.id).length}</span><span class="princ"><b>${esc(nomeTurma(t))}</b><small>Ano letivo ${esc(t.anoLetivo)} · ${atividadesDa(t.id).length} redações</small></span>${t.exemplo ? '<span class="chip ex">Exemplo fictício</span>' : ''}</a></li>`;
  tela.innerHTML = `<h1>Turmas</h1>
    <div class="linha-btns"><button class="btn primario gigante" id="nova">${ic.turma} Nova turma</button></div>
    ${ativas.length ? `<div class="cartao"><ul class="lista">${ativas.map(li).join('')}</ul></div>` : '<div class="cartao vazio">Nenhuma turma ainda. Toque em <b>Nova turma</b>.</div>'}
    ${arquivadas.length ? `<details class="cartao"><summary><b>Turmas arquivadas (${arquivadas.length})</b></summary><ul class="lista">${arquivadas.map(li).join('')}</ul></details>` : ''}`;
  $('#nova').onclick = novaTurma;
  if (new URLSearchParams(location.search).get('nova')) novaTurma();
}
function formTurma(t = {}) {
  return `<div class="grade2">
    <label class="campo"><span>Ano/série</span><select id="f-serie">${['6º ano', '7º ano', 'Outro'].map(s => `<option ${t.serie === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="campo"><span>Nome da turma</span><input id="f-nome" placeholder="Ex.: A, B, Manhã" value="${esc(t.nome || '')}"></label>
    <label class="campo"><span>Ano letivo</span><input id="f-ano" inputmode="numeric" value="${esc(t.anoLetivo || new Date().getFullYear())}"></label></div>`;
}
async function novaTurma() {
  const r = await janela({ titulo: 'Nova turma', corpo: formTurma() + `
    <label class="campo"><span>Lista de alunos (um nome por linha)</span><textarea id="f-lista" rows="8" placeholder="Cole aqui a lista de alunos, um por linha"></textarea>
    <small>A numeração segue a ordem colada. Você pode adicionar ou reordenar depois.</small></label>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Criar turma', valor: f => {
      const nome = $('#f-nome', f).value.trim();
      if (!nome) { $('#f-nome', f).focus(); aviso('Dê um nome para a turma (ex.: A).', 'erro'); return undefined; }
      return { serie: $('#f-serie', f).value, nome, anoLetivo: $('#f-ano', f).value.trim(), lista: $('#f-lista', f).value };
    } }] });
  if (!r) return;
  const t = await salvar('turmas', { id: uid('t'), serie: r.serie, nome: r.nome, anoLetivo: r.anoLetivo, arquivada: false, exemplo: false, criadoEm: Date.now() });
  const n = await adicionarAlunos(t.id, r.lista);
  aviso(`Turma ${nomeTurma(t)} criada${n ? ` com ${n} alunos` : ''}.`);
  ir('turma-' + t.id);
}
function limparNomes(texto) {
  return texto.split(/\r?\n/).map(s => s.replace(/^\s*\d+\s*[-.)–:]?\s+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
}
async function adicionarAlunos(turmaId, texto, nomesProntos) {
  const nomes = nomesProntos || limparNomes(texto || '');
  if (!nomes.length) return 0;
  const existentes = alunosDa(turmaId);
  const jaTem = new Set(existentes.map(a => normaliza(a.nome)));
  const repetidos = [], novos = [], vistos = new Set();
  for (const n of nomes) {
    const k = normaliza(n);
    if (jaTem.has(k) || vistos.has(k)) repetidos.push(n); else { novos.push(n); vistos.add(k); }
  }
  let incluirRepetidos = false;
  if (repetidos.length) {
    incluirRepetidos = await confirmar('Nomes repetidos', `Estes nomes já aparecem na turma ou se repetem na lista: <b>${repetidos.map(esc).join(', ')}</b>.<br>Se forem alunos diferentes com o mesmo nome, toque em "Incluir mesmo assim". Caso contrário, eles serão ignorados.`, 'Incluir mesmo assim');
  }
  const lista = incluirRepetidos ? nomes : novos;
  let ordem = existentes.reduce((m, a) => Math.max(m, a.ordem), 0);
  for (const nome of lista) await salvar('alunos', { id: uid('a'), turmaId, nome, ordem: ++ordem, criadoEm: Date.now() });
  for (const atv of atividadesDa(turmaId)) await garantirEntregas(atv);
  return lista.length;
}

async function telaTurma(id) {
  const t = turma(id);
  if (!t) { ir('turmas'); return; }
  const alunos = alunosDa(id);
  const atvs = atividadesDa(id);
  const es = S.entregas.filter(e => atvs.some(a => a.id === e.atividadeId) && aluno(e.alunoId));
  const c = contagens(es), tot = es.length || 1;
  const notas = es.map(e => numero(e.nota)).filter(n => n != null);
  const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
  tela.innerHTML = `<div class="migalha"><a href="#turmas">Turmas</a> ›</div>
    <h1>${esc(nomeTurma(t))} ${t.exemplo ? '<span class="chip ex">Exemplo fictício</span>' : ''}</h1>
    <p class="dica">Ano letivo ${esc(t.anoLetivo)} · ${alunos.length} alunos ${t.arquivada ? '· <b>Arquivada</b>' : ''}</p>
    <div class="linha-btns">
      <button class="btn primario" data-a="nova-redacao">${ic.redacao} Nova redação</button>
      <button class="btn" data-a="editar">Editar turma</button>
      <button class="btn" data-a="arquivar">${t.arquivada ? 'Desarquivar' : 'Arquivar'}</button>
      <a class="btn" href="#corrigidas" data-a="ver-corrigidas">Ver corrigidas</a>
      <button class="btn perigo" data-a="limpar-correcoes" ${atvs.length ? '' : 'disabled'}>Apagar correções da turma</button>
      <button class="btn perigo" data-a="excluir">Excluir turma</button>
    </div>

    <h2>Redações</h2>
    ${atvs.length ? `<div class="cartao"><ul class="lista">${atvs.map(itemAtividade).join('')}</ul></div>` : '<div class="cartao vazio">Nenhuma redação nesta turma ainda.</div>'}

    <h2>Painel da turma</h2>
    <div class="cartao">
      ${es.length ? `<div class="scroll"><table><thead><tr><th>Situação</th><th>Qtd.</th><th>%</th></tr></thead><tbody>
        ${Object.entries(STATUS).map(([k, s]) => `<tr><td><span class="chip" style="background:${s.fundo};color:${s.cor}">${s.rot}</span></td><td>${c[k]}</td><td>${Math.round(c[k] / tot * 100)}%</td></tr>`).join('')}
        <tr><td><span class="chip" style="background:#F3E8FF;color:#5B2A86">Reescrita pendente</span></td><td>${c.reescrita}</td><td>${Math.round(c.reescrita / tot * 100)}%</td></tr>
      </tbody></table></div>
      <p><b>Média das notas lançadas:</b> ${media == null ? '—' : media.toFixed(1).replace('.', ',')} ${notas.length ? `(${notas.length} notas)` : ''}</p>
      ${distribuicao(notas, Math.max(10, ...atvs.map(a => +a.notaMax || 10)))}
      <p class="dica">Sem ranking: o painel mostra apenas quantidades e a distribuição geral das notas.</p>
      <div class="linha-btns"><button class="btn" data-a="csv">Exportar notas (CSV)</button><button class="btn" data-a="xlsx">Exportar notas (Excel)</button></div>`
      : '<p class="vazio">Os números aparecem quando houver redações.</p>'}
    </div>

    <h2>Frase motivacional da turma</h2>
    <div class="cartao">
      ${t.fraseFixa ? `<div class="frase-box">“${esc(t.fraseFixa)}”</div><p class="dica">Esta frase está fixada para todas as fichas desta turma.</p>
        <button class="btn" data-a="desfixar">Voltar à rotação automática</button>`
      : `<p class="dica">As fichas usam rotação automática, sem repetir a frase em fichas seguidas. Se quiser, fixe uma frase para toda a turma.</p><button class="btn" data-a="fixar">Fixar uma frase para a turma</button>`}
    </div>

    <h2>Alunos (${alunos.length})</h2>
    <div class="cartao">
      <div class="linha-btns">
        <button class="btn primario" data-a="add">Adicionar alunos</button>
        <button class="btn" data-a="csv-import">Importar CSV</button>
        <button class="btn" data-a="exp-lista">Exportar lista</button>
      </div>
      <label class="campo"><span class="sr">Buscar aluno</span><input id="busca-aluno" type="search" placeholder="Buscar aluno pelo nome"></label>
      <ul class="lista" id="lista-alunos">${alunos.map((a, i) => `<li class="item" data-id="${a.id}" data-nome="${esc(normaliza(a.nome))}">
        <span class="num">${a.ordem}</span><a class="princ" href="#aluno-${a.id}"><b>${esc(a.nome)}</b><small>Ver histórico</small></a>
        <span class="acoes"><button class="btn pequeno" data-a="sobe" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${esc(a.nome)}">↑</button>
        <button class="btn pequeno" data-a="desce" ${i === alunos.length - 1 ? 'disabled' : ''} aria-label="Descer ${esc(a.nome)}">↓</button>
        <button class="btn pequeno" data-a="ren">Editar</button><button class="btn pequeno perigo" data-a="rem">Remover</button></span></li>`).join('') || '<li class="vazio">Nenhum aluno. Toque em <b>Adicionar alunos</b>.</li>'}</ul>
    </div>`;
  $('#busca-aluno').oninput = e => { const n = normaliza(e.target.value); $$('#lista-alunos .item').forEach(li => li.classList.toggle('oculto', !li.dataset.nome.includes(n))); };
  tela.onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, li = b.closest('[data-id]'), al = li && aluno(li.dataset.id);
    if (a === 'nova-redacao') novaAtividade(t.id);
    if (a === 'editar') {
      const r = await janela({ titulo: 'Editar turma', corpo: formTurma(t), botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Salvar', valor: f => ({ serie: $('#f-serie', f).value, nome: $('#f-nome', f).value.trim() || t.nome, anoLetivo: $('#f-ano', f).value.trim() }) }] });
      if (r) { Object.assign(t, r); await salvar('turmas', t); aviso('Turma salva.'); rotear(); }
    }
    if (a === 'arquivar') { t.arquivada = !t.arquivada; await salvar('turmas', t); aviso(t.arquivada ? 'Turma arquivada. Ela continua salva em "Turmas arquivadas".' : 'Turma reativada.'); rotear(); }
    if (a === 'excluir') excluirTurma(t);
    if (a === 'ver-corrigidas') turmaCorrigidas = t.id;
    if (a === 'limpar-correcoes') limparCorrecoesTurma(t);
    if (a === 'add') {
      const txt = await perguntar('Adicionar alunos', 'Um nome por linha', '', true);
      if (txt) { const n = await adicionarAlunos(t.id, txt); aviso(`${n} aluno(s) adicionado(s).`); rotear(); }
    }
    if (a === 'csv-import') {
      const [arq] = await escolherArquivos({ aceitar: '.csv,text/csv,text/plain' });
      if (!arq) return;
      try {
        const linhas = lerCSV(await lerTexto(arq));
        let col = 0;
        const cab = linhas[0].map(normaliza);
        const iNome = cab.findIndex(c => /nome|aluno/.test(c));
        if (iNome >= 0) { col = iNome; linhas.shift(); }
        const nomes = linhas.map(l => (l[col] || '').trim()).filter(Boolean);
        const n = await adicionarAlunos(t.id, '', nomes);
        aviso(`${n} aluno(s) importado(s) do CSV.`); rotear();
      } catch (er) { registrarErro('importar csv', er); aviso('Não consegui ler este CSV. Salve a planilha como CSV com um nome por linha.', 'erro', 6000); }
    }
    if (a === 'exp-lista') {
      const blob = new Blob([paraCSV([['Número', 'Nome'], ...alunos.map(x => [x.ordem, x.nome])])], { type: 'text/csv;charset=utf-8' });
      await baixarSeguro(blob, `lista-${slug(nomeTurma(t))}-${t.anoLetivo}.csv`);
    }
    if (a === 'sobe' || a === 'desce') {
      const i = alunos.indexOf(al), j = a === 'sobe' ? i - 1 : i + 1;
      const o = alunos[j]; [al.ordem, o.ordem] = [o.ordem, al.ordem];
      await salvar('alunos', al); await salvar('alunos', o); rotear();
    }
    if (a === 'ren') { const n = await perguntar('Editar nome', 'Nome do aluno', al.nome); if (n) { al.nome = n; await salvar('alunos', al); rotear(); } }
    if (a === 'rem') {
      const es2 = S.entregas.filter(x => x.alunoId === al.id);
      const comTrabalho = es2.filter(x => x.fotoIds.length || x.marcadores.length || x.nota !== '').length;
      if (!await confirmar('Remover aluno', `Remover <b>${esc(al.nome)}</b> da turma?${comTrabalho ? `<br><br><b>Atenção:</b> há ${comTrabalho} redação(ões) com fotos ou correção deste aluno, que também serão apagadas. Faça um backup antes, em Ajustes.` : ''}`, 'Remover', true)) return;
      for (const x of es2) await apagarEntrega(x);
      await apagar('alunos', al.id);
      alunosDa(t.id).forEach((x, i) => { if (x.ordem !== i + 1) { x.ordem = i + 1; salvar('alunos', x); } });
      aviso('Aluno removido.'); rotear();
    }
    if (a === 'fixar') {
      const f = await escolherFrase('Fixar frase para a turma');
      if (f) { t.fraseFixa = f; await salvar('turmas', t); aviso('Frase fixada para a turma.'); rotear(); }
    }
    if (a === 'desfixar') { t.fraseFixa = ''; await salvar('turmas', t); rotear(); }
    if (a === 'csv' || a === 'xlsx') exportarNotas(atvs, `notas-${slug(nomeTurma(t))}`, a);
  };
}
function distribuicao(notas, max) {
  if (!notas.length) return '';
  const faixas = 5, passo = max / faixas;
  const cont = Array(faixas).fill(0);
  notas.forEach(n => cont[Math.min(faixas - 1, Math.floor(n / passo))]++);
  const m = Math.max(...cont);
  const fmt = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
  return `<p><b>Distribuição das notas</b></p><div class="dist" role="img" aria-label="Distribuição das notas">${cont.map(v => `<div><b>${v}</b><i style="height:${v / m * 100}%"></i></div>`).join('')}</div>
    <div class="dist-rot">${cont.map((v, i) => `<span>${fmt(i * passo)}–${fmt((i + 1) * passo)}</span>`).join('')}</div>`;
}
async function excluirTurma(t) {
  const n = S.entregas.filter(e => atividadesDa(t.id).some(a => a.id === e.atividadeId) && (e.fotoIds.length || e.nota !== '')).length;
  const r = await janela({ titulo: 'Excluir turma', corpo: `<p>Excluir <b>${esc(nomeTurma(t))}</b> com todos os alunos, redações, fotos e correções? <b>Isso não pode ser desfeito.</b></p>
    ${n ? `<div class="alerta vermelho">Há ${n} redação(ões) com fotos ou notas nesta turma.</div>` : ''}
    <p>Recomendo baixar um backup antes. Se só quer tirar da lista, use <b>Arquivar</b>.</p>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Baixar backup antes', valor: 'backup', classe: '' }, { rot: 'Excluir definitivamente', valor: 'excluir', classe: 'perigo cheio' }] });
  if (r === 'backup') { await exportarBackup(); return; }
  if (r !== 'excluir') return;
  for (const atv of atividadesDa(t.id)) await apagarAtividade(atv);
  for (const a of alunosDa(t.id)) await apagar('alunos', a.id);
  await apagar('turmas', t.id);
  aviso('Turma excluída.'); ir('turmas');
}
async function apagarEntrega(e) {
  for (const f of [...(e.fotoIds || []), ...((e.reescrita && e.reescrita.fotoIds) || [])]) await DB.del('fotos', f);
  await apagar('entregas', e.id);
}
/* Volta a redação de um aluno ao começo: apaga fotos e correção, mantém aluno e atividade */
async function recomecarEntrega(e) {
  for (const f of [...(e.fotoIds || []), ...((e.reescrita && e.reescrita.fotoIds) || [])]) await DB.del('fotos', f);
  const nova = novaEntrega(e.atividadeId, e.alunoId);
  nova.id = e.id;
  await salvar('entregas', nova);
  return nova;
}
async function limparCorrecoesTurma(t) {
  const atvs = atividadesDa(t.id);
  const ids = new Set(atvs.map(a => a.id));
  const n = S.entregas.filter(e => ids.has(e.atividadeId) && (e.fotoIds.length || e.status !== 'aguardando_foto')).length;
  const r = await janela({ titulo: 'Apagar correções da turma', corpo: `<p>Turma <b>${esc(nomeTurma(t))}</b>: ${atvs.length} redação(ões), ${n} com fotos ou correção.</p>
    <p><b>A turma e os alunos não são apagados.</b> Escolha o que apagar:</p>
    <div class="opcoes" style="flex-direction:column">
      <label class="opcao"><input type="radio" name="lc" value="correcoes" checked> <span><b>Só as correções</b><br><small>Apaga fotos, comentários, notas e devolutivas. As redações criadas (título, tema, rubrica) continuam, e todos os alunos voltam para "Aguardando foto".</small></span></label>
      <label class="opcao"><input type="radio" name="lc" value="redacoes"> <span><b>As redações inteiras</b><br><small>Apaga as redações da turma junto com tudo o que foi corrigido nelas.</small></span></label>
    </div>
    <div class="alerta vermelho">Isso não pode ser desfeito. Se tiver dúvida, baixe um backup antes.</div>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Baixar backup antes', valor: 'backup', classe: '' }, { rot: 'Apagar', classe: 'perigo cheio', valor: f => ($('input[name=lc]:checked', f) || {}).value }] });
  if (r === 'backup') { await exportarBackup(); return; }
  if (r === 'redacoes') {
    for (const atv of atvs) await apagarAtividade(atv);
    aviso('Redações da turma apagadas. Turma e alunos mantidos.');
  } else if (r === 'correcoes') {
    for (const e of S.entregas.filter(x => ids.has(x.atividadeId))) await recomecarEntrega(e);
    for (const atv of atvs) if (atv.status !== 'aguardando') { atv.status = 'aguardando'; await salvar('atividades', atv); }
    aviso('Correções apagadas. Turma, alunos e redações mantidos.');
  } else return;
  rotear();
}
async function apagarAtividade(atv) {
  for (const e of S.entregas.filter(x => x.atividadeId === atv.id)) await apagarEntrega(e);
  await apagar('atividades', atv.id);
}

/* ======================== Atividades ======================== */
function rubricaParaGenero(genero) {
  const r = structuredClone(S.cfg.rubrica);
  const d = PADRAO.temaPorGenero[genero];
  if (d && r[0] && r[0].id === 'tema') r[0].desc = d;
  return r;
}
function formAtividade(a = {}, turmaFixa) {
  const turmas = S.turmas.filter(t => !t.arquivada);
  const generos = S.cfg.generos;
  const outro = a.genero && !generos.includes(a.genero);
  return `
    <label class="campo"><span>Turma</span><select id="f-turma" ${turmaFixa ? 'disabled' : ''}>${turmas.map(t => `<option value="${t.id}" ${(a.turmaId || turmaFixa) === t.id ? 'selected' : ''}>${esc(nomeTurma(t))} (${esc(t.anoLetivo)})${t.exemplo ? ' — exemplo' : ''}</option>`).join('')}</select></label>
    <label class="campo"><span>Título (opcional)</span><input id="f-titulo" value="${esc(a.titulo || '')}" placeholder="Ex.: Redação 3 — O objeto que falava"></label>
    <div class="grade2">
      <label class="campo"><span>Gênero textual</span><select id="f-genero"><option value="">Não informar</option>${generos.map(g => `<option ${a.genero === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}<option value="__outro" ${outro ? 'selected' : ''}>Outro gênero personalizado…</option></select></label>
      <label class="campo ${outro ? '' : 'oculto'}" id="c-outro"><span>Qual gênero?</span><input id="f-outro" value="${outro ? esc(a.genero) : ''}"></label>
    </div>
    <label class="campo"><span>Tema/proposta (opcional)</span><textarea id="f-tema" rows="3">${esc(a.tema || '')}</textarea></label>
    <div class="grade2">
      <label class="campo"><span>Data de entrega (opcional)</span><input id="f-data" type="date" value="${esc(a.dataEntrega || hojeISO())}"></label>
      <label class="campo"><span>Bimestre</span><select id="f-bim">${PADRAO.bimestres.map(b => `<option ${a.bimestre === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
      <label class="campo"><span>Nota máxima</span><input id="f-max" inputmode="decimal" value="${esc(a.notaMax ?? 10)}"></label>
    </div>
    <label class="campo"><span>Critérios de avaliação visíveis (opcional)</span><textarea id="f-crit" rows="3" placeholder="Ex.: ter título, ter fala de personagem, mínimo de 15 linhas">${esc(a.criterios || '')}</textarea></label>
    <label class="campo"><span>Observação do professor para os alunos (opcional; aparece na folha de redação)</span><textarea id="f-obs" rows="2">${esc(a.obs || '')}</textarea></label>`;
}
function lerFormAtividade(f, turmaFixa) {
  const titulo = $('#f-titulo', f).value.trim();
  let genero = $('#f-genero', f).value;
  if (genero === '__outro') genero = $('#f-outro', f).value.trim();
  if ($('#f-genero', f).value === '__outro' && !genero) { aviso('Escreva o nome do gênero (ou escolha "Não informar").', 'erro'); return undefined; }
  if (!titulo && !$('#f-tema', f).value.trim()) { aviso('Preencha pelo menos o título ou o tema da redação.', 'erro'); $('#f-titulo', f).focus(); return undefined; }
  return { turmaId: turmaFixa || $('#f-turma', f).value, titulo, genero, tema: $('#f-tema', f).value.trim(), dataEntrega: $('#f-data', f).value, bimestre: $('#f-bim', f).value,
    notaMax: numero($('#f-max', f).value) || 10, criterios: $('#f-crit', f).value.trim(), obs: $('#f-obs', f).value.trim() };
}
const ligarGenero = f => { $('#f-genero', f).onchange = e => $('#c-outro', f).classList.toggle('oculto', e.target.value !== '__outro'); };
async function novaAtividade(turmaId) {
  if (!S.turmas.filter(t => !t.arquivada).length) { aviso('Crie uma turma primeiro.', 'info'); novaTurma(); return; }
  const r = await janela({ titulo: 'Nova redação', corpo: formAtividade({ turmaId }, null), aoAbrir: ligarGenero,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Criar redação', valor: f => lerFormAtividade(f) }] });
  if (!r) return;
  if (!S.cfg.generos.includes(r.genero)) { S.cfg.generos.push(r.genero); await salvar('config', S.cfg); }
  const atv = await salvar('atividades', { id: uid('r'), ...r, status: 'aguardando', rubrica: rubricaParaGenero(r.genero), criadoEm: Date.now() });
  await garantirEntregas(atv);
  ir('atividade-' + atv.id);
  const r2 = await janela({ titulo: 'Redação criada!', corpo: '<p>Quer criar agora a <b>folha de redação</b> para os alunos escreverem? Ela traz no cabeçalho tudo o que você preencheu, com seu nome, logotipo e frase de efeito, e 30 linhas numeradas.</p>',
    botoes: [{ rot: 'Agora não', valor: false }, { rot: 'Criar folha desta redação', valor: true }] });
  if (r2) abrirFolha(atv); else aviso('Redação criada. Quando quiser, toque em "Criar folha desta redação".');
}
async function escolherAtividade(titulo, depois) {
  const atvs = S.atividades.filter(a => a.status !== 'concluida' && turma(a.turmaId) && !turma(a.turmaId).arquivada).sort((a, b) => (ehExemplo(a) - ehExemplo(b)) || (b.criadoEm || 0) - (a.criadoEm || 0));
  if (!atvs.length) { aviso('Crie uma redação primeiro.', 'info'); novaAtividade(); return; }
  if (atvs.length === 1) return depois(atvs[0].id);
  const r = await janela({ titulo, corpo: `<div class="opcoes" style="flex-direction:column">${atvs.map((a, i) => `<label class="opcao"><input type="radio" name="atv" value="${a.id}" ${i ? '' : 'checked'}> <span><b>${esc(nomeAtv(a))}</b><br><small>${esc(nomeTurma(turma(a.turmaId)))}${a.genero ? ' · ' + esc(a.genero) : ''}${ehExemplo(a) ? ' · exemplo fictício' : ''}</small></span></label>`).join('')}</div>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Continuar', valor: f => ($('input[name=atv]:checked', f) || {}).value }] });
  if (r) depois(r);
}

let filtroAtividade = 'todas';
async function telaAtividade(id) {
  const atv = atividade(id);
  if (!atv) { ir('inicio'); return; }
  await garantirEntregas(atv);
  const t = turma(atv.turmaId);
  const es = entregasDa(id);
  const c = contagens(es);
  const filtros = [['todas', 'Todas', es.length], ['aguardando_foto', 'Aguardando foto', c.aguardando_foto], ['aguardando_correcao', 'Aguardando correção', c.aguardando_correcao],
    ['em_correcao', 'Em correção', c.em_correcao], ['corrigida', 'Corrigida', c.corrigida], ['ficha_gerada', 'Ficha gerada', c.ficha_gerada], ['devolvida', 'Devolvida', c.devolvida], ['reescrita', 'Reescrita pendente', c.reescrita]];
  const visiveis = es.filter(e => filtroAtividade === 'todas' || (filtroAtividade === 'reescrita' ? reescritaPendente(e) : e.status === filtroAtividade));
  const prontas = es.filter(e => ['corrigida', 'ficha_gerada', 'devolvida'].includes(e.status));
  tela.innerHTML = `<div class="migalha"><a href="#turma-${t.id}">${esc(nomeTurma(t))}</a> ›</div>
    <h1>${esc(nomeAtv(atv))} ${t.exemplo ? '<span class="chip ex">Exemplo fictício</span>' : ''}</h1>
    <p class="dica">${[atv.genero, atv.bimestre, atv.dataEntrega ? 'entrega ' + dataBR(atv.dataEntrega) : ''].filter(Boolean).map(esc).join(' · ')} · nota máxima ${String(atv.notaMax).replace('.', ',')}</p>
    ${atv.tema ? `<p><b>Tema/proposta:</b> ${esc(atv.tema)}</p>` : ''}
    ${atv.criterios ? `<p><b>Critérios:</b> ${esc(atv.criterios)}</p>` : ''}
    ${atv.obs ? `<p class="dica"><b>Observações:</b> ${esc(atv.obs)}</p>` : ''}
    <div class="grade2"><label class="campo"><span>Situação da atividade</span><select id="st-atv">${Object.entries(STATUS_ATIVIDADE).map(([k, v]) => `<option value="${k}" ${atv.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="linha-btns">
      <a class="btn primario" href="#enviar-${atv.id}">${ic.foto} Enviar fotos em lote</a>
      <button class="btn azul" data-a="corrigir">${ic.caneta} Corrigir próxima</button>
      <button class="btn dourado" data-a="todas-fichas" ${prontas.length ? '' : 'disabled'}>${ic.pdf} Baixar todas as fichas prontas (${prontas.length})</button>
      <button class="btn" data-a="folha">${ic.redacao} Criar folha desta redação</button>
    </div>
    <details class="cartao"><summary><b>Mais opções da atividade</b></summary>
      <div class="linha-btns"><button class="btn" data-a="editar">Editar atividade</button><button class="btn" data-a="rubrica">Rubrica desta atividade</button>
      <button class="btn" data-a="duplicar">Duplicar para outra turma</button><button class="btn" data-a="csv">Notas e status (CSV)</button><button class="btn" data-a="xlsx">Notas e status (Excel)</button>
      <button class="btn perigo" data-a="excluir">Excluir atividade</button></div></details>
    <h2>Fila de correção</h2>
    <div class="filtros" role="tablist">${filtros.map(([k, r, n]) => `<button role="tab" data-f="${k}" class="${filtroAtividade === k ? 'ativo' : ''}" aria-selected="${filtroAtividade === k}">${r} (${n})</button>`).join('')}</div>
    <div class="cartao">
      <div class="linha-btns" id="sel-acoes"><label class="opcao"><input type="checkbox" id="sel-todos"> Selecionar visíveis</label>
        <button class="btn" data-a="fichas-sel" disabled>${ic.pdf} Fichas selecionadas</button>
        <button class="btn" data-a="devolver-sel" disabled>Marcar como devolvidas</button></div>
      <ul class="lista">${visiveis.map(e => linhaEntrega(e, atv)).join('') || '<li class="vazio">Nenhum aluno nesta situação.</li>'}</ul>
    </div>`;
  const atualizarSel = () => {
    const n = $$('.ck-ent:checked').length;
    $('[data-a=fichas-sel]').disabled = !n; $('[data-a=devolver-sel]').disabled = !n;
    $('[data-a=fichas-sel]').innerHTML = `${ic.pdf} Fichas selecionadas${n ? ` (${n})` : ''}`;
    $$('.ck-ent').forEach(ck => ck.closest('.item').classList.toggle('sel', ck.checked));
  };
  $('#st-atv').onchange = async e => { atv.status = e.target.value; await salvar('atividades', atv); aviso('Situação atualizada.'); };
  $('#sel-todos').onchange = e => { $$('.ck-ent').forEach(c2 => c2.checked = e.target.checked); atualizarSel(); };
  tela.onchange = e => { if (e.target.classList.contains('ck-ent')) atualizarSel(); };
  tela.onclick = async e => {
    const fb = e.target.closest('[data-f]');
    if (fb) { filtroAtividade = fb.dataset.f; rotear(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, li = b.closest('[data-e]'), en = li && entrega(li.dataset.e);
    if (a === 'corrigir') {
      const prox = es.find(x => x.status === 'em_correcao') || es.find(x => x.status === 'aguardando_correcao');
      if (prox) ir('corrigir-' + prox.id); else aviso('Nenhuma redação aguardando correção nesta atividade.', 'info');
    }
    if (a === 'foto') { await adicionarFotosAluno(en); rotear(); }
    if (a === 'ficha') abrirFicha([en.id]);
    if (a === 'devolver') { await marcarDevolvidas([en]); rotear(); }
    if (a === 'todas-fichas') abrirFicha(prontas.map(x => x.id));
    if (a === 'folha') abrirFolha(atv);
    if (a === 'fichas-sel') abrirFicha($$('.ck-ent:checked').map(c2 => c2.value));
    if (a === 'devolver-sel') { await marcarDevolvidas($$('.ck-ent:checked').map(c2 => entrega(c2.value))); rotear(); }
    if (a === 'editar') {
      const r = await janela({ titulo: 'Editar atividade', corpo: formAtividade(atv, atv.turmaId), aoAbrir: ligarGenero, botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Salvar', valor: f => lerFormAtividade(f, atv.turmaId) }] });
      if (r) { Object.assign(atv, r); await salvar('atividades', atv); aviso('Atividade salva.'); rotear(); }
    }
    if (a === 'rubrica') editarRubrica(atv);
    if (a === 'duplicar') duplicarAtividade(atv);
    if (a === 'csv' || a === 'xlsx') exportarNotas([atv], `notas-${slug(nomeTurma(t))}-${slug(nomeAtv(atv))}`, a);
    if (a === 'excluir') {
      const r = await janela({ titulo: 'Excluir atividade', corpo: `<p>Excluir <b>${esc(nomeAtv(atv))}</b> com todas as fotos e correções? <b>Isso não pode ser desfeito.</b></p>`,
        botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Baixar backup antes', valor: 'backup', classe: '' }, { rot: 'Excluir definitivamente', valor: 'sim', classe: 'perigo cheio' }] });
      if (r === 'backup') return exportarBackup();
      if (r === 'sim') { await apagarAtividade(atv); aviso('Atividade excluída.'); ir('turma-' + t.id); }
    }
  };
}
function chipStatus(e) {
  const s = STATUS[e.status];
  return `<span class="chip" style="background:${s.fundo};color:${s.cor}">${s.rot}</span>${reescritaPendente(e) ? ' <span class="chip" style="background:#F3E8FF;color:#5B2A86">Reescrita pendente</span>' : ''}${e.reescrita && e.reescrita.registrada ? ' <span class="chip" style="background:var(--fEsm);color:var(--esm)">Reescrita registrada</span>' : ''}`;
}
function linhaEntrega(e, atv) {
  const al = aluno(e.alunoId);
  const pronta = ['corrigida', 'ficha_gerada', 'devolvida'].includes(e.status);
  return `<li class="item" data-e="${e.id}">
    <input type="checkbox" class="ck-ent" value="${e.id}" aria-label="Selecionar ${esc(al.nome)}" ${pronta ? '' : 'disabled'}>
    <span class="num">${al.ordem}</span>
    <span class="princ"><b>${esc(al.nome)}</b><small>${e.fotoIds.length} foto(s)${e.nota !== '' ? ` · nota ${String(e.nota).replace('.', ',')}` : ''}${e.marcadores.length ? ` · ${e.marcadores.length} comentário(s)` : ''}</small><br>${chipStatus(e)}</span>
    <span class="acoes">
      <button class="btn pequeno" data-a="foto">${e.fotoIds.length ? '+ Página' : 'Foto'}</button>
      <a class="btn pequeno ${e.fotoIds.length ? 'azul' : ''}" href="#corrigir-${e.id}">${pronta ? 'Abrir' : 'Corrigir'}</a>
      ${pronta ? `<button class="btn pequeno dourado" data-a="ficha">Ficha PDF</button>` : ''}
      ${['corrigida', 'ficha_gerada'].includes(e.status) ? `<button class="btn pequeno" data-a="devolver">Devolvida</button>` : ''}
    </span></li>`;
}
async function marcarDevolvidas(lista) {
  lista = lista.filter(e => e && ['corrigida', 'ficha_gerada'].includes(e.status));
  if (!lista.length) { aviso('Só fichas corrigidas podem ser marcadas como devolvidas.', 'info'); return; }
  if (!await confirmar('Marcar como devolvida', `Confirme que você já <b>entregou</b> a ficha a ${lista.length === 1 ? esc(aluno(lista[0].alunoId).nome) : lista.length + ' alunos'}.`, 'Sim, já entreguei')) return;
  for (const e of lista) { e.status = 'devolvida'; e.devolvidaEm = Date.now(); await salvar('entregas', e); }
  aviso(lista.length === 1 ? 'Ficha marcada como devolvida.' : `${lista.length} fichas marcadas como devolvidas.`);
}
async function duplicarAtividade(atv) {
  const outras = S.turmas.filter(t => t.id !== atv.turmaId && !t.arquivada);
  if (!outras.length) { aviso('Não há outra turma para duplicar.', 'info'); return; }
  const r = await janela({ titulo: 'Duplicar para outra turma', corpo: `<p class="dica">Copia título, gênero, tema, critérios e rubrica. As entregas dos alunos não são copiadas.</p>
    <label class="campo"><span>Turma de destino</span><select id="d-t">${outras.map(t => `<option value="${t.id}">${esc(nomeTurma(t))} (${esc(t.anoLetivo)})</option>`).join('')}</select></label>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Duplicar', valor: f => $('#d-t', f).value }] });
  if (!r) return;
  const nova = structuredClone(atv);
  Object.assign(nova, { id: uid('r'), turmaId: r, status: 'aguardando', criadoEm: Date.now() });
  await salvar('atividades', nova);
  await garantirEntregas(nova);
  aviso('Atividade duplicada.');
  ir('atividade-' + nova.id);
}
async function editarRubrica(atv) {
  const alvo = atv || S.cfg;
  const r = await janela({ titulo: atv ? 'Rubrica desta atividade' : 'Rubrica padrão', larga: true,
    corpo: `<p class="dica">Escreva em linguagem simples para alunos do 6º e 7º anos. Uma linha por critério no formato <b>Critério | descrição</b>.</p>
    <label class="campo"><span>Critérios</span><textarea id="rb" rows="9">${esc(alvo.rubrica.map(c => `${c.nome} | ${c.desc || ''}`).join('\n'))}</textarea></label>
    ${atv ? '' : `<label class="campo"><span>Escala (4 níveis, do mais baixo ao mais alto, um por linha)</span><textarea id="esc" rows="4">${esc(S.cfg.escala.join('\n'))}</textarea></label>`}`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Salvar rubrica', valor: f => {
      const linhas = $('#rb', f).value.split('\n').map(l => l.trim()).filter(Boolean);
      if (!linhas.length) { aviso('A rubrica precisa de pelo menos um critério.', 'erro'); return undefined; }
      const novos = linhas.map((l, i) => { const [nome, ...d] = l.split('|'); const velho = alvo.rubrica.find(c => c.nome === nome.trim()); return { id: velho ? velho.id : 'c' + i + Date.now().toString(36), nome: nome.trim(), desc: d.join('|').trim() }; });
      const esc2 = $('#esc', f) ? $('#esc', f).value.split('\n').map(s => s.trim()).filter(Boolean) : null;
      if (esc2 && esc2.length !== 4) { aviso('A escala precisa ter exatamente 4 níveis.', 'erro'); return undefined; }
      return { novos, esc2 };
    } }] });
  if (!r) return;
  alvo.rubrica = r.novos;
  if (r.esc2) S.cfg.escala = r.esc2;
  await salvar(atv ? 'atividades' : 'config', alvo);
  aviso('Rubrica salva.');
  rotear();
}

/* ======================== Fotos ======================== */
async function salvarFoto(entregaId, proc, tipo = 'redacao') {
  const f = { id: uid('f'), entregaId, tipo, blob: proc.blob, largura: proc.largura, altura: proc.altura, rotacao: 0, brilho: 0, contraste: 0, criadoEm: Date.now() };
  await DB.put('fotos', f);
  return f;
}
async function adicionarFotosAluno(e, camera = false) {
  const arqs = await escolherArquivos({ multiplos: !camera, camera });
  if (!arqs.length) return 0;
  let ok = 0;
  for (const arq of arqs) {
    try {
      const proc = await processarFoto(arq);
      const f = await salvarFoto(e.id, proc);
      e.fotoIds.push(f.id); ok++;
    } catch (er) { registrarErro('foto aluno', er); aviso(`Falha na imagem "${arq.name}": ${er.message}`, 'erro', 6000); }
  }
  if (ok && e.status === 'aguardando_foto') e.status = 'aguardando_correcao';
  await salvar('entregas', e);
  if (ok) aviso(`${ok} foto(s) adicionada(s) para ${aluno(e.alunoId).nome}.`);
  return ok;
}

/* Envio em lote: cada foto é associada a um aluno, na ordem da chamada */
async function telaEnviar(id) {
  const atv = atividade(id);
  if (!atv) { ir('inicio'); return; }
  await garantirEntregas(atv);
  const t = turma(atv.turmaId);
  const es = entregasDa(id);
  const lote = []; // {arq, proc, url, entregaId, estado:'processando'|'ok'|'falhou'|'salva', erro}
  let porAluno = 1;
  tela.innerHTML = `<div class="migalha"><a href="#atividade-${atv.id}">${esc(nomeAtv(atv))}</a> ›</div>
    <h1>Enviar fotos</h1><p class="dica">${esc(nomeTurma(t))} · ${esc(nomeAtv(atv))}</p>
    <div class="cartao">
      <p>Fotografe as folhas <b>na ordem da chamada</b> ou escolha várias da galeria. O painel associa cada foto ao próximo aluno sem foto, e você pode trocar qualquer associação antes de salvar.</p>
      <div class="grade2">
        <label class="campo"><span>Páginas por aluno</span><select id="por-aluno"><option value="1">1 página por aluno</option><option value="2">2 páginas por aluno</option><option value="3">3 páginas por aluno</option></select></label>
        <label class="campo"><span>Começar pelo aluno</span><select id="inicio">${es.map(e => `<option value="${e.id}">${aluno(e.alunoId).ordem}. ${esc(aluno(e.alunoId).nome)}${e.fotoIds.length ? ' (já tem foto)' : ''}</option>`).join('')}</select></label>
      </div>
      <div class="linha-btns"><button class="btn primario gigante" id="b-cam">${ic.foto} Tirar foto</button><button class="btn azul gigante" id="b-gal">Escolher da galeria</button></div>
    </div>
    <div id="lote-info"></div>
    <div class="lote" id="lote"></div>
    <div class="linha-btns" id="lote-acoes"></div>`;
  const primeiroSemFoto = es.find(e => !e.fotoIds.length);
  if (primeiroSemFoto) $('#inicio').value = primeiroSemFoto.id;
  $('#por-aluno').onchange = e => { porAluno = +e.target.value; redistribuir(); };
  $('#inicio').onchange = redistribuir;
  function redistribuir() {
    const ini = es.findIndex(e => e.id === $('#inicio').value);
    let i = 0;
    const livres = es.slice(ini).filter(e => !e.fotoIds.length || e.id === $('#inicio').value);
    const ordem = livres.length ? livres : es.slice(ini);
    lote.filter(x => x.estado !== 'salva' && x.estado !== 'falhou').forEach(x => { const e = ordem[Math.floor(i / porAluno)]; x.entregaId = e ? e.id : ''; i++; });
    desenhar();
  }
  function desenhar() {
    const opcoes = es.map(e => `<option value="${e.id}">${aluno(e.alunoId).ordem}. ${esc(aluno(e.alunoId).nome)}</option>`).join('');
    $('#lote').innerHTML = lote.map((x, i) => `<div class="ft ${x.estado === 'falhou' ? 'falhou' : ''}" data-i="${i}">
      ${x.url ? `<img src="${x.url}" alt="Foto ${i + 1}">` : `<div style="aspect-ratio:3/4;display:grid;place-items:center;background:#f2f2f2;border-radius:8px">${x.estado === 'processando' ? '<span class="giro"></span>' : '⚠'}</div>`}
      <small><b>Foto ${i + 1}</b> · ${esc(x.arq.name).slice(0, 28)}</small>
      ${x.estado === 'falhou' ? `<small style="color:#B3261E">${esc(x.erro)}</small><button class="btn pequeno" data-r="${i}">Tentar novamente</button><button class="btn pequeno perigo" data-x="${i}">Descartar</button>`
        : x.estado === 'salva' ? `<small style="color:var(--esm)"><b>Salva para ${esc(aluno(entrega(x.entregaId).alunoId).nome)}</b></small>`
        : `<label><span class="sr">Aluno da foto ${i + 1}</span><select data-s="${i}"><option value="">— escolha o aluno —</option>${opcoes}</select></label><button class="btn pequeno perigo" data-x="${i}">Descartar</button>`}
    </div>`).join('');
    lote.forEach((x, i) => { const s = $(`[data-s="${i}"]`); if (s) s.value = x.entregaId; });
    const pend = lote.filter(x => x.estado === 'ok');
    const falhas = lote.filter(x => x.estado === 'falhou').length;
    const proc = lote.filter(x => x.estado === 'processando').length;
    $('#lote-info').innerHTML = lote.length ? `<div class="alerta ${falhas ? 'vermelho' : 'verde'}">${lote.length} foto(s): ${pend.length} pronta(s) para salvar${proc ? `, ${proc} processando` : ''}${falhas ? `, <b>${falhas} com falha</b> (toque em "Tentar novamente")` : ''}${lote.filter(x => x.estado === 'salva').length ? `, ${lote.filter(x => x.estado === 'salva').length} salva(s)` : ''}.</div>` : '';
    $('#lote-acoes').innerHTML = pend.length ? `<button class="btn primario gigante largo" id="b-salvar">Salvar ${pend.length} foto(s) nos alunos</button>` : (lote.length && !proc ? `<a class="btn primario gigante largo" href="#atividade-${atv.id}">Concluir e voltar à fila</a>` : '');
    const bs = $('#b-salvar'); if (bs) bs.onclick = salvarLote;
  }
  async function processar(x) {
    x.estado = 'processando'; desenhar();
    try {
      x.proc = await processarFoto(x.arq);
      x.url = URL.createObjectURL(x.proc.blob);
      x.estado = 'ok';
    } catch (er) { x.estado = 'falhou'; x.erro = er.message || 'Falha ao ler'; registrarErro('lote foto', er); }
    desenhar();
  }
  async function receber(arqs) {
    const novos = arqs.map(arq => ({ arq, estado: 'processando', entregaId: '' }));
    lote.push(...novos);
    redistribuir();
    for (const x of novos) await processar(x);
    redistribuir();
  }
  async function salvarLote() {
    const pend = lote.filter(x => x.estado === 'ok');
    const sem = pend.filter(x => !x.entregaId);
    if (sem.length) { aviso(`Escolha o aluno de ${sem.length} foto(s) antes de salvar.`, 'erro'); return; }
    let n = 0;
    for (const x of pend) {
      try {
        const e = entrega(x.entregaId);
        const f = await salvarFoto(e.id, x.proc);
        e.fotoIds.push(f.id);
        if (e.status === 'aguardando_foto') e.status = 'aguardando_correcao';
        await salvar('entregas', e);
        x.estado = 'salva'; n++;
      } catch (er) { x.estado = 'falhou'; x.erro = 'Não foi possível salvar. Tente novamente.'; registrarErro('salvar lote', er); }
    }
    if (atv.status === 'aguardando') { atv.status = 'corrigindo'; await salvar('atividades', atv); }
    aviso(`${n} foto(s) salva(s).`);
    desenhar();
  }
  $('#b-cam').onclick = async () => { const a = await escolherArquivos({ camera: true }); if (a.length) receber(a); };
  $('#b-gal').onclick = async () => { const a = await escolherArquivos({ multiplos: true }); if (a.length) receber(a); };
  $('#lote').onchange = e => { const s = e.target.closest('[data-s]'); if (s) lote[+s.dataset.s].entregaId = s.value; };
  $('#lote').onclick = e => {
    const r = e.target.closest('[data-r]'), x = e.target.closest('[data-x]');
    if (r) processar(lote[+r.dataset.r]);
    if (x) { lote.splice(+x.dataset.x, 1); desenhar(); }
  };
  saindo = async () => {
    if (lote.some(x => x.estado === 'ok')) aviso('Atenção: havia fotos não salvas no envio em lote. Envie-as novamente.', 'erro', 6000);
  };
}

/* ======================== Fila geral ======================== */
let filtroFila = 'pendentes';
async function telaFila() {
  for (const a of S.atividades) await garantirEntregas(a);
  const todas = S.entregas.filter(e => aluno(e.alunoId) && atividade(e.atividadeId) && !turma(atividade(e.atividadeId).turmaId).arquivada);
  const filtros = [['pendentes', 'A corrigir'], ['aguardando_foto', 'Aguardando foto'], ['aguardando_correcao', 'Aguardando correção'], ['em_correcao', 'Em correção'],
    ['corrigida', 'Corrigida'], ['ficha_gerada', 'Ficha gerada'], ['devolvida', 'Devolvida'], ['reescrita', 'Reescrita pendente']];
  const passa = e => filtroFila === 'pendentes' ? ['aguardando_correcao', 'em_correcao'].includes(e.status) : filtroFila === 'reescrita' ? reescritaPendente(e) : e.status === filtroFila;
  const grupos = {};
  todas.filter(passa).forEach(e => { (grupos[e.atividadeId] = grupos[e.atividadeId] || []).push(e); });
  tela.innerHTML = `<h1>Fila de correção</h1>
    <div class="linha-btns"><button class="btn primario gigante" id="agora">${ic.caneta} Corrigir agora</button></div>
    <div class="filtros">${filtros.map(([k, r]) => `<button data-f="${k}" class="${filtroFila === k ? 'ativo' : ''}">${r} (${todas.filter(e => k === 'pendentes' ? ['aguardando_correcao', 'em_correcao'].includes(e.status) : k === 'reescrita' ? reescritaPendente(e) : e.status === k).length})</button>`).join('')}</div>
    ${Object.keys(grupos).length ? Object.entries(grupos).map(([aid, lst]) => {
      const a = atividade(aid), tm = turma(a.turmaId);
      lst.sort((x, y) => aluno(x.alunoId).ordem - aluno(y.alunoId).ordem);
      return `<div class="cartao"><h3><a href="#atividade-${a.id}">${esc(nomeAtv(a))}</a></h3><p class="dica">${esc(nomeTurma(tm))}${a.genero ? ' · ' + esc(a.genero) : ''} ${tm.exemplo ? '<span class="chip ex">Exemplo fictício</span>' : ''}</p>
        <ul class="lista">${lst.map(e => `<li><a class="item" href="#corrigir-${e.id}"><span class="num">${aluno(e.alunoId).ordem}</span><span class="princ"><b>${esc(aluno(e.alunoId).nome)}</b>${chipStatus(e)}</span></a></li>`).join('')}</ul></div>`;
    }).join('') : '<div class="cartao vazio">Nada nesta situação.</div>'}`;
  $('#agora').onclick = corrigirAgora;
  tela.onclick = e => { const f = e.target.closest('[data-f]'); if (f) { filtroFila = f.dataset.f; rotear(); } };
}

/* ======================== Redações corrigidas ======================== */
let turmaCorrigidas = 'todas', filtroCorrigidas = 'todas';
async function telaCorrigidas() {
  const turmas = S.turmas.filter(t => !t.arquivada || t.id === turmaCorrigidas)
    .sort((a, b) => (a.exemplo - b.exemplo) || nomeTurma(a).localeCompare(nomeTurma(b), 'pt-BR', { numeric: true }));
  if (turmaCorrigidas !== 'todas' && !turma(turmaCorrigidas)) turmaCorrigidas = 'todas';
  const prontas = S.entregas.filter(e => ['corrigida', 'ficha_gerada', 'devolvida'].includes(e.status) && aluno(e.alunoId) && atividade(e.atividadeId))
    .filter(e => { const t = turma(atividade(e.atividadeId).turmaId); return t && (turmaCorrigidas === 'todas' ? !t.arquivada : t.id === turmaCorrigidas); });
  const filtros = [['todas', 'Todas'], ['corrigida', 'Corrigidas'], ['ficha_gerada', 'Ficha gerada'], ['devolvida', 'Devolvidas']];
  const lst = prontas.filter(e => filtroCorrigidas === 'todas' || e.status === filtroCorrigidas)
    .sort((x, y) => aluno(x.alunoId).nome.localeCompare(aluno(y.alunoId).nome, 'pt-BR', { sensitivity: 'base' })
      || (atividade(y.atividadeId).criadoEm || 0) - (atividade(x.atividadeId).criadoEm || 0));
  tela.innerHTML = `<h1>Redações corrigidas</h1>
    <p class="dica">Correções concluídas, fichas geradas e devolvidas, em ordem alfabética.</p>
    <label class="campo"><span>Turma</span><select id="cr-turma"><option value="todas">Todas as turmas</option>${turmas.map(t => `<option value="${t.id}" ${t.id === turmaCorrigidas ? 'selected' : ''}>${esc(nomeTurma(t))}${t.exemplo ? ' (exemplo)' : ''}${t.arquivada ? ' (arquivada)' : ''}</option>`).join('')}</select></label>
    <div class="filtros">${filtros.map(([k, r]) => `<button data-f="${k}" class="${filtroCorrigidas === k ? 'ativo' : ''}">${r} (${prontas.filter(e => k === 'todas' || e.status === k).length})</button>`).join('')}</div>
    <div class="cartao">
      ${lst.length ? `<div class="linha-btns"><button class="btn dourado" data-a="todas-fichas">${ic.pdf} Baixar estas fichas (${lst.length})</button></div>` : ''}
      <ul class="lista">${lst.map(e => {
        const al = aluno(e.alunoId), a = atividade(e.atividadeId), t = turma(a.turmaId);
        return `<li class="item" data-e="${e.id}"><span class="princ"><b>${esc(al.nome)}</b><small>${turmaCorrigidas === 'todas' ? esc(nomeTurma(t)) + ' · ' : ''}${esc(nomeAtv(a))}${e.nota !== '' ? ` · nota ${String(e.nota).replace('.', ',')}` : ''}</small><br>${chipStatus(e)}</span>
          <span class="acoes"><a class="btn pequeno azul" href="#corrigir-${e.id}">Abrir</a><button class="btn pequeno dourado" data-a="ficha">Ficha PDF</button>
          ${e.status !== 'devolvida' ? `<button class="btn pequeno" data-a="devolver">Devolvida</button>` : ''}</span></li>`;
      }).join('') || '<li class="vazio">Nenhuma redação corrigida nesta seleção.</li>'}</ul>
    </div>`;
  $('#cr-turma').onchange = ev => { turmaCorrigidas = ev.target.value; rotear(); };
  tela.onclick = async ev => {
    const f = ev.target.closest('[data-f]'); if (f) { filtroCorrigidas = f.dataset.f; rotear(); return; }
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const li = b.closest('[data-e]'), en = li && entrega(li.dataset.e);
    if (b.dataset.a === 'ficha') abrirFicha([en.id]);
    if (b.dataset.a === 'devolver') { await marcarDevolvidas([en]); rotear(); }
    if (b.dataset.a === 'todas-fichas') abrirFicha(lst.map(x => x.id));
  };
}

/* ======================== Correção ======================== */
async function telaCorrigir(id) {
  const e = entrega(id);
  if (!e || !aluno(e.alunoId) || !atividade(e.atividadeId)) { ir('fila'); return; }
  const atv = atividade(e.atividadeId), al = aluno(e.alunoId), t = turma(atv.turmaId);
  const lista = entregasDa(atv.id);
  const pos = lista.findIndex(x => x.id === id);
  let fotos = (await Promise.all(e.fotoIds.map(f => DB.get('fotos', f)))).filter(Boolean);
  let pagina = 0, zoom = 1, selMarca = null, modoMover = null, urlAtual = null;
  if (!Array.isArray(e.metas)) e.metas = ['', ''];

  tela.innerHTML = `<div class="migalha"><a href="#atividade-${atv.id}">${esc(nomeAtv(atv))}</a> › ${esc(nomeTurma(t))}</div>
    <h1 style="margin-bottom:4px">${esc(al.nome)}</h1>
    <p>${chipStatus(e)} <span class="dica">${atv.genero ? '· ' + esc(atv.genero) + ' ' : ''}· aluno ${pos + 1} de ${lista.length}</span></p>
    <div class="linha-btns"><button class="btn pequeno" id="ant" ${pos > 0 ? '' : 'disabled'}>← Aluno anterior</button><button class="btn pequeno" id="prox2" ${pos < lista.length - 1 ? '' : 'disabled'}>Próximo aluno →</button></div>
    <div class="correcao">
      <section class="painel-foto" aria-label="Foto da redação">
        <div class="paginas" id="paginas"></div>
        <div class="ferramentas" id="ferr">
          <button class="btn" data-z="-1" aria-label="Reduzir">−</button><button class="btn" data-z="0">Ajustar</button><button class="btn" data-z="1" aria-label="Ampliar">+</button>
          <button class="btn" data-f="girar">↻ Girar</button><button class="btn" data-f="luz">Brilho e contraste</button><button class="btn" data-f="mais">Foto…</button>
        </div>
        <div id="luz" class="cartao oculto">
          <label class="campo"><span>Brilho</span><input type="range" id="r-brilho" min="-80" max="80" step="5"></label>
          <label class="campo"><span>Contraste</span><input type="range" id="r-contraste" min="-60" max="90" step="5"></label>
          <button class="btn pequeno" id="luz-reset">Restaurar original</button>
        </div>
        <p class="dica" id="dica-visor">Toque num ponto da folha para criar um comentário numerado. Arraste um marcador para movê-lo.</p>
        <div class="visor" id="visor"><div class="folha" id="folha"></div></div>
      </section>
      <section aria-label="Correção">
        <div class="cartao"><h2>Comentários numerados</h2><div id="lista-com"></div></div>
        <div class="cartao"><h2>Rubrica</h2><div id="rubrica"></div></div>
        <div class="cartao">
          <label class="campo"><span>Nota final (definida por você)</span>
            <span style="display:flex;gap:8px;align-items:center"><input id="c-nota" inputmode="decimal" style="max-width:140px" value="${esc(String(e.nota ?? '').replace('.', ','))}" placeholder="Ex.: 8,5"> <b>de ${String(atv.notaMax).replace('.', ',')}</b></span>
            <small>Deixe em branco se não quiser mostrar nota na ficha.</small></label>
          <label class="campo"><span>O que já funciona no seu texto</span><textarea id="c-forte" rows="3">${esc(e.pontoForte)}</textarea></label>
          <label class="campo"><span>Meta 1 de melhoria</span><input id="c-meta1" value="${esc(e.metas[0] || '')}" placeholder="Ex.: Usar parágrafo a cada nova ideia"></label>
          <label class="campo"><span>Meta 2 de melhoria</span><input id="c-meta2" value="${esc(e.metas[1] || '')}" placeholder="Ex.: Revisar a acentuação"></label>
          <div id="sug-metas"></div>
          <label class="campo"><span>Tarefa de reescrita (curta e concreta)</span><textarea id="c-tarefa" rows="3" placeholder="Ex.: Reescreva o 2º parágrafo dividindo as frases longas e acrescente uma fala da personagem.">${esc(e.tarefa)}</textarea></label>
          <div class="salvo" id="salvo" aria-live="polite"></div>
        </div>
        <div class="cartao"><h2>Selos de conquista</h2><p class="dica">Saem na ficha impressa. Os marcados com ✦ o painel sugeriu sozinho; toque para tirar ou pôr.</p><div class="selos" id="selos"></div></div>
        <div class="cartao"><h2>Frase da ficha</h2><div id="frase"></div></div>
        <div class="acoes-finais">
          <button class="btn primario gigante" id="concluir">✓ Concluir correção</button>
          <button class="btn dourado gigante" id="gerar">${ic.pdf} Gerar ficha em PDF</button>
          <button class="btn azul gigante" id="prox">Próximo aluno →</button>
        </div>
        ${['corrigida', 'ficha_gerada'].includes(e.status) ? `<button class="btn largo" id="devolver">Marcar como devolvida (já entreguei)</button>` : ''}
        <div id="reescrita"></div>
        <details class="cartao"><summary><b>Recomeçar esta redação</b></summary>
          <p class="dica">Apaga as fotos, os comentários, a nota e a devolutiva só de ${esc(al.nome)}. O aluno, a turma e a redação dos colegas continuam.</p>
          <button class="btn perigo" id="recomecar">Recomeçar a redação deste aluno</button></details>
      </section>
    </div>`;

  /* ---------- salvamento automático ---------- */
  let timer = null, sujo = false;
  const marcarSalvo = () => { $('#salvo').textContent = `Rascunho salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
  async function gravar() {
    clearTimeout(timer); timer = null;
    if (!sujo) return;
    sujo = false;
    if (['aguardando_correcao', 'aguardando_foto'].includes(e.status) && (e.marcadores.length || e.nota !== '' || e.pontoForte || e.tarefa || Object.keys(e.rubrica).length)) e.status = 'em_correcao';
    try { await salvar('entregas', e); marcarSalvo(); } catch (er) { registrarErro('autosave', er); aviso('Não consegui salvar o rascunho. Verifique o espaço do aparelho.', 'erro'); sujo = true; }
  }
  const mudou = () => { sujo = true; $('#salvo').textContent = 'Salvando…'; clearTimeout(timer); timer = setTimeout(gravar, 600); if (!e.selos && $('#selos')) desenharSelos(); };
  saindo = gravar;
  window.onbeforeunload = () => { if (sujo) gravar(); };

  const lerCampos = () => {
    const n = $('#c-nota').value.trim().replace(',', '.');
    e.nota = n === '' ? '' : n;
    e.pontoForte = $('#c-forte').value; e.metas = [$('#c-meta1').value, $('#c-meta2').value]; e.tarefa = $('#c-tarefa').value;
  };
  ['#c-nota', '#c-forte', '#c-meta1', '#c-meta2', '#c-tarefa'].forEach(s => $(s).addEventListener('input', () => { lerCampos(); mudou(); }));
  $('#c-nota').addEventListener('change', () => {
    const v = numero($('#c-nota').value);
    if ($('#c-nota').value.trim() && (v == null || v < 0 || v > (+atv.notaMax || 10))) aviso(`A nota deve ser um número entre 0 e ${atv.notaMax}.`, 'erro');
  });

  /* ---------- visor da foto ---------- */
  async function desenharPaginas() {
    $('#paginas').innerHTML = fotos.map((f, i) => `<button class="btn pequeno ${i === pagina ? 'ativo' : ''}" data-p="${i}">Página ${i + 1}</button>`).join('') +
      `<button class="btn pequeno" data-p="nova">+ Página</button>`;
  }
  async function desenharFoto() {
    const folha = $('#folha');
    if (!fotos.length) {
      $('#visor').style.height = 'auto';
      folha.innerHTML = `<div class="vazio" style="color:#fff;padding:40px 16px"><p>Esta redação ainda não tem foto.</p>
        <div class="linha-btns" style="justify-content:center"><button class="btn primario" data-add="cam">${ic.foto} Tirar foto</button><button class="btn" data-add="gal">Escolher da galeria</button></div></div>`;
      $('#ferr').classList.add('oculto'); $('#dica-visor').classList.add('oculto');
      return;
    }
    $('#visor').style.height = ''; $('#ferr').classList.remove('oculto'); $('#dica-visor').classList.remove('oculto');
    const f = fotos[pagina];
    const c = await fotoProcessadaCanvas(f, 2200);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
    if (urlAtual) URL.revokeObjectURL(urlAtual);
    urlAtual = URL.createObjectURL(blob);
    folha.innerHTML = `<img src="${urlAtual}" alt="Foto da redação de ${esc(al.nome)}, página ${pagina + 1}" draggable="false">`;
    aplicarZoom();
    desenharMarcas();
  }
  function aplicarZoom() {
    const visor = $('#visor'), folha = $('#folha');
    folha.style.width = (zoom * 100) + '%';
  }
  function desenharMarcas() {
    const folha = $('#folha'); if (!fotos.length) return;
    $$('.marca', folha).forEach(m => m.remove());
    const f = fotos[pagina];
    e.marcadores.forEach((m, i) => {
      if (m.fotoId !== f.id) return;
      const [x, y] = paraTela(m.x, m.y, f.rotacao);
      const b = document.createElement('button');
      b.className = 'marca' + (selMarca === i ? ' sel' : ''); b.type = 'button';
      b.style.left = x * 100 + '%'; b.style.top = y * 100 + '%';
      b.textContent = i + 1; b.dataset.m = i;
      b.setAttribute('aria-label', `Comentário ${i + 1}: ${m.texto}`);
      folha.appendChild(b);
    });
  }
  function desenharComentarios() {
    $('#lista-com').innerHTML = e.marcadores.length ? e.marcadores.map((m, i) => `<div class="coment" data-m="${i}">
      <span class="bola">${i + 1}</span><span class="txt">${tipoErro(m.tipo) ? `<span class="chip-tipo" style="background:${tipoErro(m.tipo).cor}">${esc(tipoErro(m.tipo).curto)}</span>` : ''}${m.linha ? `<b>Linha ${m.linha}</b> · ` : ''}${m.escrito ? `“${esc(m.escrito)}”${m.correto ? ` → “${esc(m.correto)}”` : ''}<br>` : ''}${esc(m.texto) || (m.escrito ? '' : '<i class="dica">(sem texto)</i>')}<br><small class="dica">Página ${Math.max(1, fotos.findIndex(f => f.id === m.fotoId) + 1)}${m.linha ? '' : ' · sem número de linha'}</small></span>
      <span class="acoes" style="display:flex;flex-direction:column;gap:4px"><button class="btn pequeno" data-ca="editar">Editar</button><button class="btn pequeno" data-ca="mover">Mover</button><button class="btn pequeno perigo" data-ca="excluir">Excluir</button></span></div>`).join('')
      : '<p class="dica">Nenhum comentário ainda. Toque na foto para criar o comentário nº 1.</p>';
  }
  // Estima a linha pela altura do marcador, usando outros comentários da mesma página que já têm linha
  function estimarLinha(m) {
    const f = fotos.find(x => x.id === m.fotoId); if (!f) return null;
    const alt = mk => paraTela(mk.x, mk.y, f.rotacao)[1];
    const ref = e.marcadores.filter(x => x !== m && x.fotoId === m.fotoId && x.linha).map(x => ({ y: alt(x), l: x.linha }));
    if (ref.length < 2) return null;
    const n = ref.length, my = ref.reduce((a, b) => a + b.y, 0) / n, ml = ref.reduce((a, b) => a + b.l, 0) / n;
    const sxx = ref.reduce((a, b) => a + (b.y - my) ** 2, 0);
    if (sxx < 1e-6) return null;
    const b1 = ref.reduce((a, b) => a + (b.y - my) * (b.l - ml), 0) / sxx;
    if (b1 <= 0) return null;
    const est = Math.round(ml + b1 * (alt(m) - my));
    return est >= 1 && est <= 60 ? est : null;
  }
  // sugere o tipo pelo texto do comentário, se o professor ainda não escolheu
  function palpite(f) {
    if ($('input[name=tx-tipo]:checked', f)) return;
    const t = adivinharTipo($('#tx-com', f).value); if (!t) return;
    const r = $(`input[name=tx-tipo][value=${t}]`, f); if (r) r.checked = true;
  }
  async function editarComentario(i, novo) {
    const m = e.marcadores[i];
    const linhaSug = m.linha || estimarLinha(m);
    const r = await janela({ titulo: novo ? `Novo comentário nº ${i + 1}` : `Comentário nº ${i + 1}`, corpo: `
      <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="campo" style="flex:0 0 110px;margin:0"><span>Linha nº</span><input id="tx-linha" inputmode="numeric" maxlength="3" value="${linhaSug || ''}" placeholder="Ex.: 12"></label>
        <small class="dica" style="flex:1 1 160px;margin-bottom:6px">${!m.linha && linhaSug ? 'Sugestão calculada pelos outros comentários. Confira.' : 'Sai na ficha para o aluno achar o ponto na redação original.'}</small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <label class="campo" style="flex:1 1 140px"><span>O aluno escreveu</span><input id="tx-escrito" value="${esc(m.escrito || '')}" placeholder="Ex.: derrepente"></label>
        <label class="campo" style="flex:1 1 140px"><span>Forma correta</span><input id="tx-correto" value="${esc(m.correto || '')}" placeholder="Ex.: de repente"></label>
      </div>
      <div class="campo" style="margin-bottom:4px"><span>Tipo <small>(conta no Raio-X e escolhe o "Meu treino")</small></span></div>
      <div class="tipos" id="tx-tipos">${TIPOS_ERRO.map(t => `<label style="--c:${t.cor}"><input type="radio" name="tx-tipo" value="${t.id}" ${m.tipo === t.id ? 'checked' : ''}>${esc(t.curto)}</label>`).join('')}</div>
      <label class="campo"><span>Comentário</span><textarea id="tx-com" rows="4">${esc(m.texto)}</textarea></label>
      <p class="dica">Banco de comentários (toque para inserir):</p>
      <div class="banco">${S.cfg.comentarios.map((c, j) => `<button type="button" data-b="${j}">${esc(c)}</button>`).join('')}</div>
      <label class="opcao"><input type="checkbox" id="salvar-banco"> Guardar este texto no banco de comentários</label>`,
      aoAbrir: f => { $('.banco', f).onclick = ev => { const b = ev.target.closest('[data-b]'); if (!b) return; const ta = $('#tx-com', f); ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + S.cfg.comentarios[+b.dataset.b]; ta.focus(); palpite(f); };
        $('#tx-com', f).addEventListener('change', () => palpite(f)); },
      botoes: [{ rot: novo ? 'Cancelar marcador' : 'Cancelar', valor: null }, { rot: 'Salvar comentário', valor: f => ({ txt: $('#tx-com', f).value.trim(), banco: $('#salvar-banco', f).checked, linha: parseInt($('#tx-linha', f).value, 10) || null, escrito: $('#tx-escrito', f).value.trim(), correto: $('#tx-correto', f).value.trim(), tipo: ($('input[name=tx-tipo]:checked', f) || {}).value || '' }) }] });
    if (!r) { if (novo) { e.marcadores.splice(i, 1); } }
    else {
      m.texto = r.txt; m.linha = r.linha && r.linha > 0 ? r.linha : null; m.escrito = r.escrito; m.correto = r.correto; m.tipo = r.tipo;
      if (r.banco && r.txt && !S.cfg.comentarios.includes(r.txt)) { S.cfg.comentarios.push(r.txt); await salvar('config', S.cfg); }
    }
    mudou(); desenharMarcas(); desenharComentarios();
  }
  // toque na foto: cria marcador / move marcador
  $('#folha').addEventListener('click', ev => {
    if (ev.target.closest('.marca')) return;
    const img = ev.target.closest('img'); if (!img) return;
    const r = img.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    const f = fotos[pagina];
    const [u, v] = daTela(x, y, f.rotacao);
    if (modoMover != null) {
      Object.assign(e.marcadores[modoMover], { x: u, y: v, fotoId: f.id });
      modoMover = null; $('#visor').classList.remove('modo-mover'); $('#dica-visor').textContent = 'Marcador movido. Toque na folha para criar outro comentário.';
      mudou(); desenharMarcas(); desenharComentarios(); return;
    }
    e.marcadores.push({ x: u, y: v, fotoId: f.id, texto: '' });
    desenharMarcas();
    editarComentario(e.marcadores.length - 1, true);
  });
  // arrastar marcador
  let arrasto = null;
  $('#folha').addEventListener('pointerdown', ev => {
    const mk = ev.target.closest('.marca'); if (!mk) return;
    arrasto = { i: +mk.dataset.m, el: mk, x0: ev.clientX, y0: ev.clientY, moveu: false };
    mk.setPointerCapture(ev.pointerId);
  });
  $('#folha').addEventListener('pointermove', ev => {
    if (!arrasto) return;
    if (Math.hypot(ev.clientX - arrasto.x0, ev.clientY - arrasto.y0) > 6) arrasto.moveu = true;
    if (!arrasto.moveu) return;
    const r = $('#folha img').getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    arrasto.el.style.left = x * 100 + '%'; arrasto.el.style.top = y * 100 + '%';
    arrasto.pos = [x, y];
  });
  $('#folha').addEventListener('pointerup', ev => {
    if (!arrasto) return;
    const a = arrasto; arrasto = null;
    if (a.moveu && a.pos) {
      const f = fotos[pagina];
      const [u, v] = daTela(a.pos[0], a.pos[1], f.rotacao);
      Object.assign(e.marcadores[a.i], { x: u, y: v });
      mudou();
    } else { selMarca = a.i; desenharMarcas(); editarComentario(a.i, false); }
  });
  $('#lista-com').onclick = async ev => {
    const b = ev.target.closest('[data-ca]'); if (!b) return;
    const i = +b.closest('[data-m]').dataset.m;
    if (b.dataset.ca === 'editar') editarComentario(i, false);
    if (b.dataset.ca === 'mover') {
      modoMover = i; $('#visor').classList.add('modo-mover');
      const pg = fotos.findIndex(f => f.id === e.marcadores[i].fotoId);
      if (pg >= 0 && pg !== pagina) { pagina = pg; await desenharPaginas(); await desenharFoto(); }
      $('#dica-visor').innerHTML = `<b>Toque no novo lugar do marcador nº ${i + 1}.</b>`;
      $('#visor').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (b.dataset.ca === 'excluir') {
      if (!await confirmar('Excluir comentário', `Excluir o comentário nº ${i + 1}? Os números seguintes serão ajustados.`, 'Excluir', true)) return;
      e.marcadores.splice(i, 1); mudou(); desenharMarcas(); desenharComentarios();
    }
  };
  $('#paginas').onclick = async ev => {
    const b = ev.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p === 'nova') { await adicionarPagina(false); return; }
    pagina = +b.dataset.p; await desenharPaginas(); await desenharFoto();
  };
  $('#folha').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-add]'); if (!b) return;
    await adicionarPagina(b.dataset.add === 'cam');
  });
  async function adicionarPagina(camera) {
    await gravar();
    const n = await adicionarFotosAluno(e, camera);
    if (n) { fotos = (await Promise.all(e.fotoIds.map(f => DB.get('fotos', f)))).filter(Boolean); pagina = fotos.length - 1; await desenharPaginas(); await desenharFoto(); }
  }
  $('#ferr').onclick = async ev => {
    const z = ev.target.closest('[data-z]'), f = ev.target.closest('[data-f]');
    if (z) {
      const visor = $('#visor');
      const cx = (visor.scrollLeft + visor.clientWidth / 2) / visor.scrollWidth, cy = (visor.scrollTop + visor.clientHeight / 2) / visor.scrollHeight;
      zoom = z.dataset.z === '0' ? 1 : Math.min(5, Math.max(1, zoom * (z.dataset.z === '1' ? 1.4 : 1 / 1.4)));
      aplicarZoom();
      visor.scrollLeft = cx * visor.scrollWidth - visor.clientWidth / 2; visor.scrollTop = cy * visor.scrollHeight - visor.clientHeight / 2;
    }
    if (!f) return;
    const foto = fotos[pagina];
    if (f.dataset.f === 'girar') { foto.rotacao = ((foto.rotacao || 0) + 90) % 360; await DB.put('fotos', foto); await desenharFoto(); }
    if (f.dataset.f === 'luz') { $('#luz').classList.toggle('oculto'); $('#r-brilho').value = foto.brilho || 0; $('#r-contraste').value = foto.contraste || 0; }
    if (f.dataset.f === 'mais') menuFoto(foto);
  };
  let luzTimer = null;
  const luz = () => { const foto = fotos[pagina]; foto.brilho = +$('#r-brilho').value; foto.contraste = +$('#r-contraste').value; clearTimeout(luzTimer); luzTimer = setTimeout(async () => { await DB.put('fotos', foto); desenharFoto(); }, 250); };
  $('#r-brilho').oninput = luz; $('#r-contraste').oninput = luz;
  $('#luz-reset').onclick = () => { $('#r-brilho').value = 0; $('#r-contraste').value = 0; luz(); };
  // ampliar com a roda do mouse + Ctrl
  $('#visor').addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); zoom = Math.min(5, Math.max(1, zoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15))); aplicarZoom(); }, { passive: false });
  // pinça para ampliar (dois dedos)
  let pinca = null;
  $('#visor').addEventListener('touchstart', ev => { if (ev.touches.length === 2) pinca = { d: Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY), z: zoom }; }, { passive: true });
  $('#visor').addEventListener('touchmove', ev => {
    if (!pinca || ev.touches.length !== 2) return;
    ev.preventDefault();
    const d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
    zoom = Math.min(5, Math.max(1, pinca.z * d / pinca.d)); aplicarZoom();
  }, { passive: false });
  $('#visor').addEventListener('touchend', () => { pinca = null; });

  async function menuFoto(foto) {
    const outros = lista.filter(x => x.id !== e.id);
    const r = await janela({ titulo: `Página ${pagina + 1} da foto`, corpo: `<div class="opcoes" style="flex-direction:column">
      <button class="btn" data-v="substituir">Substituir esta foto</button>
      <button class="btn" data-v="mover">Esta foto é de outro aluno (trocar associação)</button>
      <button class="btn perigo" data-v="excluir">Excluir esta página</button></div>`,
      aoAbrir: (f, fechar) => { f.querySelector('.opcoes').onclick = ev => { const b = ev.target.closest('[data-v]'); if (b) fechar(b.dataset.v); }; },
      botoes: [{ rot: 'Fechar', valor: null }] });
    const marcasDaFoto = e.marcadores.filter(m => m.fotoId === foto.id).length;
    if (r === 'substituir') {
      if (!await confirmar('Substituir foto', `A foto atual será trocada pela nova.${marcasDaFoto ? ` Os ${marcasDaFoto} marcador(es) desta página serão mantidos nas mesmas posições.` : ''} Nota, rubrica e textos não serão alterados.`, 'Escolher nova foto')) return;
      const [arq] = await escolherArquivos({});
      if (!arq) return;
      try {
        const proc = await processarFoto(arq);
        Object.assign(foto, { blob: proc.blob, largura: proc.largura, altura: proc.altura, rotacao: 0, brilho: 0, contraste: 0 });
        await DB.put('fotos', foto); aviso('Foto substituída.'); desenharFoto();
      } catch (er) { registrarErro('substituir', er); aviso(er.message, 'erro'); }
    }
    if (r === 'excluir') {
      if (!await confirmar('Excluir página', `Excluir a página ${pagina + 1}?${marcasDaFoto ? ` <b>${marcasDaFoto} comentário(s)</b> presos a esta página também serão excluídos.` : ''}`, 'Excluir', true)) return;
      e.marcadores = e.marcadores.filter(m => m.fotoId !== foto.id);
      e.fotoIds = e.fotoIds.filter(x => x !== foto.id);
      await DB.del('fotos', foto.id);
      if (!e.fotoIds.length && e.status === 'aguardando_correcao') e.status = 'aguardando_foto';
      sujo = true; await gravar();
      fotos = fotos.filter(x => x.id !== foto.id); pagina = Math.max(0, pagina - 1);
      await desenharPaginas(); await desenharFoto(); desenharComentarios(); aviso('Página excluída.');
    }
    if (r === 'mover') {
      const dest = await janela({ titulo: 'Mover foto para outro aluno', corpo: `<label class="campo"><span>Aluno correto</span><select id="mv">${outros.map(x => `<option value="${x.id}">${aluno(x.alunoId).ordem}. ${esc(aluno(x.alunoId).nome)}${x.fotoIds.length ? ' (já tem foto: será adicionada como nova página)' : ''}</option>`).join('')}</select></label>
        ${marcasDaFoto ? `<div class="alerta">Os ${marcasDaFoto} comentário(s) desta página ficam com ${esc(al.nome)} e serão removidos da foto movida.</div>` : ''}`,
        botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Mover foto', valor: f => $('#mv', f).value }] });
      if (!dest) return;
      const d = entrega(dest);
      e.fotoIds = e.fotoIds.filter(x => x !== foto.id);
      e.marcadores = e.marcadores.filter(m => m.fotoId !== foto.id);
      if (!e.fotoIds.length && e.status === 'aguardando_correcao') e.status = 'aguardando_foto';
      foto.entregaId = d.id; await DB.put('fotos', foto);
      d.fotoIds.push(foto.id); if (d.status === 'aguardando_foto') d.status = 'aguardando_correcao';
      await salvar('entregas', d); sujo = true; await gravar();
      aviso(`Foto movida para ${aluno(d.alunoId).nome}.`);
      fotos = fotos.filter(x => x.id !== foto.id); pagina = 0; await desenharPaginas(); await desenharFoto(); desenharComentarios();
    }
  }

  /* ---------- rubrica ---------- */
  function desenharRubrica() {
    $('#rubrica').innerHTML = atv.rubrica.map(c => `<div class="rub" data-c="${c.id}"><b>${esc(c.nome)}</b><small>${esc(c.desc || '')}</small>
      <div class="niveis" role="radiogroup" aria-label="${esc(c.nome)}">${S.cfg.escala.map((n, i) => `<button type="button" role="radio" aria-checked="${e.rubrica[c.id] === i}" class="n${i} ${e.rubrica[c.id] === i ? 'on' : ''}" data-n="${i}">${esc(n)}</button>`).join('')}</div></div>`).join('') +
      `<p class="dica" style="margin-top:8px">Toque de novo no nível escolhido para limpar. <a href="#" id="ed-rub">Adaptar a rubrica desta atividade</a></p>`;
    sugestoesMetas();
  }
  $('#rubrica').onclick = ev => {
    if (ev.target.id === 'ed-rub') { ev.preventDefault(); editarRubrica(atv); return; }
    const b = ev.target.closest('[data-n]'); if (!b) return;
    const cid = b.closest('[data-c]').dataset.c, n = +b.dataset.n;
    if (e.rubrica[cid] === n) delete e.rubrica[cid]; else e.rubrica[cid] = n;
    mudou(); desenharRubrica();
  };
  function sugestoesMetas() {
    const fracos = atv.rubrica.filter(c => e.rubrica[c.id] != null && e.rubrica[c.id] <= 1);
    $('#sug-metas').innerHTML = fracos.length ? `<p class="dica">Sugestões a partir da rubrica (toque para usar na próxima meta vazia):</p><div class="banco">${fracos.map(c => `<button type="button" data-sm="${esc(c.nome)}">Melhorar: ${esc(c.nome.toLowerCase())}</button>`).join('')}</div>` : '';
  }
  $('#sug-metas').onclick = ev => {
    const b = ev.target.closest('[data-sm]'); if (!b) return;
    const alvo = !$('#c-meta1').value.trim() ? $('#c-meta1') : !$('#c-meta2').value.trim() ? $('#c-meta2') : null;
    if (!alvo) { aviso('As duas metas já estão preenchidas.', 'info'); return; }
    alvo.value = `Melhorar ${b.dataset.sm.toLowerCase()}`; alvo.focus(); lerCampos(); mudou();
  };

  /* ---------- frase ---------- */
  function desenharFrase() {
    const fixa = t.fraseFixa;
    $('#frase').innerHTML = fixa ? `<div class="frase-box">“${esc(fixa)}”</div><p class="dica">Frase fixada para a turma. Altere na página da turma.</p>`
      : `<div class="frase-box">${e.frase ? '“' + esc(e.frase) + '”' : 'A frase será escolhida automaticamente ao gerar a ficha, sem repetir a da ficha anterior.'}</div>
         <div class="linha-btns"><button class="btn pequeno" id="fr-trocar">Trocar frase</button><button class="btn pequeno" id="fr-escolher">Escolher do banco</button><button class="btn pequeno" id="fr-escrever">Escrever outra</button></div>`;
    if (fixa) return;
    $('#fr-trocar').onclick = async () => { e.frase = await proximaFrase(e.frase); mudou(); desenharFrase(); };
    $('#fr-escolher').onclick = async () => { const f = await escolherFrase('Escolher frase'); if (f) { e.frase = f; mudou(); desenharFrase(); } };
    $('#fr-escrever').onclick = async () => {
      const f = await perguntar('Frase personalizada', 'Escreva sua frase (ela também será guardada no banco)', '', true);
      if (f) { e.frase = f.replace(/^["“]|["”]$/g, ''); if (!S.cfg.frases.includes(e.frase)) { S.cfg.frases.push(e.frase); await salvar('config', S.cfg); } mudou(); desenharFrase(); }
    };
  }

  /* ---------- selos ---------- */
  function desenharSelos() {
    const auto = selosAutomaticos(e), ativos = selosAtivos(e);
    $('#selos').innerHTML = SELOS.map(sl => `<label><input type="checkbox" value="${sl.id}" ${ativos.includes(sl.id) ? 'checked' : ''}>${auto.includes(sl.id) ? '✦ ' : ''}${esc(sl.rot)}</label>`).join('');
    $('#selos').onchange = () => { e.selos = $$('#selos input:checked').map(c => c.value); mudou(); };
  }

  /* ---------- reescrita ---------- */
  async function desenharReescrita() {
    const alvo = $('#reescrita');
    if (e.status !== 'devolvida') { alvo.innerHTML = ''; return; }
    const r = e.reescrita || (e.reescrita = { registrada: false, data: hojeISO(), fotoIds: [], obs: '', metas: [] });
    const metas = (e.metas || []).filter(m => m && m.trim());
    alvo.innerHTML = `<div class="cartao" style="margin-top:16px"><h2>Reescrita</h2>
      <p class="dica">Registre a nova versão do aluno e verifique se as metas foram cumpridas.</p>
      <label class="campo"><span>Data da reescrita</span><input type="date" id="rw-data" value="${esc(r.data || hojeISO())}"></label>
      ${metas.map((m, i) => `<div class="campo"><span><b>Meta ${i + 1}:</b> ${esc(m)}</span><div class="opcoes">${Object.entries(META_STATUS).map(([k, v]) => `<label class="opcao"><input type="radio" name="rw-m${i}" value="${k}" ${(r.metas[i] || '') === k ? 'checked' : ''}> ${v}</label>`).join('')}</div></div>`).join('') || '<p class="dica">Nenhuma meta foi definida nesta correção.</p>'}
      <label class="campo"><span>Observações sobre a reescrita</span><textarea id="rw-obs" rows="3">${esc(r.obs)}</textarea></label>
      <p><b>Fotos da reescrita:</b> ${r.fotoIds.length} <button class="btn pequeno" id="rw-foto">+ Adicionar foto da reescrita</button></p>
      <div id="rw-miniaturas" class="lote"></div>
      <button class="btn primario largo" id="rw-salvar">${r.registrada ? 'Atualizar reescrita' : 'Registrar reescrita'}</button></div>`;
    const mini = $('#rw-miniaturas');
    for (const fid of r.fotoIds) { const f = await DB.get('fotos', fid); if (f) { const u = URL.createObjectURL(f.blob); mini.insertAdjacentHTML('beforeend', `<div class="ft"><img src="${u}" alt="Foto da reescrita"></div>`); } }
    const lerReescrita = () => { r.data = $('#rw-data').value; r.obs = $('#rw-obs').value; r.metas = metas.map((m, i) => ($(`input[name=rw-m${i}]:checked`) || {}).value || ''); };
    $('#rw-foto').onclick = async () => {
      lerReescrita();
      const arqs = await escolherArquivos({ multiplos: true });
      for (const arq of arqs) { try { const f = await salvarFoto(e.id, await processarFoto(arq), 'reescrita'); r.fotoIds.push(f.id); } catch (er) { aviso(er.message, 'erro'); } }
      sujo = true; await gravar(); desenharReescrita();
    };
    $('#rw-salvar').onclick = async () => {
      lerReescrita();
      r.registrada = true; sujo = true; await gravar();
      aviso('Reescrita registrada.'); desenharReescrita();
    };
  }

  /* ---------- botões finais ---------- */
  const proximoId = () => { const p = lista.slice(pos + 1).find(x => ['aguardando_correcao', 'em_correcao'].includes(x.status)) || lista[pos + 1]; return p && p.id; };
  $('#prox').onclick = async () => { await gravar(); const p = proximoId(); if (p) ir('corrigir-' + p); else { aviso('Este era o último aluno da lista.', 'info'); ir('atividade-' + atv.id); } };
  $('#prox2').onclick = async () => { await gravar(); ir('corrigir-' + lista[pos + 1].id); };
  $('#ant').onclick = async () => { await gravar(); ir('corrigir-' + lista[pos - 1].id); };
  $('#recomecar').onclick = async () => {
    if (!await confirmar('Recomeçar a redação', `Apagar as fotos, comentários, nota e devolutiva de <b>${esc(al.nome)}</b> nesta redação? <b>Isso não pode ser desfeito.</b>`, 'Recomeçar', true)) return;
    clearTimeout(timer); timer = null; sujo = false; saindo = null; window.onbeforeunload = null;
    await recomecarEntrega(e);
    aviso('Redação recomeçada. Pode enviar a foto de novo.');
    rotear();
  };
  $('#concluir').onclick = async () => {
    lerCampos();
    const faltas = [];
    if (!e.fotoIds.length) faltas.push('foto da redação');
    if (!e.pontoForte.trim()) faltas.push('"O que já funciona"');
    if (!e.metas.some(m => m.trim())) faltas.push('pelo menos uma meta');
    if (!e.tarefa.trim()) faltas.push('tarefa de reescrita');
    if (faltas.length && !await confirmar('Concluir mesmo assim?', `Ainda falta: <b>${faltas.join(', ')}</b>. Deseja concluir assim mesmo?`, 'Concluir')) return;
    if (!['ficha_gerada', 'devolvida'].includes(e.status)) e.status = 'corrigida';
    e.concluidaEm = Date.now(); sujo = true; await gravar();
    if (atv.status === 'aguardando') { atv.status = 'corrigindo'; await salvar('atividades', atv); }
    aviso('Correção concluída e salva.');
    rotear();
  };
  $('#gerar').onclick = async () => {
    lerCampos(); sujo = true; await gravar();
    if (!['corrigida', 'ficha_gerada', 'devolvida'].includes(e.status)) {
      if (!await confirmar('Gerar ficha', 'A correção ainda não foi concluída. Deseja concluir e gerar a ficha agora?', 'Concluir e gerar')) return;
      e.status = 'corrigida'; sujo = true; await gravar();
    }
    abrirFicha([e.id], () => rotear());
  };
  const bd = $('#devolver'); if (bd) bd.onclick = async () => { await gravar(); await marcarDevolvidas([e]); rotear(); };

  await desenharPaginas(); desenharComentarios(); desenharRubrica(); desenharFrase(); desenharSelos();
  await desenharFoto(); await desenharReescrita();
}

/* ======================== Frases ======================== */
async function proximaFrase(atual) {
  const fr = S.cfg.frases;
  if (!fr.length) return '';
  let i = (S.cfg.ultimaFrase + 1) % fr.length;
  if (fr[i] === atual && fr.length > 1) i = (i + 1) % fr.length;
  S.cfg.ultimaFrase = i;
  await salvar('config', S.cfg);
  return fr[i];
}
async function escolherFrase(titulo) {
  return janela({ titulo, larga: true, corpo: `<div class="opcoes" style="flex-direction:column">${S.cfg.frases.map((f, i) => `<label class="opcao"><input type="radio" name="fr" value="${i}" ${i ? '' : 'checked'}> ${esc(f)}</label>`).join('')}</div>`,
    botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Usar esta frase', valor: f => S.cfg.frases[+(($('input[name=fr]:checked', f) || {}).value || 0)] }] });
}
async function telaFrases() {
  tela.innerHTML = `<div class="migalha"><a href="#ajustes">Ajustes</a> ›</div><h1>Frases motivacionais</h1>
    <p class="dica">${S.cfg.frases.length} frases. Cada ficha recebe a próxima da rotação, sem repetir a da ficha anterior.</p>
    <div class="linha-btns"><button class="btn primario" id="fr-add">Nova frase</button><button class="btn" id="fr-padrao">Restaurar frases padrão</button></div>
    <div class="cartao"><ul class="lista">${S.cfg.frases.map((f, i) => `<li class="item" data-i="${i}"><span class="num">${i + 1}</span><span class="princ">${esc(f)}</span>
      <span class="acoes"><button class="btn pequeno" data-a="ed">Editar</button><button class="btn pequeno perigo" data-a="rm">Apagar</button></span></li>`).join('')}</ul></div>`;
  $('#fr-add').onclick = async () => { const f = await perguntar('Nova frase', 'Frase', '', true); if (f) { S.cfg.frases.push(f); await salvar('config', S.cfg); rotear(); } };
  $('#fr-padrao').onclick = async () => {
    if (!await confirmar('Restaurar', 'Recolocar as frases padrão que estiverem faltando? Suas frases novas serão mantidas.', 'Restaurar')) return;
    PADRAO.frases.forEach(f => { if (!S.cfg.frases.includes(f)) S.cfg.frases.push(f); }); await salvar('config', S.cfg); rotear();
  };
  tela.onclick = async ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const i = +b.closest('[data-i]').dataset.i;
    if (b.dataset.a === 'ed') { const f = await perguntar('Editar frase', 'Frase', S.cfg.frases[i], true); if (f) { S.cfg.frases[i] = f; await salvar('config', S.cfg); rotear(); } }
    if (b.dataset.a === 'rm') {
      if (S.cfg.frases.length <= 2) { aviso('Mantenha pelo menos duas frases para a rotação.', 'erro'); return; }
      if (await confirmar('Apagar frase', `Apagar “${esc(S.cfg.frases[i])}”?`, 'Apagar', true)) { S.cfg.frases.splice(i, 1); await salvar('config', S.cfg); rotear(); }
    }
  };
}

/* ======================== Ficha em PDF ======================== */
/* ---------- comparação, raio-X e selos ---------- */
function contagemTipos(e) {
  const c = {};
  (e.marcadores || []).forEach(m => { if (m.tipo) c[m.tipo] = (c[m.tipo] || 0) + 1; });
  return c;
}
const momentoAtv = a => (a.dataEntrega ? Date.parse(a.dataEntrega) : 0) || a.criadoEm || 0;
// redação anterior do mesmo aluno que já tem correção
function entregaAnterior(e) {
  const atv = atividade(e.atividadeId); if (!atv) return null;
  const t0 = momentoAtv(atv);
  return S.entregas.filter(x => x.alunoId === e.alunoId && x.id !== e.id && atividade(x.atividadeId))
    .filter(x => { const a = atividade(x.atividadeId); const t = momentoAtv(a); return t < t0 || (t === t0 && (a.criadoEm || 0) < (atv.criadoEm || 0)); })
    .filter(x => Object.keys(x.rubrica || {}).length || (x.marcadores || []).length)
    .sort((a, b) => momentoAtv(atividade(b.atividadeId)) - momentoAtv(atividade(a.atividadeId)))[0] || null;
}
function criteriosQueSubiram(e, ant) {
  if (!ant) return 0;
  return Object.keys(e.rubrica || {}).filter(id => ant.rubrica && ant.rubrica[id] != null && e.rubrica[id] > ant.rubrica[id]).length;
}
function selosAutomaticos(e) {
  const ant = entregaAnterior(e), c = contagemTipos(e), r = [];
  if (criteriosQueSubiram(e, ant) > 0) r.push('subiu');
  if (ant && ant.reescrita && ant.reescrita.registrada) {
    r.push('reescrita');
    const ms = (ant.reescrita.metas || []).filter(Boolean);
    if (ms.length && ms.every(m => m === 'cumprida')) r.push('metas');
  }
  const classificados = (e.marcadores || []).filter(m => m.tipo && m.tipo !== 'elogio').length;
  if (classificados >= 2 && !c.ortografia && !c.acentuacao) r.push('ortografia');
  if (c.elogio) r.push('destaque');
  return r;
}
const selosAtivos = e => Array.isArray(e.selos) ? e.selos : selosAutomaticos(e);

async function dadosFicha(e, incluirFoto, comTreino = true) {
  const atv = atividade(e.atividadeId), al = aluno(e.alunoId), t = turma(atv.turmaId);
  const nivel = c => (e.rubrica[c.id] == null ? null : e.rubrica[c.id]);
  const ant = entregaAnterior(e), cont = contagemTipos(e);
  const contAnt = ant && (ant.marcadores || []).some(m => m.tipo) ? contagemTipos(ant) : null;
  const fotos = [];
  if (incluirFoto) {
    for (const fid of e.fotoIds) {
      const f = await DB.get('fotos', fid); if (!f) continue;
      const canvas = await fotoProcessadaCanvas(f, 1600);
      const marcadores = e.marcadores.map((m, i) => ({ m, n: i + 1 })).filter(x => x.m.fotoId === f.id).map(({ m, n }) => { const [x, y] = paraTela(m.x, m.y, f.rotacao); return { n, x, y }; });
      fotos.push({ canvas, marcadores });
    }
  }
  return {
    aluno: al.nome, serie: t.serie, turma: `${nomeTurma(t)} · ${t.anoLetivo}`, data: dataBR(atv.dataEntrega), titulo: atv.titulo || '', genero: atv.genero || '', tema: atv.tema || '',
    nota: e.nota === '' || e.nota == null ? '' : String(e.nota), notaMax: atv.notaMax,
    rubrica: atv.rubrica.map(c => ({ nome: c.nome, nivel: nivel(c), antes: ant && ant.rubrica && ant.rubrica[c.id] != null ? ant.rubrica[c.id] : null })), escala: S.cfg.escala,
    temAnterior: !!(ant && Object.keys(ant.rubrica || {}).length), tituloAnterior: ant ? nomeAtv(atividade(ant.atividadeId)) : '',
    raioX: TIPOS_ERRO.filter(t => cont[t.id]).map(t => ({ rot: t.curto, cor: t.cor, elogio: t.id === 'elogio', n: cont[t.id], antes: contAnt && contAnt[t.id] != null ? contAnt[t.id] : (contAnt ? 0 : null),
      linhas: [...new Set(e.marcadores.filter(m => m.tipo === t.id && m.linha).map(m => m.linha))].sort((a, b) => a - b) })),
    selos: selosAtivos(e).map(id => (SELOS.find(x => x.id === id) || {}).rot).filter(Boolean),
    treinos: comTreino ? escolherTreinos(cont, al.id + atv.id) : [],
    pontoForte: e.pontoForte, comentarios: e.marcadores.map((m, i) => ({ n: i + 1, texto: m.texto, linha: m.linha || null, escrito: m.escrito || '', correto: m.correto || '' })).filter(c => c.texto || c.escrito),
    metas: e.metas || [], tarefa: e.tarefa, checklist: S.cfg.checklist, frase: t.fraseFixa || e.frase, fotos
  };
}
function nomeDoPDF(ids) {
  if (ids.length === 1) {
    const e = entrega(ids[0]), atv = atividade(e.atividadeId), t = turma(atv.turmaId);
    return nomeArquivoFicha(t.serie, aluno(e.alunoId).nome, atv.tema || nomeAtv(atv));
  }
  const atvs = [...new Set(ids.map(i => entrega(i).atividadeId))].map(atividade);
  const t = turma(atvs[0].turmaId);
  return `fichas-correcao-${slug(t.serie, 12).replace(/-/g, '')}-${slug(t.nome, 12)}-${slug(atvs.length === 1 ? (atvs[0].tema || nomeAtv(atvs[0])) : 'varias-atividades', 30)}-${ids.length}-alunos.pdf`;
}
async function baixarSeguro(blob, nome) {
  try { await baixarArquivo(blob, nome); aviso(`Arquivo baixado: ${nome}`); return true; }
  catch (er) { registrarErro('download ' + nome, er); aviso(er.code ? er.message : 'O download não começou. Tente de novo.', 'erro', 6000); return false; }
}

async function abrirFicha(ids, aoFechar) {
  ids = ids.filter(id => entrega(id));
  if (!ids.length) { aviso('Nenhuma ficha selecionada.', 'info'); return; }
  const ops = { porFolha: 1, economica: false, incluirFoto: false, treino: true };
  let resultado = null, nome = nomeDoPDF(ids), geracao = 0;
  const unica = ids.length === 1;
  const fundoJ = janela({ titulo: unica ? `Ficha de ${aluno(entrega(ids[0]).alunoId).nome}` : `${ids.length} fichas em um único PDF`, larga: true,
    corpo: `
      <div class="grade2">
        <div class="campo"><span>Fichas por folha A4</span><div class="opcoes">
          <label class="opcao"><input type="radio" name="pf" value="1" checked> 1 por folha (recomendado)</label>
          <label class="opcao"><input type="radio" name="pf" value="2"> 2 por folha</label>
          <label class="opcao"><input type="radio" name="pf" value="4"> 4 por folha</label></div></div>
        <div class="campo"><span>Versão</span><div class="opcoes">
          <label class="opcao"><input type="radio" name="cor" value="c" checked> Colorida</label>
          <label class="opcao"><input type="radio" name="cor" value="e"> Econômica (preto e branco)</label></div>
          <label class="opcao" style="margin-top:8px"><input type="checkbox" id="op-treino" checked> Incluir "Meu treino" (exercícios escolhidos pelos erros marcados)</label>
          <label class="opcao" style="margin-top:8px"><input type="checkbox" id="op-foto"> Incluir a foto da redação com os marcadores</label></div>
      </div>
      <div id="aviso-tam"></div>
      ${unica && !turma(atividade(entrega(ids[0]).atividadeId).turmaId).fraseFixa ? `<div class="linha-btns"><button class="btn pequeno" id="fx-trocar">Trocar a frase motivacional</button></div>` : ''}
      <div id="estado"></div>
      <div id="botoes-pdf" class="oculto">
        <button class="btn primario gigante largo" id="pdf-baixar">${ic.baixar} Baixar ficha em PDF</button>
        <div class="linha-btns"><button class="btn" id="pdf-abrir">Abrir PDF</button><button class="btn" id="pdf-comp">Compartilhar PDF</button><button class="btn" id="pdf-imprimir">Imprimir</button></div>
        <p class="dica" id="dica-comp"></p>
        <div id="baixado"></div>
      </div>
      <h3 style="margin-top:12px">Prévia do PDF</h3>
      <div class="previa" id="previa"><p class="dica">A prévia aparece aqui.</p></div>`,
    botoes: [{ rot: 'Fechar', valor: true }],
    aoAbrir: f => {
      const atualizar = () => {
        ops.porFolha = +$('input[name=pf]:checked', f).value; ops.economica = $('input[name=cor]:checked', f).value === 'e'; ops.incluirFoto = $('#op-foto', f).checked; ops.treino = $('#op-treino', f).checked;
        $('#aviso-tam', f).innerHTML = ops.porFolha === 4 ? '<div class="alerta">Com 4 fichas por folha o texto fica pequeno (cerca de 7 pt). Logotipo, nome e frase continuam legíveis, mas para leitura confortável recomendo <b>1 por folha</b>.</div>'
          : ops.porFolha === 2 ? '<div class="alerta verde">2 por folha: a folha A4 fica deitada, com duas fichas lado a lado. Recorte na linha tracejada.</div>' : '';
        gerarAgora(f);
      };
      f.addEventListener('change', ev => { if (ev.target.name === 'pf' || ev.target.name === 'cor' || ev.target.id === 'op-foto' || ev.target.id === 'op-treino') atualizar(); });
      const tr = $('#fx-trocar', f);
      if (tr) tr.onclick = async () => { const e = entrega(ids[0]); e.frase = await proximaFrase(e.frase); await salvar('entregas', e); gerarAgora(f); };
      // Download: disparado diretamente pelo toque, com o arquivo já pronto
      $('#pdf-baixar', f).onclick = async () => {
        if (!resultado) return;
        try {
          await baixarArquivo(resultado.blob, nome);
          $('#baixado', f).innerHTML = `<div class="baixado">✓ Ficha baixada: ${esc(nome)}<br><small>Procure na pasta <b>Downloads</b> ou na notificação de download do aparelho. Se não aparecer, toque em "Abrir PDF" ou "Compartilhar PDF".</small></div>`;
          aviso(`Ficha baixada: ${nome}`);
        } catch (er) {
          registrarErro('baixar pdf', er);
          $('#baixado', f).innerHTML = `<div class="alerta vermelho">${er.code ? esc(er.message) + ' ' : 'O download não começou. '}Sua correção está salva. Toque em <b>Baixar</b> de novo${emArtefato() ? '' : ', ou use "Abrir PDF" / "Compartilhar PDF"'}.</div>`;
        }
      };
      $('#pdf-abrir', f).onclick = () => { if (resultado) abrirArquivo(resultado.blob); };
      $('#pdf-imprimir', f).onclick = () => { if (resultado) { abrirArquivo(resultado.blob); aviso('O PDF foi aberto. Use o menu do visualizador para imprimir em A4.', 'info', 6000); } };
      $('#pdf-comp', f).onclick = async () => {
        if (!resultado) return;
        try { await compartilharArquivo(resultado.blob, nome, 'Ficha de correção — Professor Barral'); }
        catch (er) { if (er.name !== 'AbortError') { registrarErro('compartilhar', er); aviso('Não foi possível compartilhar. Use "Baixar ficha".', 'erro'); } }
      };
      atualizar();
    }
  });
  async function gerarAgora(f) {
    const minha = ++geracao;
    resultado = null;
    $('#botoes-pdf', f).classList.add('oculto');
    $('#estado', f).innerHTML = `<div class="progresso"><span class="giro"></span> ${unica ? 'Gerando sua ficha...' : `Gerando ${ids.length} fichas...`}</div>`;
    try {
      const fichas = [];
      for (const id of ids) {
        const e = entrega(id);
        if (!turma(atividade(e.atividadeId).turmaId).fraseFixa && !e.frase) { e.frase = await proximaFrase(fichas.length ? fichas[fichas.length - 1].frase : ''); await salvar('entregas', e); }
        fichas.push(await dadosFicha(e, ops.incluirFoto, ops.treino));
      }
      // nunca repetir a mesma frase em fichas consecutivas do mesmo PDF
      for (let i = 1; i < fichas.length; i++) {
        if (fichas[i].frase === fichas[i - 1].frase && !turma(atividade(entrega(ids[i]).atividadeId).turmaId).fraseFixa) {
          const e = entrega(ids[i]); e.frase = await proximaFrase(fichas[i - 1].frase); await salvar('entregas', e); fichas[i].frase = e.frase;
        }
      }
      const r = await Ficha.gerar(fichas, { ...ops, logoURL: S.logoURL });
      if (minha !== geracao) return;
      resultado = r;
      nome = nomeDoPDF(ids).replace(/\.pdf$/, (ops.porFolha > 1 ? `-${ops.porFolha}-por-folha` : '') + (ops.economica ? '-economica' : '') + (ops.incluirFoto ? '-com-foto' : '') + '.pdf');
      for (const id of ids) { const e = entrega(id); if (e.status === 'corrigida') { e.status = 'ficha_gerada'; } e.fichaGeradaEm = Date.now(); await salvar('entregas', e); }
      $('#estado', f).innerHTML = `<div class="alerta verde">Pronto! ${r.paginas} página(s) A4 · ${tamanhoLegivel(r.blob.size)} · <b>${esc(nome)}</b></div>`;
      $('#botoes-pdf', f).classList.remove('oculto');
      const pode = podeCompartilharArquivo(r.blob, nome);
      $('#pdf-comp', f).disabled = !pode;
      $('#dica-comp', f).textContent = pode ? '' : 'Compartilhar não está disponível neste navegador. Use "Baixar ficha em PDF" e envie o arquivo pela pasta Downloads.';
      if (emArtefato()) { $('#pdf-abrir', f).classList.add('oculto'); $('#pdf-imprimir', f).classList.add('oculto'); }
      await Ficha.previa(r.blob, $('#previa', f), Math.min(760, $('#previa', f).clientWidth - 24));
    } catch (er) {
      if (minha !== geracao) return;
      registrarErro('gerar pdf', er);
      $('#estado', f).innerHTML = `<div class="alerta vermelho"><b>Não consegui gerar a ficha.</b> Sua correção continua salva. <button class="btn pequeno" id="tentar">Tentar novamente</button></div>`;
      $('#tentar', f).onclick = () => gerarAgora(f);
    }
  }
  await fundoJ;
  if (aoFechar) aoFechar(); else rotear();
}

/* ======================== Folha de redação (para o aluno escrever) ======================== */
async function abrirFolha(atv) {
  const t = turma(atv.turmaId);
  const alunos = alunosDa(t.id);
  let frase = t.fraseFixa || await proximaFrase(atv.fraseFolha || '');
  let resultado = null, geracao = 0;
  const nomeArq = (porAluno, eco) => `folha-redacao-${slug(t.serie, 12).replace(/-/g, '')}-${slug(t.nome, 16)}-${slug(nomeAtv(atv), 40)}${porAluno ? '-com-nomes' : ''}${eco ? '-economica' : ''}.pdf`;
  let nome = nomeArq(false, false);
  await janela({ titulo: 'Folha de redação: ' + nomeAtv(atv), larga: true, corpo: `
    <p class="dica">A4 com cabeçalho e rodapé coloridos, 30 linhas numeradas (7,5 mm entre elas) em três faixas de cor. Ficam fora da folha: nota máxima e bimestre.</p>
    <div class="grade2">
      <div class="campo"><span>Quantas folhas</span><div class="opcoes">
        <label class="opcao"><input type="radio" name="fq" value="branco" checked> Folha em branco (para copiar)</label>
        <label class="opcao"><input type="radio" name="fq" value="nomes" ${alunos.length ? '' : 'disabled'}> Uma por aluno, com nome e número (${alunos.length})</label></div></div>
      <div class="campo"><span>Versão</span><div class="opcoes">
        <label class="opcao"><input type="radio" name="fc" value="c" checked> Colorida</label>
        <label class="opcao"><input type="radio" name="fc" value="e"> Econômica (preto e branco)</label></div></div>
    </div>
    ${atv.obs ? `<div class="campo"><div class="opcoes"><label class="opcao"><input type="checkbox" id="fo-obs" ${atv.folhaSemObs ? '' : 'checked'}> Mostrar a observação do professor na folha</label></div></div>` : ''}
    ${t.fraseFixa ? '' : '<div class="linha-btns"><button class="btn pequeno" id="fo-frase">Trocar a frase de efeito</button></div>'}
    <div id="fo-estado"></div>
    <div id="fo-botoes" class="oculto">
      <button class="btn primario gigante largo" id="fo-baixar">${ic.baixar} Baixar folha em PDF</button>
      <div class="linha-btns"><button class="btn" id="fo-abrir">Abrir PDF</button><button class="btn" id="fo-comp">Compartilhar PDF</button></div>
      <div id="fo-baixado"></div>
    </div>
    <h3 style="margin-top:12px">Prévia</h3><div class="previa" id="fo-previa"></div>`,
    botoes: [{ rot: 'Fechar', valor: true }],
    aoAbrir: f => {
      const gerarAgora = async () => {
        const minha = ++geracao; resultado = null;
        $('#fo-botoes', f).classList.add('oculto');
        $('#fo-estado', f).innerHTML = '<div class="progresso"><span class="giro"></span> Gerando a folha...</div>';
        const porAluno = $('input[name=fq]:checked', f).value === 'nomes', eco = $('input[name=fc]:checked', f).value === 'e';
        const comObs = !!($('#fo-obs', f) || {}).checked;
        try {
          const r = await Folha.gerar({ titulo: atv.titulo, genero: atv.genero, tema: atv.tema, criterios: atv.criterios, turma: `${nomeTurma(t)} · ${t.anoLetivo}`,
            entrega: dataBR(atv.dataEntrega), frase, obs: comObs ? atv.obs : '', alunos: porAluno ? alunos.map(a => ({ nome: a.nome, numero: a.ordem })) : [] }, { logoURL: S.logoURL, economica: eco });
          if (minha !== geracao) return;
          resultado = r; nome = nomeArq(porAluno, eco);
          atv.fraseFolha = frase; if (atv.obs) atv.folhaSemObs = !comObs; await salvar('atividades', atv);
          $('#fo-estado', f).innerHTML = `<div class="alerta verde">Pronto! ${r.paginas} página(s) A4 · ${tamanhoLegivel(r.blob.size)} · <b>${esc(nome)}</b>${r.verso ? '<br>O texto do cabeçalho era longo: a proposta completa foi para a última página.' : ''}</div>`;
          $('#fo-botoes', f).classList.remove('oculto');
          $('#fo-comp', f).disabled = !podeCompartilharArquivo(r.blob, nome);
          if (emArtefato()) $('#fo-abrir', f).classList.add('oculto');
          await Ficha.previa(r.blob, $('#fo-previa', f), Math.min(760, $('#fo-previa', f).clientWidth - 24));
        } catch (er) {
          if (minha !== geracao) return;
          registrarErro('gerar folha', er);
          $('#fo-estado', f).innerHTML = '<div class="alerta vermelho"><b>Não consegui gerar a folha.</b> <button class="btn pequeno" id="fo-tentar">Tentar novamente</button></div>';
          $('#fo-tentar', f).onclick = gerarAgora;
        }
      };
      f.addEventListener('change', ev => { if (ev.target.name === 'fq' || ev.target.name === 'fc' || ev.target.id === 'fo-obs') gerarAgora(); });
      const tf = $('#fo-frase', f); if (tf) tf.onclick = async () => { frase = await proximaFrase(frase); gerarAgora(); };
      $('#fo-baixar', f).onclick = async () => {
        if (!resultado) return;
        try { await baixarArquivo(resultado.blob, nome); $('#fo-baixado', f).innerHTML = `<div class="baixado">✓ Folha baixada: ${esc(nome)}<br><small>Procure na pasta <b>Downloads</b>.</small></div>`; aviso('Folha baixada: ' + nome); }
        catch (er) { registrarErro('baixar folha', er); $('#fo-baixado', f).innerHTML = `<div class="alerta vermelho">${er.code ? esc(er.message) : 'O download não começou.'} Toque em <b>Baixar</b> de novo.</div>`; }
      };
      $('#fo-abrir', f).onclick = () => { if (resultado) abrirArquivo(resultado.blob); };
      $('#fo-comp', f).onclick = async () => { if (!resultado) return; try { await compartilharArquivo(resultado.blob, nome, 'Folha de redação — Professor Barral'); } catch (er) { if (er.name !== 'AbortError') aviso('Não foi possível compartilhar. Use "Baixar".', 'erro'); } };
      gerarAgora();
    } });
}

/* ======================== Aluno ======================== */
async function telaAluno(id) {
  const al = aluno(id);
  if (!al) { ir('turmas'); return; }
  const t = turma(al.turmaId);
  const es = S.entregas.filter(e => e.alunoId === id && atividade(e.atividadeId)).sort((a, b) => String(atividade(a.atividadeId).dataEntrega).localeCompare(String(atividade(b.atividadeId).dataEntrega)));
  tela.innerHTML = `<div class="migalha"><a href="#turma-${t.id}">${esc(nomeTurma(t))}</a> ›</div>
    <h1>${esc(al.nome)}</h1><p class="dica">Nº ${al.ordem} · ${esc(nomeTurma(t))} · ${esc(t.anoLetivo)}</p>
    <h2>Histórico de redações</h2>
    ${es.length ? es.map(e => {
      const a = atividade(e.atividadeId), r = e.reescrita;
      return `<div class="cartao"><h3><a href="#corrigir-${e.id}">${esc(nomeAtv(a))}</a></h3>
        <p class="dica">${[dataBR(a.dataEntrega), a.genero, a.tema].filter(Boolean).map(esc).join(' · ')}</p>
        <p>${chipStatus(e)} ${e.nota !== '' ? `<b style="margin-left:6px">Nota ${String(e.nota).replace('.', ',')} de ${String(a.notaMax).replace('.', ',')}</b>` : ''}</p>
        ${(e.metas || []).filter(m => m.trim()).map((m, i) => `<p><b>Meta ${i + 1}:</b> ${esc(m)}${r && r.registrada && r.metas[i] ? ` — <span class="chip" style="background:${r.metas[i] === 'cumprida' ? 'var(--fEsm)' : r.metas[i] === 'parcial' ? 'var(--fDou)' : 'var(--fCor)'}">${META_STATUS[r.metas[i]]}</span>` : ''}</p>`).join('')}
        ${r && r.registrada ? `<p class="dica">Reescrita registrada em ${dataBR(r.data)}${r.obs ? ': ' + esc(r.obs) : ''}</p>` : ''}</div>`;
    }).join('') : '<div class="cartao vazio">Ainda não há redações para este aluno.</div>'}
    ${es.filter(e => e.nota !== '').length > 1 ? `<div class="cartao"><h3>Evolução das notas</h3>${es.filter(e => e.nota !== '').map(e => { const a = atividade(e.atividadeId); const p = (numero(e.nota) || 0) / (+a.notaMax || 10) * 100; return `<p style="margin:4px 0"><small>${esc(nomeAtv(a))}</small><span class="barra"><i style="width:${p}%;background:var(--esm)"></i></span></p>`; }).join('')}</div>` : ''}`;
}

/* ======================== Exportações ======================== */
function numero(v) { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
function linhasNotas(atvs) {
  const cab = ['Turma', 'Ano letivo', 'Atividade', 'Gênero', 'Bimestre', 'Data de entrega', 'Nº', 'Aluno', 'Situação', 'Nota', 'Nota máxima', ...S.cfg.rubrica.map(c => c.nome), 'Meta 1', 'Meta 2', 'Reescrita', 'Meta 1 (reescrita)', 'Meta 2 (reescrita)'];
  const linhas = [cab];
  for (const atv of atvs) {
    const t = turma(atv.turmaId);
    for (const e of entregasDa(atv.id)) {
      const al = aluno(e.alunoId), r = e.reescrita;
      linhas.push([nomeTurma(t), t.anoLetivo, atv.titulo, atv.genero, atv.bimestre, dataBR(atv.dataEntrega), al.ordem, al.nome, STATUS[e.status].rot + (reescritaPendente(e) ? ' (reescrita pendente)' : ''),
        numero(e.nota) ?? '', +atv.notaMax, ...S.cfg.rubrica.map(c => { const cr = atv.rubrica.find(x => x.nome === c.nome); return cr && e.rubrica[cr.id] != null ? S.cfg.escala[e.rubrica[cr.id]] : ''; }),
        (e.metas || [])[0] || '', (e.metas || [])[1] || '', r && r.registrada ? dataBR(r.data) : '', r && r.metas[0] ? META_STATUS[r.metas[0]] : '', r && r.metas[1] ? META_STATUS[r.metas[1]] : '']);
    }
  }
  return linhas;
}
function carregarScript(src) {
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('Falha ao carregar ' + src)); document.head.appendChild(s); });
}
async function exportarNotas(atvs, base, tipo) {
  if (!atvs.length) { aviso('Nada para exportar.', 'info'); return; }
  const linhas = linhasNotas(atvs);
  try {
    if (tipo === 'xlsx') {
      if (!window.XLSX) await carregarScript('vendor/xlsx.mini.min.js');
      const ws = XLSX.utils.aoa_to_sheet(linhas);
      ws['!cols'] = linhas[0].map((c, i) => ({ wch: i === 7 ? 32 : Math.max(10, String(c).length + 2) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Notas e status');
      const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      await baixarSeguro(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), base + '.xlsx');
    } else await baixarSeguro(new Blob([paraCSV(linhas)], { type: 'text/csv;charset=utf-8' }), base + '.csv');
  } catch (er) { registrarErro('exportar', er); aviso('Não foi possível exportar. Tente de novo.', 'erro'); }
}
async function exportarBackup() {
  try {
    aviso('Preparando o backup...', 'info', 2000);
    const dados = {};
    for (const s of ['turmas', 'alunos', 'atividades', 'entregas']) dados[s] = await DB.all(s);
    const cfg = structuredClone(await DB.get('config', 'cfg'));
    if (cfg.logoBlob) cfg.logoBlob = await blobParaDataURL(cfg.logoBlob);
    dados.config = [cfg];
    dados.fotos = [];
    for (const f of await DB.all('fotos')) dados.fotos.push({ ...f, blob: await blobParaDataURL(f.blob) });
    const json = JSON.stringify({ app: 'painel-correcao-professor-barral', versao: 1, criadoEm: new Date().toISOString(), dados });
    const blob = new Blob([json], { type: 'application/json' });
    const d = new Date();
    const nome = `backup-painel-professor-barral-${hojeISO()}-${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}.json`;
    const ok = await baixarSeguro(blob, nome);
    if (ok) { S.cfg.ultimoBackup = Date.now(); await salvar('config', S.cfg); }
  } catch (er) { registrarErro('backup', er); aviso('Não foi possível criar o backup.', 'erro'); }
}
async function restaurarBackup() {
  const [arq] = await escolherArquivos({ aceitar: '.json,application/json' });
  if (!arq) return;
  let obj;
  try { obj = JSON.parse(await lerTexto(arq)); if (obj.app !== 'painel-correcao-professor-barral' || !obj.dados) throw new Error('formato'); }
  catch (er) { aviso('Este arquivo não é um backup do Painel.', 'erro', 6000); return; }
  const d = obj.dados;
  if (!await confirmar('Restaurar backup', `Backup de <b>${dataBR(new Date(obj.criadoEm))}</b> com ${d.turmas.length} turma(s), ${d.alunos.length} aluno(s), ${d.atividades.length} redação(ões) e ${d.fotos.length} foto(s).<br><br><b>Todos os dados atuais deste aparelho serão substituídos</b> pelo conteúdo do backup.`, 'Substituir e restaurar', true)) return;
  try {
    await DB.limparTudo();
    for (const s of ['turmas', 'alunos', 'atividades', 'entregas']) for (const x of d[s]) await DB.put(s, x);
    for (const f of d.fotos) await DB.put('fotos', { ...f, blob: dataURLParaBlob(f.blob) });
    const cfg = d.config[0];
    if (cfg.logoBlob) cfg.logoBlob = dataURLParaBlob(cfg.logoBlob);
    await DB.put('config', cfg);
    S.cfg = cfg;
    await recarregar();
    S.logoURL = cfg.logoBlob ? URL.createObjectURL(cfg.logoBlob) : 'img/logo-professor-barral.png'; atualizarLogoTopo();
    aviso('Backup restaurado com sucesso.');
    ir('inicio');
  } catch (er) { registrarErro('restaurar', er); aviso('Falha ao restaurar. Tente novamente com o mesmo arquivo.', 'erro', 8000); }
}

/* ======================== Ajustes ======================== */
async function telaAjustes() {
  const esp = await estimativaEspaco();
  const nErros = (await DB.all('erros')).length;
  tela.innerHTML = `<h1>Ajustes</h1>
    <div class="cartao"><h2>Backup e segurança</h2>
      <p>Os dados ficam <b>somente neste aparelho</b>, no armazenamento do navegador (IndexedDB). Nada é enviado para a internet. ${S.cfg.ultimoBackup ? `Último backup: <b>${dataBR(new Date(S.cfg.ultimoBackup))}</b>.` : '<b>Você ainda não fez backup.</b>'}</p>
      ${DB.emMemoria ? '<div class="alerta vermelho">Este navegador bloqueou o armazenamento permanente. Faça backup antes de fechar.</div>' : ''}
      ${esp ? `<p>Espaço usado: <b>${tamanhoLegivel(esp.usado)}</b>${esp.total ? ` de ${tamanhoLegivel(esp.total)} disponíveis (${Math.max(0.1, esp.pct * 100).toFixed(1).replace('.', ',')}%)` : ''}.</p>` : ''}
      <div class="linha-btns"><button class="btn primario" data-a="backup">${ic.baixar} Baixar backup completo</button><button class="btn" data-a="restaurar">Restaurar backup</button><button class="btn" data-a="tudo-csv">Exportar todas as notas (Excel)</button></div>
      <p class="dica">Dica: baixe um backup toda semana e guarde no Google Drive ou no computador. Para passar os dados para outro aparelho, restaure o backup nele.</p></div>
    <div class="cartao"><h2>Logotipo</h2>
      <img src="${esc(S.logoURL)}" alt="Logotipo atual" style="max-width:340px;width:100%;height:auto;display:block;margin:8px 0">
      <div class="linha-btns"><button class="btn" data-a="logo">Usar outro logotipo (PNG ou JPG)</button>${S.cfg.logoBlob ? '<button class="btn" data-a="logo-padrao">Voltar ao logotipo padrão</button>' : ''}</div>
      <p class="dica">O logotipo aparece no topo do app e no cabeçalho de todas as fichas, sempre sem deformar.</p></div>
    <div class="cartao"><h2>Correção</h2><div class="linha-btns">
      <button class="btn" data-a="rubrica">Rubrica padrão e escala</button><a class="btn" href="#frases">Frases motivacionais (${S.cfg.frases.length})</a>
      <button class="btn" data-a="banco">Banco de comentários (${S.cfg.comentarios.length})</button><button class="btn" data-a="check">Checklist do aluno</button><button class="btn" data-a="generos">Gêneros textuais</button></div></div>
    <div class="cartao"><h2>Pré-leitura por inteligência artificial</h2>
      <p>Desligada. Este painel <b>não envia</b> fotos nem nomes de alunos para nenhum serviço externo. A nota e os comentários são sempre seus.</p></div>
    <div class="cartao"><h2>Diagnóstico</h2><p class="dica">${nErros} registro(s) técnico(s) de erro guardados para diagnóstico.</p>
      <div class="linha-btns"><button class="btn" data-a="erros">Baixar registro de erros</button><button class="btn" data-a="limpar-erros">Limpar registro</button></div></div>
    <div class="cartao" style="border-color:#F5B5B7"><h2 style="color:#B3261E">Apagar todos os dados</h2>
      <p>Apaga turmas, alunos, redações, fotos, correções e ajustes deste aparelho.</p><button class="btn perigo" data-a="apagar-tudo">Apagar todos os dados…</button></div>`;
  tela.onclick = async ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'backup') exportarBackup();
    if (a === 'restaurar') restaurarBackup();
    if (a === 'tudo-csv') exportarNotas(S.atividades.filter(x => !ehExemplo(x)), `notas-todas-as-turmas-${hojeISO()}`, 'xlsx');
    if (a === 'rubrica') editarRubrica(null);
    if (a === 'logo') {
      const [arq] = await escolherArquivos({ aceitar: 'image/png,image/jpeg,image/webp' }); if (!arq) return;
      try { const img = await carregarImagem(URL.createObjectURL(arq)); if (img.naturalWidth < 200) throw new Error('pequeno'); S.cfg.logoBlob = arq; await salvar('config', S.cfg); S.logoURL = URL.createObjectURL(arq); atualizarLogoTopo(); aviso('Logotipo atualizado.'); rotear(); }
      catch (er) { aviso('Imagem inválida ou muito pequena. Use um PNG com pelo menos 600 px de largura.', 'erro', 6000); }
    }
    if (a === 'logo-padrao') { S.cfg.logoBlob = null; await salvar('config', S.cfg); S.logoURL = 'img/logo-professor-barral.png'; atualizarLogoTopo(); rotear(); }
    if (a === 'banco' || a === 'check' || a === 'generos') {
      const ch = { banco: 'comentarios', check: 'checklist', generos: 'generos' }[a];
      const tt = { banco: 'Banco de comentários', check: 'Checklist do aluno', generos: 'Gêneros textuais' }[a];
      const v = await perguntar(tt, 'Um item por linha', S.cfg[ch].join('\n'), true);
      if (v != null) { const itens = v.split('\n').map(s => s.trim()).filter(Boolean); if (!itens.length) { aviso('A lista não pode ficar vazia.', 'erro'); return; } S.cfg[ch] = itens; await salvar('config', S.cfg); aviso('Salvo.'); rotear(); }
    }
    if (a === 'erros') { const erros = await DB.all('erros'); await baixarSeguro(new Blob([JSON.stringify(erros, null, 2)], { type: 'application/json' }), `registro-erros-painel-${hojeISO()}.json`); }
    if (a === 'limpar-erros') { for (const x of await DB.all('erros')) await DB.del('erros', x.id); rotear(); }
    if (a === 'apagar-tudo') {
      const r = await janela({ titulo: 'Apagar TODOS os dados', corpo: `<div class="alerta vermelho"><b>Atenção:</b> isto apaga permanentemente todas as turmas, alunos, fotos e correções deste aparelho. Não há como desfazer.</div>
        <p>Recomendo baixar um backup antes.</p><label class="campo"><span>Para confirmar, digite APAGAR</span><input id="conf-apagar" autocomplete="off"></label>`,
        botoes: [{ rot: 'Cancelar', valor: null }, { rot: 'Baixar backup antes', valor: 'backup', classe: '' }, { rot: 'Apagar tudo', classe: 'perigo cheio', valor: f => $('#conf-apagar', f).value.trim().toUpperCase() === 'APAGAR' ? 'apagar' : (aviso('Digite APAGAR para confirmar.', 'erro'), undefined) }] });
      if (r === 'backup') return exportarBackup();
      if (r === 'apagar') { await DB.limparTudo(); location.hash = '#inicio'; location.reload(); }
    }
  };
}

/* ======================== Ajuda e exemplo fictício ======================== */
async function telaAjuda() {
  tela.innerHTML = `<h1>Como usar</h1>
    <ol class="passos">
      <li><b>Crie a turma</b>: em <a href="#turmas">Turmas</a>, toque em "Nova turma" e cole a lista de alunos, um nome por linha.</li>
      <li><b>Crie a redação</b>: "Nova redação", com gênero, tema, data e nota máxima.</li>
      <li><b>Envie as fotos</b>: "Enviar fotos em lote", fotografe as folhas na ordem da chamada (ou escolha da galeria) e confira o aluno de cada foto.</li>
      <li><b>Corrija</b>: toque na folha para criar comentários numerados; marque a rubrica, a nota, o que já funciona, as duas metas e a tarefa de reescrita. Tudo é salvo sozinho.</li>
      <li><b>Gere a ficha</b>: "Gerar ficha em PDF", confira a prévia e toque em <b>Baixar ficha em PDF</b>. O arquivo vai para a pasta Downloads.</li>
      <li><b>Imprima ou compartilhe</b>: abra o PDF e imprima em A4, ou toque em "Compartilhar PDF".</li>
      <li><b>Marque como devolvida</b> depois de entregar ao aluno.</li>
      <li><b>Registre a reescrita</b>: na tela do aluno, marque se cada meta foi cumprida.</li>
    </ol>
    <div class="cartao"><h2>Onde ficam os dados?</h2><p>Somente neste aparelho, dentro do navegador. Faça <b>backup</b> em <a href="#ajustes">Ajustes</a> com frequência. Se limpar os dados do navegador ou trocar de aparelho, use "Restaurar backup".</p>
      <p><b>Dica no celular:</b> no menu do navegador, toque em "Adicionar à tela inicial" para abrir o painel como um aplicativo.</p></div>
    <div class="cartao"><h2>Exemplo fictício</h2><p>Crie uma turma de demonstração com 30 alunos inventados, uma redação e três folhas de exemplo (uma já corrigida). Ela fica identificada como <span class="chip ex">Exemplo fictício</span> e não se mistura com suas turmas.</p>
      <div class="linha-btns">${S.turmas.some(t => t.exemplo) ? `<a class="btn" href="#turma-${S.turmas.find(t => t.exemplo).id}">Abrir exemplo</a><button class="btn perigo" id="ap-ex">Apagar exemplo</button>` : '<button class="btn primario" id="cr-ex">Criar exemplo fictício</button>'}</div></div>`;
  const c = $('#cr-ex'); if (c) c.onclick = criarExemplo;
  const a = $('#ap-ex'); if (a) a.onclick = apagarExemplo;
}
async function folhaExemplo(titulo, linhas) {
  try { const ff = new FontFace('Caveat', 'url(fonts/Caveat.ttf)'); await ff.load(); document.fonts.add(ff); } catch (e) { /* usa fonte cursiva do sistema */ }
  const W = 1240, H = 1754;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#FDFCF7'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#B9D3EA'; x.lineWidth = 2;
  for (let y = 210; y < H - 60; y += 62) { x.beginPath(); x.moveTo(60, y); x.lineTo(W - 50, y); x.stroke(); }
  x.strokeStyle = '#E8A0A0'; x.beginPath(); x.moveTo(140, 40); x.lineTo(140, H - 40); x.stroke();
  x.fillStyle = '#1F3A93'; x.font = '62px Caveat, "Comic Sans MS", cursive';
  x.fillText(titulo, 360, 180);
  x.font = '50px Caveat, "Comic Sans MS", cursive';
  let y = 262;
  for (const l of linhas) { x.save(); x.translate(160 + (Math.random() * 6), y); x.rotate((Math.random() - 0.5) * 0.006); x.fillText(l, 0, 0); x.restore(); y += 62; }
  return new Promise(ok => c.toBlob(b => ok({ blob: b, largura: W, altura: H }), 'image/jpeg', 0.9));
}
async function criarExemplo() {
  if (S.turmas.some(t => t.exemplo)) { aviso('O exemplo já existe.', 'info'); return; }
  aviso('Criando o exemplo fictício...', 'info', 2000);
  const t = await salvar('turmas', { id: uid('t'), serie: '6º ano', nome: 'Exemplo fictício', anoLetivo: String(new Date().getFullYear()), arquivada: false, exemplo: true, criadoEm: Date.now() });
  await adicionarAlunos(t.id, '', PADRAO.alunosExemplo);
  const atv = await salvar('atividades', { id: uid('r'), turmaId: t.id, titulo: 'Redação 1 — O guarda-chuva que queria voar', genero: 'Mini-conto fantástico',
    tema: 'Um objeto comum ganha um poder mágico e muda o dia de alguém.', dataEntrega: hojeISO(), bimestre: '4º bimestre', notaMax: 10, criterios: 'Ter título, elemento mágico, conflito e final.', obs: 'Antes de entregar, releia o texto em voz baixa e confira os acentos.', status: 'corrigindo', rubrica: rubricaParaGenero('Mini-conto fantástico'), criadoEm: Date.now() });
  await garantirEntregas(atv);
  const textos = [
    ['O guarda-chuva voador', ['Era uma vez um guarda-chuva amarelo que morava', 'atras da porta da casa da vó Lurdes. todo dia', 'ele olhava pela janela e via os passaros voando', 'e pensava porque eu nao posso voar tambem', 'Um dia caiu uma chuva muito forte e o vento', 'soprou tão forte que ele abriu sozinho e saiu', 'voando pela cidade. Ele viu os telhados, a praça', 'e a escola. Ele ficou feliz mas tambem com medo', 'porque não sabia como voltar pra casa.', 'Então ele lembrou da vó Lurdes que ia sair', 'sem guarda-chuva e ia se molhar toda. Ele', 'fechou um pouco as varetas e desceu devagar', 'até a calçada bem na hora que ela saiu.', 'Desde aquele dia ele só voa quando a vó', 'precisa dele. Fim.']],
    ['A mochila mágica', ['Minha mochila tem um zíper que brilha no escuro.', 'Quando eu abro ela sai um cheiro de bolo e aparece', 'qualquer livro que eu pensar. Um dia eu pensei', 'num livro de dragões e saiu um dragão pequeno']],
    ['O lápis falante', ['Ontem meu lápis começou a falar comigo na aula.', 'Ele disse que estava cansado de escrever', 'só contas de matemática e queria escrever poesia.']]
  ];
  const es = entregasDa(atv.id);
  for (let i = 0; i < textos.length; i++) {
    const e = es[i];
    const f = await salvarFoto(e.id, await folhaExemplo(...textos[i]));
    e.fotoIds.push(f.id); e.status = 'aguardando_correcao';
    if (i === 0) {
      Object.assign(e, { status: 'corrigida', nota: '8.5', pontoForte: 'Você criou um personagem mágico muito simpático e um final emocionante: o guarda-chuva decide voar só para ajudar a vó Lurdes. A sequência começo, problema e solução está clara.',
        metas: ['Usar letra maiúscula no início das frases e nos nomes próprios.', 'Revisar a acentuação de palavras como "atrás", "pássaros" e "não".'],
        tarefa: 'Reescreva o 1º e o 2º parágrafos corrigindo as maiúsculas e os acentos marcados. Depois, acrescente uma fala da vó Lurdes com travessão quando ela encontra o guarda-chuva.',
        rubrica: { tema: 3, org: 2, par: 1, frases: 1, vocab: 2, orto: 1, capricho: 2 },
        marcadores: [
          { x: 0.42, y: 0.115, fotoId: f.id, texto: 'Ótimo título! Ele já desperta a curiosidade do leitor.' },
          { x: 0.2, y: 0.165, fotoId: f.id, texto: 'Atenção à acentuação: "atrás". E "todo" começa frase nova: use letra maiúscula.' },
          { x: 0.6, y: 0.235, fotoId: f.id, texto: 'Esta pergunta precisa de ponto de interrogação: "Por que eu não posso voar também?"' },
          { x: 0.5, y: 0.37, fotoId: f.id, texto: 'Comece um novo parágrafo aqui: a ideia mudou (agora ele está com medo).' },
          { x: 0.55, y: 0.52, fotoId: f.id, texto: 'Que final criativo! Ele fecha bem a história.' }
        ] });
    }
    await salvar('entregas', e);
  }
  aviso('Exemplo fictício criado.');
  ir('atividade-' + atv.id);
}
async function apagarExemplo() {
  const t = S.turmas.find(x => x.exemplo); if (!t) return;
  if (!await confirmar('Apagar exemplo', 'Apagar a turma de exemplo fictício? Seus dados reais não serão afetados.', 'Apagar exemplo', true)) return;
  for (const atv of atividadesDa(t.id)) await apagarAtividade(atv);
  for (const a of alunosDa(t.id)) await apagar('alunos', a.id);
  await apagar('turmas', t.id);
  aviso('Exemplo apagado.'); ir('inicio');
}

window.addEventListener('error', ev => registrarErro('erro global', ev.error || ev.message));
window.addEventListener('unhandledrejection', ev => registrarErro('promessa', ev.reason));
// exposto para testes automatizados
window.__painel = { S, abrirFicha, abrirFolha, exportarBackup, dadosFicha };
iniciar();
}
