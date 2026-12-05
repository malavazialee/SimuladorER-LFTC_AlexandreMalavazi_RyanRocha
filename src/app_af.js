/*
 * app_af.js
 * Controlador do módulo de autômatos finitos (AFD/AFND): editor de estados e transições,
 * diagrama SVG, simulação passo a passo e em lote, tabela δ, conversão AFND -> AFD
 * e enumeração da linguagem. Usa af.js (lógica) e automato.js (simulação).
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';
  var R = 20; // raio dos estados no diagrama
  var svg = $('af-diagrama');
  var est = { af: null, A: null, sim: null, passo: 0, timer: null, editando: null, conv: null };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function setMsg(id, texto, tipo) {
    var el = $(id);
    el.className = 'status' + (tipo ? ' ' + tipo : '');
    el.textContent = texto || '';
  }
  // Lista de estados entre chaves: {q0, q1}; um único estado sai sem chaves; vazio vira ∅.
  function conjunto(A, arr) {
    if (!arr || !arr.length) return '∅';
    if (arr.length === 1) return A.nomes[arr[0]];
    return '{' + arr.map(function (q) { return A.nomes[q]; }).join(', ') + '}';
  }
  function normalizar(v) {
    v = String(v).trim();
    return (v === 'ε' || v === 'λ' || v === '&') ? '' : v;
  }

  /* ---------- diagrama SVG (estados em círculo, laços e arcos) ---------- */

  function el(nome, attrs, texto) {
    var e = document.createElementNS(NS, nome);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function ponto(cx, cy, r, a) { return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; }
  function bezier(p0, p1, p2, p3, t) {
    var u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
    };
  }

  function desenhar(A) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.removeAttribute('viewBox'); svg.removeAttribute('width'); svg.removeAttribute('height');
    if (!A || !A.n) return;

    var n = A.n;
    var raio = n === 1 ? 0 : Math.max(110, 16 * n);
    var cx = raio + 120, cy = raio + 120;
    var pos = [], ang = [];
    for (var i = 0; i < n; i++) {
      var th = -Math.PI / 2 + 2 * Math.PI * i / n;
      ang[i] = n === 1 ? -Math.PI / 2 : th;          // direção "para fora" de cada estado
      pos[i] = ponto(cx, cy, raio, th);
    }

    // agrupa as transições por par (origem, destino) e junta os símbolos num rótulo
    var grupos = {}, lista = [];
    A.trans.forEach(function (t) {
      var k = t.from + '>' + t.to;
      if (!grupos[k]) { grupos[k] = { from: t.from, to: t.to, rotulos: [] }; lista.push(grupos[k]); }
      if (grupos[k].rotulos.indexOf(t.sym) < 0) grupos[k].rotulos.push(t.sym);
    });
    lista.forEach(function (g) { g.rotulos.sort(); g.texto = g.rotulos.join(','); });

    var defs = el('defs', {});
    var mk = el('marker', { id: 'af-seta', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
    mk.appendChild(el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'seta' }));
    defs.appendChild(mk);
    svg.appendChild(defs);

    var gArcos = el('g', {}), gNos = el('g', {});
    var temLaco = {};

    lista.forEach(function (g) {
      if (g.from === g.to) {
        // laço: arco cúbico saindo e voltando ao estado, do lado de fora do círculo
        temLaco[g.from] = true;
        var a = ang[g.from], P = pos[g.from];
        var s = ponto(P.x, P.y, R, a - 0.45), e = ponto(P.x, P.y, R, a + 0.45);
        var c1 = ponto(P.x, P.y, R + 62, a - 0.6), c2 = ponto(P.x, P.y, R + 62, a + 0.6);
        var m = bezier(s, c1, c2, e, 0.5);
        gArcos.appendChild(el('path', {
          d: 'M' + s.x + ',' + s.y + ' C' + c1.x + ',' + c1.y + ' ' + c2.x + ',' + c2.y + ' ' + e.x + ',' + e.y,
          class: 'aresta', 'marker-end': 'url(#af-seta)'
        }));
        gArcos.appendChild(el('text', {
          x: m.x + 12 * Math.cos(a), y: m.y + 12 * Math.sin(a) + 4, class: 'rotulo', 'text-anchor': 'middle'
        }, g.texto));
        return;
      }
      var p = pos[g.from], d = pos[g.to];
      var dx = d.x - p.x, dy = d.y - p.y, L = Math.hypot(dx, dy);
      var ux = dx / L, uy = dy / L, nx = -uy, ny = ux; // normal à esquerda da seta
      var s2 = { x: p.x + R * ux, y: p.y + R * uy };
      var e2 = { x: d.x - (R + 4) * ux, y: d.y - (R + 4) * uy };
      var mid = { x: (s2.x + e2.x) / 2, y: (s2.y + e2.y) / 2 };
      var temVolta = grupos[g.to + '>' + g.from] !== undefined;
      var caminho, lx, ly;
      if (temVolta) {
        // ida e volta se separam: cada uma curva para um lado
        var k = 26, c = { x: mid.x + nx * 2 * k, y: mid.y + ny * 2 * k };
        caminho = 'M' + s2.x + ',' + s2.y + ' Q' + c.x + ',' + c.y + ' ' + e2.x + ',' + e2.y;
        lx = mid.x + nx * (k + 8); ly = mid.y + ny * (k + 8);
      } else {
        caminho = 'M' + s2.x + ',' + s2.y + ' L' + e2.x + ',' + e2.y;
        lx = mid.x - nx * 12; ly = mid.y - ny * 12;
      }
      gArcos.appendChild(el('path', { d: caminho, class: 'aresta', 'marker-end': 'url(#af-seta)' }));
      gArcos.appendChild(el('text', { x: lx, y: ly + 4, class: 'rotulo', 'text-anchor': 'middle' }, g.texto));
    });

    // seta de entrada no estado inicial
    if (A.start !== null) {
      var sa = n === 1 ? Math.PI : ang[A.start];
      if (temLaco[A.start] && n > 1) sa += 0.9; // evita sobrepor o laço
      var P0 = pos[A.start];
      var cauda = ponto(P0.x, P0.y, R + 38, sa), ponta = ponto(P0.x, P0.y, R + 3, sa);
      gArcos.appendChild(el('path', {
        d: 'M' + cauda.x + ',' + cauda.y + ' L' + ponta.x + ',' + ponta.y,
        class: 'aresta', 'marker-end': 'url(#af-seta)'
      }));
    }

    for (var q = 0; q < n; q++) {
      var grp = el('g', { class: 'no', 'data-q': String(q) });
      grp.appendChild(el('circle', { cx: pos[q].x, cy: pos[q].y, r: R }));
      if (A.finals.indexOf(q) >= 0) grp.appendChild(el('circle', { cx: pos[q].x, cy: pos[q].y, r: R - 5, class: 'interno' }));
      grp.appendChild(el('text', { x: pos[q].x, y: pos[q].y + 4, 'text-anchor': 'middle' }, A.nomes[q]));
      gNos.appendChild(grp);
    }

    svg.appendChild(gArcos);
    svg.appendChild(gNos);
    var W = 2 * cx, H = 2 * cy;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
  }

  function destacar(ativos, aceito) {
    svg.querySelectorAll('.no').forEach(function (n) { n.classList.remove('ativo', 'aceito'); });
    (ativos || []).forEach(function (q) {
      var n = svg.querySelector('[data-q="' + q + '"]');
      if (!n) return;
      var final = est.A && est.A.finals.indexOf(q) >= 0;
      n.classList.add(aceito && final ? 'aceito' : 'ativo');
    });
  }

  /* ---------- atualização geral após qualquer edição ---------- */

  function podeSimular() { return AF.validar(est.af).ok; }

  function pararPlay() {
    if (est.timer) { clearInterval(est.timer); est.timer = null; $('af-btn-play').textContent = 'Reproduzir'; }
  }

  function atualizar() {
    est.A = AF.paraAutomato(est.af);
    var v = AF.validar(est.af), an = AF.analisar(est.af);
    // qualquer mudança invalida simulações, lotes, conversões e listagens anteriores
    pararPlay();
    est.sim = null; est.passo = 0; est.conv = null;
    $('af-fita').innerHTML = ''; $('af-info-passo').innerHTML = '';
    $('af-tab-lote').innerHTML = ''; $('af-resumo-lote').textContent = '';
    $('af-lista-lang').innerHTML = '';
    $('af-tab-conv').innerHTML = ''; $('af-conv-resumo').textContent = '';

    renderStatus(v, an);
    renderEstados();
    renderSelects();
    renderTransicoes();
    desenhar(est.A);
    renderDelta(an);
    atualizarControles();
  }

  function renderStatus(v, an) {
    var st = $('af-status');
    if (!v.ok) {
      st.className = 'status erro';
      st.textContent = v.erros.join(' ');
    } else if (an.tipo === 'AFND') {
      st.className = 'status';
      st.textContent = 'AFND: ' + an.conflitos.length + ' situação(ões) com mais de um destino para o mesmo símbolo.';
    } else if (an.tipo === 'AFD parcial') {
      st.className = 'status ok';
      st.textContent = 'AFD parcial: ' + an.faltantes.length + ' transição(ões) ausente(s). Cadeias que caem nelas são rejeitadas.';
    } else {
      st.className = 'status ok';
      st.textContent = 'AFD completo e determinístico.';
    }

    var cls = { 'AFD': 'gld', 'AFD parcial': 'parcial', 'AFND': 'gle' }[an.tipo] || '';
    $('af-tipo').innerHTML = cls ? '<span class="tipo-badge ' + cls + '">' + esc(an.tipo) + '</span>' : '—';
    $('af-alfabeto').textContent = an.alfabeto.length ? '{' + an.alfabeto.join(', ') + '}' : '∅';
    $('af-tamanho').textContent = est.af.estados.length + ' estados / ' + est.af.transicoes.length + ' transições';
    var ini = AF.buscarEstado(est.af, est.af.inicial);
    var finais = est.af.estados.filter(function (e) { return e.final; }).map(function (e) { return e.nome; });
    $('af-resumo-estados').textContent = (ini ? 'inicial ' + ini.nome : 'sem inicial') +
      ' · finais ' + (finais.length ? '{' + finais.join(', ') + '}' : '∅');
  }

  function renderEstados() {
    var af = est.af, tab = $('af-tab-estados');
    if (!af.estados.length) {
      tab.innerHTML = '<tr><td class="motivo">Nenhum estado. Adicione um acima.</td></tr>';
      return;
    }
    var h = '<tr><th>Nome</th><th>Inicial</th><th>Final</th><th></th></tr>';
    af.estados.forEach(function (e) {
      h += '<tr>' +
        '<td><input type="text" class="nome-edit" data-acao="renomear" data-id="' + esc(e.id) + '" value="' + esc(e.nome) +
        '" maxlength="20" spellcheck="false" aria-label="Nome do estado"></td>' +
        '<td><input type="radio" name="af-inicial" data-acao="inicial" data-id="' + esc(e.id) + '"' +
        (af.inicial === e.id ? ' checked' : '') + ' aria-label="Estado inicial"></td>' +
        '<td><input type="checkbox" data-acao="final" data-id="' + esc(e.id) + '"' +
        (e.final ? ' checked' : '') + ' aria-label="Estado final"></td>' +
        '<td><button class="pequeno perigo" data-acao="rem-estado" data-id="' + esc(e.id) + '">Remover</button></td>' +
        '</tr>';
    });
    tab.innerHTML = h;
  }

  function renderSelects() {
    var opts = est.af.estados.map(function (e) {
      return '<option value="' + esc(e.id) + '">' + esc(e.nome) + '</option>';
    }).join('');
    ['af-de', 'af-para'].forEach(function (id) {
      var s = $(id), v = s.value;
      s.innerHTML = opts;
      if (v && AF.buscarEstado(est.af, v)) s.value = v;
    });
  }

  function renderTransicoes() {
    var af = est.af, tab = $('af-tab-trans');
    var ordem = {};
    af.estados.forEach(function (e, i) { ordem[e.id] = i; });
    var lista = af.transicoes.slice().sort(function (a, b) {
      return (ordem[a.de] - ordem[b.de]) || (a.simbolo < b.simbolo ? -1 : a.simbolo > b.simbolo ? 1 : 0) ||
        (ordem[a.para] - ordem[b.para]);
    });
    if (!lista.length) {
      tab.innerHTML = '<tr><td class="motivo">Nenhuma transição. Use o formulário acima.</td></tr>';
      return;
    }
    var h = '<tr><th>De</th><th>Símbolo</th><th>Para</th><th></th></tr>';
    lista.forEach(function (t) {
      h += '<tr' + (est.editando === t.id ? ' class="editando"' : '') + '>' +
        '<td>' + esc(AF.nomeEstado(af, t.de)) + '</td>' +
        '<td><code>' + esc(t.simbolo) + '</code></td>' +
        '<td>' + esc(AF.nomeEstado(af, t.para)) + '</td>' +
        '<td><button class="pequeno" data-acao="ed-trans" data-id="' + esc(t.id) + '">Editar</button> ' +
        '<button class="pequeno perigo" data-acao="rem-trans" data-id="' + esc(t.id) + '">Remover</button></td>' +
        '</tr>';
    });
    tab.innerHTML = h;
  }

  function renderDelta(an) {
    var A = est.A, alfa = an.alfabeto, tab = $('af-tab-delta');
    if (!A.n) { tab.innerHTML = ''; return; }
    if (!alfa.length) {
      tab.innerHTML = '<tr><td class="motivo">Sem transições: o alfabeto está vazio.</td></tr>';
      return;
    }
    var h = '<tr><th>δ</th>' + alfa.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>';
    for (var q = 0; q < A.n; q++) {
      var marca = (q === A.start ? '→ ' : '') + (A.finals.indexOf(q) >= 0 ? '* ' : '');
      h += '<tr><td><b>' + esc(marca + A.nomes[q]) + '</b></td>';
      alfa.forEach(function (c) {
        var d = [];
        A.trans.forEach(function (t) { if (t.from === q && t.sym === c && d.indexOf(t.to) < 0) d.push(t.to); });
        d.sort(function (x, y) { return x - y; });
        h += '<td' + (d.length > 1 ? ' class="multi"' : '') + '>' + esc(conjunto(A, d)) + '</td>';
      });
      h += '</tr>';
    }
    tab.innerHTML = h;
  }

  function atualizarControles() {
    var ok = podeSimular();
    ['af-btn-lote', 'af-btn-iniciar', 'af-btn-listar', 'af-btn-converter'].forEach(function (id) {
      $(id).disabled = !ok;
    });
    var s = est.sim, n = s ? s.passos.length : 0, i = est.passo;
    $('af-btn-ini').disabled = $('af-btn-ant').disabled = !ok || i === 0;
    $('af-btn-prox').disabled = $('af-btn-fim').disabled = !ok || (!!s && i >= n - 1);
    $('af-btn-play').disabled = !ok || (!!s && n <= 1);
  }

  /* ---------- editor de estados ---------- */

  function adicionarEstado() {
    var r = AF.adicionarEstado(est.af, $('af-novo-estado').value);
    if (!r.ok) return setMsg('af-msg-estado', r.erro, 'erro');
    $('af-novo-estado').value = '';
    atualizar();
    setMsg('af-msg-estado', 'Estado adicionado.', 'ok');
  }

  function tratarEstadosChange(ev) {
    var t = ev.target, id = t.dataset.id, acao = t.dataset.acao;
    if (!id) return;
    if (acao === 'renomear') {
      var r = AF.renomearEstado(est.af, id, t.value);
      if (!r.ok) { setMsg('af-msg-estado', r.erro, 'erro'); renderEstados(); return; }
      atualizar();
      setMsg('af-msg-estado', 'Estado renomeado.', 'ok');
    } else if (acao === 'inicial') {
      AF.definirInicial(est.af, id);
      atualizar();
      setMsg('af-msg-estado', 'Estado inicial alterado.', 'ok');
    } else if (acao === 'final') {
      AF.alternarFinal(est.af, id);
      atualizar();
    }
  }

  function tratarEstadosClick(ev) {
    var b = ev.target.closest('button');
    if (!b || b.dataset.acao !== 'rem-estado') return;
    var nome = AF.nomeEstado(est.af, b.dataset.id);
    var r = AF.removerEstado(est.af, b.dataset.id);
    cancelarEdicao();
    atualizar();
    setMsg('af-msg-estado', 'Estado "' + nome + '" removido' +
      (r.removidas ? ' junto com ' + r.removidas + ' transição(ões)' : '') + '.', 'ok');
  }

  /* ---------- editor de transições ---------- */

  function iniciarEdicao(tid) {
    var t = null;
    est.af.transicoes.forEach(function (x) { if (x.id === tid) t = x; });
    if (!t) return;
    est.editando = tid;
    $('af-de').value = t.de;
    $('af-para').value = t.para;
    $('af-simbolo').value = t.simbolo;
    $('af-add-trans').textContent = 'Salvar alteração';
    $('af-cancel-trans').classList.remove('oculto');
    $('af-titulo-trans').textContent = 'Editor de transições · editando uma transição';
    setMsg('af-msg-trans', 'Altere origem, símbolo ou destino e clique em "Salvar alteração".', '');
    renderTransicoes();
    $('af-simbolo').focus();
  }

  function cancelarEdicao() {
    est.editando = null;
    $('af-add-trans').textContent = 'Adicionar transição';
    $('af-cancel-trans').classList.add('oculto');
    $('af-titulo-trans').textContent = 'Editor de transições';
    $('af-simbolo').value = '';
  }

  function submeterTransicao() {
    var de = $('af-de').value, para = $('af-para').value;
    if (!de || !para) return setMsg('af-msg-trans', 'Adicione pelo menos um estado antes de criar transições.', 'erro');
    var p = AF.parseSimbolos($('af-simbolo').value);
    if (!p.ok) return setMsg('af-msg-trans', p.erro, 'erro');

    if (est.editando) {
      if (p.simbolos.length !== 1) return setMsg('af-msg-trans', 'Ao editar, informe um único símbolo.', 'erro');
      var r = AF.atualizarTransicao(est.af, est.editando, de, p.simbolos[0], para);
      if (!r.ok) return setMsg('af-msg-trans', r.erro, 'erro');
      cancelarEdicao();
      atualizar();
      setMsg('af-msg-trans', 'Transição alterada.', 'ok');
    } else {
      var r2 = AF.adicionarTransicoes(est.af, de, p.simbolos, para);
      if (!r2.ok) return setMsg('af-msg-trans', r2.erro, 'erro');
      var txt = r2.novas + ' transição(ões) adicionada(s).' +
        (r2.repetidas.length ? ' Já existiam: ' + r2.repetidas.join(', ') + '.' : '');
      $('af-simbolo').value = '';
      atualizar();
      setMsg('af-msg-trans', txt, 'ok');
    }
  }

  function tratarTransicoesClick(ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    var tid = b.dataset.id;
    if (b.dataset.acao === 'ed-trans') {
      iniciarEdicao(tid);
    } else if (b.dataset.acao === 'rem-trans') {
      AF.removerTransicao(est.af, tid);
      if (est.editando === tid) cancelarEdicao();
      atualizar();
      setMsg('af-msg-trans', 'Transição removida.', 'ok');
    }
  }

  /* ---------- simulação passo a passo ---------- */

  function iniciarPasso() {
    if (!podeSimular()) return;
    pararPlay();
    est.sim = AF.simular(est.af, normalizar($('af-cadeia').value));
    est.passo = 0;
    renderPasso();
  }

  function renderPasso() {
    var s = est.sim;
    if (!s) return;
    var A = est.A, i = est.passo, p = s.passos[i], ultimo = i === s.passos.length - 1;

    var fita = '';
    if (!s.simbolos.length) fita = '<div class="celula atual">ε</div>';
    s.simbolos.forEach(function (c, k) {
      fita += '<div class="celula ' + (k < i ? 'lido' : k === i ? 'atual' : '') + '">' + esc(c) + '</div>';
    });
    $('af-fita').innerHTML = fita;

    var txt = '<div>Passo ' + i + ' de ' + (s.passos.length - 1) + '</div>';
    if (p.lido === null) {
      txt += '<div>Início: estado(s) ativo(s) = ' + esc(conjunto(A, p.fecho)) + '</div>';
    } else {
      txt += '<div>Lendo <b>' + esc(p.lido) + '</b> (posição ' + p.pos + ')</div>';
      txt += '<div>δ(ativos, ' + esc(p.lido) + ') = ' + esc(conjunto(A, p.mover)) + '</div>';
      txt += '<div>Estado(s) ativo(s) agora = ' + esc(conjunto(A, p.fecho)) + '</div>';
    }
    if (ultimo) {
      txt += '<div class="veredito ' + (s.aceita ? 'ok-txt' : 'erro-txt') + '">' +
        (s.aceita ? '✔ Cadeia aceita — ' : '✘ Cadeia rejeitada — ') + esc(s.motivo) + '</div>';
    }
    $('af-info-passo').innerHTML = txt;
    destacar(p.fecho, ultimo && s.aceita);
    atualizarControles();
  }

  function irPara(n) {
    if (!est.sim) { iniciarPasso(); if (!est.sim) return; }
    est.passo = Math.max(0, Math.min(est.sim.passos.length - 1, n));
    renderPasso();
  }

  function alternarPlay() {
    if (est.timer) return pararPlay();
    if (!est.sim) iniciarPasso();
    if (!est.sim || est.sim.passos.length <= 1) return;
    if (est.passo >= est.sim.passos.length - 1) irPara(0);
    $('af-btn-play').textContent = 'Pausar';
    est.timer = setInterval(function () {
      if (est.passo >= est.sim.passos.length - 1) return pararPlay();
      irPara(est.passo + 1);
    }, 800);
  }

  /* ---------- testes em lote ---------- */

  function testarLote() {
    if (!podeSimular()) return;
    var linhas = $('af-lote').value.split('\n').map(function (l) { return l.trim(); })
      .filter(function (l) { return l !== ''; });
    var ac = 0, h = '<tr><th>Cadeia</th><th>Resultado</th><th>Motivo</th></tr>';
    linhas.forEach(function (l) {
      var r = AF.simular(est.af, normalizar(l));
      if (r.aceita) ac++;
      h += '<tr class="clicavel" data-w="' + esc(l) + '"><td>' + esc(l) + '</td><td><span class="badge ' +
        (r.aceita ? 'ok">aceita' : 'nao">rejeita') + '</span></td><td class="motivo">' + esc(r.motivo) + '</td></tr>';
    });
    $('af-tab-lote').innerHTML = h;
    $('af-resumo-lote').textContent = ac + ' aceita(s) e ' + (linhas.length - ac) + ' rejeitada(s) de ' +
      linhas.length + '. Clique em uma linha para simular passo a passo.';
  }

  /* ---------- conversão AFND -> AFD ---------- */

  function converter() {
    if (!podeSimular()) return;
    est.conv = AF.subconjuntos(est.af);
    var conv = est.conv, afd = conv.af, alfa = AF.alfabeto(est.af);
    var nomeDoEstado = function (id) {
      var e = AF.buscarEstado(afd, id);
      return e ? e.nome : '?';
    };
    $('af-conv-resumo').textContent = 'AFD equivalente com ' + afd.estados.length + ' estado(s), construído a partir de ' +
      est.af.estados.length + ' estado(s) do autômato atual. Cada estado do AFD é um conjunto de estados do original.';
    var h = '<tr><th>Estado do AFD</th><th>Final</th>' + alfa.map(function (c) { return '<th>δ(·, ' + esc(c) + ')</th>'; }).join('') + '</tr>';
    afd.estados.forEach(function (e) {
      h += '<tr><td><b>' + (e.id === afd.inicial ? '→ ' : '') + esc(e.nome) + '</b></td><td>' + (e.final ? '*' : '') + '</td>';
      alfa.forEach(function (c) {
        var t = null;
        afd.transicoes.forEach(function (x) { if (x.de === e.id && x.simbolo === c) t = x; });
        h += '<td>' + (t ? esc(nomeDoEstado(t.para)) : '∅') + '</td>';
      });
      h += '</tr>';
    });
    $('af-tab-conv').innerHTML = h;
  }

  function carregarAFD() {
    if (!est.conv) return;
    if (!confirm('Substituir o autômato atual pelo AFD gerado? (Você pode voltar com os exemplos.)')) return;
    est.af = est.conv.af;
    atualizar();
    setMsg('af-msg-estado', 'AFD equivalente carregado no editor.', 'ok');
    abrirAba('passo');
  }

  /* ---------- linguagem ---------- */

  function listar() {
    if (!podeSimular()) return;
    var n = Math.max(0, Math.min(12, parseInt($('af-max-len').value, 10) || 0));
    var r = AF.enumerar(est.af, n, 400);
    var h = r.lista.map(function (s) {
      return '<span class="chip' + (s === '' ? ' vazia' : '') + '">' + (s === '' ? 'ε' : esc(s)) + '</span>';
    }).join('');
    if (!r.lista.length) {
      h = '<span class="dica">' + (r.truncou ? 'Nenhuma cadeia encontrada antes de atingir o limite de busca.' :
        'Nenhuma cadeia de tamanho ≤ ' + n + ' é aceita.') + '</span>';
    }
    if (r.truncou) h += '<span class="dica">Listagem incompleta: o limite de resultados ou de busca foi atingido.</span>';
    $('af-lista-lang').innerHTML = h;
  }

  /* ---------- abas, exemplos e eventos ---------- */

  function abrirAba(nome) {
    document.querySelectorAll('.af-aba').forEach(function (b) {
      b.classList.toggle('ativa', b.dataset.afAba === nome);
    });
    ['testar', 'passo', 'tabela', 'conversao', 'linguagem'].forEach(function (n) {
      $('af-aba-' + n).classList.toggle('oculto', n !== nome);
    });
  }

  function init() {
    // troca de modo: o painel de autômatos aparece só quando o botão dele está ativo
    document.querySelectorAll('.modo').forEach(function (b) {
      b.addEventListener('click', function () {
        var ativo = b.dataset.modo === 'af';
        $('modo-af').classList.toggle('oculto', !ativo);
        if (!ativo) pararPlay();
      });
    });
    document.querySelectorAll('.af-aba').forEach(function (b) {
      b.addEventListener('click', function () { abrirAba(b.dataset.afAba); });
    });

    var sel = $('af-exemplos');
    sel.innerHTML = '<option value="">Carregar exemplo…</option>' + AF.EXEMPLOS.map(function (e, i) {
      return '<option value="' + i + '">' + esc(e.nome) + '</option>';
    }).join('');
    sel.addEventListener('change', function () {
      if (sel.value === '') return;
      var i = +sel.value;
      est.af = AF.exemplo(i);
      $('af-lote').value = AF.EXEMPLOS[i].testes;
      atualizar();
      testarLote();
    });

    $('af-limpar').addEventListener('click', function () {
      if (!confirm('Apagar todos os estados e transições?')) return;
      est.af = AF.novo();
      cancelarEdicao();
      sel.value = '';
      atualizar();
    });

    $('af-add-estado').addEventListener('click', adicionarEstado);
    $('af-novo-estado').addEventListener('keydown', function (e) { if (e.key === 'Enter') adicionarEstado(); });
    $('af-tab-estados').addEventListener('change', tratarEstadosChange);
    $('af-tab-estados').addEventListener('click', tratarEstadosClick);

    $('af-add-trans').addEventListener('click', submeterTransicao);
    $('af-simbolo').addEventListener('keydown', function (e) { if (e.key === 'Enter') submeterTransicao(); });
    $('af-cancel-trans').addEventListener('click', function () {
      cancelarEdicao();
      renderTransicoes();
      setMsg('af-msg-trans', 'Edição cancelada.', '');
    });
    $('af-tab-trans').addEventListener('click', tratarTransicoesClick);

    $('af-btn-lote').addEventListener('click', testarLote);
    $('af-tab-lote').addEventListener('click', function (ev) {
      var tr = ev.target.closest('tr.clicavel');
      if (!tr) return;
      $('af-cadeia').value = tr.dataset.w;
      abrirAba('passo');
      iniciarPasso();
    });

    $('af-btn-iniciar').addEventListener('click', iniciarPasso);
    $('af-cadeia').addEventListener('keydown', function (e) { if (e.key === 'Enter') iniciarPasso(); });
    $('af-btn-prox').addEventListener('click', function () { irPara(est.passo + 1); });
    $('af-btn-ant').addEventListener('click', function () { irPara(est.passo - 1); });
    $('af-btn-ini').addEventListener('click', function () { irPara(0); });
    $('af-btn-fim').addEventListener('click', function () {
      if (!est.sim) iniciarPasso();
      if (est.sim) irPara(est.sim.passos.length - 1);
    });
    $('af-btn-play').addEventListener('click', alternarPlay);

    $('af-btn-converter').addEventListener('click', converter);
    $('af-btn-carregar').addEventListener('click', carregarAFD);
    $('af-btn-listar').addEventListener('click', listar);

    // estado inicial: primeiro exemplo carregado
    est.af = AF.exemplo(0);
    $('af-lote').value = AF.EXEMPLOS[0].testes;
    $('af-cadeia').value = 'ababb';
    atualizar();
    testarLote();
    listar();
  }

  init();
})();
