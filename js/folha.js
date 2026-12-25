/* Folha de Redação (para o aluno escrever): A4, 30 linhas numeradas a cada 7,5 mm */
'use strict';

const Folha = (() => {
  const C = {
    esm: [0, 105, 92], azu: [0, 150, 170], mar: [18, 58, 110], dou: [255, 193, 7], cor: [255, 90, 95], txt: [23, 33, 43],
    fCor: [255, 239, 239], fAzu: [229, 246, 249], branco: [255, 255, 255]
  };
  // três faixas de cores alegres e bem claras, que não atrapalham a escrita
  const FAIXAS = [
    { fundo: [255, 252, 236], num: [176, 120, 0] },   // amarelo-sol
    { fundo: [241, 251, 246], num: [0, 105, 92] },    // verde-menta
    { fundo: [242, 247, 254], num: [18, 58, 110] }    // azul-céu
  ];
  const LINHAS = 30, ESPACO = 7.5;          // mm
  const ML = 9, MR = 9, MT = 5, MB = 4.5;     // margens seguras
  const W = 210, H = 297;
  const PT = 0.3528;
  const lh12 = 12 * PT * 1.15;              // altura de linha de texto 12 pt

  /**
   * dados: { titulo, genero, tema, criterios, turma, entrega, bimestre, frase, obs, alunos: [{nome, numero}] | [] }
   * Com obs, os dados da redação ficam em duas colunas: proposta à esquerda, observação do professor à direita.
   * opcoes: { logoURL, economica }
   */
  async function gerar(dados, opcoes) {
    const { jsPDF } = window.jspdf;
    const eco = !!opcoes.economica;
    const logo = await Ficha.logoEmEscala(opcoes.logoURL, eco);
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    doc.setProperties({ title: `Folha de Redação${dados.titulo ? ' — ' + dados.titulo : ''} — Professor Barral`, author: 'Professor Barral' });
    doc.setLineHeightFactor(1.15);
    const cor = (t, c) => { const v = eco && t !== 't' && c !== C.branco ? cinza(c) : c; if (t === 'f') doc.setFillColor(...v); else if (t === 'd') doc.setDrawColor(...v); else doc.setTextColor(...v); };
    const cinza = c => { const g = Math.round(0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]); return [g, g, g]; };
    const f = (estilo, tam = 12) => { doc.setFont('helvetica', estilo); doc.setFontSize(tam); };
    const cw = W - ML - MR;

    const alunos = dados.alunos && dados.alunos.length ? dados.alunos : [null];
    let precisaVerso = false;
    alunos.forEach((al, idx) => {
      if (idx) doc.addPage();
      let y = MT;

      /* ---------- Cabeçalho colorido ---------- */
      const hB = 14;
      if (eco) { doc.setDrawColor(60); doc.setLineWidth(0.5); doc.roundedRect(ML, y, cw, hB, 3, 3, 'S'); }
      else { cor('f', C.esm); doc.roundedRect(ML, y, cw, hB, 3, 3, 'F'); cor('f', C.dou); doc.rect(ML + 3, y + hB - 1.6, cw - 6, 1.6, 'F'); }
      // logotipo sobre um selo branco (sem deformar)
      const lh = hB - 3.6, lw = lh * logo.proporcao;
      doc.setFillColor(255, 255, 255); doc.roundedRect(ML + 2, y + 1.2, lw + 3, lh + 1.2, 2, 2, 'F');
      doc.addImage(logo.url, 'PNG', ML + 3.5, y + 1.8, lw, lh, 'logo-folha', 'FAST');
      const tx = ML + 2 + lw + 3 + 4;
      f('bold', 16); doc.setTextColor(eco ? 20 : 255);
      doc.text('Professor Barral', tx, y + 6);
      f('bold', 12); if (eco) doc.setTextColor(40); else cor('t', [255, 236, 179]);
      // com observação, a frase de efeito sobe para a direita da faixa e abre espaço para as duas colunas
      const frase = `“${dados.frase}”`;
      f('bold', 16); const xFrase = tx + doc.getTextWidth('Professor Barral') + 5, wFrase = ML + cw - 3 - xFrase;
      f('bolditalic', 12);
      const flFaixa = dados.obs && wFrase > 30 ? doc.splitTextToSize(frase, wFrase) : [];
      const fraseNaFaixa = flFaixa.length > 0 && flFaixa.length <= 2;
      f('bold', 12);
      doc.text(fraseNaFaixa ? 'Folha de Redação' : 'Laboratório de Escrita — Folha de Redação', tx, y + 11);
      if (fraseNaFaixa) {
        f('bolditalic', 12); doc.setTextColor(eco ? 20 : 255);
        doc.text(flFaixa, xFrase + wFrase / 2, y + (flFaixa.length === 2 ? 5.6 : 8), { align: 'center' });
      }
      y += hB + 1.2;

      // frase de efeito
      if (!fraseNaFaixa) {
        f('bolditalic', 12);
        const fl = doc.splitTextToSize(frase, cw - 8);
        const hF = fl.length * lh12 + 1.8;
        cor('f', C.fCor); cor('d', C.cor); doc.setLineWidth(0.35);
        doc.roundedRect(ML, y, cw, hF, 2, 2, eco ? 'S' : 'FD');
        cor('t', eco ? [30, 30, 30] : C.mar);
        doc.text(fl, W / 2, y + 0.9 + 12 * PT * 0.95, { align: 'center' });
        y += hF + 1.2;
      }

      /* ---------- Dados da redação ---------- */
      const rodapeH = 7;
      const yLinhas = H - MB - rodapeH - 1.2 - LINHAS * ESPACO;   // onde começa a área de escrita
      const maxInfo = yLinhas - 1 - y;
      const pad = 1.4;
      const xVal = (rot) => { f('bold', 12); return doc.getTextWidth(rot) + 1.5; };
      // linha 1: aluno, nº, turma, entrega
      const nome = al ? al.nome : '';
      const tituloRot = 'Título da proposta: ';
      f('normal', 12);
      const larg = rot => cw - 2 * pad - xVal(rot);
      let tituloL = dados.titulo ? doc.splitTextToSize(dados.titulo, larg(tituloRot)) : [];
      if (tituloL.length > 2) { tituloL = tituloL.slice(0, 2); tituloL[1] = tituloL[1].replace(/\s*\S*$/, '') + '…'; }
      let temaL = dados.tema ? doc.splitTextToSize(dados.tema, larg('Tema/proposta: ')) : [];
      let critL = dados.criterios ? doc.splitTextToSize(dados.criterios, larg('Critérios: ')) : [];
      const fixas = 2 + tituloL.length; // aluno + gênero/turma + título
      const cabem = Math.floor((maxInfo - 2 * pad) / lh12);
      let sobra = cabem - fixas;
      const SUF = '… (continua no fim)';
      const encaixa = (l, maxW) => { f('normal', 12); let t = l; do { t = t.replace(/\s*\S*$/, ''); } while (t && doc.getTextWidth(t + SUF) > maxW); return t + SUF; };
      const cortar = (arr, n, maxW) => { if (arr.length <= n) return arr; precisaVerso = true; if (n <= 0) return []; const r = arr.slice(0, n); r[n - 1] = encaixa(r[n - 1] + ' x', maxW); return r; };
      // divide n linhas entre tema e critérios quando os dois não cabem inteiros
      const repartir = (tema, crit, n) => {
        const minC = crit && n >= 2 ? Math.min(crit, Math.max(1, Math.floor(n / 3))) : 0;
        const nT = Math.min(tema, n - minC);
        return [nT, Math.min(crit, n - nT)];
      };
      const col = dados.obs ? duasColunas(Math.max(2, cabem - 2)) : null;
      if (!col && temaL.length + critL.length > sobra) {
        sobra = Math.max(0, sobra);
        const [nT, nC] = repartir(temaL.length, critL.length, sobra);
        temaL = cortar(temaL, nT, larg('Tema/proposta: ')); critL = cortar(critL, nC, larg('Critérios: '));
        if (!temaL.length && !critL.length) precisaVerso = true;
        else if (critL.length < (dados.criterios ? 1 : 0) && temaL.length) { const u = temaL.length - 1; if (!temaL[u].endsWith(SUF)) temaL[u] = encaixa(temaL[u] + ' x', larg('Tema/proposta: ')); }
      }
      // proposta à esquerda e observação à direita, em até n linhas; escolhe a divisão que ocupa menos altura
      function duasColunas(n) {
        const vao = 5, util = cw - 2 * pad - vao;
        let melhor = null;
        for (const fr of [0.6, 0.55, 0.65, 0.5, 0.7, 0.45]) {
          const wE = util * fr, wD = util - wE;
          const esq = [[tituloRot, dados.titulo], ['Tema/proposta: ', dados.tema], ['Critérios: ', dados.criterios]]
            .map(([rot, v]) => ({ rot, recuo: xVal(rot), linhas: v ? quebrar(v, wE, xVal(rot)) : [] }));
          const obs = quebrar(dados.obs, wD, 0);
          const nE = esq.reduce((a, i) => a + i.linhas.length, 0), nD = obs.length + 1;
          const custo = 100 * (Math.max(0, nE - n) + Math.max(0, nD - n)) + Math.max(nE, nD);
          if (!melhor || custo < melhor.custo) melhor = { custo, wE, wD, esq, obs, xD: ML + pad + wE + vao };
        }
        const { wE, wD, esq } = melhor;
        const limitar = (item, max) => { item.linhas = cortar(item.linhas, max, wE - (max === 1 ? item.recuo : 0)); };
        const total = () => esq.reduce((a, i) => a + i.linhas.length, 0);
        if (total() > n) {
          limitar(esq[0], 2);
          const resto = n - esq[0].linhas.length;
          if (total() > n) { const [nT, nC] = repartir(esq[1].linhas.length, esq[2].linhas.length, resto); limitar(esq[1], nT); limitar(esq[2], nC); }
        }
        melhor.obs = cortar(melhor.obs, n - 1, wD);
        melhor.n = Math.max(total(), melhor.obs.length + 1);
        return melhor;
      }
      // quebra o texto em linhas de largura w; a primeira começa depois do rótulo (recuo)
      function quebrar(texto, w, recuo) {
        f('normal', 12);
        const out = [];
        for (const par of texto.split(/\n+/)) {
          let l = '';
          for (const p of par.trim().split(/\s+/)) {
            const t = l ? l + ' ' + p : p;
            if (doc.getTextWidth(t) <= w - (out.length ? 0 : recuo)) { l = t; continue; }
            if (l || !out.length) out.push(l);
            const partes = doc.splitTextToSize(p, w);
            out.push(...partes.slice(0, -1)); l = partes[partes.length - 1];
          }
          if (l) out.push(l);
        }
        return out;
      }
      const nLin = col ? 2 + col.n : fixas + temaL.length + critL.length;
      const hI = nLin * lh12 + 2 * pad;
      cor('f', C.fAzu); cor('d', C.azu); doc.setLineWidth(0.35);
      doc.roundedRect(ML, y, cw, hI, 2, 2, eco ? 'S' : 'FD');
      let yy = y + pad + 12 * PT * 0.95;
      const rotulo = (r, x) => { f('bold', 12); cor('t', eco ? [30, 30, 30] : C.esm); doc.text(r, x, yy); return x + doc.getTextWidth(r) + 1; };
      const valor = (v, x) => { f('normal', 12); cor('t', C.txt); doc.text(v, x, yy); };
      // aluno / nº / data
      let x = rotulo('Aluno(a):', ML + pad);
      f('bold', 12); const wData = doc.getTextWidth('Data:') + 1; f('normal', 12); const wTr = doc.getTextWidth('___/___/______');
      const xData = ML + cw - pad - wData - wTr;
      f('bold', 12); const fimNome = xData - 4 - doc.getTextWidth('Nº') - 1 - 10 - 4;
      if (nome) { f('bold', 12); cor('t', C.txt); doc.text(doc.splitTextToSize(nome, fimNome - x - 2)[0], x, yy); }
      else { doc.setDrawColor(120); doc.setLineWidth(0.25); doc.line(x, yy + 0.8, fimNome - 2, yy + 0.8); }
      x = rotulo('Nº', fimNome);
      if (al && al.numero) valor(String(al.numero), x); else { doc.setDrawColor(120); doc.line(x, yy + 0.8, x + 10, yy + 0.8); }
      x = rotulo('Data:', xData);
      valor('___/___/______', x);
      yy += lh12;
      // turma / gênero / entrega
      x = rotulo('Turma:', ML + pad); valor(dados.turma, x);
      f('normal', 12); x += doc.getTextWidth(dados.turma) + 5;
      for (const [r, v] of [['Gênero:', dados.genero], ['Entrega:', dados.entrega]]) {
        if (!v) continue;
        f('bold', 12); const wR = doc.getTextWidth(r) + 1; f('normal', 12); const wV = doc.getTextWidth(v);
        if (x + wR + wV > ML + cw - pad) continue;
        x = rotulo(r, x); valor(v, x); x += wV + 5;
      }
      yy += lh12;
      // título, tema, critérios (e observação do professor na coluna da direita)
      if (col) {
        const yCol = yy;
        for (const { rot, recuo, linhas } of col.esq) {
          if (!linhas.length) continue;
          rotulo(rot.trim(), ML + pad);
          linhas.forEach((l, i) => { if (l) valor(l, ML + pad + (i ? 0 : recuo)); yy += lh12; });
        }
        yy = yCol;
        rotulo('Observação do professor:', col.xD);
        for (const l of col.obs) { yy += lh12; valor(l, col.xD); }
        cor('d', C.azu); doc.setLineWidth(0.3);
        doc.line(col.xD - 2.5, yCol - 12 * PT * 0.8, col.xD - 2.5, y + hI - pad);
      } else for (const [rot, ls] of [[tituloRot, tituloL], ['Tema/proposta: ', temaL], ['Critérios: ', critL]]) {
        if (!ls.length) continue;
        const xv = rotulo(rot.trim(), ML + pad);
        const xs = ML + pad + xVal(rot);
        ls.forEach((l, i) => { valor(l, xs); if (i < ls.length - 1) yy += lh12; });
        yy += lh12;
        void xv;
      }
      y += hI;

      /* ---------- Área de escrita: 30 linhas numeradas, 7,5 mm, três cores ---------- */
      const xNum = ML, xLinha = ML + 9;
      for (let b = 0; b < 3; b++) {
        const fx = FAIXAS[b];
        const y0 = yLinhas + b * 10 * ESPACO;
        if (!eco) { doc.setFillColor(...fx.fundo); doc.rect(ML, y0, cw, 10 * ESPACO, 'F'); }
      }
      if (eco) { doc.setDrawColor(150); doc.setLineWidth(0.3); doc.rect(ML, yLinhas, cw, LINHAS * ESPACO, 'S'); }
      for (let i = 1; i <= LINHAS; i++) {
        const fx = FAIXAS[Math.floor((i - 1) / 10)];
        const yb = yLinhas + i * ESPACO;
        doc.setDrawColor(150, 165, 180); doc.setLineWidth(0.25);
        doc.line(xLinha, yb - 0.6, ML + cw - 2, yb - 0.6);
        f('bold', 9); doc.setTextColor(...(eco ? [70, 70, 70] : fx.num));
        doc.text(String(i), xNum + 6.2, yb - 1.4, { align: 'right' });
      }
      // margem vertical discreta
      doc.setDrawColor(...(eco ? [170, 170, 170] : [255, 160, 160])); doc.setLineWidth(0.3);
      doc.line(xLinha - 1.5, yLinhas, xLinha - 1.5, yLinhas + LINHAS * ESPACO);

      /* ---------- Rodapé colorido ---------- */
      const yR = H - MB - rodapeH;
      if (eco) { doc.setDrawColor(60); doc.setLineWidth(0.5); doc.roundedRect(ML, yR, cw, rodapeH, 2.5, 2.5, 'S'); }
      else { cor('f', C.esm); doc.roundedRect(ML, yR, cw, rodapeH, 2.5, 2.5, 'F'); cor('f', C.dou); doc.rect(ML + 3, yR, cw - 6, 1.2, 'F'); }
      f('bolditalic', 11); doc.setTextColor(eco ? 20 : 255);
      doc.text('Professor Barral, ensinando com amor e dedicação.', W / 2, yR + rodapeH / 2 + 1.6, { align: 'center' });
    });

    // verso com a proposta completa, quando ela não coube no cabeçalho
    if (precisaVerso) {
      doc.addPage();
      let y = 14;
      f('bold', 14); cor('t', C.esm); const tl = doc.splitTextToSize('Proposta completa' + (dados.titulo ? ' — ' + dados.titulo : ''), cw); doc.text(tl, ML, y); y += tl.length * 6 + 4;
      for (const [r, v] of [['Gênero: ', dados.genero], ['Tema/proposta: ', dados.tema], ['Critérios: ', dados.criterios], ['Observação do professor: ', dados.obs]]) {
        if (!v) continue;
        f('bold', 12); cor('t', C.mar); doc.text(r.trim(), ML, y); y += lh12;
        f('normal', 12); cor('t', C.txt); const l = doc.splitTextToSize(v, cw); doc.text(l, ML, y); y += l.length * lh12 + 4;
      }
    }
    const blob = new Blob([doc.output('arraybuffer')], { type: 'application/pdf' });
    return { blob, paginas: doc.getNumberOfPages(), verso: precisaVerso };
  }
  return { gerar };
})();
