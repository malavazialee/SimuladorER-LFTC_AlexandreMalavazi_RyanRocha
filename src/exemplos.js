/*
 * exemplos.js
 * Exemplos didáticos de expressões regulares formais.
 */
window.EXEMPLOS = [
  { nome: 'Cadeias terminadas em abb',        er: '(a|b)*abb',     teste: 'abb\naabb\nbabb\nabba\nab\nε' },
  { nome: 'Sequências de a seguidas de b',    er: 'a*b*',          teste: 'ε\naaabb\nba\nabab\nbbb' },
  { nome: 'Binários terminados em 1',         er: '(0|1)*1',       teste: '1\n0101\n110\nε\n1111' },
  { nome: 'Repetições de ab',                 er: '(ab)*',         teste: 'ε\nab\nabab\naba\nba' },
  { nome: 'Começa com a e termina com b',     er: 'a(a|b)*b',      teste: 'ab\naab\nabab\nba\nabb\na' },
  { nome: 'Pares de letras iguais',           er: '(aa|bb)*',      teste: 'ε\naa\nbbaa\naab\nabba' },
  { nome: 'Exatamente dois 1s',               er: '0*10*10*',      teste: '11\n0101\n1001000\n111\n0\n1' },
  { nome: 'Usando + como união',              er: '(a+b)*aba',     teste: 'aba\nbbaba\nab\nabaa' },
  { nome: 'Opcional: ε ou a',                 er: 'ε|a',           teste: 'ε\na\naa\nb' },
  { nome: 'Fecho da linguagem vazia: ∅*',     er: '∅*',            teste: 'ε\na' },
  { nome: 'Número par de zeros',              er: '(1*01*0)*1*',   teste: 'ε\n00\n1010\n0\n10101' },
  { nome: 'Sem aa consecutivos',              er: '(b|ab)*(a|ε)',  teste: 'ε\na\nab\nbab\naab\nabaa' }
];
