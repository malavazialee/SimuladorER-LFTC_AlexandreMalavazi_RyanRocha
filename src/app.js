/*
 * app.js
 * Cola entre a interface e os módulos (parser, automato, diagrama).
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var estado = { ast: null, nfa: null, alfabeto: [], sim: null, passo: 0, timer: null };
  var svg = $('diagrama');

  function qn(arr) { return arr.length ? '{' + arr.map(function (q) { return 'q' + q; }).join(', ') + '}' : '∅'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

  function atualizarControles() {
    ['btn-lote', 'btn-iniciar', 'btn-ini', 'btn-ant', 'btn-prox', 'btn-fim', 'btn-play', 'btn-listar'].forEach(function (id) {
      $(id).disabled = !estado.nfa;
    });
    if (!estado.nfa || !estado.sim) return;
    $('btn-ini').disabled = $('btn-ant').disabled = estado.passo === 0;
    $('btn-prox').disabled = $('btn-fim').disabled = estado.passo === estado.sim.passos.length - 1;
    $('btn-play').disabled = estado.sim.passos.length <= 1;
  }

  function limparResultados() {
    estado.ast = null; estado.nfa = null; estado.alfabeto = []; estado.sim = null; estado.passo = 0;
    ['er-agrupada', 'er-alfabeto', 'er-tamanho'].forEach(function (id) { $(id).textContent = '—'; });
    ['tab-delta', 'tab-lote', 'lista-lang', 'fita', 'info-passo'].forEach(function (id) { $(id).innerHTML = ''; });
    $('resumo-lote').textContent = '';
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.removeAttribute('viewBox');
    svg.style.minWidth = ''; svg.style.height = '';
    atualizarControles();
  }

  /* ---------- modos e abas ---------- */
  document.querySelectorAll('.modo').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.modo').forEach(function (x) { x.classList.toggle('ativo', x === b); });
      $('modo-formal').classList.toggle('oculto', b.dataset.modo !== 'formal');
      var mgr = $('modo-gr'); if (mgr) mgr.classList.toggle('oculto', b.dataset.modo !== 'gr');
      $('modo-regexp').classList.toggle('oculto', b.dataset.modo !== 'regexp');
    });
  });
  function abrirAba(nome) {
    document.querySelectorAll('.aba').forEach(function (b) { b.classList.toggle('ativa', b.dataset.aba === nome); });
    ['testar', 'passo', 'tabela', 'linguagem'].forEach(function (n) { $('aba-' + n).classList.toggle('oculto', n !== nome); });
  }
  document.querySelectorAll('.aba').forEach(function (b) { b.addEventListener('click', function () { abrirAba(b.dataset.aba); }); });

  /* ---------- compilação da ER ---------- */
  function compilar() {
    var src = $('er-input').value;
    var st = $('er-status');
    pararPlay();
    try {
      estado.ast = ERParser.parse(src);
    } catch (e) {
      limparResultados();
      st.className = 'status erro';
      st.textContent = 'Erro' + (e.pos !== undefined ? ' (posição ' + (e.pos + 1) + ')' : '') + ': ' + e.message;
      return false;
    }
    st.className = 'status ok';
    st.textContent = 'Expressão válida.';
    estado.alfabeto = ERParser.alfabeto(estado.ast);
    estado.nfa = Automato.thompson(estado.ast);
    $('er-agrupada').textContent = ERParser.agrupar(estado.ast);
    $('er-alfabeto').textContent = '{' + estado.alfabeto.join(', ') + '}';
    $('er-tamanho').textContent = estado.nfa.n + ' estados / ' + estado.nfa.trans.length + ' transições';
    Diagrama.desenhar(svg, estado.nfa);
    Diagrama.destacar(svg, []);
    montarTabela();
    $('tab-lote').innerHTML = ''; $('resumo-lote').textContent = '';
    $('lista-lang').innerHTML = '';
    estado.sim = null;
    $('fita').innerHTML = ''; $('info-passo').innerHTML = '';
    estado.passo = 0;
    atualizarControles();
    return true;
  }

  /* ---------- tabela δ ---------- */
  function montarTabela() {
    var a = estado.nfa, cols = estado.alfabeto.concat([null]);
    var h = '<tr><th>δ</th>' + cols.map(function (c) { return '<th>' + (c === null ? 'ε' : esc(c)) + '</th>'; }).join('') + '</tr>';
    for (var q = 0; q < a.n; q++) {
      var marca = (q === a.start ? '→ ' : '') + (q === a.final ? '* ' : '');
      h += '<tr><td><b>' + marca + 'q' + q + '</b></td>';
      cols.forEach(function (c) {
        var d = [];
        a.trans.forEach(function (t) { if (t.from === q && t.sym === c) d.push(t.to); });
        h += '<td>' + qn(d.sort(function (x, y) { return x - y; })) + '</td>';
      });
      h += '</tr>';
    }
    $('tab-delta').innerHTML = h;
  }

  /* ---------- teste em lote ---------- */
  function testarLote() {
    if (!estado.nfa) return;
    var linhas = $('lote').value.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
    var ac = 0, h = '<tr><th>Cadeia</th><th>Resultado</th><th>Motivo</th></tr>';
    linhas.forEach(function (l) {
      var w = (l === 'ε' || l === 'λ' || l === '&') ? '' : l;
      var r = Automato.simular(estado.nfa, w);
      if (r.aceita) ac++;
      h += '<tr class="clicavel" data-w="' + esc(l) + '"><td>' + esc(l) + '</td><td><span class="badge ' +
        (r.aceita ? 'ok">aceita' : 'nao">rejeita') + '</span></td><td class="motivo">' + esc(r.motivo) + '</td></tr>';
    });
    $('tab-lote').innerHTML = h;
    $('resumo-lote').textContent = ac + ' aceita(s) e ' + (linhas.length - ac) + ' rejeitada(s) de ' + linhas.length + '. Clique em uma linha para simular passo a passo.';
    $('tab-lote').querySelectorAll('.clicavel').forEach(function (tr) {
      tr.addEventListener('click', function () { $('cadeia').value = tr.dataset.w; abrirAba('passo'); iniciarPasso(); });
    });
  }

  /* ---------- passo a passo ---------- */
  function iniciarPasso() {
    if (!estado.nfa) return;
    pararPlay();
    var v = $('cadeia').value.trim();
    var w = (v === 'ε' || v === 'λ' || v === '&') ? '' : v;
    estado.sim = Automato.simular(estado.nfa, w);
    estado.passo = 0;
    renderPasso();
  }
  function renderPasso() {
    var s = estado.sim;
    if (!s) return;
    var i = estado.passo, p = s.passos[i];
    var fita = '';
    if (s.simbolos.length === 0) fita = '<div class="celula atual">ε</div>';
    s.simbolos.forEach(function (c, k) {
      fita += '<div class="celula ' + (k < i ? 'lido' : k === i ? 'atual' : '') + '">' + esc(c) + '</div>';
    });
    $('fita').innerHTML = fita;

    var ultimo = i === s.passos.length - 1;
    var txt = '<div>Passo ' + i + ' de ' + (s.passos.length - 1) + '</div>';
    if (p.lido === null) {
      txt += '<div>Início: fecho-ε({q' + estado.nfa.start + '}) = ' + qn(p.fecho) + '</div>';
    } else {
      txt += '<div>Lendo <b>' + esc(p.lido) + '</b></div>';
      txt += '<div>mover(ativos, ' + esc(p.lido) + ') = ' + qn(p.mover) + '</div>';
      txt += '<div>fecho-ε = ' + qn(p.fecho) + '</div>';
    }
    if (ultimo) {
      txt += '<div class="veredito ' + (s.aceita ? 'ok-txt' : 'erro-txt') + '">' +
        (s.aceita ? '✔ Cadeia aceita — ' : '✘ Cadeia rejeitada — ') + esc(s.motivo) + '</div>';
    }
    $('info-passo').innerHTML = txt;
    Diagrama.destacar(svg, p.fecho, ultimo && s.aceita ? [estado.nfa.final] : []);
    atualizarControles();
  }
  function irPara(n) {
    if (!estado.sim) { iniciarPasso(); if (!estado.sim) return; }
    estado.passo = Math.max(0, Math.min(estado.sim.passos.length - 1, n));
    renderPasso();
  }
  function pararPlay() {
    if (estado.timer) { clearInterval(estado.timer); estado.timer = null; $('btn-play').textContent = 'Reproduzir'; }
  }
  function alternarPlay() {
    if (estado.timer) return pararPlay();
    if (!estado.sim) iniciarPasso();
    if (!estado.sim || estado.sim.passos.length <= 1) return;
    if (estado.passo >= estado.sim.passos.length - 1) irPara(0);
    $('btn-play').textContent = 'Pausar';
    estado.timer = setInterval(function () {
      if (estado.passo >= estado.sim.passos.length - 1) return pararPlay();
      irPara(estado.passo + 1);
    }, 800);
  }

  /* ---------- linguagem ---------- */
  function listar() {
    if (!estado.nfa) return;
    var n = Math.max(0, Math.min(12, parseInt($('max-len').value, 10) || 0));
    var r = Automato.enumerar(estado.nfa, estado.alfabeto, n, 400);
    var h = r.lista.map(function (s) {
      return '<span class="chip' + (s === '' ? ' vazia' : '') + '">' + (s === '' ? 'ε' : esc(s)) + '</span>';
    }).join('');
    if (!r.lista.length) h = '<span class="dica">' + (r.truncou ? 'Nenhuma cadeia encontrada antes de atingir o limite de busca.' : 'Nenhuma cadeia de tamanho ≤ ' + n + ' pertence a L(ER).') + '</span>';
    if (r.truncou) h += '<span class="dica">Listagem incompleta: o limite de resultados ou de busca foi atingido.</span>';
    $('lista-lang').innerHTML = h;
  }

  /* ---------- exemplos e teclado ---------- */
  var sel = $('exemplos');
  sel.innerHTML = '<option value="">Escolha um exemplo…</option>' + EXEMPLOS.map(function (e, i) {
    return '<option value="' + i + '">' + esc(e.nome) + ' — ' + esc(e.er) + '</option>';
  }).join('');
  sel.addEventListener('change', function () {
    if (sel.value === '') return;
    var e = EXEMPLOS[+sel.value];
    $('er-input').value = e.er;
    $('lote').value = e.teste;
    if (compilar()) testarLote();
  });
  $('teclas').addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    var inp = $('er-input'), ini = inp.selectionStart, fim = inp.selectionEnd;
    inp.value = inp.value.slice(0, ini) + b.dataset.ins + inp.value.slice(fim);
    sel.value = '';
    inp.focus(); inp.setSelectionRange(ini + b.dataset.ins.length, ini + b.dataset.ins.length);
    compilar();
  });

  $('er-input').addEventListener('input', function () { sel.value = ''; compilar(); });
  $('btn-lote').addEventListener('click', testarLote);
  $('btn-iniciar').addEventListener('click', iniciarPasso);
  $('cadeia').addEventListener('keydown', function (e) { if (e.key === 'Enter') iniciarPasso(); });
  $('btn-prox').addEventListener('click', function () { irPara(estado.passo + 1); });
  $('btn-ant').addEventListener('click', function () { irPara(estado.passo - 1); });
  $('btn-ini').addEventListener('click', function () { irPara(0); });
  $('btn-fim').addEventListener('click', function () {
    if (!estado.sim) iniciarPasso();
    if (estado.sim) irPara(estado.sim.passos.length - 1);
  });
  $('btn-play').addEventListener('click', alternarPlay);
  $('btn-listar').addEventListener('click', listar);

  $('lote').value = EXEMPLOS[0].teste;
  $('cadeia').value = 'aabb';
  compilar();
  testarLote();
  listar();
  RegexpModo.executar();
  if (window.AppGR) window.AppGR.init();
})();
