/* Geração da Ficha de Correção em PDF (jsPDF, texto e formas vetoriais) */
'use strict';

const Ficha = (() => {
  const FONTES = {
    'Nunito-Regular.ttf': ['Nunito', 'normal'],
    'Nunito-Bold.ttf': ['Nunito', 'bold'],
    'Nunito-BoldItalic.ttf': ['Nunito', 'bolditalic'],
    'Nunito-ExtraBold.ttf': ['NunitoX', 'normal']
  };
  let fontesB64 = null;

  async function carregarFontes() {
    if (fontesB64) return fontesB64;
    const r = {};
    for (const nome of Object.keys(FONTES)) {
      const resp = await fetch('fonts/' + nome);
      if (!resp.ok) throw new Error('Fonte não encontrada: ' + nome);
      const buf = new Uint8Array(await resp.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      r[nome] = btoa(s);
    }
    fontesB64 = r;
    return r;
  }

  /* Paleta: colorida ou econômica (preto e branco) */
  const COR = {
    esmeralda: [0, 105, 92], azulado: [0, 150, 170], marinho: [18, 58, 110], dourado: [255, 193, 7],
    coral: [255, 90, 95], texto: [23, 33, 43], cinza: [110, 120, 130], linha: [210, 216, 222],
    fEsmeralda: [230, 245, 241], fAzulado: [229, 246, 249], fMarinho: [234, 240, 248], fDourado: [255, 246, 216],
    fCoral: [255, 239, 239], fQuente: [255, 248, 231], branco: [255, 255, 255]
  };
  const NIVEL_COR = ['coral', 'dourado', 'azulado', 'esmeralda'];

  function criarPaleta(eco) {
    return nome => {
      const c = COR[nome] || COR.texto;
      if (!eco) return c;
      if (nome === 'branco') return c;
      if (nome.startsWith('f')) return [255, 255, 255];
      if (nome === 'linha') return [170, 170, 170];
      if (nome === 'dourado') return [150, 150, 150];
      if (nome === 'cinza') return [90, 90, 90];
      return [25, 25, 25];
    };
  }

  /* Layouts: regiões em cada folha A4 */
  function layout(porFolha) {
    if (porFolha === 2) return { orient: 'landscape', regioes: [[0, 0, 148.5, 210], [148.5, 0, 148.5, 210]], k: 0.707, fk: 0.8 };
    if (porFolha === 4) return { orient: 'portrait', regioes: [[0, 0, 105, 148.5], [105, 0, 105, 148.5], [0, 148.5, 105, 148.5], [105, 148.5, 105, 148.5]], k: 0.5, fk: 0.66 };
    return { orient: 'portrait', regioes: [[0, 0, 210, 297]], k: 1, fk: 1 };
  }

  async function logoEmEscala(logoURL, eco) {
    const img = await carregarImagem(logoURL);
    const maxW = 1400;
    const k = Math.min(1, maxW / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (eco) {
      const d = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) {
        // escurece um pouco para manter legível no preto e branco
        const g = Math.min(255, 0.3 * d.data[i] + 0.59 * d.data[i + 1] + 0.11 * d.data[i + 2]);
        const v = g > 235 ? g : g * 0.75;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      }
      ctx.putImageData(d, 0, 0);
    }
    return { url: c.toDataURL('image/png'), proporcao: c.width / c.height };
  }

  /**
   * fichas: [{ aluno, serie, turma, data, genero, tema, nota, notaMax, rubrica:[{nome,nivel}], escala:[4],
   *            pontoForte, comentarios:[{n,texto}], metas:[], tarefa, checklist:[], frase,
   *            fotos:[{canvas, marcadores:[{n,x,y}] }] }]
   * opcoes: { porFolha:1|2|4, economica:bool, incluirFoto:bool, logoURL }
   */
  async function gerar(fichas, opcoes) {
    if (!window.jspdf) throw new Error('Biblioteca de PDF não carregou.');
    const { jsPDF } = window.jspdf;
    const L = layout(opcoes.porFolha || 1);
    const eco = !!opcoes.economica;
    const P = criarPaleta(eco);
    const fontes = await carregarFontes();
    const logo = await logoEmEscala(opcoes.logoURL, eco);

    const doc = new jsPDF({ orientation: L.orient, unit: 'mm', format: 'a4', compress: true });
    for (const [arq, [fam, est]] of Object.entries(FONTES)) { doc.addFileToVFS(arq, fontes[arq]); doc.addFont(arq, fam, est); }
    doc.setProperties({ title: 'Ficha de Correção de Redação — Professor Barral', author: 'Professor Barral', creator: 'Painel de Correção — Professor Barral' });
    doc.setLineHeightFactor(1.3);

    let paginaAtual = 1, regiaoIdx = -1, primeira = true;
    const k = L.k, fk = L.fk;
    const PT = 0.3528; // mm por ponto

    // estado da região atual
    let R = null; // {x,y,w,h, cx (conteúdo x), cw, y (cursor), base (limite inferior)}
    const regioesDaFicha = [];

    function proximaRegiao() {
      regiaoIdx++;
      if (regiaoIdx >= L.regioes.length) { regiaoIdx = 0; doc.addPage('a4', L.orient); paginaAtual++; }
      else if (!primeira && regiaoIdx === 0) { doc.addPage('a4', L.orient); paginaAtual++; }
      primeira = false;
      const [x, y, w, h] = L.regioes[regiaoIdx];
      const m = 9.5 * k;
      R = { x, y0: y, w, h, cx: x + m, cw: w - 2 * m, y: y + m, base: y + h - m - 8 * k, pagina: paginaAtual };
      regioesDaFicha.push(R);
      // linhas de corte entre fichas
      if (L.regioes.length > 1) {
        doc.setDrawColor(200); doc.setLineWidth(0.2); doc.setLineDashPattern([1.5, 1.5], 0);
        if (x > 0) doc.line(x, y + 4, x, y + h - 4);
        if (y > 0) doc.line(x + 4, y, x + w - 4, y);
        doc.setLineDashPattern([], 0);
      }
      rodape();
      return R;
    }
    function fonte(tam, estilo = 'normal') {
      if (estilo === 'x') doc.setFont('NunitoX', 'normal');
      else doc.setFont('Nunito', estilo);
      doc.setFontSize(tam * fk);
    }
    const alturaLinha = tam => tam * fk * PT * 1.32;
    const cor = (tipo, nome) => { const c = P(nome); if (tipo === 't') doc.setTextColor(...c); else if (tipo === 'f') doc.setFillColor(...c); else doc.setDrawColor(...c); };
    const quebrar = (txt, larg) => doc.splitTextToSize(String(txt || '').replace(/\r/g, ''), larg);

    function rodape() {
      const yR = R.y0 + R.h - 9.5 * k - 2.5 * k;
      cor('d', 'dourado'); doc.setLineWidth(0.6 * k);
      doc.line(R.cx, yR - 4.2 * k, R.cx + R.cw, yR - 4.2 * k);
      fonte(9.5, 'bolditalic'); cor('t', 'esmeralda');
      doc.text('Professor Barral, ensinando com amor e dedicação.', R.x + R.w / 2, yR + 0.6 * k, { align: 'center', baseline: 'middle' });
    }

    function cabecalhoCompleto(f) {
      const hB = 27.5 * k;
      cor('f', 'fEsmeralda'); doc.roundedRect(R.cx, R.y, R.cw, hB, 4 * k, 4 * k, 'F');
      cor('f', 'dourado'); doc.rect(R.cx + 4 * k, R.y + hB - 1.4 * k, R.cw - 8 * k, 1.4 * k, 'F');
      // logotipo sem deformar (proporção preservada)
      const lh = hB - 8 * k;
      let lw = lh * logo.proporcao;
      const maxLw = R.cw * 0.5;
      let lhF = lh; if (lw > maxLw) { lw = maxLw; lhF = lw / logo.proporcao; }
      doc.addImage(logo.url, 'PNG', R.cx + 3 * k, R.y + (hB - lhF) / 2 - 0.5 * k, lw, lhF, 'logo-barral', 'FAST');
      const tx = R.cx + 3 * k + lw + 4 * k, tw = R.cx + R.cw - tx - 3 * k;
      fonte(19, 'x'); cor('t', 'esmeralda');
      let ty = R.y + 9.5 * k;
      const nomeL = quebrar('Professor Barral', tw);
      doc.text(nomeL, tx, ty, { baseline: 'top' });
      ty += nomeL.length * alturaLinha(19) * 0.92;
      fonte(9.6, 'bold'); cor('t', 'marinho');
      const sub = quebrar('Laboratório de Escrita — Ficha de Correção de Redação', tw);
      doc.text(sub, tx, ty, { baseline: 'top' });
      R.y += hB + 3.2 * k;
      // frase motivacional em destaque
      fonte(12, 'bolditalic');
      const fl = quebrar(f.frase || '', R.cw - 26 * k);
      const hF = fl.length * alturaLinha(12) + 5.5 * k;
      cor('f', 'fCoral'); cor('d', 'coral'); doc.setLineWidth(0.5 * k);
      doc.roundedRect(R.cx, R.y, R.cw, hF, 3 * k, 3 * k, eco ? 'S' : 'FD');
      fonte(30, 'x'); cor('t', 'coral');
      doc.text('“', R.cx + 4 * k, R.y + 0.8 * k, { baseline: 'top' });
      fonte(12, 'bolditalic'); cor('t', 'marinho');
      doc.text(fl, R.cx + R.cw / 2, R.y + 2.8 * k + 0.4, { baseline: 'top', align: 'center' });
      R.y += hF + 3 * k;
    }

    function cabecalhoContinuacao(f) {
      const hB = 15 * k;
      cor('f', 'fEsmeralda'); doc.roundedRect(R.cx, R.y, R.cw, hB, 3 * k, 3 * k, 'F');
      const lh = hB - 4 * k, lw = lh * logo.proporcao;
      doc.addImage(logo.url, 'PNG', R.cx + 2 * k, R.y + 2 * k, lw, lh, 'logo-barral', 'FAST');
      const tx = R.cx + lw + 6 * k;
      fonte(11, 'x'); cor('t', 'esmeralda');
      doc.text('Professor Barral', tx, R.y + 3 * k, { baseline: 'top' });
      fonte(8.5, 'bold'); cor('t', 'marinho');
      doc.text(quebrar(`${f.aluno} — continuação da ficha`, R.cx + R.cw - tx - 2 * k)[0], tx, R.y + 3 * k + alturaLinha(11), { baseline: 'top' });
      R.y += hB + 4 * k;
    }

    function garantir(alt, f) {
      if (R.y + alt <= R.base) return false;
      proximaRegiao(); cabecalhoContinuacao(f);
      return true;
    }
    const espacoLivre = () => R.base - R.y;

    /* ---------- ícones vetoriais simples ---------- */
    function poli(pts, estilo) {
      const [x0, y0] = pts[0];
      const seg = []; for (let i = 1; i < pts.length; i++) seg.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
      doc.lines(seg, x0, y0, [1, 1], estilo, true);
    }
    function icone(tipo, x, y, s, nomeCor) {
      cor('f', nomeCor); cor('d', nomeCor); doc.setLineWidth(0.45 * k);
      const cx = x + s / 2, cy = y + s / 2;
      if (tipo === 'estrela') {
        const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.22 : s * 0.5; const a = -Math.PI / 2 + i * Math.PI / 5; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
        poli(pts, 'F');
      } else if (tipo === 'alvo') {
        doc.circle(cx, cy, s * 0.48, 'S'); doc.circle(cx, cy, s * 0.3, 'S'); doc.circle(cx, cy, s * 0.12, 'F');
      } else if (tipo === 'lapis') {
        const a = -Math.PI / 4, c = Math.cos(a), sn = Math.sin(a);
        const pt = (u, v) => [cx + u * c - v * sn, cy + u * sn + v * c];
        const L2 = s * 0.55, W = s * 0.16;
        poli([pt(-L2 + s * 0.2, -W), pt(L2, -W), pt(L2, W), pt(-L2 + s * 0.2, W)], 'F');
        poli([pt(-L2 + s * 0.2, -W), pt(-L2, 0), pt(-L2 + s * 0.2, W)], 'F');
      } else if (tipo === 'balao') {
        doc.roundedRect(x, y + s * 0.08, s, s * 0.66, s * 0.2, s * 0.2, 'F');
        poli([[x + s * 0.2, y + s * 0.7], [x + s * 0.18, y + s * 0.98], [x + s * 0.46, y + s * 0.7]], 'F');
      } else if (tipo === 'barras') {
        doc.rect(x + s * 0.05, y + s * 0.55, s * 0.22, s * 0.45, 'F');
        doc.rect(x + s * 0.39, y + s * 0.3, s * 0.22, s * 0.7, 'F');
        doc.rect(x + s * 0.73, y, s * 0.22, s, 'F');
      } else if (tipo === 'check') {
        doc.roundedRect(x, y, s, s, s * 0.18, s * 0.18, 'S');
        doc.setLineWidth(0.7 * k); doc.line(x + s * 0.2, y + s * 0.52, x + s * 0.42, y + s * 0.75); doc.line(x + s * 0.42, y + s * 0.75, x + s * 0.82, y + s * 0.25);
      } else if (tipo === 'foto') {
        doc.roundedRect(x, y + s * 0.12, s, s * 0.76, s * 0.12, s * 0.12, 'S');
        poli([[x + s * 0.12, y + s * 0.78], [x + s * 0.4, y + s * 0.45], [x + s * 0.6, y + s * 0.65], [x + s * 0.72, y + s * 0.52], [x + s * 0.9, y + s * 0.78]], 'F');
      }
    }
    const tamIcone = () => 5.2 * k * (fk / k > 1 ? Math.min(fk / k, 1.25) : 1);
    function tituloSecao(txt, ic, nomeCor, seguinte = 14 * k) {
      const s = tamIcone();
      garantir(s + 2 * k + Math.min(seguinte, R.h * 0.35), fichaAtual);
      desenharTitulo(txt, ic, nomeCor, R.cx, R.y);
      R.y += s + 1.7 * k;
    }
    function desenharTitulo(txt, ic, nomeCor, x, y) {
      const s = tamIcone();
      icone(ic, x, y, s, nomeCor);
      fonte(12.5, 'x'); cor('t', nomeCor);
      doc.text(txt, x + s + 2.5 * k, y + s / 2, { baseline: 'middle' });
    }
    function linhasCaixa(paragrafos, larg, tam, estilo) {
      fonte(tam, estilo);
      const pad = 2.5 * k;
      let linhas = [];
      paragrafos.forEach(p => { linhas = linhas.concat(quebrar(p, larg - 2 * pad)); });
      return linhas.length ? linhas : [''];
    }
    const alturaCaixa = (paragrafos, larg, tam, estilo) => linhasCaixa(paragrafos, larg, tam, estilo).length * alturaLinha(tam) + 5 * k;
    function desenharCaixa(x, y, larg, linhas, fundo, borda, tam, estilo) {
      const pad = 2.5 * k, h = linhas.length * alturaLinha(tam) + 2 * pad;
      cor('f', fundo); cor('d', borda); doc.setLineWidth(0.35 * k);
      doc.roundedRect(x, y, larg, h, 2.5 * k, 2.5 * k, eco ? 'S' : 'FD');
      fonte(tam, estilo); cor('t', 'texto');
      doc.text(linhas, x + pad, y + pad, { baseline: 'top' });
      return h;
    }
    /* Caixa de texto que pode continuar na região seguinte sem cortar nem sobrepor */
    function caixaTexto(paragrafos, fundo, borda, tam = 11, estilo = 'normal') {
      const pad = 2.5 * k, lh = alturaLinha(tam);
      const linhas = linhasCaixa(paragrafos, R.cw, tam, estilo);
      const total = linhas.length * lh + 2 * pad;
      if (total > espacoLivre() && total < R.h * 0.3) garantir(R.base - R.y + 1, fichaAtual);
      while (linhas.length) {
        let cabem = Math.floor((espacoLivre() - 2 * pad) / lh);
        if (cabem < Math.min(2, linhas.length)) { garantir(R.base - R.y + 1, fichaAtual); cabem = Math.floor((espacoLivre() - 2 * pad) / lh); }
        const parte = linhas.splice(0, Math.max(1, cabem));
        R.y += desenharCaixa(R.cx, R.y, R.cw, parte, fundo, borda, tam, estilo) + 3 * k;
      }
    }
    /* Duas caixas lado a lado (quando a página é larga e há espaço); senão, uma abaixo da outra */
    function duasCaixas(a, b) {
      const gap = 5 * k, lw = (R.cw - gap) / 2, s = tamIcone() + 1.7 * k;
      const la = linhasCaixa(a.par, lw, a.tam, a.estilo), lb = linhasCaixa(b.par, lw, b.tam, b.estilo);
      const h = Math.max(la.length * alturaLinha(a.tam), lb.length * alturaLinha(b.tam)) + 5 * k;
      fonte(12.5, 'x');
      const titulosCabem = doc.getTextWidth(a.titulo) + tamIcone() + 3 * k < lw && doc.getTextWidth(b.titulo) + tamIcone() + 3 * k < lw;
      const ha = la.length * alturaLinha(a.tam), hb = lb.length * alturaLinha(b.tam);
      const equilibradas = Math.max(ha, hb) < 28 * k || Math.max(ha, hb) / Math.max(1, Math.min(ha, hb)) < 2.2;
      if (R.cw > 150 && titulosCabem && equilibradas && h < R.h * 0.4) {
        garantir(s + h, fichaAtual);
        desenharTitulo(a.titulo, a.ic, a.cor, R.cx, R.y); desenharTitulo(b.titulo, b.ic, b.cor, R.cx + lw + gap, R.y);
        R.y += s;
        // as duas caixas com a mesma altura
        const pad = 2.5 * k;
        const altas = [[la, a], [lb, b]];
        altas.forEach(([ln, o], i) => {
          const x = R.cx + i * (lw + gap);
          cor('f', o.fundo); cor('d', o.borda); doc.setLineWidth(0.35 * k);
          doc.roundedRect(x, R.y, lw, h, 2.5 * k, 2.5 * k, eco ? 'S' : 'FD');
          fonte(o.tam, o.estilo); cor('t', 'texto');
          doc.text(ln, x + pad, R.y + pad, { baseline: 'top' });
        });
        R.y += h + 3 * k;
        return;
      }
      for (const o of [a, b]) { tituloSecao(o.titulo, o.ic, o.cor, alturaCaixa(o.par, R.cw, o.tam, o.estilo)); caixaTexto(o.par, o.fundo, o.borda, o.tam, o.estilo); }
    }

    let fichaAtual = null;
    const marcasRegiao = []; // para numerar páginas de cada ficha

    for (const f of fichas) {
      fichaAtual = f;
      regioesDaFicha.length = 0;
      proximaRegiao();
      cabecalhoCompleto(f);

      /* ---------- Identificação ---------- */
      {
        const temNota = f.nota !== '' && f.nota != null;
        const larguraNota = temNota ? 28 * k : 0;
        const lw = R.cw - larguraNota - (temNota ? 3 * k : 0);
        const pad = 3 * k;
        const rotW = 27 * fk;
        const meia = (lw - 2 * pad) / 2;
        const cheia = lw - 2 * pad;
        // só aparece o que o professor preencheu
        const linhasInfo = [[['Aluno(a)', f.aluno, cheia]], f.data ? [['Turma/ano', f.turma, meia], ['Data', f.data, meia]] : [['Turma/ano', f.turma, cheia]]];
        if (f.titulo) linhasInfo.push([['Título', f.titulo, cheia]]);
        if (f.genero) linhasInfo.push([['Gênero textual', f.genero, cheia]]);
        if (f.tema) linhasInfo.push([['Tema/proposta', f.tema, cheia]]);
        const lh = alturaLinha(10.5);
        const prep = linhasInfo.map((cel, ci) => cel.map(([r, v, larg], j) => {
          fonte(9.5, 'bold'); const rw = j === 0 ? rotW : doc.getTextWidth(r + ':') + 2.5 * k;
          fonte(10.5, r === 'Aluno(a)' ? 'bold' : 'normal');
          return { r, rw, l: quebrar(v || '—', larg - rw - 1.5 * k) };
        }));
        const hI = Math.max(prep.reduce((s2, cel) => s2 + Math.max(...cel.map(c => c.l.length)) * lh + 1.2 * k, 0) + 2 * pad - 1.2 * k, temNota ? 27 * k : 0);
        garantir(Math.min(hI, R.base - R.y), f);
        cor('f', 'fAzulado'); cor('d', 'azulado'); doc.setLineWidth(0.35 * k);
        doc.roundedRect(R.cx, R.y, lw, hI, 2.5 * k, 2.5 * k, eco ? 'S' : 'FD');
        let yy = R.y + pad;
        for (const cel of prep) {
          cel.forEach((c, j) => {
            const x = R.cx + pad + j * meia;
            fonte(9.5, 'bold'); cor('t', 'azulado');
            doc.text(c.r + ':', x, yy + 0.3, { baseline: 'top' });
            fonte(10.5, c.r === 'Aluno(a)' ? 'bold' : 'normal'); cor('t', 'texto');
            doc.text(c.l, x + c.rw, yy, { baseline: 'top' });
          });
          yy += Math.max(...cel.map(c => c.l.length)) * lh + 1.2 * k;
        }
        if (temNota) {
          const nx = R.cx + R.cw - larguraNota, cxN = nx + larguraNota / 2, cyN = R.y + hI / 2;
          const rN = Math.min(larguraNota / 2, hI / 2) - 0.5;
          cor('f', 'dourado'); cor('d', 'dourado');
          if (eco) { doc.setLineWidth(0.8 * k); cor('d', 'texto'); doc.circle(cxN, cyN, rN, 'S'); } else doc.circle(cxN, cyN, rN, 'F');
          fonte(7.5, 'bold'); cor('t', 'marinho');
          doc.text('NOTA', cxN, cyN - rN * 0.5, { align: 'center', baseline: 'middle' });
          fonte(17, 'x');
          doc.text(String(f.nota).replace('.', ','), cxN, cyN + 0.3 * k, { align: 'center', baseline: 'middle' });
          if (f.notaMax) { fonte(7.5, 'bold'); doc.text('de ' + String(f.notaMax).replace('.', ','), cxN, cyN + rN * 0.55, { align: 'center', baseline: 'middle' }); }
        }
        R.y += hI + 3.2 * k;
      }

      /* ---------- Rubrica visual ---------- */
      if (f.rubrica && f.rubrica.length) {
        tituloSecao('Como está o seu texto', 'barras', 'marinho', 40 * k);
        const colNome = R.cw * (R.cw > 150 ? 0.37 : 0.42), colW = (R.cw - colNome) / 4;
        const desenharCab = () => {
          let tc = 8;
          fonte(tc, 'bold');
          const maiorPalavra = () => Math.max(...f.escala.flatMap(e => e.split(/\s+/)).map(w => doc.getTextWidth(w)));
          while (tc > 5.5 && maiorPalavra() > colW - 1.5 * k) { tc -= 0.5; fonte(tc, 'bold'); }
          const linhasCab = f.escala.map(e => quebrar(e, colW - 1.5 * k));
          const hC = Math.max(...linhasCab.map(l => l.length)) * alturaLinha(tc) + 1.8 * k;
          f.escala.forEach((e, i) => {
            cor('f', NIVEL_COR[i]);
            const x = R.cx + colNome + i * colW;
            if (!eco) { doc.setGState && doc.setGState(new doc.GState({ opacity: 0.22 })); doc.roundedRect(x + 0.6 * k, R.y, colW - 1.2 * k, hC, 1.6 * k, 1.6 * k, 'F'); doc.setGState && doc.setGState(new doc.GState({ opacity: 1 })); }
            else { cor('d', 'linha'); doc.roundedRect(x + 0.6 * k, R.y, colW - 1.2 * k, hC, 1.6 * k, 1.6 * k, 'S'); }
            cor('t', 'marinho');
            doc.text(linhasCab[i], x + colW / 2, R.y + 0.9 * k, { align: 'center', baseline: 'top' });
          });
          R.y += hC + 1 * k;
        };
        desenharCab();
        for (const item of f.rubrica) {
          fonte(9.4, 'bold');
          const ln = quebrar(item.nome, colNome - 3 * k);
          const hL = Math.max(ln.length * alturaLinha(9.4) + 1.4 * k, 5.4 * k);
          if (garantir(hL + 1, f)) desenharCab();
          cor('d', 'linha'); doc.setLineWidth(0.25 * k);
          doc.line(R.cx, R.y + hL, R.cx + R.cw, R.y + hL);
          fonte(9.4, 'bold'); cor('t', 'texto');
          doc.text(ln, R.cx + 1.5 * k, R.y + 1 * k, { baseline: 'top' });
          for (let i = 0; i < 4; i++) {
            const cx = R.cx + colNome + i * colW + colW / 2, cy = R.y + hL / 2, r = Math.min(2.7 * k * (fk / k), hL / 2 - 0.6);
            if (item.nivel === i) {
              cor('f', NIVEL_COR[i]); cor('d', NIVEL_COR[i]);
              if (eco) { doc.setFillColor(60); }
              doc.circle(cx, cy, r, 'F');
              doc.setDrawColor(255); doc.setLineWidth(0.7 * k);
              doc.line(cx - r * 0.5, cy, cx - r * 0.12, cy + r * 0.42); doc.line(cx - r * 0.12, cy + r * 0.42, cx + r * 0.52, cy - r * 0.38);
              if (item.antes === i) { cor('d', 'marinho'); doc.setLineWidth(0.45 * k); doc.setLineDashPattern([0.8 * k, 0.6 * k], 0); doc.circle(cx, cy, r + 0.9 * k, 'S'); doc.setLineDashPattern([], 0); }
            } else if (item.antes === i) {
              cor('d', 'marinho'); doc.setLineWidth(0.45 * k); doc.setLineDashPattern([0.8 * k, 0.6 * k], 0); doc.circle(cx, cy, r * 0.85, 'S'); doc.setLineDashPattern([], 0);
            } else {
              cor('d', 'linha'); doc.setLineWidth(0.35 * k); doc.circle(cx, cy, r * 0.55, 'S');
            }
          }
          R.y += hL;
        }
        if (f.rubrica.every(r => r.nivel == null)) { fonte(8.5, 'normal'); cor('t', 'cinza'); doc.text('Rubrica ainda não preenchida.', R.cx, R.y + 1.5 * k, { baseline: 'top' }); R.y += alturaLinha(8.5); }
        else if (f.rubrica.some(r => r.antes != null)) {
          const subiram = f.rubrica.filter(r => r.nivel != null && r.antes != null && r.nivel > r.antes).length;
          const legenda = `Círculo tracejado = sua redação anterior${f.tituloAnterior ? ` ("${f.tituloAnterior}")` : ''}.` + (subiram ? ` Você subiu em ${subiram} ${subiram === 1 ? 'critério' : 'critérios'}!` : '');
          fonte(8.5, 'bold'); cor('t', 'marinho');
          const lg = quebrar(legenda, R.cw);
          garantir(lg.length * alturaLinha(8.5) + 2 * k, f);
          doc.text(lg, R.cx, R.y + 1.3 * k, { baseline: 'top' }); R.y += lg.length * alturaLinha(8.5) + 1.3 * k;
        }
        R.y += 3.2 * k;
      }

      /* ---------- Selos de conquista ---------- */
      if (f.selos && f.selos.length) {
        const s = tamIcone() * 0.8, hS = s + 2.4 * k, gap = 2.5 * k;
        fonte(9.5, 'x');
        const larg = f.selos.map(t => doc.getTextWidth(t) + s + 6 * k);
        let x = R.cx;
        garantir(hS + 2 * k, f);
        f.selos.forEach((t, i) => {
          if (x + larg[i] > R.cx + R.cw && x > R.cx) { x = R.cx; R.y += hS + 1.5 * k; garantir(hS, f); }
          cor('f', 'fDourado'); cor('d', 'dourado'); doc.setLineWidth(0.6 * k);
          doc.roundedRect(x, R.y, larg[i], hS, hS / 2, hS / 2, eco ? 'S' : 'FD');
          icone('estrela', x + 2.2 * k, R.y + (hS - s) / 2, s, eco ? 'texto' : 'dourado');
          fonte(9.5, 'x'); cor('t', 'marinho');
          doc.text(t, x + s + 3.6 * k, R.y + hS / 2, { baseline: 'middle' });
          x += larg[i] + gap;
        });
        R.y += hS + 3.2 * k;
      }

      /* ---------- O que já funciona + Metas ---------- */
      const metas = (f.metas || []).filter(m => m && m.trim());
      duasCaixas(
        { titulo: 'O que já funciona no seu texto', ic: 'estrela', cor: 'esmeralda', par: [f.pontoForte || '—'], fundo: 'fEsmeralda', borda: 'esmeralda', tam: 10.5, estilo: 'normal' },
        { titulo: metas.length === 2 ? 'Suas duas metas para a próxima versão' : 'Sua meta para a próxima versão', ic: 'alvo', cor: 'azulado',
          par: metas.length ? metas.map((m, i) => `Meta ${i + 1}: ${m}`) : ['—'], fundo: 'fMarinho', borda: 'azulado', tam: 10.5, estilo: 'bold' });

      /* ---------- Comentários numerados ---------- */
      if (f.comentarios && f.comentarios.length) {
        tituloSecao('Comentários sobre a sua redação', 'balao', 'coral');
        const rC = 2.9 * k * Math.max(1, fk / k * 0.9), recuo = 2 * rC + 3 * k;
        for (const c of f.comentarios) {
          // 1ª linha em negrito: onde está (linha) e o trecho escrito/forma correta
          const cab = [c.linha ? `Linha ${c.linha}` : '', c.escrito ? `Você escreveu “${c.escrito}”${c.correto ? `. Forma correta: “${c.correto}”` : ''}` : ''].filter(Boolean).join(' · ');
          fonte(10, 'bold');
          let ln = cab ? quebrar(cab, R.cw - recuo - 1).map(t => ({ t, b: true })) : [];
          fonte(10, 'normal');
          if (c.texto) ln = ln.concat(quebrar(c.texto, R.cw - recuo - 1).map(t => ({ t, b: false })));
          const lh = alturaLinha(10);
          let primeiroPedaco = true;
          while (ln.length) {
            let cabem = Math.floor((espacoLivre() - 1.5 * k) / lh);
            if (cabem < Math.min(2, ln.length)) { garantir(R.base - R.y + 1, f); cabem = Math.floor((espacoLivre() - 1.5 * k) / lh); }
            const parte = ln.splice(0, Math.max(1, cabem));
            if (primeiroPedaco) {
              cor('f', 'coral'); if (eco) doc.setFillColor(40);
              doc.circle(R.cx + rC, R.y + rC - 0.4, rC, 'F');
              fonte(9.5, 'x'); doc.setTextColor(255);
              doc.text(String(c.n), R.cx + rC, R.y + rC - 0.3, { align: 'center', baseline: 'middle' });
            }
            parte.forEach((p, j) => { fonte(10, p.b ? 'bold' : 'normal'); cor('t', p.b ? 'marinho' : 'texto'); doc.text(p.t, R.cx + recuo, R.y + j * lh, { baseline: 'top' }); });
            R.y += Math.max(parte.length * lh, primeiroPedaco ? 2 * rC : 0) + 1.4 * k;
            primeiroPedaco = false;
          }
        }
        R.y += 2 * k;
      }

      /* ---------- Raio-X dos erros ---------- */
      if (f.raioX && f.raioX.length) {
        const lh = alturaLinha(9.5), pill = 34 * k * Math.max(1, fk / k * 0.9);
        tituloSecao('Raio-X da sua redação', 'barras', 'azulado', f.raioX.length * (lh + 1.6 * k));
        const temAntes = f.raioX.some(r => r.antes != null);
        for (const r of f.raioX) {
          const qtd = r.elogio ? `${r.n} ${r.n === 1 ? 'elogio' : 'elogios'}` : `${r.n} ${r.n === 1 ? 'vez' : 'vezes'}`;
          const onde = r.linhas.length ? ` · ${r.linhas.length === 1 ? 'linha' : 'linhas'} ${r.linhas.join(', ')}` : '';
          const antes = !r.elogio && temAntes && r.antes != null ? ` · na redação anterior: ${r.antes}` : '';
          fonte(9.5, 'normal');
          const ln = quebrar(qtd + onde + antes, R.cw - pill - 3 * k);
          const h = Math.max(ln.length * lh, lh + 0.6 * k) + 1.4 * k;
          garantir(h, f);
          const rgb = eco ? [60, 60, 60] : [1, 3, 5].map(j => parseInt(r.cor.slice(j, j + 2), 16));
          doc.setFillColor(...rgb);
          doc.roundedRect(R.cx, R.y - 0.3 * k, pill, lh + 0.6 * k, (lh + 0.6 * k) / 2, (lh + 0.6 * k) / 2, 'F');
          fonte(8.6, 'bold'); doc.setTextColor(255);
          doc.text(quebrar(r.rot, pill - 2 * k)[0], R.cx + pill / 2, R.y + lh / 2, { align: 'center', baseline: 'middle' });
          fonte(9.5, 'normal'); cor('t', 'texto');
          doc.text(ln, R.cx + pill + 3 * k, R.y, { baseline: 'top' });
          R.y += h;
        }
        R.y += 2.2 * k;
      }

      /* ---------- Tarefa de reescrita ---------- */
      tituloSecao('Sua tarefa de reescrita', 'lapis', 'marinho', alturaCaixa([f.tarefa || '—'], R.cw, 10.5, 'normal'));
      caixaTexto([f.tarefa || '—'], 'fDourado', 'dourado', 10.5);

      /* ---------- Checklist (duas colunas quando há espaço) ---------- */
      if (f.checklist && f.checklist.length) {
        const q = 3.5 * k * Math.max(1, fk / k * 0.85);
        const colunas = R.cw > 120 ? 2 : 1, gap = 5 * k, cw = (R.cw - gap * (colunas - 1)) / colunas;
        const itens = f.checklist.map(t => { fonte(9.5, 'normal'); return quebrar(t, cw - q - 3.5 * k); });
        let hTotal = 0; for (let i = 0; i < itens.length; i += colunas) hTotal += Math.max(...itens.slice(i, i + colunas).map(ln => Math.max(ln.length * alturaLinha(9.5), q))) + 1.2 * k;
        tituloSecao('Antes de entregar a reescrita, confira:', 'check', 'esmeralda', hTotal);
        for (let i = 0; i < itens.length; i += colunas) {
          const linha = itens.slice(i, i + colunas);
          const h = Math.max(...linha.map(ln => Math.max(ln.length * alturaLinha(9.5), q))) + 1.2 * k;
          garantir(h, f);
          linha.forEach((ln, j) => {
            const x = R.cx + j * (cw + gap);
            cor('d', 'esmeralda'); doc.setLineWidth(0.45 * k);
            doc.roundedRect(x + 0.5, R.y + 0.2, q, q, 0.8 * k, 0.8 * k, 'S');
            fonte(9.5, 'normal'); cor('t', 'texto');
            doc.text(ln, x + q + 3 * k, R.y, { baseline: 'top' });
          });
          R.y += h;
        }
        R.y += 3 * k;
      }

      /* ---------- Meu treino ---------- */
      if (f.treinos && f.treinos.length) {
        const lh = alturaLinha(9.8), pauta = 7.2 * k;
        const linhaPauta = () => { garantir(pauta, f); cor('d', 'linha'); doc.setLineWidth(0.3 * k); doc.line(R.cx + 5 * k, R.y + pauta - 1.2 * k, R.cx + R.cw, R.y + pauta - 1.2 * k); R.y += pauta; };
        tituloSecao('Meu treino', 'lapis', 'esmeralda', 30 * k);
        fonte(9, 'normal'); cor('t', 'cinza');
        const sub = quebrar('Exercícios escolhidos a partir dos pontos marcados na sua redação. Responda aqui ou no caderno.', R.cw);
        doc.text(sub, R.cx, R.y, { baseline: 'top' }); R.y += sub.length * alturaLinha(9) + 2 * k;
        f.treinos.forEach((t, ti) => {
          const rot = (typeof tipoErro === 'function' && tipoErro(t.tipo)) ? tipoErro(t.tipo).rot : t.tipo;
          fonte(10, 'bold');
          const cab = quebrar(`Treino ${ti + 1} · ${rot}: ${t.instrucao}`, R.cw);
          garantir(cab.length * lh + (t.itens.length ? lh + pauta : 2 * pauta), f);
          cor('t', 'esmeralda'); doc.text(cab, R.cx, R.y, { baseline: 'top' }); R.y += cab.length * lh + 1.2 * k;
          t.itens.forEach((it, j) => {
            fonte(9.8, 'normal');
            const ln = quebrar(it, R.cw - 6 * k);
            garantir(ln.length * lh + (t.linhas ? pauta : 0) + 0.8 * k, f);
            cor('t', 'texto');
            fonte(9.8, 'bold'); doc.text(String.fromCharCode(97 + j) + ')', R.cx, R.y, { baseline: 'top' });
            fonte(9.8, 'normal'); doc.text(ln, R.cx + 5 * k, R.y, { baseline: 'top' });
            R.y += ln.length * lh + 1 * k;
            for (let q = 0; q < (t.linhas || 0); q++) linhaPauta();
          });
          for (let q = 0; q < (t.linhasFinal || 0); q++) linhaPauta();
          R.y += 3 * k;
        });
      }

      /* ---------- Foto com marcadores ---------- */
      if (opcoes.incluirFoto && f.fotos && f.fotos.length) {
        f.fotos.forEach((ft, idx) => {
          const prop = ft.canvas.width / ft.canvas.height;
          const minH = (R.base - (R.y + 0)) * 1;
          // se sobrar pouco espaço, começa em nova região
          const hDesejada = Math.min(R.cw / prop, R.h * 0.78);
          if (espacoLivre() < Math.min(hDesejada, R.h * 0.45) + 10 * k) { proximaRegiao(); cabecalhoContinuacao(f); }
          tituloSecao(f.fotos.length > 1 ? `Sua redação com os marcadores (página ${idx + 1})` : 'Sua redação com os marcadores', 'foto', 'azulado');
          let h = Math.min(espacoLivre() - 2 * k, R.cw / prop), w = h * prop;
          if (w > R.cw) { w = R.cw; h = w / prop; }
          const x = R.cx + (R.cw - w) / 2, y = R.y;
          const jpg = ft.canvas.toDataURL('image/jpeg', 0.86);
          doc.addImage(jpg, 'JPEG', x, y, w, h, undefined, 'FAST');
          cor('d', 'linha'); doc.setLineWidth(0.3 * k); doc.rect(x, y, w, h, 'S');
          const rM = Math.max(2.6 * k, Math.min(w, h) * 0.025);
          for (const mk of ft.marcadores) {
            const px = x + mk.x * w, py = y + mk.y * h;
            doc.setFillColor(255, 255, 255); doc.circle(px, py, rM + 0.45 * k, 'F');
            cor('f', 'coral'); if (eco) doc.setFillColor(30);
            doc.circle(px, py, rM, 'F');
            fonte(Math.max(6, rM / PT / fk * 1.05), 'x'); doc.setTextColor(255);
            doc.text(String(mk.n), px, py + 0.1, { align: 'center', baseline: 'middle' });
          }
          R.y += h + 5 * k;
        });
      }

      // numeração das partes da ficha quando ela ocupa mais de uma região
      if (regioesDaFicha.length > 1) {
        const total = regioesDaFicha.length;
        regioesDaFicha.forEach((rg, i) => marcasRegiao.push({ rg: { ...rg }, txt: `${i + 1}/${total}` }));
      }
    }

    // escreve "1/2", "2/2"... no canto do rodapé
    const paginaFinal = doc.internal.getCurrentPageInfo().pageNumber;
    for (const { rg, txt } of marcasRegiao) {
      doc.setPage(rg.pagina);
      fonte(8, 'bold'); doc.setTextColor(...P('cinza'));
      doc.text(txt, rg.x + rg.w - 9.5 * k, rg.y0 + rg.h - 9.5 * k - 2.5 * k + 0.6 * k, { align: 'right', baseline: 'middle' });
    }
    doc.setPage(paginaFinal);

    const buf = doc.output('arraybuffer');
    const blob = new Blob([buf], { type: 'application/pdf' });
    if (!blob.size) throw new Error('PDF vazio');
    return { blob, paginas: doc.getNumberOfPages() };
  }

  /* Prévia fiel: desenha as páginas do próprio PDF gerado (pdf.js) */
  async function previa(blob, alvo, larguraMax) {
    alvo.innerHTML = '';
    if (!window.pdfjsLib) { alvo.innerHTML = '<p class="dica">A prévia não pôde ser exibida neste aparelho, mas o PDF foi gerado normalmente.</p>'; return; }
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (let i = 1; i <= pdf.numPages; i++) {
      const pg = await pdf.getPage(i);
      const v0 = pg.getViewport({ scale: 1 });
      const escala = (larguraMax || alvo.clientWidth || 360) / v0.width;
      const vp = pg.getViewport({ scale: escala * dpr });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = Math.floor(vp.width / dpr) + 'px';
      c.className = 'previa-pagina';
      c.setAttribute('aria-label', `Prévia da página ${i} de ${pdf.numPages}`);
      alvo.appendChild(c);
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    }
    return pdf.numPages;
  }

  return { gerar, previa, carregarFontes, logoEmEscala };
})();
