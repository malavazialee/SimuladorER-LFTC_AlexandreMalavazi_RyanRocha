/*
 * diagrama.js
 * Desenha o AFND-ε em SVG. O layout é por camadas: a coluna de cada estado é o
 * maior caminho a partir de q0 ignorando arcos de retorno (detectados por DFS).
 */
(function (global) {
  'use strict';

  var R = 18, DX = 92, DY = 64, NS = 'http://www.w3.org/2000/svg';

  function el(nome, attrs, texto) {
    var e = document.createElementNS(NS, nome);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function camadas(a) {
    var cor = {}, retorno = {}, ordemPos = [];
    function dfs(u) {
      cor[u] = 1;
      a.trans.forEach(function (t, i) {
        if (t.from !== u) return;
        if (cor[t.to] === 1) retorno[i] = true;
        else if (!cor[t.to]) dfs(t.to);
      });
      cor[u] = 2;
      ordemPos.push(u);
    }
    dfs(a.start);
    var camada = {};
    ordemPos.slice().reverse().forEach(function (u) { camada[u] = camada[u] || 0; });
    ordemPos.slice().reverse().forEach(function (u) {
      a.trans.forEach(function (t, i) {
        if (t.from === u && !retorno[i] && cor[t.to])
          camada[t.to] = Math.max(camada[t.to] || 0, camada[u] + 1);
      });
    });
    var max = 0;
    Object.keys(camada).forEach(function (k) { max = Math.max(max, camada[k]); });
    for (var q = 0; q < a.n; q++) if (camada[q] === undefined) camada[q] = max + 1; // inalcançáveis
    return { camada: camada, retorno: retorno };
  }

  function desenhar(svg, a) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var info = camadas(a);
    var linhas = {}, pos = {};
    for (var q = 0; q < a.n; q++) {
      var c = info.camada[q];
      linhas[c] = (linhas[c] || 0);
      pos[q] = { x: 60 + c * DX, row: linhas[c]++ };
    }
    // centraliza verticalmente cada coluna
    var maxLinhas = 0;
    Object.keys(linhas).forEach(function (k) { maxLinhas = Math.max(maxLinhas, linhas[k]); });
    for (q = 0; q < a.n; q++) {
      var col = info.camada[q];
      pos[q].y = 0 + (pos[q].row - (linhas[col] - 1) / 2) * DY;
    }

    // agrupa rótulos de arcos paralelos
    var grupos = {};
    a.trans.forEach(function (t, i) {
      var key = t.from + '>' + t.to;
      if (!grupos[key]) grupos[key] = { from: t.from, to: t.to, rotulos: [], retorno: !!info.retorno[i] };
      var r = t.sym === null ? 'ε' : t.sym;
      if (grupos[key].rotulos.indexOf(r) < 0) grupos[key].rotulos.push(r);
    });

    var defs = el('defs', {});
    var mk = el('marker', { id: 'seta', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    mk.appendChild(el('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'var(--aresta)' }));
    defs.appendChild(mk);
    svg.appendChild(defs);

    var minY = -DY / 2 - 20, maxY = DY / 2 + 20, maxX = 0;
    var gArcos = el('g', {}), gNos = el('g', {});

    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k], p = pos[g.from], d = pos[g.to];
      var span = Math.abs(info.camada[g.to] - info.camada[g.from]);
      var cx = (p.x + d.x) / 2, cy = (p.y + d.y) / 2;
      if (g.retorno) cy = Math.max(p.y, d.y) + 34 + span * 12;
      else if (span > 1) cy = Math.min(p.y, d.y) - 30 - span * 12;
      else if (p.y === d.y) cy = p.y;
      var curvo = g.retorno || span > 1;
      var ang1 = Math.atan2(cy - p.y, cx - p.x), ang2 = Math.atan2(cy - d.y, cx - d.x);
      var sx = p.x + R * Math.cos(ang1), sy = p.y + R * Math.sin(ang1);
      var ex = d.x + (R + 3) * Math.cos(ang2), ey = d.y + (R + 3) * Math.sin(ang2);
      var path = curvo
        ? 'M' + sx + ',' + sy + ' Q' + cx + ',' + (cy + (cy - (p.y + d.y) / 2)) + ' ' + ex + ',' + ey
        : 'M' + sx + ',' + sy + ' L' + ex + ',' + ey;
      gArcos.appendChild(el('path', { d: path, class: 'aresta', 'marker-end': 'url(#seta)' }));
      // posição do rótulo: ponto médio da curva (t=.5)
      var qy = curvo ? cy + (cy - (p.y + d.y) / 2) : cy;
      var lx = curvo ? 0.25 * sx + 0.5 * cx + 0.25 * ex : (sx + ex) / 2;
      var ly = curvo ? 0.25 * sy + 0.5 * qy + 0.25 * ey : (sy + ey) / 2;
      gArcos.appendChild(el('text', { x: lx, y: ly - 5, class: 'rotulo', 'text-anchor': 'middle' }, g.rotulos.join(',')));
      minY = Math.min(minY, ly - 14, curvo ? qy - 4 : 0);
      maxY = Math.max(maxY, ly + 14, curvo ? qy + 4 : 0);
    });

    var finais = Array.isArray(a.finals) ? a.finals : (a.final !== undefined ? [a.final] : []);
    for (q = 0; q < a.n; q++) {
      var P = pos[q];
      maxX = Math.max(maxX, P.x);
      // Estados isolados e colunas altas também precisam caber no viewBox.
      minY = Math.min(minY, P.y - R - 8);
      maxY = Math.max(maxY, P.y + R + 8);
      var grp = el('g', { class: 'no', 'data-q': String(q) });
      grp.appendChild(el('circle', { cx: P.x, cy: P.y, r: R }));
      if (finais.indexOf(q) >= 0) grp.appendChild(el('circle', { cx: P.x, cy: P.y, r: R - 5, class: 'interno' }));
      var label = (a.nomes && a.nomes[q] !== undefined) ? a.nomes[q] : ('q' + q);
      grp.appendChild(el('text', { x: P.x, y: P.y + 4, 'text-anchor': 'middle' }, label));
      gNos.appendChild(grp);
    }
    var S = pos[a.start];
    gArcos.appendChild(el('path', { d: 'M' + (S.x - R - 30) + ',' + S.y + ' L' + (S.x - R - 3) + ',' + S.y, class: 'aresta', 'marker-end': 'url(#seta)' }));

    svg.appendChild(gArcos);
    svg.appendChild(gNos);
    var w = maxX + 60, h = maxY - minY;
    svg.setAttribute('viewBox', '0 ' + minY + ' ' + w + ' ' + h);
    svg.style.minWidth = Math.max(w, 300) + 'px';
    svg.style.height = Math.max(h, 140) + 'px';
  }

  function destacar(svg, ativos, finalOk) {
    svg.querySelectorAll('.no').forEach(function (n) { n.classList.remove('ativo', 'aceito'); });
    (ativos || []).forEach(function (q) {
      var n = svg.querySelector('[data-q="' + q + '"]') || svg.querySelector('#no-q' + q);
      if (n) n.classList.add(finalOk && finalOk.indexOf(q) >= 0 ? 'aceito' : 'ativo');
    });
  }

  global.Diagrama = { desenhar: desenhar, destacar: destacar };
})(window);
