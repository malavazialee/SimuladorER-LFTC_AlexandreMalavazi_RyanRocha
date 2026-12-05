/*
 * af.js
 * Modelo de autômatos finitos (AFD e AFND, sem transições-ε) para o editor de diagramas.
 * Estados têm um identificador estável (id) e um nome editável; as transições referenciam ids.
 * Este módulo não usa o DOM: edição, validação, classificação, conversão AFND -> AFD e
 * preparação para a simulação. A simulação e a enumeração reaproveitam automato.js.
 *
 * Forma do autômato:
 *   { estados: [{ id, nome, final }], inicial: id | null,
 *     transicoes: [{ id, de, simbolo, para }] }
 */
(function (global) {
  'use strict';

  var ESPECIAIS = ['ε', 'λ', '&'];

  function novo() {
    return { estados: [], transicoes: [], inicial: null };
  }

  // Próximo identificador livre com o prefixo dado (ex.: 's' -> 's1', 's2', ...).
  function proximoId(lista, prefixo) {
    var maior = 0;
    lista.forEach(function (x) {
      var k = parseInt(x.id.slice(prefixo.length), 10);
      if (k > maior) maior = k;
    });
    return prefixo + (maior + 1);
  }

  function buscarEstado(af, id) {
    for (var i = 0; i < af.estados.length; i++) {
      if (af.estados[i].id === id) return af.estados[i];
    }
    return null;
  }

  function nomeEstado(af, id) {
    var e = buscarEstado(af, id);
    return e ? e.nome : '?';
  }

  /* ---------- edição de estados ---------- */

  function nomeValido(af, nome, ignorarId) {
    var n = String(nome == null ? '' : nome).trim();
    if (!n) return { ok: false, erro: 'Informe um nome para o estado.' };
    if (n.length > 20) return { ok: false, erro: 'Use no máximo 20 caracteres no nome do estado.' };
    if (/[,{}]/.test(n)) return { ok: false, erro: 'O nome não pode conter vírgula ou chaves.' };
    var repetido = af.estados.some(function (e) { return e.id !== ignorarId && e.nome === n; });
    if (repetido) return { ok: false, erro: 'Já existe um estado chamado "' + n + '".' };
    return { ok: true, nome: n };
  }

  function adicionarEstado(af, nome) {
    var v = nomeValido(af, nome, null);
    if (!v.ok) return v;
    var id = proximoId(af.estados, 's');
    af.estados.push({ id: id, nome: v.nome, final: false });
    if (af.inicial === null) af.inicial = id; // o primeiro estado vira inicial
    return { ok: true, id: id };
  }

  function renomearEstado(af, id, nome) {
    var e = buscarEstado(af, id);
    if (!e) return { ok: false, erro: 'Estado não encontrado.' };
    var v = nomeValido(af, nome, id);
    if (!v.ok) return v;
    e.nome = v.nome;
    return { ok: true };
  }

  // Remove o estado e todas as transições que entram nele ou saem dele.
  function removerEstado(af, id) {
    var antes = af.transicoes.length;
    af.estados = af.estados.filter(function (e) { return e.id !== id; });
    af.transicoes = af.transicoes.filter(function (t) { return t.de !== id && t.para !== id; });
    if (af.inicial === id) af.inicial = null;
    return { removidas: antes - af.transicoes.length };
  }

  function definirInicial(af, id) {
    if (buscarEstado(af, id)) af.inicial = id;
  }

  function alternarFinal(af, id) {
    var e = buscarEstado(af, id);
    if (e) e.final = !e.final;
  }

  /* ---------- edição de transições ---------- */

  // Cada caractere digitado vira um símbolo: "01" e "0,1" significam 0 e 1.
  function parseSimbolos(texto) {
    var chars = Array.from(String(texto || '').replace(/[\s,]/g, ''));
    if (!chars.length) return { ok: false, erro: 'Informe ao menos um símbolo.' };
    var especial = chars.some(function (c) { return ESPECIAIS.indexOf(c) >= 0; });
    if (especial) return { ok: false, erro: 'A cadeia vazia (ε) não é usada aqui: AFD e AFND não têm transições-ε.' };
    var uniq = [];
    chars.forEach(function (c) { if (uniq.indexOf(c) < 0) uniq.push(c); });
    return { ok: true, simbolos: uniq };
  }

  function existeTransicao(af, de, simbolo, para, ignorarId) {
    return af.transicoes.some(function (t) {
      return t.id !== ignorarId && t.de === de && t.simbolo === simbolo && t.para === para;
    });
  }

  // Adiciona uma transição por símbolo. Transições iguais já existentes são ignoradas.
  function adicionarTransicoes(af, de, simbolos, para) {
    if (!buscarEstado(af, de) || !buscarEstado(af, para)) {
      return { ok: false, erro: 'Escolha os estados de origem e de destino.' };
    }
    var novas = 0, repetidas = [];
    simbolos.forEach(function (c) {
      if (existeTransicao(af, de, c, para, null)) {
        repetidas.push(c);
      } else {
        af.transicoes.push({ id: proximoId(af.transicoes, 't'), de: de, simbolo: c, para: para });
        novas++;
      }
    });
    if (!novas) return { ok: false, erro: 'Essa transição já existe.' };
    return { ok: true, novas: novas, repetidas: repetidas };
  }

  function atualizarTransicao(af, tid, de, simbolo, para) {
    var t = null;
    af.transicoes.forEach(function (x) { if (x.id === tid) t = x; });
    if (!t) return { ok: false, erro: 'Transição não encontrada.' };
    if (!buscarEstado(af, de) || !buscarEstado(af, para)) return { ok: false, erro: 'Escolha os estados de origem e de destino.' };
    if (existeTransicao(af, de, simbolo, para, tid)) return { ok: false, erro: 'Já existe uma transição igual.' };
    t.de = de; t.simbolo = simbolo; t.para = para;
    return { ok: true };
  }

  function removerTransicao(af, tid) {
    af.transicoes = af.transicoes.filter(function (t) { return t.id !== tid; });
  }

  /* ---------- validação e análise ---------- */

  function validar(af) {
    var erros = [];
    if (!af.estados.length) erros.push('Adicione pelo menos um estado.');
    else if (af.inicial === null) erros.push('Escolha o estado inicial.');
    return { ok: erros.length === 0, erros: erros };
  }

  function alfabeto(af) {
    var s = [];
    af.transicoes.forEach(function (t) { if (s.indexOf(t.simbolo) < 0) s.push(t.simbolo); });
    return s.sort();
  }

  // Classifica o autômato:
  //  - AFND: algum estado tem mais de um destino para o mesmo símbolo;
  //  - AFD parcial: determinístico, mas há pares (estado, símbolo) sem transição;
  //  - AFD: determinístico e completo.
  function analisar(af) {
    var alfa = alfabeto(af), mapa = {}, conflitos = [], faltantes = [];
    af.transicoes.forEach(function (t) {
      var k = t.de + '|' + t.simbolo;
      (mapa[k] = mapa[k] || []).push(t.para);
    });
    af.estados.forEach(function (e) {
      alfa.forEach(function (c) {
        var destinos = mapa[e.id + '|' + c];
        if (!destinos) faltantes.push({ de: e.id, simbolo: c });
        else if (destinos.length > 1) conflitos.push({ de: e.id, simbolo: c, para: destinos.slice() });
      });
    });
    var tipo;
    if (!af.estados.length) tipo = '—';
    else if (conflitos.length) tipo = 'AFND';
    else if (faltantes.length) tipo = 'AFD parcial';
    else tipo = 'AFD';
    return { tipo: tipo, alfabeto: alfa, conflitos: conflitos, faltantes: faltantes, deterministico: conflitos.length === 0 };
  }

  // Converte para o formato de automato.js: índices 0..n-1, finais como lista.
  function paraAutomato(af) {
    var idx = {};
    af.estados.forEach(function (e, i) { idx[e.id] = i; });
    var finais = [];
    af.estados.forEach(function (e, i) { if (e.final) finais.push(i); });
    return {
      n: af.estados.length,
      start: af.inicial !== null && idx[af.inicial] !== undefined ? idx[af.inicial] : null,
      finals: finais,
      trans: af.transicoes.map(function (t) { return { from: idx[t.de], to: idx[t.para], sym: t.simbolo }; }),
      nomes: af.estados.map(function (e) { return e.nome; }),
      ids: af.estados.map(function (e) { return e.id; }),
      alfabeto: alfabeto(af)
    };
  }

  /* ---------- simulação e linguagem ---------- */

  function simular(af, w) {
    var A = paraAutomato(af);
    if (A.start === null) {
      return { aceita: false, motivo: 'defina o estado inicial antes de simular.', passos: [], simbolos: Array.from(w) };
    }
    return global.Automato.simular(A, w);
  }

  function enumerar(af, maxLen, limite) {
    var A = paraAutomato(af);
    if (A.start === null) return { lista: [], truncou: false };
    return global.Automato.enumerar(A, A.alfabeto, maxLen, limite);
  }

  // Construção de subconjuntos: cada estado do AFD é um conjunto de estados do AFND.
  // Conjuntos vazios viram o estado de erro '∅', que volta para si mesmo.
  function subconjuntos(af) {
    var A = paraAutomato(af), alfa = alfabeto(af);
    var chave = function (s) { return s.join(','); };
    var conj = [[A.start]], mapa = {}, arcos = [];
    mapa[chave(conj[0])] = 0;
    for (var i = 0; i < conj.length; i++) {
      alfa.forEach(function (c) {
        var T = global.Automato.mover(A, conj[i], c);
        var k = chave(T);
        if (!Object.prototype.hasOwnProperty.call(mapa, k)) {
          mapa[k] = conj.length;
          conj.push(T);
        }
        arcos.push({ de: i, simbolo: c, para: mapa[k] });
      });
    }
    var estados = conj.map(function (S, j) {
      var nome = S.length ? '{' + S.map(function (q) { return A.nomes[q]; }).join(',') + '}' : '∅';
      var final = S.some(function (q) { return A.finals.indexOf(q) >= 0; });
      return { id: 'd' + j, nome: nome, final: final };
    });
    var transicoes = arcos.map(function (a, j) {
      return { id: 't' + (j + 1), de: 'd' + a.de, simbolo: a.simbolo, para: 'd' + a.para };
    });
    return { af: { estados: estados, inicial: 'd0', transicoes: transicoes }, conj: conj };
  }

  /* ---------- exemplos ---------- */

  var EXEMPLOS = [
    {
      nome: 'AFD: termina em abb',
      estados: ['q0', 'q1', 'q2', 'q3'], inicial: 'q0', finais: ['q3'],
      transicoes: [
        ['q0', 'a', 'q1'], ['q0', 'b', 'q0'],
        ['q1', 'a', 'q1'], ['q1', 'b', 'q2'],
        ['q2', 'a', 'q1'], ['q2', 'b', 'q3'],
        ['q3', 'a', 'q1'], ['q3', 'b', 'q0']
      ],
      testes: 'ababb\naabb\nab\nbb\nabba\nε'
    },
    {
      nome: 'AFD: número par de a',
      estados: ['q0', 'q1'], inicial: 'q0', finais: ['q0'],
      transicoes: [['q0', 'a', 'q1'], ['q0', 'b', 'q0'], ['q1', 'a', 'q0'], ['q1', 'b', 'q1']],
      testes: 'ε\naa\nabab\nab\naba\nbbb'
    },
    {
      nome: 'AFD: binário múltiplo de 3',
      estados: ['q0', 'q1', 'q2'], inicial: 'q0', finais: ['q0'],
      transicoes: [
        ['q0', '0', 'q0'], ['q0', '1', 'q1'],
        ['q1', '0', 'q2'], ['q1', '1', 'q0'],
        ['q2', '0', 'q1'], ['q2', '1', 'q2']
      ],
      testes: '0\n11\n110\n1001\n101\n111'
    },
    {
      nome: 'AFND: penúltimo símbolo é a',
      estados: ['q0', 'q1', 'q2'], inicial: 'q0', finais: ['q2'],
      transicoes: [
        ['q0', 'a', 'q0'], ['q0', 'a', 'q1'], ['q0', 'b', 'q0'],
        ['q1', 'a', 'q2'], ['q1', 'b', 'q2']
      ],
      testes: 'aa\nba\nab\naab\nb\nbab'
    },
    {
      nome: "AFND: contém 'aa'",
      estados: ['q0', 'q1', 'q2'], inicial: 'q0', finais: ['q2'],
      transicoes: [
        ['q0', 'a', 'q0'], ['q0', 'a', 'q1'], ['q0', 'b', 'q0'],
        ['q1', 'a', 'q2'],
        ['q2', 'a', 'q2'], ['q2', 'b', 'q2']
      ],
      testes: 'baab\nabab\naa\na\nbaba'
    }
  ];

  // Cria um autômato novo a partir de um exemplo (índice em EXEMPLOS).
  function exemplo(i) {
    var spec = EXEMPLOS[i];
    var af = novo(), idPorNome = {};
    spec.estados.forEach(function (nome, k) {
      var id = 's' + (k + 1);
      idPorNome[nome] = id;
      af.estados.push({ id: id, nome: nome, final: spec.finais.indexOf(nome) >= 0 });
    });
    af.inicial = idPorNome[spec.inicial];
    spec.transicoes.forEach(function (tr, k) {
      af.transicoes.push({ id: 't' + (k + 1), de: idPorNome[tr[0]], simbolo: tr[1], para: idPorNome[tr[2]] });
    });
    return af;
  }

  global.AF = {
    EXEMPLOS: EXEMPLOS,
    exemplo: exemplo,
    novo: novo,
    buscarEstado: buscarEstado,
    nomeEstado: nomeEstado,
    adicionarEstado: adicionarEstado,
    renomearEstado: renomearEstado,
    removerEstado: removerEstado,
    definirInicial: definirInicial,
    alternarFinal: alternarFinal,
    parseSimbolos: parseSimbolos,
    adicionarTransicoes: adicionarTransicoes,
    atualizarTransicao: atualizarTransicao,
    removerTransicao: removerTransicao,
    validar: validar,
    alfabeto: alfabeto,
    analisar: analisar,
    paraAutomato: paraAutomato,
    simular: simular,
    enumerar: enumerar,
    subconjuntos: subconjuntos
  };
})(window);
