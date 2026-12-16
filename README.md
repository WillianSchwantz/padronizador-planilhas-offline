# Padronizador Offline de Planilhas

> Ferramenta web 100% offline em HTML, CSS e JavaScript puro para converter planilhas recebidas em layouts variados para um CSV padronizado de importação, validando campos linha a linha.

Em rotinas operacionais de recebimento e cadastro, é comum que cada cliente ou fornecedor envie planilhas com nomes de colunas, ordens, separadores (`;`, `,` ou tabulação do Excel) e formatos de data diferentes. Antes de importar esses dados em um sistema interno, alguém acaba reorganizando colunas e caçando linhas em branco ou datas inválidas manualmente.

Criei esta aplicação para demonstrar, com dados fictícios e sem dependências externas, uma abordagem simples que uso no dia a dia: uma página web local que roda direto no navegador sem internet nem servidor, guia a conferência visual das linhas e só exporta o arquivo limpo. *(Desenvolvido como projeto de portfólio, com apoio de IA na revisão do código e dos testes.)*

![Tela do Padronizador Offline de Planilhas](docs/tela-padronizador.png)

## O que a ferramenta faz

1. **Lê dados locais sem enviar nada pela rede:**
   - Aceita arquivos `.csv`, `.txt` e `.tsv` (com opção entre `UTF-8` e `Windows-1252`, comum em versões antigas do Excel no Windows).
   - Aceita colagem direta (`Ctrl+C` / `Ctrl+V`) de intervalos selecionados no Excel (separados por `TAB`).
2. **Associa colunas automaticamente e permite ajuste manual:**
   - Reconhece sinônimos frequentes nos cabeçalhos (`SKU`, `Cód. Produto`, `Referencia`, `Qtde`, `Unidades`, `Nº Lote`, `Partida`, `Validade`, etc.) e exibe seletores para o operador corrigir qualquer coluna fora do padrão.
3. **Valida cada linha antes da exportação:**
   - Remove espaços extras, padroniza códigos, exige quantidades inteiras maiores que zero e converte datas `DD/MM/AAAA` para `AAAA-MM-DD`, rejeitando datas inexistentes no calendário (como `31/02/2027`).
   - Destaca na tabela o número da linha original e o motivo exato de cada pendência, com filtro para exibir apenas as linhas com erro.
4. **Gera o CSV padronizado pronto para abrir no Excel ou importar:**
   - Exporta apenas os registros aprovados no layout `SEQ;CODIGO;DESCRICAO;LOTE;QUANTIDADE;DATA_REFERENCIA`, incluindo `BOM UTF-8` (`\uFEFF`) e separador `;` para que o Excel em português abra palavras acentuadas sem corromper caracteres.

## Como usar localmente

Não é preciso instalar pacotes nem subir servidor:

1. Baixe ou clone o repositório:
   ```powershell
   git clone https://github.com/WillianSchwantz/padronizador-planilhas-offline.git
   ```
2. Dê dois cliques no arquivo `index.html` para abrir no navegador (Chrome, Edge ou Firefox) e clique em um dos **Exemplos fictícios** no topo da tela ou selecione um arquivo `.csv`.

> **Por que scripts clássicos em vez de ES Modules (`type="module"`)?** Navegadores bloqueiam o carregamento de módulos ES via protocolo `file://` por restrição de CORS. Manter `src/conversor.js` em formato UMD simples garante que a ferramenta funcione de verdade com duplo clique em computadores de escritório sem servidor local.

## Estrutura do projeto

```text
padronizador-planilhas-offline/
├── index.html                  Interface principal (funciona via file://)
├── styles.css                  Estilos da página
├── src/
│   ├── conversor.js            Núcleo puro de parsing, mapeamento, validação e geração CSV
│   └── app.js                  Eventos da tela, leitura via FileReader e download do Blob
├── tests/
│   ├── conversor.test.js       Testes automatizados para Node.js nativo (node:test)
│   └── executar_testes.html     Executor de testes direto no navegador (sem Node)
└── .github/workflows/ci.yml    Execução automática dos testes a cada push
```

## Executando os testes

- **Sem Node.js instalado:** abra `tests/executar_testes.html` diretamente no navegador.
- **Com Node.js (18+):**
  ```powershell
  node --test tests/conversor.test.js
  ```
