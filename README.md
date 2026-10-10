# RegexLab

Simulador de expressões regulares para a disciplina de Linguagens Formais e Teoria da Computação, da UNESP de Presidente Prudente.

**Autores:** Alexandre Vinícius Malavazi e Ryan Victor Rocha Marson.

O programa recebe uma expressão regular, monta um autômato finito não determinístico com transições vazias pela construção de Thompson e permite testar cadeias. A simulação mostra os estados ativos e o resultado de cada passo.

## Como abrir

Se o projeto estiver em um ZIP, clique com o botão direito e escolha **Extrair tudo**. Depois, abra o `index.html` da pasta extraída. O arquivo `style.css` e a pasta `src` devem ficar junto dele.

Não é necessário instalar nada para usar o simulador. As fontes do Google Fonts são opcionais; sem conexão, são usadas as fontes disponíveis no computador.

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

A precedência é: fecho, concatenação e união. Por exemplo, `a|bc*` significa `a|(b(c*))`.

O conjunto de símbolos é obtido a partir da expressão. A cadeia vazia e a linguagem vazia não acrescentam símbolos a esse conjunto.

As abas permitem testar várias cadeias, acompanhar uma simulação, consultar a tabela de transições e listar cadeias da linguagem até um comprimento escolhido. No teste em lote, use uma cadeia por linha e `ε`, `λ` ou `&` para representar a vazia. A enumeração mostra até 400 cadeias e informa quando a listagem é incompleta.

## REGEXP

Este modo usa o motor RegExp do JavaScript. Ele permite procurar ocorrências em um texto, consultar posições e grupos de captura, ignorar maiúsculas com `i` e buscar todas as ocorrências com `g`. A opção de linha inteira verifica cada linha separadamente.

A sintaxe é diferente da ER formal: `+` indica uma ou mais repetições e `.` é um coringa. Para testar identificadores, um exemplo é `^[a-z_][0-9a-z_]*$`. Letras como `L` e `D` são literais; não são abreviações automáticas para letras e dígitos.

São exibidas até 1000 ocorrências, com aviso quando existem outras.

## Arquivos

- `index.html`: interface.
- `style.css`: aparência e adaptação para telas menores.
- `src/parser.js`: leitura da expressão e agrupamento dos operadores.
- `src/automato.js`: construção de Thompson, simulação e enumeração.
- `src/diagrama.js`: desenho do autômato em SVG.
- `src/exemplos.js`: expressões de exemplo.
- `src/regexp.js`: modo REGEXP.
- `src/app.js`: eventos e integração da interface.
