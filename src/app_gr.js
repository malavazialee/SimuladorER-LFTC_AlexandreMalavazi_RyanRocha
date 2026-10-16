/*
 * app_gr.js
 * Controlador do módulo de Gramática Regular (GR).
 * Integração entre interface, gramatica.js, automato.js e diagrama.js.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var estadoGR = {
    grammar: null,
    afnd: null,
    deriv: null,
    sim: null,
    passo: 0,
    timer: null
  };

  var svgGR = $('gr-diagrama');

  function qn(arr, afnd) {
    if (!arr || !arr.length) return '∅';
    return '{' + arr.map(function (q) {
      return (afnd && afnd.nomes && afnd.nomes[q] !== undefined) ? afnd.nomes[q] : 'q' + q;
    }).join(', ') + '}';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function atualizarControlesGR() {
    ['btn-gr-lote', 'btn-gr-iniciar', 'btn-gr-ini', 'btn-gr-ant', 'btn-gr-prox', 'btn-gr-fim', 'btn-gr-play', 'btn-gr-listar'].forEach(function (id) {
      var el = $(id);
      if (el) el.disabled = !estadoGR.afnd;
    });

    if (!estadoGR.afnd || !estadoGR.deriv || !estadoGR.deriv.passos) return;
    var nPassos = estadoGR.deriv.passos.length;
    var btnIni = $('btn-gr-ini'), btnAnt = $('btn-gr-ant'), btnProx = $('btn-gr-prox'), btnFim = $('btn-gr-fim'), btnPlay = $('btn-gr-play');
    if (btnIni && btnAnt) btnIni.disabled = btnAnt.disabled = estadoGR.passo === 0;
    if (btnProx && btnFim) btnProx.disabled = btnFim.disabled = (nPassos <= 1 || estadoGR.passo >= nPassos - 1);
    if (btnPlay) btnPlay.disabled = nPassos <= 1;
  }

  function limparResultadosGR() {
    estadoGR.grammar = null; estadoGR.afnd = null; estadoGR.deriv = null; estadoGR.sim = null; estadoGR.passo = 0;
    ['gr-tipo', 'gr-vn', 'gr-vt', 'gr-s0', 'gr-tamanho'].forEach(function (id) {
      var el = $(id); if (el) el.textContent = '—';
    });
    ['gr-tab-delta', 'gr-tab-producoes', 'gr-tab-lote', 'gr-lista-lang', 'gr-fita', 'gr-info-passo'].forEach(function (id) {
      var el = $(id); if (el) el.innerHTML = '';
    });
    var res = $('gr-resumo-lote'); if (res) res.textContent = '';
    while (svgGR && svgGR.firstChild) svgGR.removeChild(svgGR.firstChild);
    if (svgGR) {
      svgGR.removeAttribute('viewBox');
      svgGR.style.minWidth = ''; svgGR.style.height = '';
    }
    atualizarControlesGR();
  }

  /* ---------- Abas do painel GR ---------- */
  function abrirAbaGR(nome) {
    document.querySelectorAll('.gr-aba').forEach(function (b) {
      b.classList.toggle('ativa', b.dataset.grAba === nome);
    });
    ['testar', 'passo', 'tabela', 'linguagem'].forEach(function (n) {
      var el = $('gr-aba-' + n);
      if (el) el.classList.toggle('oculto', n !== nome);
    });
  }
  document.querySelectorAll('.gr-aba').forEach(function (b) {
    b.addEventListener('click', function () { abrirAbaGR(b.dataset.grAba); });
  });

  /* ---------- Compilação e Análise da Gramática ---------- */
  function compilarGR() {
    var src = $('gr-input').value;
    var st = $('gr-status');
    pararPlayGR();

    try {
      estadoGR.grammar = Gramatica.parse(src);
    } catch (e) {
      limparResultadosGR();
      st.className = 'status erro';
      st.textContent = 'Erro' + (e.line !== undefined ? ' (linha ' + e.line + ')' : '') + ': ' + e.message;
      return false;
    }

    var g = estadoGR.grammar;
    var c = g.classificacao;

    if (!c.valida) {
      limparResultadosGR();
      st.className = 'status erro';
      st.textContent = 'Gramática Não Regular: ' + c.detalhes;
      var tipoEl = $('gr-tipo');
      if (tipoEl) {
        tipoEl.innerHTML = '<span class="tipo-badge invalida">' + esc(c.nome) + '</span>';
      }
      return false;
    }

    st.className = 'status ok';
    st.textContent = 'Gramática regular válida (' + c.nome + '). ' + c.detalhes;

    var badgeClass = (c.tipo === 'GLD' || c.tipo === 'GLUD') ? 'gld' : 'gle';
    $('gr-tipo').innerHTML = '<span class="tipo-badge ' + badgeClass + '">' + esc(c.nome) + '</span>';
    $('gr-vn').textContent = '{' + g.vn.join(', ') + '}';
    $('gr-vt').textContent = g.vt.length ? '{' + g.vt.join(', ') + '}' : '∅';
    $('gr-s0').textContent = g.start;

    // Converte para AFND equivalente
    estadoGR.afnd = Gramatica.converterParaAFND(g);
    $('gr-tamanho').textContent = estadoGR.afnd.n + ' estados / ' + estadoGR.afnd.trans.length + ' transições';

    // Desenha diagrama do autômato
    Diagrama.desenhar(svgGR, estadoGR.afnd);
    Diagrama.destacar(svgGR, []);

    // Monta tabelas
    montarTabelaProducoesGR();
    montarTabelaDeltaGR();

    $('gr-tab-lote').innerHTML = '';
    $('gr-resumo-lote').textContent = '';
    $('gr-lista-lang').innerHTML = '';
    estadoGR.sim = null; estadoGR.deriv = null;
    $('gr-fita').innerHTML = ''; $('gr-info-passo').innerHTML = '';
    estadoGR.passo = 0;

    atualizarControlesGR();
    return true;
  }

  /* ---------- Tabela de Produções P ---------- */
  function montarTabelaProducoesGR() {
    var g = estadoGR.grammar;
    if (!g) return;

    // Agrupa alternativas por LHS
    var porLhs = {};
    g.vn.forEach(function (v) { porLhs[v] = []; });
    g.producoes.forEach(function (p) {
      if (!porLhs[p.lhs]) porLhs[p.lhs] = [];
      porLhs[p.lhs].push(p.isEps ? 'ε' : p.rhs);
    });

    var h = '<tr><th>Variável (Vn)</th><th>Regras de Produção (P)</th><th>Tipo de Regra</th></tr>';
    g.vn.forEach(function (v) {
      var alts = porLhs[v] || [];
      var regrasFormatadas = alts.map(function (a) {
        return '<code>' + esc(v) + ' &rarr; ' + esc(a) + '</code>';
      }).join(' &nbsp;|&nbsp; ');

      var tipoTxt = v === g.start ? 'Inicial' : 'Variável auxiliar';
      h += '<tr><td><b>' + (v === g.start ? '→ ' : '') + esc(v) + '</b></td><td>' +
        regrasFormatadas + '</td><td><span class="dica">' + tipoTxt + '</span></td></tr>';
    });

    $('gr-tab-producoes').innerHTML = h;
  }

  /* ---------- Tabela δ do AFND ---------- */
  function montarTabelaDeltaGR() {
    var a = estadoGR.afnd;
    if (!a) return;

    var cols = estadoGR.grammar.vt.concat([null]);
    var h = '<tr><th>δ</th>' + cols.map(function (c) {
      return '<th>' + (c === null ? 'ε' : esc(c)) + '</th>';
    }).join('') + '</tr>';

    var finais = Automato.obterFinais(a);

    for (var q = 0; q < a.n; q++) {
      var nomeQ = Automato.nomeEstado(a, q);
      var isStart = (q === a.start);
      var isFin = (finais.indexOf(q) >= 0);
      var marca = (isStart ? '→ ' : '') + (isFin ? '* ' : '');

      h += '<tr><td><b>' + marca + esc(nomeQ) + '</b></td>';
      cols.forEach(function (c) {
        var d = [];
        a.trans.forEach(function (t) {
          if (t.from === q && t.sym === c) d.push(t.to);
        });
        h += '<td>' + qn(d.sort(function (x, y) { return x - y; }), a) + '</td>';
      });
      h += '</tr>';
    }

    $('gr-tab-delta').innerHTML = h;
  }

  /* ---------- Teste em Lote ---------- */
  function testarLoteGR() {
    if (!estadoGR.grammar || !estadoGR.afnd) return;
    var linhas = $('gr-lote').value.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
    var ac = 0;
    var h = '<tr><th>Cadeia</th><th>Resultado</th><th>Derivação Resumida / Motivo</th></tr>';

    linhas.forEach(function (l) {
      var d = Gramatica.derivar(estadoGR.grammar, l);
      if (d.aceita) ac++;

      var resumo = '';
      if (d.aceita && d.passos && d.passos.length > 0) {
        var cadeiaPassos = d.passos.map(function (p) { return p.forma; }).join(' &rArr; ');
        resumo = '<code>' + esc(cadeiaPassos) + '</code>';
      } else {
        resumo = '<span class="motivo">' + esc(d.motivo) + '</span>';
      }

      h += '<tr class="clicavel" data-w="' + esc(l) + '"><td><code>' + esc(l) + '</code></td><td><span class="badge ' +
        (d.aceita ? 'ok">aceita' : 'nao">rejeita') + '</span></td><td>' + resumo + '</td></tr>';
    });

    $('gr-tab-lote').innerHTML = h;
    $('gr-resumo-lote').textContent = ac + ' aceita(s) e ' + (linhas.length - ac) + ' rejeitada(s) de ' + linhas.length + '. Clique em uma linha para ver o passo a passo com árvore de derivação.';

    $('gr-tab-lote').querySelectorAll('.clicavel').forEach(function (tr) {
      tr.addEventListener('click', function () {
        $('gr-cadeia').value = tr.dataset.w;
        abrirAbaGR('passo');
        iniciarPassoGR();
      });
    });
  }

  /* ---------- Passo a Passo Interativo e Derivação ---------- */
  function iniciarPassoGR() {
    if (!estadoGR.grammar || !estadoGR.afnd) return;
    pararPlayGR();
    var v = $('gr-cadeia').value.trim();
    estadoGR.deriv = Gramatica.derivar(estadoGR.grammar, v);

    var w = (v === 'ε' || v === 'λ' || v === '&') ? '' : v;
    estadoGR.sim = Automato.simular(estadoGR.afnd, w);
    estadoGR.passo = 0;
    renderPassoGR();
  }

  function renderPassoGR() {
    var d = estadoGR.deriv;
    var s = estadoGR.sim;
    var afnd = estadoGR.afnd;
    if (!d || !afnd) return;

    var i = estadoGR.passo;
    var totalPassos = d.passos.length;

    // Fita de símbolos lidos
    var simbolos = Array.from(d.cadeia === 'ε' || d.cadeia === 'λ' || d.cadeia === '&' ? '' : d.cadeia);
    var fita = '';
    if (simbolos.length === 0) {
      fita = '<div class="celula atual">ε</div>';
    } else {
      simbolos.forEach(function (c, k) {
        fita += '<div class="celula ' + (k < i ? 'lido' : k === i ? 'atual' : '') + '">' + esc(c) + '</div>';
      });
    }
    $('gr-fita').innerHTML = fita;

    var txt = '';
    if (!d.aceita && (!d.passos || d.passos.length === 0)) {
      txt += '<div class="veredito erro-txt">✘ Cadeia rejeitada — ' + esc(d.motivo) + '</div>';
      $('gr-info-passo').innerHTML = txt;
      Diagrama.destacar(svgGR, []);
      atualizarControlesGR();
      return;
    }

    var p = d.passos[i];
    var ehUltimo = (i === totalPassos - 1);

    txt += '<div><b>Passo ' + i + ' de ' + (totalPassos - 1) + '</b></div>';

    // Mostra histórico de derivação até o passo atual
    var cadeiaHistorico = d.passos.slice(0, i + 1).map(function (step, idx) {
      var classe = (idx === i) ? 'style="font-weight:700;color:var(--acento)"' : '';
      return '<span ' + classe + '>' + esc(step.forma) + '</span>';
    }).join(' &rArr; ');

    txt += '<div class="deriva-passo ' + (ehUltimo && d.aceita ? 'sucesso' : '') + '">Forma sentencial: ' + cadeiaHistorico + '</div>';

    if (p.regra) {
      txt += '<div>Regra de produção aplicada: <span class="badge ok">' + esc(p.regra) + '</span></div>';
    }
    if (p.motivo) {
      txt += '<div>' + esc(p.motivo) + '</div>';
    }

    // Localiza estado ativo no autômato correspondente
    var ativos = [];
    if (s && s.passos && s.passos[i]) {
      ativos = s.passos[i].fecho || [];
      txt += '<div>Estados ativos no AFND: <code>' + qn(ativos, afnd) + '</code></div>';
    } else if (p.varAtiva) {
      var qId = afnd.nomes.indexOf(p.varAtiva);
      if (qId >= 0) ativos = [qId];
      txt += '<div>Variável ativa: <code>' + esc(p.varAtiva) + '</code></div>';
    }

    if (ehUltimo) {
      txt += '<div class="veredito ' + (d.aceita ? 'ok-txt' : 'erro-txt') + '">' +
        (d.aceita ? '✔ Cadeia gerada com sucesso pela gramática regular!' : '✘ Cadeia rejeitada — ' + esc(d.motivo)) + '</div>';
    }

    $('gr-info-passo').innerHTML = txt;

    var finais = Automato.obterFinais(afnd);
    Diagrama.destacar(svgGR, ativos, ehUltimo && d.aceita ? finais : []);
    atualizarControlesGR();
  }

  function irParaGR(n) {
    if (!estadoGR.deriv || !estadoGR.deriv.passos) {
      iniciarPassoGR();
      if (!estadoGR.deriv || !estadoGR.deriv.passos) return;
    }
    var max = Math.max(0, estadoGR.deriv.passos.length - 1);
    estadoGR.passo = Math.max(0, Math.min(max, n));
    renderPassoGR();
  }

  function pararPlayGR() {
    if (estadoGR.timer) {
      clearInterval(estadoGR.timer);
      estadoGR.timer = null;
      var btn = $('btn-gr-play');
      if (btn) btn.textContent = 'Reproduzir';
    }
  }

  function alternarPlayGR() {
    if (estadoGR.timer) return pararPlayGR();
    if (!estadoGR.deriv) iniciarPassoGR();
    if (!estadoGR.deriv || !estadoGR.deriv.passos || estadoGR.deriv.passos.length <= 1) return;

    if (estadoGR.passo >= estadoGR.deriv.passos.length - 1) irParaGR(0);
    $('btn-gr-play').textContent = 'Pausar';
    estadoGR.timer = setInterval(function () {
      if (estadoGR.passo >= estadoGR.deriv.passos.length - 1) return pararPlayGR();
      irParaGR(estadoGR.passo + 1);
    }, 850);
  }

  /* ---------- Listar Linguagem L(G) ---------- */
  function listarLinguagemGR() {
    if (!estadoGR.afnd) return;
    var n = Math.max(0, Math.min(10, parseInt($('gr-max-len').value, 10) || 0));
    var r = Automato.enumerar(estadoGR.afnd, estadoGR.grammar.vt, n, 400);

    var h = r.lista.map(function (s) {
      return '<span class="chip' + (s === '' ? ' vazia' : '') + '">' + (s === '' ? 'ε' : esc(s)) + '</span>';
    }).join('');

    if (!r.lista.length) {
      h = '<span class="dica">' + (r.truncou ? 'Nenhuma cadeia encontrada antes de atingir o limite de busca.' : 'Nenhuma cadeia de tamanho ≤ ' + n + ' pertence a L(G).') + '</span>';
    }
    if (r.truncou) {
      h += '<span class="dica">Listagem incompleta: o limite de 400 resultados foi atingido.</span>';
    }
    $('gr-lista-lang').innerHTML = h;
  }

  /* ---------- Inicialização de Eventos e Exemplos ---------- */
  function initGR() {
    var sel = $('gr-exemplos');
    if (sel && window.EXEMPLOS_GR) {
      sel.innerHTML = '<option value="">Escolha uma gramática regular de exemplo…</option>' +
        window.EXEMPLOS_GR.map(function (e, i) {
          return '<option value="' + i + '">' + esc(e.nome) + '</option>';
        }).join('');

      sel.addEventListener('change', function () {
        if (sel.value === '') return;
        var e = window.EXEMPLOS_GR[+sel.value];
        $('gr-input').value = e.gr;
        $('gr-lote').value = e.teste;
        if (compilarGR()) {
          testarLoteGR();
          listarLinguagemGR();
        }
      });
    }

    // Botões de inserção rápida
    var teclas = $('gr-teclas');
    if (teclas) {
      teclas.addEventListener('click', function (ev) {
        var b = ev.target.closest('button');
        if (!b) return;
        var inp = $('gr-input'), ini = inp.selectionStart, fim = inp.selectionEnd;
        var ins = b.dataset.ins;
        inp.value = inp.value.slice(0, ini) + ins + inp.value.slice(fim);
        if (sel) sel.value = '';
        inp.focus();
        inp.setSelectionRange(ini + ins.length, ini + ins.length);
        compilarGR();
      });
    }

    $('gr-input').addEventListener('input', function () {
      if (sel) sel.value = '';
      compilarGR();
    });

    $('btn-gr-lote').addEventListener('click', testarLoteGR);
    $('btn-gr-iniciar').addEventListener('click', iniciarPassoGR);
    $('gr-cadeia').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') iniciarPassoGR();
    });

    $('btn-gr-prox').addEventListener('click', function () { irParaGR(estadoGR.passo + 1); });
    $('btn-gr-ant').addEventListener('click', function () { irParaGR(estadoGR.passo - 1); });
    $('btn-gr-ini').addEventListener('click', function () { irParaGR(0); });
    $('btn-gr-fim').addEventListener('click', function () {
      if (!estadoGR.deriv) iniciarPassoGR();
      if (estadoGR.deriv && estadoGR.deriv.passos) irParaGR(estadoGR.deriv.passos.length - 1);
    });
    $('btn-gr-play').addEventListener('click', alternarPlayGR);
    $('btn-gr-listar').addEventListener('click', listarLinguagemGR);

    // Valores iniciais e primeiro render
    if (window.EXEMPLOS_GR && window.EXEMPLOS_GR[0]) {
      $('gr-input').value = window.EXEMPLOS_GR[0].gr;
      $('gr-lote').value = window.EXEMPLOS_GR[0].teste;
      $('gr-cadeia').value = 'aabb';
      compilarGR();
      testarLoteGR();
      listarLinguagemGR();
    }
  }

  window.AppGR = {
    init: initGR,
    compilar: compilarGR,
    testarLote: testarLoteGR,
    iniciarPasso: iniciarPassoGR
  };
})();
