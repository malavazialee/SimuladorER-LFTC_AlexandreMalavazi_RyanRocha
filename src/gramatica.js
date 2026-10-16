/*
 * gramatica.js
 * Módulo de processamento, validação, classificação, conversão para AFND
 * e derivação formal de Gramáticas Regulares (GR).
 *
 * Suporta:
 *  - GLD (Gramática Linear à Direita)
 *  - GLUD (Gramática Linear Unitária à Direita)
 *  - GLE (Gramática Linear à Esquerda)
 *  - GLUE (Gramática Linear Unitária à Esquerda)
 *  - Detecção pedagógica de gramáticas não-regulares (mistura de linearidade, variáveis no meio, etc.)
 */
(function (global) {
  'use strict';

  var EPS_CHARS = ['ε', 'λ', '&'];

  function GrammarError(msg, line) {
    this.message = msg;
    this.line = line;
  }

  function isEps(s) {
    return s === '' || EPS_CHARS.indexOf(s) >= 0;
  }

  // Decompõe a cadeia do lado direito da regra identificando variáveis e terminais
  function decomporRHS(alt, vnSet) {
    var raw = alt.trim();
    if (isEps(raw)) {
      return { isEps: true, raw: 'ε', tokens: [], vars: [], terms: [], firstVarIdx: -1, lastVarIdx: -1 };
    }

    // Ordena Vn por comprimento decrescente para casar nomes mais longos primeiro (ex.: S0 antes de S)
    var vnList = Object.keys(vnSet).sort(function (a, b) { return b.length - a.length; });
    
    // Faz a varredura identificando ocorrências de não-terminais
    var tokens = [];
    var i = 0;
    while (i < raw.length) {
      if (/\s/.test(raw[i])) { i++; continue; }
      var matchedVn = null;
      for (var k = 0; k < vnList.length; k++) {
        var v = vnList[k];
        if (raw.substr(i, v.length) === v) {
          matchedVn = v;
          break;
        }
      }
      if (matchedVn) {
        tokens.push({ type: 'VAR', val: matchedVn });
        i += matchedVn.length;
      } else {
        tokens.push({ type: 'TERM', val: raw[i] });
        i++;
      }
    }

    var vars = tokens.filter(function (t) { return t.type === 'VAR'; }).map(function (t) { return t.val; });
    var terms = tokens.filter(function (t) { return t.type === 'TERM'; }).map(function (t) { return t.val; });
    var firstVarIdx = -1, lastVarIdx = -1;
    tokens.forEach(function (t, idx) {
      if (t.type === 'VAR') {
        if (firstVarIdx === -1) firstVarIdx = idx;
        lastVarIdx = idx;
      }
    });

    return {
      isEps: false,
      raw: raw,
      tokens: tokens,
      vars: vars,
      terms: terms,
      firstVarIdx: firstVarIdx,
      lastVarIdx: lastVarIdx
    };
  }

  /*
   * Analisa o texto de entrada contendo as produções da gramática.
   * Exemplo de formato:
   *   S -> aA | bS | ε
   *   A -> aA | b
   */
  function parse(texto) {
    var linhas = texto.split(/\r?\n/);
    var rawRules = [];
    var vnSet = {};
    var startSymbol = null;

    // Primeiro passo: identificar todas as variáveis do lado esquerdo (Vn)
    for (var i = 0; i < linhas.length; i++) {
      var l = linhas[i].trim();
      // Remove comentários iniciados por // ou #
      l = l.replace(/\/\/.*$/, '').replace(/#.*$/, '').trim();
      if (!l) continue;

      var m = l.match(/^(.*?)(->|→|::=)(.*)$/);
      if (!m) {
        throw new GrammarError("Linha " + (i + 1) + ": regra no formato inválido. Use o padrão 'A -> aB | b'.", i + 1);
      }
      var lhs = m[1].trim();
      var rhsStr = m[3].trim();

      if (!lhs) {
        throw new GrammarError("Linha " + (i + 1) + ": lado esquerdo da produção não pode ser vazio.", i + 1);
      }
      if (/\s/.test(lhs)) {
        throw new GrammarError("Linha " + (i + 1) + ": o lado esquerdo '" + lhs + "' deve conter uma única variável não-terminal.", i + 1);
      }

      vnSet[lhs] = true;
      if (!startSymbol) startSymbol = lhs;

      // Também reconhece símbolos em maiúsculo no RHS como variáveis não-terminais (Vn)
      var varsRhs = rhsStr.match(/[A-Z][0-9]*/g);
      if (varsRhs) {
        varsRhs.forEach(function (v) { vnSet[v] = true; });
      }

      var alts = rhsStr.split('|').map(function (a) { return a.trim(); });
      rawRules.push({ lhs: lhs, alts: alts, line: i + 1 });
    }

    if (rawRules.length === 0) {
      throw new GrammarError("A gramática está vazia. Digite as regras de produção.", 1);
    }

    // Se houver uma variável 'S' no conjunto, sugerimos 'S' como inicial se ainda não configurado
    if (vnSet['S'] && startSymbol !== 'S') {
      // Mantém o primeiro como startSymbol por padrão
    }

    var vnList = Object.keys(vnSet).sort();
    var vtSet = {};
    var producoes = [];

    // Segundo passo: decompõe cada alternativa e cataloga terminais
    for (var r = 0; r < rawRules.length; r++) {
      var rule = rawRules[r];
      var A = rule.lhs;
      for (var a = 0; a < rule.alts.length; a++) {
        var alt = rule.alts[a];
        var info = decomporRHS(alt, vnSet);
        info.terms.forEach(function (c) { vtSet[c] = true; });

        producoes.push({
          lhs: A,
          rhs: info.raw,
          isEps: info.isEps,
          tokens: info.tokens,
          vars: info.vars,
          terms: info.terms,
          firstVarIdx: info.firstVarIdx,
          lastVarIdx: info.lastVarIdx,
          line: rule.line
        });
      }
    }

    var vtList = Object.keys(vtSet).sort();

    // Terceiro passo: Classificação e validação da gramática
    var classif = classificar(producoes, vnSet, vtSet);

    return {
      vn: vnList,
      vt: vtList,
      start: startSymbol,
      producoes: producoes,
      classificacao: classif
    };
  }

  /*
   * Classifica a gramática em:
   *   - GLUD (Linear Unitária à Direita)
   *   - GLD (Linear à Direita)
   *   - GLUE (Linear Unitária à Esquerda)
   *   - GLE (Linear à Esquerda)
   *   - NÃO REGULAR (com detalhes do motivo)
   */
  function classificar(producoes, vnSet, vtSet) {
    var hasRight = false;
    var hasLeft = false;
    var maxTermRight = 0;
    var maxTermLeft = 0;
    var invalidMotivo = null;

    for (var i = 0; i < producoes.length; i++) {
      var p = producoes[i];
      if (p.isEps) continue;

      if (p.vars.length > 1) {
        invalidMotivo = "A produção '" + p.lhs + " -> " + p.rhs + "' (linha " + p.line + ") possui mais de um não-terminal (" +
          p.vars.join(', ') + "). Gramáticas regulares permitem no máximo um não-terminal no lado direito.";
        break;
      }

      if (p.vars.length === 0) {
        // Apenas terminais (ex.: A -> ab ou A -> a)
        // Válido tanto em GLD quanto em GLE.
        maxTermRight = Math.max(maxTermRight, p.terms.length);
        maxTermLeft = Math.max(maxTermLeft, p.terms.length);
        continue;
      }

      // Possui exatamente 1 não-terminal
      var varIdx = p.firstVarIdx;
      var totalTokens = p.tokens.length;

      if (varIdx === totalTokens - 1) {
        // Não-terminal está na última posição (Linear à Direita: wB)
        hasRight = true;
        var tCount = totalTokens - 1; // número de terminais antes
        maxTermRight = Math.max(maxTermRight, tCount);
      } else if (varIdx === 0) {
        // Não-terminal está na primeira posição (Linear à Esquerda: Bw)
        hasLeft = true;
        var tCountL = totalTokens - 1; // número de terminais depois
        maxTermLeft = Math.max(maxTermLeft, tCountL);
      } else {
        // Não-terminal está no meio (ex.: aBb)
        invalidMotivo = "A produção '" + p.lhs + " -> " + p.rhs + "' (linha " + p.line +
          ") possui terminais antes e depois da variável '" + p.vars[0] + "'. Em gramáticas regulares, a variável deve estar na extremidade direita ou esquerda.";
        break;
      }
    }

    if (invalidMotivo) {
      return {
        tipo: 'INVALIDA',
        nome: 'Não Regular / Livre de Contexto',
        valida: false,
        detalhes: invalidMotivo
      };
    }

    if (hasRight && hasLeft) {
      return {
        tipo: 'INVALIDA',
        nome: 'Não Regular (Mistura de Linearidade)',
        valida: false,
        detalhes: "A gramática mistura produções lineares à direita e lineares à esquerda. Para ser regular, todas as produções com variáveis devem ter a variável na mesma extremidade."
      };
    }

    if (hasLeft) {
      if (maxTermLeft <= 1) {
        return {
          tipo: 'GLUE',
          nome: 'GLUE (Linear Unitária à Esquerda)',
          valida: true,
          direcao: 'esquerda',
          detalhes: 'Todas as produções são do formato A -> Ba | a | ε.'
        };
      }
      return {
        tipo: 'GLE',
        nome: 'GLE (Linear à Esquerda)',
        valida: true,
        direcao: 'esquerda',
        detalhes: 'Produções no formato A -> Bw | w | ε (w ∈ Vt*).'
      };
    }

    // Se tem produções à direita ou apenas terminais/vazias
    if (maxTermRight <= 1) {
      return {
        tipo: 'GLUD',
        nome: 'GLUD (Linear Unitária à Direita)',
        valida: true,
        direcao: 'direita',
        detalhes: 'Todas as produções são do formato A -> aB | a | ε.'
      };
    }

    return {
      tipo: 'GLD',
      nome: 'GLD (Linear à Direita)',
      valida: true,
      direcao: 'direita',
      detalhes: 'Produções no formato A -> waB | w | ε (w ∈ Vt*).'
    };
  }

  /*
   * Converte a Gramática Regular para um Autômato Finito (AFND-ε).
   * Retorna objeto compatível com Automato e Diagrama:
   *   { n, start, final, finals, trans: [{from, to, sym}], nomes: [...] }
   */
  function converterParaAFND(grammar) {
    if (!grammar.classificacao.valida) {
      throw new Error("Não é possível converter para AFND: " + grammar.classificacao.detalhes);
    }

    var direcao = grammar.classificacao.direcao || 'direita';
    var nomes = [];
    var trans = [];
    var startId = 0;
    var finals = [];

    function novoEstado(nome) {
      var id = nomes.length;
      nomes.push(nome);
      return id;
    }

    function addTrans(from, to, sym) {
      trans.push({ from: from, to: to, sym: sym });
    }

    if (direcao === 'direita') {
      // ==========================================
      // CONSTRUÇÃO PARA GLD / GLUD:
      //  - Cada não-terminal Vi é um estado.
      //  - Estado inicial é S.
      //  - Se houver produções terminais A -> w, cria estado final 'F'.
      //  - Produção A -> aB vira transição A -a-> B.
      //  - Produção A -> a vira transição A -a-> F.
      //  - Produção A -> ε torna o estado A aceitador.
      //  - Produção A -> B vira transição-ε A -ε-> B.
      //  - Produções com múltiplos terminais A -> a1..ak B criam estados intermediários.
      // ==========================================
      var estadoId = {};
      grammar.vn.forEach(function (v) {
        estadoId[v] = novoEstado(v);
      });
      startId = estadoId[grammar.start];

      var fId = -1;
      function getFinalState() {
        if (fId === -1) {
          fId = novoEstado('F');
          finals.push(fId);
        }
        return fId;
      }

      grammar.producoes.forEach(function (p) {
        var from = estadoId[p.lhs];

        if (p.isEps) {
          if (finals.indexOf(from) < 0) finals.push(from);
          return;
        }

        var tList = p.terms;
        var hasVar = p.vars.length > 0;
        var targetVar = hasVar ? p.vars[0] : null;

        if (hasVar && tList.length === 0) {
          // Produção unitária: A -> B
          addTrans(from, estadoId[targetVar], null);
          return;
        }

        var targetFinal = hasVar ? estadoId[targetVar] : getFinalState();

        if (tList.length === 1) {
          // Produção com 1 símbolo terminal: A -> aB ou A -> a
          addTrans(from, targetFinal, tList[0]);
        } else {
          // Múltiplos símbolos terminais: A -> a1 a2 ... ak (B ou F)
          var cur = from;
          for (var k = 0; k < tList.length - 1; k++) {
            var inter = novoEstado(p.lhs + "'" + (k + 1));
            addTrans(cur, inter, tList[k]);
            cur = inter;
          }
          addTrans(cur, targetFinal, tList[tList.length - 1]);
        }
      });

    } else {
      // ==========================================
      // CONSTRUÇÃO PARA GLE / GLUE (Dual):
      //  - Novo estado inicial 'I'.
      //  - Cada não-terminal Vi é um estado.
      //  - Estado inicial da gramática S torna-se estado final do AFND.
      //  - Se S -> ε, 'I' também é final.
      //  - Produção A -> Ba vira B -a-> A.
      //  - Produção A -> a vira I -a-> A.
      //  - Produção A -> ε vira I -ε-> A.
      //  - Produção A -> B vira B -ε-> A.
      // ==========================================
      var estadoId = {};
      startId = novoEstado('I');
      grammar.vn.forEach(function (v) {
        estadoId[v] = novoEstado(v);
      });

      var sId = estadoId[grammar.start];
      finals.push(sId);

      grammar.producoes.forEach(function (p) {
        var dest = estadoId[p.lhs];

        if (p.isEps) {
          addTrans(startId, dest, null);
          if (p.lhs === grammar.start && finals.indexOf(startId) < 0) {
            finals.push(startId);
          }
          return;
        }

        var tList = p.terms;
        var hasVar = p.vars.length > 0;
        var sourceVar = hasVar ? p.vars[0] : null;

        if (hasVar && tList.length === 0) {
          // Produção unitária: A -> B vira B -ε-> A
          addTrans(estadoId[sourceVar], dest, null);
          return;
        }

        var orig = hasVar ? estadoId[sourceVar] : startId;

        if (tList.length === 1) {
          // A -> Ba ou A -> a
          addTrans(orig, dest, tList[0]);
        } else {
          // Múltiplos terminais: B -a1-> T1 -a2-> ... -> A
          var cur = orig;
          for (var k = 0; k < tList.length - 1; k++) {
            var inter = novoEstado((hasVar ? sourceVar : 'I') + "'" + (k + 1));
            addTrans(cur, inter, tList[k]);
            cur = inter;
          }
          addTrans(cur, dest, tList[tList.length - 1]);
        }
      });
    }

    return {
      n: nomes.length,
      start: startId,
      final: finals.length ? finals[0] : 0,
      finals: finals,
      trans: trans,
      nomes: nomes,
      alfabeto: grammar.vt
    };
  }

  /*
   * Encontra a derivação formal passo a passo de uma cadeia w a partir de S.
   * Retorna os passos sentencias: S => aA => abB => abb
   * ou o motivo da rejeição.
   */
  function derivar(grammar, cadeia) {
    var w = cadeia === 'ε' || cadeia === 'λ' || cadeia === '&' ? '' : String(cadeia);
    var chars = Array.from(w);

    // Validação de símbolos desconhecidos
    for (var i = 0; i < chars.length; i++) {
      if (grammar.vt.indexOf(chars[i]) < 0) {
        return {
          aceita: false,
          motivo: "o símbolo '" + chars[i] + "' (posição " + (i + 1) + ") não pertence ao conjunto de terminais Vt",
          passos: [],
          cadeia: cadeia
        };
      }
    }

    var direcao = grammar.classificacao.direcao || 'direita';

    if (direcao === 'direita') {
      return derivarGLD(grammar, w, cadeia);
    } else {
      return derivarGLE(grammar, w, cadeia);
    }
  }

  function derivarGLD(grammar, w, cadeiaOriginal) {
    // Busca em largura (BFS) no espaço de derivação:
    // Nó: { v: nonTerminal, idx: int, passos: [...] }
    var fila = [{
      v: grammar.start,
      idx: 0,
      passos: [{
        passo: 0,
        forma: grammar.start,
        regra: null,
        lido: null,
        varAtiva: grammar.start,
        motivo: "Início no símbolo inicial " + grammar.start
      }]
    }];

    var visitados = {};
    var melhorErro = "não foi possível derivar a cadeia a partir de " + grammar.start;

    while (fila.length > 0) {
      var cur = fila.shift();
      var key = cur.v + ':' + cur.idx;
      if (visitados[key]) continue;
      visitados[key] = true;

      // Se consumiu toda a cadeia
      if (cur.idx === w.length) {
        // Verifica se há produção em vazio A -> ε
        var epsRules = grammar.producoes.filter(function (p) { return p.lhs === cur.v && p.isEps; });
        if (epsRules.length > 0) {
          var passosFinal = cur.passos.slice();
          passosFinal.push({
            passo: passosFinal.length,
            forma: w === '' ? 'ε' : w,
            regra: cur.v + ' -> ε',
            lido: 'ε',
            varAtiva: null,
            motivo: "Aplica " + cur.v + " -> ε (substitui '" + cur.v + "' pela cadeia vazia)"
          });
          return {
            aceita: true,
            passos: passosFinal,
            cadeia: cadeiaOriginal,
            motivo: "Cadeia gerada com sucesso pela gramática em " + (passosFinal.length - 1) + " passo(s)."
          };
        }
      }

      // Regras que partem da variável atual
      var regras = grammar.producoes.filter(function (p) { return p.lhs === cur.v; });

      for (var r = 0; r < regras.length; r++) {
        var p = regras[r];
        if (p.isEps) continue;

        var termStr = p.terms.join('');
        var subW = w.substr(cur.idx, termStr.length);

        // Se os terminais da regra batem com o prefixo restante de w
        if (subW === termStr) {
          var nextIdx = cur.idx + termStr.length;
          var hasVar = p.vars.length > 0;
          var nextVar = hasVar ? p.vars[0] : null;

          if (!hasVar) {
            // Regra puramente terminal (ex.: A -> w)
            // Só é derivação completa se consumiu exatamente toda a cadeia
            if (nextIdx === w.length) {
              var passosFim = cur.passos.slice();
              var formaFinal = w.substr(0, nextIdx);
              passosFim.push({
                passo: passosFim.length,
                forma: formaFinal === '' ? 'ε' : formaFinal,
                regra: p.lhs + ' -> ' + p.rhs,
                lido: termStr,
                varAtiva: null,
                motivo: "Aplica " + p.lhs + " -> " + p.rhs + " (gera '" + termStr + "', encerra derivação)"
              });
              return {
                aceita: true,
                passos: passosFim,
                cadeia: cadeiaOriginal,
                motivo: "Cadeia gerada com sucesso pela gramática em " + (passosFim.length - 1) + " passo(s)."
              };
            }
          } else {
            // Regra com variável (ex.: A -> wB ou A -> B)
            var prefixo = w.substr(0, nextIdx);
            var formaSentencial = prefixo + nextVar;
            var passosProx = cur.passos.slice();
            passosProx.push({
              passo: passosProx.length,
              forma: formaSentencial,
              regra: p.lhs + ' -> ' + p.rhs,
              lido: termStr || 'ε',
              varAtiva: nextVar,
              motivo: "Aplica " + p.lhs + " -> " + p.rhs + (termStr ? " (gera '" + termStr + "', variável ativa: " + nextVar + ")" : " (transição unitária para " + nextVar + ")")
            });
            fila.push({
              v: nextVar,
              idx: nextIdx,
              passos: passosProx
            });
          }
        }
      }
    }

    return {
      aceita: false,
      motivo: "cadeia consumida ou bloqueada sem alcançar uma forma sentencial puramente terminal válida",
      passos: [],
      cadeia: cadeiaOriginal
    };
  }

  function derivarGLE(grammar, w, cadeiaOriginal) {
    // Para GLE, a substituição gera terminais da direita para a esquerda: S => Ba => a
    // Simulamos a busca retroativa a partir de S
    var fila = [{
      v: grammar.start,
      idxEnd: w.length,
      passos: [{
        passo: 0,
        forma: grammar.start,
        regra: null,
        lido: null,
        varAtiva: grammar.start,
        motivo: "Início no símbolo inicial " + grammar.start
      }]
    }];

    var visitados = {};

    while (fila.length > 0) {
      var cur = fila.shift();
      var key = cur.v + ':' + cur.idxEnd;
      if (visitados[key]) continue;
      visitados[key] = true;

      if (cur.idxEnd === 0) {
        var epsRules = grammar.producoes.filter(function (p) { return p.lhs === cur.v && p.isEps; });
        if (epsRules.length > 0) {
          var passosFinal = cur.passos.slice();
          passosFinal.push({
            passo: passosFinal.length,
            forma: w === '' ? 'ε' : w,
            regra: cur.v + ' -> ε',
            lido: 'ε',
            varAtiva: null,
            motivo: "Aplica " + cur.v + " -> ε"
          });
          return {
            aceita: true,
            passos: passosFinal,
            cadeia: cadeiaOriginal,
            motivo: "Cadeia gerada com sucesso pela gramática em " + (passosFinal.length - 1) + " passo(s)."
          };
        }
      }

      var regras = grammar.producoes.filter(function (p) { return p.lhs === cur.v; });

      for (var r = 0; r < regras.length; r++) {
        var p = regras[r];
        if (p.isEps) continue;

        var termStr = p.terms.join('');
        var subW = w.substr(cur.idxEnd - termStr.length, termStr.length);

        if (cur.idxEnd >= termStr.length && subW === termStr) {
          var prevIdx = cur.idxEnd - termStr.length;
          var hasVar = p.vars.length > 0;
          var prevVar = hasVar ? p.vars[0] : null;

          if (!hasVar) {
            if (prevIdx === 0) {
              var passosFim = cur.passos.slice();
              passosFim.push({
                passo: passosFim.length,
                forma: w === '' ? 'ε' : w,
                regra: p.lhs + ' -> ' + p.rhs,
                lido: termStr,
                varAtiva: null,
                motivo: "Aplica " + p.lhs + " -> " + p.rhs + " (gera '" + termStr + "')"
              });
              return {
                aceita: true,
                passos: passosFim,
                cadeia: cadeiaOriginal,
                motivo: "Cadeia gerada com sucesso pela gramática em " + (passosFim.length - 1) + " passo(s)."
              };
            }
          } else {
            var sufixo = w.substr(prevIdx);
            var formaSentencial = prevVar + sufixo;
            var passosProx = cur.passos.slice();
            passosProx.push({
              passo: passosProx.length,
              forma: formaSentencial,
              regra: p.lhs + ' -> ' + p.rhs,
              lido: termStr || 'ε',
              varAtiva: prevVar,
              motivo: "Aplica " + p.lhs + " -> " + p.rhs + " (gera '" + termStr + "')"
            });
            fila.push({
              v: prevVar,
              idxEnd: prevIdx,
              passos: passosProx
            });
          }
        }
      }
    }

    return {
      aceita: false,
      motivo: "nenhuma derivação à esquerda pôde produzir a cadeia",
      passos: [],
      cadeia: cadeiaOriginal
    };
  }

  global.Gramatica = {
    parse: parse,
    classificar: classificar,
    converterParaAFND: converterParaAFND,
    derivar: derivar,
    GrammarError: GrammarError
  };
})(window);
