const test = require("node:test");
const assert = require("node:assert/strict");
const Conversor = require("../src/conversor.js");

test("detecta delimitador ponto e virgula, virgula e TAB do Excel", () => {
  assert.equal(Conversor.detectarDelimitador("SKU;Produto;Qtd\nCX-01;Caixa;10"), ";");
  assert.equal(Conversor.detectarDelimitador("sku,nome,unidades\nCX-01,Caixa,10"), ",");
  assert.equal(Conversor.detectarDelimitador("Cód\tMaterial\tQtde\nET-02\tEtiqueta\t5"), "\t");
});

test("mapeia sinonimos com acentos e padroniza linhas validas", () => {
  const entrada = [
    "Cód. Produto;Descrição;Nº Lote;Qtde;Validade",
    " cx 01 ; Caixa de   papelão ; lt 2027 ; 12 ; 05/08/2027 ",
    "et-02;Rolo de etiquetas;;4;2027-11-30",
  ].join("\n");

  const grade = Conversor.parsearGradeTabular(entrada);
  const mapa = Conversor.sugerirMapeamento(grade.cabecalhos);
  const resultado = Conversor.processarLinhas(grade.linhas, mapa);

  assert.equal(resultado.erroMapeamento, null);
  assert.equal(resultado.validos, 2);
  assert.equal(resultado.comErro, 0);

  assert.equal(resultado.registros[0].codigo, "CX-01");
  assert.equal(resultado.registros[0].descricao, "Caixa de papelão");
  assert.equal(resultado.registros[0].lote, "LT2027");
  assert.equal(resultado.registros[0].quantidade, 12);
  assert.equal(resultado.registros[0].data_ref, "2027-08-05");

  assert.equal(resultado.registros[1].lote, "SEM-LOTE");
});

test("sinaliza linhas invalidas e exporta apenas linhas aprovadas com BOM UTF-8", () => {
  const entrada = [
    "SKU,Item,Quantidade,Data",
    "FT-03,Fita adesiva,8,15/03/2027",
    ",Produto sem codigo,3,15/03/2027",
    "GL-10,Luva descartavel,0,31/02/2027",
  ].join("\n");

  const grade = Conversor.parsearGradeTabular(entrada);
  const mapa = Conversor.sugerirMapeamento(grade.cabecalhos);
  const resultado = Conversor.processarLinhas(grade.linhas, mapa);

  assert.equal(resultado.validos, 1);
  assert.equal(resultado.comErro, 2);
  assert.match(resultado.registros[1].erros.join("; "), /Código em branco/);
  assert.match(resultado.registros[2].erros.join("; "), /Quantidade/);
  assert.match(resultado.registros[2].erros.join("; "), /Data inexistente/);

  const csv = Conversor.gerarCsvImportacao(resultado.registros, true);
  assert.ok(csv.startsWith("\uFEFFSEQ;CODIGO;DESCRICAO;LOTE;QUANTIDADE;DATA_REFERENCIA\r\n"));
  const linhasSaida = csv.trim().split("\r\n");
  assert.equal(linhasSaida.length, 2);
  assert.equal(linhasSaida[1], "1;FT-03;Fita adesiva;SEM-LOTE;8;2027-03-15");
});

test("respeita campos entre aspas contendo ponto e virgula", () => {
  const entrada = 'SKU;Produto;Qtd\nKT-09;"Kit curativo; estéril";6';
  const grade = Conversor.parsearGradeTabular(entrada);
  const mapa = Conversor.sugerirMapeamento(grade.cabecalhos);
  const resultado = Conversor.processarLinhas(grade.linhas, mapa);

  assert.equal(resultado.validos, 1);
  const csv = Conversor.gerarCsvImportacao(resultado.registros, false);
  assert.match(csv, /"Kit curativo; estéril"/);
});
