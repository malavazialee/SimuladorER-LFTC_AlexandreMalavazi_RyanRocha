/*
 * automato.js
 * Construção de Thompson (ER -> AFND-ε), fecho-ε, simulação e enumeração.
 * Um autômato é { n, start, final, trans:[{from,to,sym}], alfabeto }.
 * sym === null representa uma transição-ε.
 */
(function (global) {
  'use strict';

  function thompson(ast) {
    var n = 0;
    var trans = [];
    function novo() { return n++; }
    function arco(a, b, s) { trans.push({ from: a, to: b, sym: s }); }

    function build(x) {
      var s, f, a, b;
      switch (x.t) {
        case 'sym':
          s = novo(); f = novo(); arco(s, f, x.v); return { s: s, f: f };
        case 'eps':
          s = novo(); f = novo(); arco(s, f, null); return { s: s, f: f };
        case 'empty':
          s = novo(); f = novo(); return { s: s, f: f }; // sem arcos
        case 'cat':
          a = build(x.l); b = build(x.r);
          arco(a.f, b.s, null);
          return { s: a.s, f: b.f };
        case 'uni':
          s = novo();
          a = build(x.l); b = build(x.r);
          f = novo();
          arco(s, a.s, null); arco(s, b.s, null);
          arco(a.f, f, null); arco(b.f, f, null);
          return { s: s, f: f };
        case 'star':
          s = novo();
          a = build(x.e);
          f = novo();
          arco(s, a.s, null); arco(s, f, null);
          arco(a.f, a.s, null); arco(a.f, f, null);
          return { s: s, f: f };
      }
    }

    var r = build(ast);
    return renumerar({ n: n, start: r.s, final: r.f, trans: trans });
  }

  // Renumera os estados em ordem de descoberta (BFS) para q0, q1, ... ficarem legíveis.
  function renumerar(a) {
    var map = {}, ordem = [], fila = [a.start];
    map[a.start] = true;
    while (fila.length) {
      var u = fila.shift();
      ordem.push(u);
      a.trans.forEach(function (t) {
        if (t.from === u && !map[t.to]) { map[t.to] = true; fila.push(t.to); }
      });
    }
    for (var i = 0; i < a.n; i++) if (ordem.indexOf(i) < 0) ordem.push(i);
    var novoId = {};
    ordem.forEach(function (old, idx) { novoId[old] = idx; });
    return {
      n: a.n,
      start: novoId[a.start],
      final: novoId[a.final],
      trans: a.trans.map(function (t) { return { from: novoId[t.from], to: novoId[t.to], sym: t.sym }; })
    };
  }

  function fechoEps(a, conjunto) {
    var vis = {}, pilha = [];
    conjunto.forEach(function (q) { vis[q] = true; pilha.push(q); });
    while (pilha.length) {
      var u = pilha.pop();
      a.trans.forEach(function (t) {
        if (t.from === u && t.sym === null && !vis[t.to]) { vis[t.to] = true; pilha.push(t.to); }
      });
    }
    return Object.keys(vis).map(Number).sort(function (x, y) { return x - y; });
  }

  function mover(a, conjunto, c) {
    var r = {};
    a.trans.forEach(function (t) {
      if (t.sym === c && conjunto.indexOf(t.from) >= 0) r[t.to] = true;
    });
    return Object.keys(r).map(Number).sort(function (x, y) { return x - y; });
  }

  function nomeEstado(a, q) {
    return (a.nomes && a.nomes[q] !== undefined) ? a.nomes[q] : ('q' + q);
  }

  function obterFinais(a) {
    if (Array.isArray(a.finals)) return a.finals;
    if (a.final !== undefined) return [a.final];
    return [];
  }

  // Simula w e devolve o rastro passo a passo + veredito com motivo.
  function simular(a, w) {
    var simbolos = Array.from(w);
    var alfa = {};
    a.trans.forEach(function (t) { if (t.sym !== null) alfa[t.sym] = true; });

    var atual = fechoEps(a, [a.start]);
    var passos = [{ pos: 0, lido: null, mover: [a.start], fecho: atual }];
    var motivo = null;

    for (var i = 0; i < simbolos.length; i++) {
      var c = simbolos[i];
      if (!alfa[c] && !motivo) {
        motivo = "o símbolo '" + c + "' (posição " + (i + 1) + ") não pertence ao alfabeto";
      }
      var m = mover(a, atual, c);
      atual = fechoEps(a, m);
      passos.push({ pos: i + 1, lido: c, mover: m, fecho: atual });
      if (atual.length === 0) {
        if (!motivo) motivo = "nenhum estado ativo após ler '" + c + "' (posição " + (i + 1) + "): não há transição possível";
        break;
      }
    }

    var finais = obterFinais(a);
    var consumiu = passos.length - 1 === simbolos.length;
    var ativosFinais = atual.filter(function (q) { return finais.indexOf(q) >= 0; });
    var aceita = consumiu && ativosFinais.length > 0;

    if (aceita) {
      motivo = 'estado final ' + ativosFinais.map(function (q) { return nomeEstado(a, q); }).join(', ') + ' pertence ao conjunto ativo final';
    } else if (!motivo) {
      var nomesFinais = finais.map(function (q) { return nomeEstado(a, q); }).join(', ');
      motivo = 'cadeia consumida, porém {' + atual.map(function (q) { return nomeEstado(a, q); }).join(', ') +
        '} não contém nenhum estado final {' + nomesFinais + '}';
    }
    return { aceita: aceita, motivo: motivo, passos: passos, simbolos: simbolos };
  }

  // Distância mínima até o final: ε custa 0 e cada símbolo custa 1.
  // A busca percorre os arcos ao contrário e prioriza os de custo zero.
  function distanciasAteFinal(a) {
    var inversas = [], dist = [], fila = {}, inicio = 0, fim = 0;
    for (var i = 0; i < a.n; i++) { inversas[i] = []; dist[i] = Infinity; }
    a.trans.forEach(function (t) {
      inversas[t.to].push({ from: t.from, custo: t.sym === null ? 0 : 1 });
    });
    var finais = obterFinais(a);
    finais.forEach(function (f) {
      dist[f] = 0;
      fila[fim++] = f;
    });
    while (inicio < fim) {
      var q = fila[inicio];
      delete fila[inicio++];
      inversas[q].forEach(function (t) {
        var d = dist[q] + t.custo;
        if (d < dist[t.from]) {
          dist[t.from] = d;
          if (t.custo === 0) fila[--inicio] = t.from;
          else fila[fim++] = t.from;
        }
      });
    }
    return dist;
  }

  // Lista L(ER/G) até o tamanho dado, em ordem de tamanho e depois lexicográfica.
  function enumerar(a, alfabeto, maxLen, limite) {
    var saida = [], dist = distanciasAteFinal(a), maxCandidatos = 50000;
    var finais = obterFinais(a);
    function podeAceitar(conjunto, restantes) {
      return conjunto.some(function (q) { return dist[q] <= restantes; });
    }
    var fronteira = [{ s: '', set: fechoEps(a, [a.start]) }];
    if (!podeAceitar(fronteira[0].set, maxLen)) return { lista: saida, truncou: false };
    for (var len = 0; len <= maxLen; len++) {
      for (var i = 0; i < fronteira.length; i++) {
        if (fronteira[i].set.some(function (q) { return finais.indexOf(q) >= 0; })) {
          // A próxima aceitação confirma que existem resultados além do limite.
          if (saida.length >= limite) return { lista: saida, truncou: true };
          saida.push(fronteira[i].s);
        }
      }
      if (len === maxLen) break;
      var prox = [];
      for (var j = 0; j < fronteira.length; j++) {
        for (var k = 0; k < alfabeto.length; k++) {
          var s2 = fechoEps(a, mover(a, fronteira[j].set, alfabeto[k]));
          if (podeAceitar(s2, maxLen - len - 1)) {
            // Interrompe antes de alocar uma fronteira acima do limite.
            if (prox.length >= maxCandidatos) return { lista: saida, truncou: true };
            prox.push({ s: fronteira[j].s + alfabeto[k], set: s2 });
          }
        }
      }
      if (!prox.length) break;
      fronteira = prox;
    }
    return { lista: saida, truncou: false };
  }

  global.Automato = { thompson: thompson, fechoEps: fechoEps, mover: mover, simular: simular, enumerar: enumerar, nomeEstado: nomeEstado, obterFinais: obterFinais };
})(window);
