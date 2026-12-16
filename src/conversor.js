/*
 * Núcleo puro de leitura, validação e padronização de planilhas tabulares (CSV / TSV do Excel).
 * Compatível tanto com navegador offline (file:// via window.ConversorPlanilha)
 * quanto com testes automatizados em Node.js (CommonJS module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ConversorPlanilha = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CAMPOS_PADRAO = [
    { chave: "codigo", rotulo: "Código / SKU", obrigatorio: true },
    { chave: "descricao", rotulo: "Descrição do item", obrigatorio: true },
    { chave: "lote", rotulo: "Lote", obrigatorio: false },
    { chave: "quantidade", rotulo: "Quantidade", obrigatorio: true },
    { chave: "data_ref", rotulo: "Data / Validade", obrigatorio: false },
  ];

  var SINONIMOS_COLUNAS = {
    codigo: ["codigo", "cod", "coditem", "codproduto", "sku", "referencia", "iditem"],
    descricao: ["descricao", "produto", "item", "nome", "nomeproduto", "material", "amostra"],
    lote: ["lote", "nlote", "nolote", "numlote", "numerolote", "partida", "identificacao"],
    quantidade: ["quantidade", "qtd", "qtde", "quant", "unidades", "saldo", "volume"],
    data_ref: ["data", "validade", "vencimento", "dataref", "datavalidade", "coleta", "emissao"],
  };

  function simplificarChave(texto) {
    if (!texto) return "";
    return String(texto)
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function detectarDelimitador(textoBruto) {
    var limpo = String(textoBruto || "").replace(/^\uFEFF/, "");
    var linhas = limpo.split(/\r?\n/).filter(function (l) {
      return l.trim().length > 0;
    });
    if (linhas.length === 0) return ";";

    var amostra = linhas.slice(0, 5).join("\n");
    var candidatos = ["\t", ";", ","];
    var melhor = ";";
    var maiorContagem = -1;

    candidatos.forEach(function (sep) {
      var foraDeAspas = false;
      var contagem = 0;
      for (var i = 0; i < amostra.length; i++) {
        var ch = amostra[i];
        if (ch === '"') {
          foraDeAspas = !foraDeAspas;
        } else if (!foraDeAspas && ch === sep) {
          contagem++;
        }
      }
      if (contagem > maiorContagem) {
        maiorContagem = contagem;
        melhor = sep;
      }
    });

    return melhor;
  }

  function parsearGradeTabular(textoBruto, delimitadorForcado) {
    var texto = String(textoBruto || "").replace(/^\uFEFF/, "");
    if (!texto.trim()) {
      return { delimitador: ";", cabecalhos: [], linhas: [] };
    }

    var sep = delimitadorForcado || detectarDelimitador(texto);
    var todasLinhas = [];
    var linhaAtual = [];
    var campoAtual = "";
    var emAspas = false;

    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      var prox = i + 1 < texto.length ? texto[i + 1] : "";

      if (emAspas) {
        if (ch === '"' && prox === '"') {
          campoAtual += '"';
          i++;
        } else if (ch === '"') {
          emAspas = false;
        } else {
          campoAtual += ch;
        }
        continue;
      }

      if (ch === '"') {
        emAspas = true;
      } else if (ch === sep) {
        linhaAtual.push(campoAtual.trim());
        campoAtual = "";
      } else if (ch === "\r" && prox === "\n") {
        linhaAtual.push(campoAtual.trim());
        todasLinhas.push(linhaAtual);
        linhaAtual = [];
        campoAtual = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        linhaAtual.push(campoAtual.trim());
        todasLinhas.push(linhaAtual);
        linhaAtual = [];
        campoAtual = "";
      } else {
        campoAtual += ch;
      }
    }

    if (campoAtual.length > 0 || linhaAtual.length > 0) {
      linhaAtual.push(campoAtual.trim());
      todasLinhas.push(linhaAtual);
    }

    var naoVazias = todasLinhas.filter(function (cols) {
      return cols.some(function (c) {
        return c.length > 0;
      });
    });

    if (naoVazias.length === 0) {
      return { delimitador: sep, cabecalhos: [], linhas: [] };
    }

    var cabecalhos = naoVazias[0].map(function (nome, idx) {
      return nome || "Coluna " + (idx + 1);
    });
    var dados = naoVazias.slice(1);

    return {
      delimitador: sep,
      cabecalhos: cabecalhos,
      linhas: dados,
    };
  }

  function sugerirMapeamento(cabecalhos) {
    var mapa = {
      codigo: -1,
      descricao: -1,
      lote: -1,
      quantidade: -1,
      data_ref: -1,
    };
    var usados = {};

    Object.keys(SINONIMOS_COLUNAS).forEach(function (campoAlvo) {
      var listaSinonimos = SINONIMOS_COLUNAS[campoAlvo];
      for (var idx = 0; idx < cabecalhos.length; idx++) {
        if (usados[idx]) continue;
        var norm = simplificarChave(cabecalhos[idx]);
        if (listaSinonimos.indexOf(norm) !== -1) {
          mapa[campoAlvo] = idx;
          usados[idx] = true;
          break;
        }
      }
    });

    return mapa;
  }

  function normalizarData(valorBruto) {
    var texto = String(valorBruto || "").trim();
    if (!texto) {
      return { ok: true, valor: "" };
    }

    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
    var br = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(texto);
    var ano, mes, dia;

    if (iso) {
      ano = Number(iso[1]);
      mes = Number(iso[2]);
      dia = Number(iso[3]);
    } else if (br) {
      dia = Number(br[1]);
      mes = Number(br[2]);
      ano = Number(br[3]);
    } else {
      return { ok: false, erro: "Data fora do padrão (use DD/MM/AAAA ou AAAA-MM-DD)" };
    }

    if (ano < 1990 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
      return { ok: false, erro: "Data inexistente no calendário" };
    }

    var dt = new Date(Date.UTC(ano, mes - 1, dia));
    if (
      dt.getUTCFullYear() !== ano ||
      dt.getUTCMonth() + 1 !== mes ||
      dt.getUTCDate() !== dia
    ) {
      return { ok: false, erro: "Data inexistente no calendário" };
    }

    var mm = mes < 10 ? "0" + mes : String(mes);
    var dd = dia < 10 ? "0" + dia : String(dia);
    return { ok: true, valor: ano + "-" + mm + "-" + dd };
  }

  function normalizarQuantidade(valorBruto) {
    var texto = String(valorBruto || "").trim();
    if (!texto) {
      return { ok: false, erro: "Quantidade não informada" };
    }
    if (!/^\d+$/.test(texto)) {
      return { ok: false, erro: "Quantidade deve ser inteiro positivo (recebido: '" + texto + "')" };
    }
    var numero = Number(texto);
    if (!Number.isSafeInteger(numero) || numero < 1) {
      return { ok: false, erro: "Quantidade deve ser maior ou igual a 1" };
    }
    return { ok: true, valor: numero };
  }

  function lerCelula(linha, indiceColuna) {
    if (indiceColuna === undefined || indiceColuna === null || indiceColuna < 0) {
      return "";
    }
    return indiceColuna < linha.length ? String(linha[indiceColuna] || "").trim() : "";
  }

  function processarLinhas(linhasBrutas, mapeamento) {
    var faltandoMapeamento = CAMPOS_PADRAO.filter(function (c) {
      return c.obrigatorio && (mapeamento[c.chave] === undefined || mapeamento[c.chave] < 0);
    }).map(function (c) {
      return c.rotulo;
    });

    if (faltandoMapeamento.length > 0) {
      return {
        erroMapeamento:
          "Associe as colunas obrigatórias antes de processar: " +
          faltandoMapeamento.join(", ") +
          ".",
        registros: [],
        validos: 0,
        comErro: 0,
      };
    }

    var registros = [];
    var validos = 0;
    var comErro = 0;

    linhasBrutas.forEach(function (cols, idx) {
      var erros = [];
      var codigoBruto = lerCelula(cols, mapeamento.codigo);
      var descricaoBruta = lerCelula(cols, mapeamento.descricao);
      var loteBruto = lerCelula(cols, mapeamento.lote);
      var qtdBruta = lerCelula(cols, mapeamento.quantidade);
      var dataBruta = lerCelula(cols, mapeamento.data_ref);

      var codigo = codigoBruto.toUpperCase().replace(/\s+/g, "-");
      if (!codigo) {
        erros.push("Código em branco");
      }

      var descricao = descricaoBruta.replace(/\s+/g, " ");
      if (!descricao) {
        erros.push("Descrição em branco");
      }

      var lote = loteBruto ? loteBruto.toUpperCase().replace(/\s+/g, "") : "SEM-LOTE";

      var resQtd = normalizarQuantidade(qtdBruta);
      if (!resQtd.ok) {
        erros.push(resQtd.erro);
      }

      var resData = normalizarData(dataBruta);
      if (!resData.ok) {
        erros.push(resData.erro);
      }

      var linhaValida = erros.length === 0;
      if (linhaValida) {
        validos++;
      } else {
        comErro++;
      }

      registros.push({
        linhaOrigem: idx + 2,
        valido: linhaValida,
        erros: erros,
        codigo: codigo,
        descricao: descricao,
        lote: lote,
        quantidade: resQtd.ok ? resQtd.valor : qtdBruta,
        data_ref: resData.ok ? resData.valor : dataBruta,
      });
    });

    return {
      erroMapeamento: null,
      registros: registros,
      validos: validos,
      comErro: comErro,
    };
  }

  function escaparCsvPontoVirgula(valor) {
    var texto = valor === null || valor === undefined ? "" : String(valor);
    if (/[;"\r\n]/.test(texto)) {
      return '"' + texto.replace(/"/g, '""') + '"';
    }
    return texto;
  }

  function gerarCsvImportacao(registros, incluirBom) {
    var cabecalho = "SEQ;CODIGO;DESCRICAO;LOTE;QUANTIDADE;DATA_REFERENCIA";
    var linhasSaida = [cabecalho];
    var seq = 1;

    registros.forEach(function (reg) {
      if (!reg.valido) return;
      linhasSaida.push(
        [
          seq++,
          escaparCsvPontoVirgula(reg.codigo),
          escaparCsvPontoVirgula(reg.descricao),
          escaparCsvPontoVirgula(reg.lote),
          escaparCsvPontoVirgula(reg.quantidade),
          escaparCsvPontoVirgula(reg.data_ref),
        ].join(";")
      );
    });

    var corpo = linhasSaida.join("\r\n");
    return incluirBom === false ? corpo : "\uFEFF" + corpo;
  }

  return {
    CAMPOS_PADRAO: CAMPOS_PADRAO,
    detectarDelimitador: detectarDelimitador,
    parsearGradeTabular: parsearGradeTabular,
    sugerirMapeamento: sugerirMapeamento,
    normalizarData: normalizarData,
    normalizarQuantidade: normalizarQuantidade,
    processarLinhas: processarLinhas,
    gerarCsvImportacao: gerarCsvImportacao,
  };
});
