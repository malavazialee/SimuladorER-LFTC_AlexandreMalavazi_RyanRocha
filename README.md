# RegexLab

Simulador de expressões regulares e gramáticas regulares para a disciplina de Linguagens Formais e Teoria da Computação (LFTC), da UNESP de Presidente Prudente (Prof. Dr. Celso Olivete Júnior).

**Autores:** Alexandre Vinícius Malavazi e Ryan Victor Rocha Marson.

O sistema integra três modos complementares em uma única plataforma web:
1. **ER formal &rarr; AFND-ε:** recebe uma expressão regular, monta o autômato finito não determinístico pela construção de Thompson e permite testar cadeias passo a passo.
2. **Gramática Regular (GR):** recebe um conjunto de regras de produção, classifica a gramática (GLD, GLUD, GLE, GLUE ou Não-Regular), constrói o autômato finito equivalente, exibe a derivação formal ($S \Rightarrow \dots \Rightarrow w$) e permite simulação interativa.
3. **Autômatos (AFD/AFND):** editor de diagramas de estados, classificação, simulação passo a passo e conversão AFND → AFD.
4. **REGEXP:** analisador de padrões com o motor RegExp nativo do JavaScript para casamento em texto.

---

## Como abrir

Se o projeto estiver em um arquivo ZIP, clique com o botão direito e escolha **Extrair tudo**. Depois, abra o arquivo `index.html` em qualquer navegador moderno. O arquivo `style.css` e a pasta `src` devem permanecer na mesma pasta.

Não é necessário instalar nenhum compilador, servidor ou dependência (Node, Python, etc.). O simulador funciona 100% no cliente (HTML, CSS e JavaScript puros).

---

## Gramática Regular (GR)

O novo módulo permite analisar, classificar, simular e derivar gramáticas regulares formais $G = (V_n, V_t, P, S)$.

### Formato de entrada
As regras podem ser escritas em múltiplas linhas ou agrupadas com `|`:
```text
S -> aA | bS | ε
A -> aA | bB | b
B -> aS | b
```
Também são aceitos os separadores `→` e `::=`. A cadeia vazia pode ser representada por `ε`, `λ` ou `&`.

### Classificação Formal Automática
O simulador analisa todas as regras de produção e determina:
- **GLD (Gramática Linear à Direita):** produções da forma $A \to wB$ ou $A \to w$ ($w \in V_t^*$).
- **GLUD (Gramática Linear Unitária à Direita):** produções da forma $A \to aB$, $A \to a$ ou $A \to \varepsilon$ ($a \in V_t$).
- **GLE (Gramática Linear à Esquerda):** produções da forma $A \to Bw$ ou $A \to w$ ($w \in V_t^*$).
- **GLUE (Gramática Linear Unitária à Esquerda):** produções da forma $A \to Ba$, $A \to a$ ou $A \to \varepsilon$ ($a \in V_t$).
- **Não Regular / Inválida:** aponta pedagogicamente o motivo caso haja mais de uma variável no lado direito (ex.: $A \to BC$), variável no meio de terminais (ex.: $A \to aBb$), ou mistura de regras lineares à direita e à esquerda.

### Conversão para AFND
- **Para GLD/GLUD:** cada variável não-terminal torna-se um estado do autômato com o mesmo nome ($S, A, B\dots$). Regras puramente terminais direcionam para um estado aceitador $F$. Regras $A \to \varepsilon$ tornam $A$ um estado final. Regras com múltiplos terminais são decompostas em estados intermediários.
- **Para GLE/GLUE:** aplica a construção dual: cria um novo estado inicial $I$, inverte o sentido das transições e define o símbolo inicial $S$ como estado final.

### Derivação e Simulação Passo a Passo
- **Árvore/Sequência de Derivação:** para qualquer cadeia testada, encontra a derivação formal $S \Rightarrow \alpha_1 \Rightarrow \dots \Rightarrow w$, destacando em cada passo a regra aplicada, o símbolo terminal produzido e a variável substituída.
- **Controles interativos:** avançar, retroceder, ir para o início/fim e reproduzir automaticamente com destaque dos estados ativos no diagrama SVG.
- **Teste em lote:** testa várias cadeias simultaneamente com resultado imediato (aceita/rejeita) e derivação resumida.
- **Enumeração da Linguagem:** gera todas as palavras pertencentes a $L(G)$ até o comprimento configurado.

---

## ER formal

| Notação | Operação |
| --- | --- |
| `a` | Símbolo do alfabeto |
| `R\|S` ou `R+S` | União |
| `RS` ou `R.S` | Concatenação |
| `R*` | Fecho de Kleene |
| `(R)` | Agrupamento |
| `ε`, `λ` ou `&` | Cadeia vazia |
| `∅` ou `#` | Linguagem vazia |

A precedência é: **fecho** &gt; **concatenação** &gt; **união**. Por exemplo, `a|bc*` significa `a|(b(c*))`.

---

## REGEXP

Modo de testes práticos baseado no motor RegExp do JavaScript, com suporte a busca global (`g`), insensibilidade a maiúsculas (`i`), casamento por linha inteira (`^ $`), posições exatas e grupos de captura.

---

## Autômatos finitos (AFD / AFND)

Editor de diagramas de estados para autômatos finitos determinísticos e não determinísticos (sem transições-ε).

- **Editor:** adicionar, renomear, marcar como inicial/final e remover estados; adicionar, editar e remover transições. Cada caractere digitado vira um símbolo (`01` = `0` e `1`).
- **Classificação automática:** AFD, AFD parcial (há transições ausentes) ou AFND (mais de um destino para o mesmo estado e símbolo).
- **Simulação:** passo a passo com a fita e os estados ativos destacados no diagrama, e teste de várias cadeias de uma vez.
- **Conversão AFND → AFD** pela construção de subconjuntos, com opção de carregar o AFD gerado no editor.
- **Linguagem:** listagem das cadeias aceitas até um tamanho máximo.

Implementado em `src/af.js` (lógica pura) e `src/app_af.js` (interface).

---

## Arquivos do Projeto

- `index.html`: interface web responsiva com os três modos integrados.
- `style.css`: design em tema escuro, tipografia com IBM Plex Sans/Mono e adaptação para dispositivos móveis.
- `src/gramatica.js`: analisador de gramáticas regulares, classificação formal (GLD/GLUD/GLE/GLUE), conversão para AFND e motor de derivação.
- `src/exemplos_gr.js`: coleção de gramáticas regulares clássicas de LFTC (identificadores, número par de 'a's, terminadas em 'abb', $a^n b^m$, binários ímpares, GLE, etc.).
- `src/app_gr.js`: controlador e integração da interface do simulador de gramáticas.
- `src/parser.js`: analisador léxico e sintático da linguagem de expressões regulares formais.
- `src/automato.js`: construção de Thompson, fecho-ε, simulação de autômatos finitos e enumeração de cadeias.
- `src/diagrama.js`: renderizador SVG vetorial do autômato com posicionamento em camadas e destaque animado.
- `src/exemplos.js`: expressões regulares formais de exemplo.
- `src/regexp.js`: motor de testes com expressões regulares padrão RegExp.
- `src/af.js`: modelo de AFD/AFND, edição, classificação, conversão AFND → AFD e preparação para a simulação.
- `src/app_af.js`: controlador do modo Autômatos (editor, diagrama, simulação e tabelas).
- `src/app.js`: controlador principal da interface e inicialização dos módulos.
