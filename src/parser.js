/*
 * parser.js
 * Analisador recursivo descendente para expressões regulares formais.
 *
 * Gramática (da menor para a maior precedência):
 *   uniao  -> concat ( ('|' | '+') concat )*
 *   concat -> fecho ( '.'? fecho )*
 *   fecho  -> atomo '*'*
 *   atomo  -> SIMBOLO | 'ε' | 'λ' | '&' | '∅' | '#' | '(' uniao ')'
 *
 * A AST usa nós do tipo: sym, eps, empty, cat, uni, star.
 */
(function (global) {
  'use strict';

  var EPS_CHARS = ['ε', 'λ', '&'];
  var EMPTY_CHARS = ['∅', '#'];

  function ErError(msg, pos) {
    this.message = msg;
    this.pos = pos;
  }

  function tokenize(src) {
    var toks = [];
    var chars = Array.from(src);
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i];
      if (/\s/.test(c)) continue;
      var t;
      if (c === '(') t = 'LP';
      else if (c === ')') t = 'RP';
      else if (c === '*') t = 'STAR';
      else if (c === '|' || c === '+') t = 'UNI';
      else if (c === '.') t = 'DOT';
      else if (EPS_CHARS.indexOf(c) >= 0) t = 'EPS';
      else if (EMPTY_CHARS.indexOf(c) >= 0) t = 'EMPTY';
      else if (/^[\p{L}\p{N}_,;:<>=\-\/]$/u.test(c)) t = 'SYM';
      else throw new ErError("Símbolo inválido '" + c + "'", i);
      toks.push({ t: t, v: c, pos: i });
    }
    return toks;
  }

  function parse(src) {
    var toks = tokenize(src);
    if (toks.length === 0) throw new ErError('A expressão está vazia.', 0);
    var p = 0;

    function peek() { return toks[p]; }
    function eat() { return toks[p++]; }

    function uniao() {
      var left = concat();
      while (peek() && peek().t === 'UNI') {
        eat();
        if (!peek() || peek().t === 'RP' || peek().t === 'UNI')
          throw new ErError('Falta um operando depois da união.', peek() ? peek().pos : src.length);
        left = { t: 'uni', l: left, r: concat() };
      }
      return left;
    }

    function startsAtom(tk) {
      return tk && (tk.t === 'SYM' || tk.t === 'EPS' || tk.t === 'EMPTY' || tk.t === 'LP');
    }

    function concat() {
      var left = fecho();
      while (peek() && (startsAtom(peek()) || peek().t === 'DOT')) {
        if (peek().t === 'DOT') {
          eat();
          if (!startsAtom(peek()))
            throw new ErError("Falta um operando depois da concatenação '.'.", peek() ? peek().pos : src.length);
        }
        left = { t: 'cat', l: left, r: fecho() };
      }
      return left;
    }

    function fecho() {
      var e = atomo();
      while (peek() && peek().t === 'STAR') {
        eat();
        if (e.t !== 'star') e = { t: 'star', e: e };
      }
      return e;
    }

    function atomo() {
      var tk = peek();
      if (!tk) throw new ErError('Expressão terminou inesperadamente.', src.length);
      if (tk.t === 'SYM') { eat(); return { t: 'sym', v: tk.v }; }
      if (tk.t === 'EPS') { eat(); return { t: 'eps' }; }
      if (tk.t === 'EMPTY') { eat(); return { t: 'empty' }; }
      if (tk.t === 'LP') {
        eat();
        if (peek() && peek().t === 'RP') throw new ErError('Parênteses vazios.', peek().pos);
        var e = uniao();
        if (!peek() || peek().t !== 'RP') throw new ErError("Falta fechar o parêntese '('.", tk.pos);
        eat();
        return e;
      }
      if (tk.t === 'RP') throw new ErError("Parêntese ')' sem o '(' correspondente.", tk.pos);
      if (tk.t === 'STAR') throw new ErError("'*' sem operando à esquerda.", tk.pos);
      throw new ErError("Operador '" + tk.v + "' sem operando à esquerda.", tk.pos);
    }

    var ast = uniao();
    if (p < toks.length) {
      var t = toks[p];
      if (t.t === 'RP') throw new ErError("Parêntese ')' sem o '(' correspondente.", t.pos);
      throw new ErError("Token inesperado '" + t.v + "'.", t.pos);
    }
    return ast;
  }

  // Mostra o agrupamento implícito: todo operador binário ganha parênteses.
  function agrupar(n) {
    switch (n.t) {
      case 'sym': return n.v;
      case 'eps': return 'ε';
      case 'empty': return '∅';
      case 'star': return agrupar(n.e) + '*';
      case 'cat': return '(' + agrupar(n.l) + agrupar(n.r) + ')';
      case 'uni': return '(' + agrupar(n.l) + ' | ' + agrupar(n.r) + ')';
    }
  }

  function alfabeto(n, set) {
    set = set || {};
    if (n.t === 'sym') set[n.v] = true;
    if (n.l) alfabeto(n.l, set);
    if (n.r) alfabeto(n.r, set);
    if (n.e) alfabeto(n.e, set);
    return Object.keys(set).sort();
  }

  global.ERParser = { parse: parse, agrupar: agrupar, alfabeto: alfabeto, ErError: ErError };
})(window);
