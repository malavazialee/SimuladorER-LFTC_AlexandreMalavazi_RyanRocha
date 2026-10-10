/*
 * regexp.js
 * Modo REGEXP: usa o motor JavaScript RegExp do navegador.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LIMITE_CORRESPONDENCIAS = 1000;

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function executar() {
    var padrao = $('rx-padrao').value;
    var texto = $('rx-texto').value;
    var status = $('rx-status');
    var saida = $('rx-saida');
    var tabela = $('rx-tabela');
    var resumo = $('rx-resumo');
    tabela.innerHTML = '';
    status.className = 'status';

    if (padrao === '') {
      status.textContent = 'Digite uma expressão.';
      saida.textContent = texto; resumo.textContent = '';
      return;
    }

    var flags = ($('rx-g').checked ? 'g' : '') + ($('rx-i').checked ? 'i' : '');
    var porLinha = $('rx-linha').checked;
    var fonte = porLinha ? '^(?:' + padrao + ')$' : padrao;

    var re;
    try { re = new RegExp(fonte, flags); }
    catch (e) {
      status.className = 'status erro';
      status.textContent = 'Expressão inválida: ' + e.message.replace(/^Invalid regular expression: /, '');
      saida.textContent = texto; resumo.textContent = '';
      return;
    }
    status.className = 'status ok';
    status.textContent = '/' + fonte + '/' + flags + (porLinha ? ' · cada linha é testada separadamente' : '');

    var achados = [], limitada = false, nGrupos = 0;
    function guardar(m, deslocamento) {
      if (achados.length === LIMITE_CORRESPONDENCIAS) { limitada = true; return false; }
      m.index += deslocamento;
      achados.push(m);
      nGrupos = Math.max(nGrupos, m.length - 1);
      return true;
    }
    // Retorna false ao encontrar a primeira correspondência sem g ou atingir o limite.
    function coletar(trecho, deslocamento) {
      if (re.global) {
        var it = trecho.matchAll(re);
        for (var m of it) if (!guardar(m, deslocamento)) return false;
      } else {
        var primeiro = re.exec(trecho);
        if (primeiro) { guardar(primeiro, deslocamento); return false; }
      }
      return true;
    }
    if (porLinha) {
      // Mantém linhas vazias e os offsets originais, inclusive em texto com CRLF.
      // Testar trechos isolados impede padrões como \s+ de atravessarem linhas.
      var separador = /\r\n|[\r\n\u2028\u2029]/g;
      var inicio = 0, quebra, continuar = true;
      while (continuar && (quebra = separador.exec(texto))) {
        continuar = coletar(texto.slice(inicio, quebra.index), inicio);
        inicio = quebra.index + quebra[0].length;
      }
      if (continuar) coletar(texto.slice(inicio), inicio);
    } else {
      coletar(texto, 0);
    }

    // texto com marcações
    var html = '', cursor = 0;
    achados.forEach(function (x, i) {
      html += esc(texto.slice(cursor, x.index));
      html += '<mark class="' + (i % 2 ? 'alt' : '') + '">' + esc(x[0]) + '</mark>';
      cursor = x.index + x[0].length;
    });
    html += esc(texto.slice(cursor));
    saida.innerHTML = html || '&nbsp;';

    resumo.textContent = limitada
      ? 'Mostrando as primeiras ' + LIMITE_CORRESPONDENCIAS + ' correspondências; o limite de exibição foi atingido. Há outras correspondências no texto.'
      : achados.length
      ? achados.length + (achados.length === 1 ? ' correspondência encontrada.' : ' correspondências encontradas.')
      : 'Nenhuma correspondência.';
    if (!achados.length) return;

    var cab = '<tr><th>#</th><th>Posição</th><th>Correspondência</th>';
    for (var g = 1; g <= nGrupos; g++) cab += '<th>Grupo ' + g + '</th>';
    var corpo = '';
    achados.forEach(function (x, i) {
      var fim = x.index + x[0].length;
      corpo += '<tr><td>' + (i + 1) + '</td><td>' + x.index + '–' + fim + '</td><td>' +
        (x[0] === '' ? '<i>(vazia)</i>' : esc(x[0])) + '</td>';
      for (var k = 1; k <= nGrupos; k++)
        corpo += '<td>' + (x[k] === undefined ? '<i>—</i>' : esc(x[k])) + '</td>';
      corpo += '</tr>';
    });
    tabela.innerHTML = cab + '</tr>' + corpo;
  }

  ['rx-padrao', 'rx-texto'].forEach(function (id) { $(id).addEventListener('input', executar); });
  ['rx-g', 'rx-i', 'rx-linha'].forEach(function (id) { $(id).addEventListener('change', executar); });
  window.RegexpModo = { executar: executar };
})();
