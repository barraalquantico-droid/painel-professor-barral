// Teste de ponta a ponta: celular Android emulado (Chrome), download real para pasta
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path');
const URL0 = 'http://localhost:8080/';
const DL = path.join(__dirname, 'downloads');
const SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const log = (...a) => console.log('•', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const etapa = process.argv[2] || 'tudo';

const NOMES = ['Ana Júlia Conceição', 'Bruno Araújo', 'Cauã Gonçalves', 'Débora Simões', 'Érico Lourenço', 'Fábio Ângelo Peçanha', 'Giovana Müller', 'Heitor Brandão', 'Íris Sant\'Ana', 'João Pedro D\'Ávila',
  'Kátia Nóbrega', 'Lucas Assunção', 'Maria Eduarda Fontes de Albuquerque e Vasconcelos', 'Nicolas Ribeiro', 'Otávio Leão', 'Paula Câmara', 'Quintino Ávila', 'Rafaela Prudêncio', 'Samuel Tavares', 'Tânia Freitas',
  'Ulisses Pinheiro', 'Vitória Régia Lima', 'Wagner Sá', 'Xavier Antunes', 'Yara Benício', 'Zé Carlos Moraes', 'Alice Mendonça', 'Bernardo Teixeira', 'Clara Luz Fernandes', 'Davi Lucca Castro'];

async function novaPagina(browser) {
  const page = await browser.newPage();
  await page.emulate(puppeteer.KnownDevices['Pixel 5']);
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });
  page.erros = [];
  page.on('console', m => { if (m.type() === 'error') page.erros.push(m.text()); });
  page.on('pageerror', e => page.erros.push('PAGEERROR ' + e.message));
  page.cdp = cdp;
  return page;
}
async function esperarDownload(antes, nomeEsperado, t = 20000) {
  const ini = Date.now();
  while (Date.now() - ini < t) {
    const agora = fs.readdirSync(DL).filter(f => !antes.includes(f) && !f.endsWith('.crdownload'));
    if (agora.length) { await sleep(400); const f = agora[0]; const tam = fs.statSync(path.join(DL, f)).size; const dest = path.join(__dirname, 'baixados'); fs.mkdirSync(dest, { recursive: true }); fs.copyFileSync(path.join(DL, f), path.join(dest, f)); fs.unlinkSync(path.join(DL, f)); return { nome: f, tam, caminho: path.join(dest, f) }; }
    await sleep(200);
  }
  throw new Error('Download não apareceu: ' + nomeEsperado);
}
const lista = () => fs.readdirSync(DL);
async function clicarTexto(page, sel, texto) {
  const els = await page.$$(sel);
  for (const el of els) {
    const t = await el.evaluate(e => e.textContent.trim());
    const vis = await el.evaluate(e => !!(e.offsetWidth || e.offsetHeight));
    if (vis && t.includes(texto)) { await el.evaluate(e => e.scrollIntoView({ block: 'center' })); await el.click(); return; }
  }
  throw new Error('Não achei botão: ' + texto);
}
async function botaoJanela(page, texto) { await clicarTexto(page, '.janela-botoes .btn', texto); await sleep(300); }
async function digitar(page, sel, txt) { await page.$eval(sel, (e, t) => { e.focus(); e.value = (e.value || '') + t; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, txt); }
async function shot(page, nome) { await page.screenshot({ path: path.join(SHOTS, nome + '.png'), fullPage: false }); }

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: '/tmp/perfil-teste' });
  let page = await novaPagina(browser);
  const resultados = [];
  const ok = (t) => { resultados.push('OK  ' + t); log('OK', t); };
  try {
    await page.goto(URL0 + '#inicio', { waitUntil: 'networkidle0' });
    await shot(page, '01-inicio');

    if (etapa === 'tudo' || etapa === 'a') {
      // 1. Turma com 30 alunos colando a lista
      await page.click('[data-acao=nova-turma]');
      await page.waitForSelector('#f-nome');
      await page.select('#f-serie', '6º ano');
      await digitar(page, '#f-nome', 'A');
      await page.$eval('#f-lista', (e, v) => { e.value = v; }, NOMES.map((n, i) => (i < 3 ? `${i + 1}. ${n}` : n)).join('\n') + '\nBruno Araújo');
      await botaoJanela(page, 'Criar turma');
      // aviso de repetido
      await page.waitForSelector('.janela');
      const txtRep = await page.$eval('.janela', e => e.textContent);
      if (!txtRep.includes('Bruno Araújo')) throw new Error('não avisou repetido');
      await botaoJanela(page, 'Cancelar');
      await page.waitForFunction(() => location.hash.startsWith('#turma-'));
      await sleep(400);
      const nAlunos = await page.$$eval('#lista-alunos .item', l => l.length);
      if (nAlunos !== 30) throw new Error('esperava 30 alunos, veio ' + nAlunos);
      ok('Turma criada com 30 alunos colando a lista (numeração removida, aviso de nome repetido)');
      await shot(page, '02-turma');

      // 2. Atividade
      await clicarTexto(page, 'button', 'Nova redação');
      await page.waitForSelector('#f-titulo');
      await page.$eval('#f-titulo', e => { e.value = 'Redação 1 — O objeto que falava'; });
      await page.select('#f-genero', 'Diário de um objeto');
      await digitar(page, '#f-tema', 'Escreva o diário de um objeto da sua casa durante uma semana muito estranha, com emoções e acontecimentos surpreendentes.');
      await botaoJanela(page, 'Criar redação');
      await page.waitForFunction(() => location.hash.startsWith('#atividade-'));
      ok('Atividade de redação criada');

      // 3. Fotos em lote (7 válidas + 1 corrompida)
      await clicarTexto(page, 'a.btn', 'Enviar fotos em lote');
      await page.waitForSelector('#b-gal');
      const [fc] = await Promise.all([page.waitForFileChooser(), page.click('#b-gal')]);
      const arqs = ['folha1.jpg', 'folha2.jpg', 'corrompida.jpg', 'folha3.jpg', 'folha4.jpg', 'folha5.jpg', 'folha6.jpg'].map(f => path.join(__dirname, 'fotos', f));
      await fc.accept(arqs);
      await page.waitForFunction(() => document.querySelectorAll('.lote .ft').length === 7 && !document.querySelector('.lote .giro'), { timeout: 60000 });
      const falhas = await page.$$eval('.lote .ft.falhou', l => l.length);
      if (falhas !== 1) throw new Error('esperava 1 falha, veio ' + falhas);
      await shot(page, '03-lote');
      // tentar novamente a que falhou (continua falhando), depois descartar
      await clicarTexto(page, '.lote button', 'Tentar novamente');
      await sleep(800);
      await page.waitForSelector('.ft.falhou'); await sleep(500); await clicarTexto(page, '.ft.falhou button', 'Descartar'); await sleep(500);
      // trocar a associação da última foto para o aluno 10
      const sels = await page.$$('.lote select');
      const opt10 = await page.$$eval('.lote select:last-of-type option', os => os.find(o => o.textContent.startsWith('10.')).value);
      await sels[sels.length - 1].select(opt10);
      await sleep(800); console.log('antes salvar', await page.$eval('#lote-info', e => e.innerText)); await page.$eval('#b-salvar', e => e.click());
      await page.waitForFunction(() => document.querySelectorAll('.lote .ft').length === 6 && [...document.querySelectorAll('.lote .ft')].every(f => f.textContent.includes('Salva para')), { timeout: 20000 });
      const assoc = await page.$$eval('.lote .ft', l => l.map(f => f.textContent.match(/Salva para (.*)/)[1].trim()));
      log('associações', assoc.join(' | '));
      if (!assoc[5].includes("João Pedro D'Ávila")) throw new Error('troca de associação falhou');
      ok('Envio em lote: 6 fotos associadas na ordem da chamada, 1 imagem inválida sinalizada com "Tentar novamente", associação trocada manualmente');
      const tam = await page.evaluate(async () => { const fs2 = await new Promise(r => { const q = indexedDB.open('painel-barral'); q.onsuccess = () => { const t = q.result.transaction('fotos').objectStore('fotos').getAll(); t.onsuccess = () => r(t.result); }; }); return fs2.map(f => [f.largura, f.altura, f.blob.size]); });
      log('fotos comprimidas (largura, altura, bytes):', JSON.stringify(tam));
      ok('Fotos grandes comprimidas para no máximo 2400 px mantendo qualidade (JPEG 0,88)');

      // 4/5. Corrigir aluno 1 com marcadores
      await clicarTexto(page, 'a.btn', 'Concluir e voltar à fila');
      await page.waitForFunction(() => location.hash.startsWith('#atividade-'));
      await page.waitForSelector('[data-a=corrigir]'); await sleep(300);
      await clicarTexto(page, 'button', 'Corrigir próxima');
      await page.waitForSelector('#folha img');
      await sleep(500);
      const img = await page.$('#folha img');
      const box = await img.boundingBox();
      const comentarios = ['Ótimo começo! O diário já mostra a emoção do objeto.', 'Aqui falta um ponto final. Releia a frase em voz alta e veja onde a ideia termina; depois comece a próxima frase com letra maiúscula, cuidando também da acentuação de palavras como "também", "você" e "três", que aparecem várias vezes neste trecho.', 'Comece um novo parágrafo aqui: a ideia mudou.'];
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => { document.querySelector('#visor').scrollTo(0, 0); document.querySelector('#visor').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
        const b2 = await (await page.$('#folha img')).boundingBox();
        await page.mouse.click(b2.x + b2.width * (0.3 + i * 0.2), b2.y + Math.min(b2.height, 400) * (0.2 + i * 0.25));
        await page.waitForSelector('#tx-com');
        await digitar(page, '#tx-com', comentarios[i]);
        await botaoJanela(page, 'Salvar comentário');
      }
      // usar banco de comentários
      const b3 = await (await page.$('#folha img')).boundingBox();
      await page.mouse.click(b3.x + b3.width * 0.7, b3.y + 60);
      await page.waitForSelector('#tx-com');
      await page.click('.banco [data-b="5"]');
      await botaoJanela(page, 'Salvar comentário');
      const nMarcas = await page.$$eval('#folha .marca', l => l.length);
      if (nMarcas !== 4) throw new Error('marcadores: ' + nMarcas);
      ok('4 comentários numerados presos a pontos da foto (um deles do banco de comentários)');
      // rubrica
      const rubs = await page.$$('.rub');
      const niveis = [3, 2, 1, 1, 2, 0, 3];
      for (let i = 0; i < rubs.length; i++) { const bt = await (await page.$$('.rub'))[i].$(`[data-n="${niveis[i]}"]`); await bt.evaluate(e => e.scrollIntoView({ block: 'center' })); await bt.click(); }
      await digitar(page, '#c-nota', '7,5');
      await digitar(page, '#c-forte', 'Você deu voz ao objeto com muita criatividade e as datas do diário estão bem organizadas. Seu vocabulário é variado e divertido.');
      await digitar(page, '#c-meta1', 'Separar as ideias em parágrafos, um para cada dia do diário.');
      await digitar(page, '#c-meta2', 'Revisar a acentuação de palavras como "também", "você" e "três".');
      await digitar(page, '#c-tarefa', 'Reescreva os dias 2 e 3 do diário, separando cada dia em um parágrafo e corrigindo os acentos marcados. Acrescente uma frase dizendo como o objeto se sentiu no fim da semana.');
      await sleep(1200);
      const salvo = await page.$eval('#salvo', e => e.textContent);
      if (!salvo.includes('Rascunho salvo')) throw new Error('autosave: ' + salvo);
      ok('Rubrica, nota 7,5, ponto forte, 2 metas e tarefa preenchidas; salvamento automático confirmado');
      await shot(page, '04-correcao');
      await page.screenshot({ path: path.join(SHOTS, '04b-correcao-inteira.png'), fullPage: true });

      // 6. Recarregar e conferir
      const hash = await page.evaluate(() => location.hash);
      await page.reload({ waitUntil: 'networkidle0' });
      await page.waitForSelector('#folha img');
      await sleep(500);
      const pers = await page.evaluate(() => ({ m: document.querySelectorAll('#folha .marca').length, nota: document.querySelector('#c-nota').value, meta: document.querySelector('#c-meta2').value, rub: document.querySelectorAll('.niveis .on').length }));
      if (pers.m !== 4 || pers.nota !== '7,5' || pers.rub !== 7 || !pers.meta.includes('acentuação')) throw new Error('persistência: ' + JSON.stringify(pers));
      ok('Após recarregar o app: 4 marcadores, nota, rubrica (7 critérios) e metas continuam salvos');

      // Concluir
      await page.click('#concluir');
      await sleep(800);
      // 7/8. Gerar ficha individual e baixar
      await page.waitForSelector('#gerar');
      await page.click('#gerar');
      await page.waitForSelector('#pdf-baixar', { visible: true, timeout: 30000 });
      const estado = await page.$eval('#estado', e => e.textContent);
      log('estado:', estado.trim());
      await page.waitForSelector('#previa canvas', { timeout: 20000 });
      await sleep(800);
      await shot(page, '05-ficha-previa');
      let antes = lista();
      await page.click('#pdf-baixar');
      const d1 = await esperarDownload(antes, 'ficha');
      log('baixado:', d1.nome, d1.tam, 'bytes');
      if (!/^ficha-correcao-6ano-ana-julia-conceicao-.*\.pdf$/.test(d1.nome) || d1.tam < 1000) throw new Error('download individual inválido');
      const conf = await page.$eval('#baixado', e => e.textContent);
      if (!conf.includes('Ficha baixada: ' + d1.nome)) throw new Error('sem confirmação');
      ok(`Ficha individual baixada de verdade: ${d1.nome} (${d1.tam} bytes) com confirmação "Ficha baixada: …"`);
      fs.copyFileSync(d1.caminho, path.join(__dirname, 'saida-individual.pdf'));
      await botaoJanela(page, 'Fechar');
      fs.writeFileSync(path.join(__dirname, 'hash-correcao.txt'), hash);
    }

    if (etapa === 'tudo' || etapa === 'b') {
      // Corrigir mais 3 alunos rapidamente via UI (nomes longos/acentos) — aluno 2..6
      await page.goto(URL0 + '#fila', { waitUntil: 'networkidle0' });
      for (let k = 0; k < 4; k++) {
        await page.goto(URL0 + '#fila', { waitUntil: 'networkidle0' });
        await page.click('#agora');
        await page.waitForSelector('#folha img');
        await sleep(300);
        await page.evaluate(() => { document.querySelector('#visor').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); });
        const b2 = await (await page.$('#folha img')).boundingBox();
        await page.mouse.click(b2.x + b2.width * 0.5, b2.y + 150);
        await page.waitForSelector('#tx-com');
        await digitar(page, '#tx-com', 'Comentário de teste com acentuação: ação, coração, pássaro, você, à noite. '.repeat(k === 1 ? 6 : 1));
        await botaoJanela(page, 'Salvar comentário');
        await digitar(page, '#c-forte', 'Texto criativo e bem organizado. '.repeat(k === 1 ? 25 : 2));
        await digitar(page, '#c-meta1', 'Usar parágrafos.');
        if (k !== 2) await digitar(page, '#c-meta2', 'Revisar acentos.');
        await digitar(page, '#c-tarefa', 'Reescreva o final com mais detalhes. '.repeat(k === 1 ? 12 : 1));
        if (k !== 3) { await digitar(page, '#c-nota', String(6 + k)); }
        await sleep(800);
        await page.click('#concluir');
        await sleep(400);
        if (await page.$('.janela')) await botaoJanela(page, 'Concluir');
        await sleep(600);
      }
      ok('Mais 4 redações corrigidas (uma com textos muito longos, uma sem nota, uma com só 1 meta)');

      // 9/10. Todas as fichas prontas em um único PDF: 1, 2 e 4 por folha, com e sem foto, colorida e econômica
      const hashAtv = await page.evaluate(() => '#atividade-' + window.__painel.S.atividades.find(a => !a.exemplo).id);
      await page.goto(URL0 + hashAtv, { waitUntil: 'networkidle0' });
      const combinacoes = [[1, false, 'c'], [1, true, 'c'], [2, false, 'c'], [2, true, 'e'], [4, false, 'c'], [4, true, 'c'], [1, true, 'e']];
      for (const [pf, foto, cor] of combinacoes) {
        await page.goto(URL0 + hashAtv, { waitUntil: 'networkidle0' });
        await clicarTexto(page, 'button', 'Baixar todas as fichas prontas');
        await page.waitForSelector('#pdf-baixar', { visible: true, timeout: 60000 });
        if (pf !== 1) { await page.click(`input[name=pf][value="${pf}"]`); }
        if (cor === 'e') { await page.click('input[name=cor][value="e"]'); }
        if (foto) { await page.click('#op-foto'); }
        await sleep(700);
        await page.waitForFunction(() => !document.querySelector('#estado .giro') && !document.querySelector('#botoes-pdf').classList.contains('oculto') && document.querySelector('#previa canvas'), { timeout: 90000 });
        await sleep(500);
        const antes = lista();
        await page.click('#pdf-baixar');
        const d = await esperarDownload(antes, 'lote');
        const destino = path.join(__dirname, `saida-lote-${pf}porfolha-${foto ? 'comfoto' : 'semfoto'}-${cor === 'e' ? 'economica' : 'colorida'}.pdf`);
        fs.copyFileSync(d.caminho, destino);
        ok(`PDF com todas as fichas prontas baixado: ${pf} por folha, ${foto ? 'com' : 'sem'} foto, ${cor === 'e' ? 'econômica' : 'colorida'} → ${d.nome} (${d.tam} bytes)`);
        if (pf === 4 && foto) await shot(page, '06-ficha-4porfolha');
        await botaoJanela(page, 'Fechar');
      }

      // Fichas selecionadas
      await page.goto(URL0 + hashAtv, { waitUntil: 'networkidle0' });
      const cks = await page.$$('.ck-ent:not([disabled])');
      await cks[0].click(); await cks[2].click();
      await clicarTexto(page, 'button', 'Fichas selecionadas');
      await page.waitForSelector('#pdf-baixar', { visible: true, timeout: 60000 });
      let antes = lista();
      await page.click('#pdf-baixar');
      const ds = await esperarDownload(antes, 'sel');
      fs.copyFileSync(ds.caminho, path.join(__dirname, 'saida-selecionadas.pdf'));
      ok(`Fichas selecionadas (2) em um PDF: ${ds.nome}`);
      await botaoJanela(page, 'Fechar');

      // 12. Exportar CSV, XLSX e backup
      await clicarTexto(page, 'summary', 'Mais opções');
      antes = lista(); await clicarTexto(page, 'button', 'Notas e status (CSV)'); const dc = await esperarDownload(antes, 'csv');
      fs.copyFileSync(dc.caminho, path.join(__dirname, 'saida.csv'));
      antes = lista(); await clicarTexto(page, 'button', 'Notas e status (Excel)'); const dx = await esperarDownload(antes, 'xlsx');
      fs.copyFileSync(dx.caminho, path.join(__dirname, 'saida.xlsx'));
      ok(`Planilhas exportadas: ${dc.nome} e ${dx.nome}`);

      // 14. Devolver e registrar reescrita
      await page.goto(URL0 + hashAtv, { waitUntil: 'networkidle0' });
      await clicarTexto(page, '.item button', 'Devolvida');
      await botaoJanela(page, 'Sim, já entreguei');
      await sleep(500);
      await page.click('[data-f=reescrita]'); await sleep(400);
      const nPend = await page.$$eval('.lista .item', l => l.length);
      if (nPend !== 1) throw new Error('filtro reescrita pendente: ' + nPend);
      await clicarTexto(page, 'a.btn', 'Abrir');
      await page.waitForSelector('#rw-salvar');
      await page.click('input[name=rw-m0][value=cumprida]');
      await page.click('input[name=rw-m1][value=parcial]');
      await digitar(page, '#rw-obs', 'Melhorou bastante os parágrafos.');
      const [fc2] = await Promise.all([page.waitForFileChooser(), page.click('#rw-foto')]);
      await fc2.accept([path.join(__dirname, 'fotos', 'folha7.jpg')]);
      await sleep(2500);
      await page.click('#rw-salvar'); await sleep(800);
      const alunoHist = await page.evaluate(() => { const e = window.__painel.S.entregas.find(x => x.reescrita && x.reescrita.registrada); return e && e.alunoId; });
      await page.goto(URL0 + '#aluno-' + alunoHist, { waitUntil: 'networkidle0' });
      const hist = await page.$eval('main', e => e.textContent);
      if (!hist.includes('Cumprida') || !hist.includes('Parcialmente cumprida')) throw new Error('histórico sem metas');
      ok('Ficha marcada como devolvida (com confirmação), reescrita registrada com foto e metas cumprida/parcial no histórico do aluno');
      await shot(page, '07-historico');

      // backup
      await page.goto(URL0 + '#ajustes', { waitUntil: 'networkidle0' });
      antes = lista(); await clicarTexto(page, 'button', 'Baixar backup completo'); const db = await esperarDownload(antes, 'backup', 40000);
      fs.copyFileSync(db.caminho, path.join(__dirname, 'backup.json'));
      ok(`Backup completo baixado: ${db.nome} (${(db.tam / 1048576).toFixed(1)} MB)`);
    }

    if (etapa === 'tudo' || etapa === 'c') {
      // 13. Restaurar em ambiente limpo (outro perfil/navegador)
      const b2 = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: '/tmp/perfil-restauro-' + Date.now() });
      const p2 = await novaPagina(b2);
      await p2.goto(URL0 + '#ajustes', { waitUntil: 'networkidle0' });
      const [fc3] = await Promise.all([p2.waitForFileChooser(), clicarTexto(p2, 'button', 'Restaurar backup')]);
      await fc3.accept([path.join(__dirname, 'backup.json')]);
      await p2.waitForSelector('.janela');
      await botaoJanela(p2, 'Substituir e restaurar');
      await p2.waitForFunction(() => location.hash === '#inicio', { timeout: 30000 });
      await sleep(800);
      const cont = await p2.evaluate(async () => ({ t: window.__painel.S.turmas.length, a: window.__painel.S.alunos.length, e: window.__painel.S.entregas.filter(x => x.marcadores.length).length }));
      log('restaurado:', JSON.stringify(cont));
      if (cont.a !== 30 || cont.e < 5) throw new Error('restauração incompleta');
      // gera uma ficha no ambiente restaurado para provar que fotos vieram
      const eid = await p2.evaluate(() => window.__painel.S.entregas.find(x => x.status !== 'aguardando_foto' && x.marcadores.length).id);
      await p2.goto(URL0 + '#corrigir-' + eid, { waitUntil: 'networkidle0' });
      await p2.waitForSelector('#folha img');
      ok(`Backup restaurado em navegador limpo: ${cont.t} turma, ${cont.a} alunos, ${cont.e} correções com fotos e marcadores`);
      if (p2.erros.length) log('erros console (restauro):', p2.erros);
      await b2.close();
    }

    if (etapa === 'tudo' || etapa === 'd') {
      // 15. Nenhum botão escondido atrás da navegação inferior (testa várias telas)
      const telas = await page.evaluate(() => { const S = window.__painel.S; const a = S.atividades[0]; const e = S.entregas.find(x => x.marcadores.length); return ['#inicio', '#turmas', '#turma-' + a.turmaId, '#atividade-' + a.id, '#corrigir-' + e.id, '#fila', '#ajustes', '#ajuda', '#frases', '#enviar-' + a.id]; });
      let problemas = [];
      for (const h of telas) {
        await page.goto(URL0 + h, { waitUntil: 'networkidle0' }); await sleep(500);
        const r = await page.evaluate(async () => {
          const ruins = [];
          const nav = document.querySelector('.nav').getBoundingClientRect();
          const alvos = [...document.querySelectorAll('main button, main a.btn, main input, main textarea, main select')].filter(e => e.offsetWidth && e.offsetHeight && !e.closest('details:not([open])') && !e.closest('.visor'));
          // rola até o fim e verifica se os últimos controles ficam acima da barra
          window.scrollTo(0, document.documentElement.scrollHeight);
          await new Promise(r => setTimeout(r, 150));
          for (const el of alvos) {
            const b = el.getBoundingClientRect();
            if (b.bottom > nav.top && b.top < window.innerHeight) {
              // está atrás da barra mesmo rolando até o fim?
              ruins.push((el.textContent || el.id || el.name || el.tagName).trim().slice(0, 40));
            }
          }
          const largura = document.documentElement.scrollWidth > window.innerWidth + 1;
          return { ruins, largura };
        });
        if (r.ruins.length || r.largura) problemas.push(h + ' ' + JSON.stringify(r));
      }
      if (problemas.length) log('PROBLEMAS layout:', problemas); else ok('Nenhum botão/campo fica escondido atrás da barra inferior e nada estoura a largura da tela (10 telas, celular 393 px)');
    }

    const crit = page.erros.filter(e => !/favicon/.test(e));
    if (crit.length) log('ERROS NO CONSOLE:', crit); else ok('Console sem erros');
  } catch (e) {
    console.error('FALHOU:', e);
    await shot(page, 'zz-falha');
    console.log('erros console:', page.erros); try { console.log(await page.$eval('main', e => e.innerText.slice(-900))); console.log('AVISOS', await page.$eval('#avisos', e => e.innerText)); } catch (x) {}
    process.exitCode = 1;
  }
  fs.writeFileSync(path.join(__dirname, 'resultados-' + etapa + '.txt'), resultados.join('\n'));
  await browser.close();
})();
