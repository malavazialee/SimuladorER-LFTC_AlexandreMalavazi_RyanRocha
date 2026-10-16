/*
 * exemplos_gr.js
 * Exemplos didáticos de Gramáticas Regulares (GLD, GLUD, GLE).
 */
window.EXEMPLOS_GR = [
  {
    nome: 'Cadeias terminadas em "abb" (GLD)',
    gr: 'S -> aS | bS | aA\nA -> bB\nB -> b',
    teste: 'abb\naabb\nbabb\nabba\nab\nε'
  },
  {
    nome: 'Identificadores (letra seguida de letras/dígitos)',
    gr: 'S -> aA | bA | cA\nA -> aA | bA | cA | 0A | 1A | ε',
    teste: 'a\na0\nabc\nb10a\n0a\nε'
  },
  {
    nome: 'Número par de "a"s (GLD)',
    gr: 'S -> bS | aA | ε\nA -> bA | aS',
    teste: 'ε\naa\nbaab\na\naaa\nbbaabb'
  },
  {
    nome: 'Linguagem aⁿ bᵐ (n,m ≥ 1)',
    gr: 'S -> aS | aA\nA -> bA | b',
    teste: 'ab\naab\nabbb\naaabbb\na\nb\nba'
  },
  {
    nome: 'Binários com número ímpar de 1s',
    gr: 'S -> 0S | 1A\nA -> 0A | 1S | ε',
    teste: '1\n01\n1011\n0\n11\n0110'
  },
  {
    nome: 'Constantes numéricas (inteiros e decimais)',
    gr: 'S -> 0A | 1A | 2A\nA -> 0A | 1A | 2A | .B | ε\nB -> 0C | 1C | 2C\nC -> 0C | 1C | 2C | ε',
    teste: '1\n12\n1.2\n0.01\n.1\n1.'
  },
  {
    nome: 'Começa e termina com a mesma letra {a, b}',
    gr: 'S -> aA | bB | a | b\nA -> aA | bA | a\nB -> aB | bB | b',
    teste: 'a\nb\naa\naba\nbab\nab\nba'
  },
  {
    nome: 'Repetições de "ab" (GLUD)',
    gr: 'S -> aA | ε\nA -> bS',
    teste: 'ε\nab\nabab\na\naba\nb'
  },
  {
    nome: 'Pares de letras iguais: (aa | bb)* (GLD)',
    gr: 'S -> aA | bB | ε\nA -> aS\nB -> bS',
    teste: 'ε\naa\nbb\naabb\na\nab'
  },
  {
    nome: 'Terminadas em "ba" (GLE - Linear à Esquerda)',
    gr: 'S -> Aa\nA -> Bb\nB -> Ba | Bb | ε',
    teste: 'ba\naba\nbba\na\nab\nε'
  }
];
