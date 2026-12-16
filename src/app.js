/* Controlador de interface do Padronizador Offline de Planilhas */
(function () {
  "use strict";

  var EXEMPLOS = {
    clienteA: [
      "Cód. Produto;Descrição;Nº Lote;Qtde;Validade",
      " cx 104 ; Luva de procedimento M ; lt 882 ; 25 ; 30/11/2027 ",
      " sr 210 ; Seringa descartável 5ml ; lt 419 ; 120 ; 15/08/2028 ",
      " gz 015 ; Compressa de gaze estéril ; ; 40 ; 10/05/2027 ",
      " at 008 ; Atadura de crepom 10cm ; lt 105 ; 60 ; 2028-02-28 ",
    ].join("\n"),

    clienteB: [
      "Validade\tUnidades\tMaterial\tPartida\tReferencia",
      "18/09/2027\t15\t Caixa térmica 12L \tP990\tct-012",
      "01/12/2027\t80\tMáscara cirúrgica tripla\tP431\tms-300",
      "22/07/2028\t30\tÁlcool 70% 1L\tP208\tal-700",
    ].join("\n"),

    comErros: [
      "SKU,Produto,Lote,Quantidade,Data",
      "SP-001,Soro fisiológico 500ml,L501,36,14/10/2027",
      ",Cateter intravenoso 20G,L320,50,19/06/2027",
      "AG-040,Agulha descartável 25x7,L112,0,12/09/2027",
      "ES-019,Esparadrapo impermeável,L774,14,31/02/2027",
      "AL-500,Algodão hidrófilo 500g,L605,20,05/01/2028",
    ].join("\n"),
  };

  var estado = {
    grade: null,
    mapeamento: {},
    resultado: null,
    ultimoArquivo: null,
  };

  var inputArquivo = document.getElementById("input-arquivo");
  var selectEncoding = document.getElementById("select-encoding");
  var selectDelimitador = document.getElementById("select-delimitador");
  var statusArquivo = document.getElementById("status-arquivo");
  var areaTexto = document.getElementById("area-texto");
  var btnProcessarTexto = document.getElementById("btn-processar-texto");
  var btnLimpar = document.getElementById("btn-limpar");

  var painelMapeamento = document.getElementById("painel-mapeamento");
  var gradeMapeamento = document.getElementById("grade-mapeamento");
  var erroMapeamento = document.getElementById("erro-mapeamento");

  var painelResultado = document.getElementById("painel-resultado");
  var contTotal = document.getElementById("cont-total");
  var contValidas = document.getElementById("cont-validas");
  var contErros = document.getElementById("cont-erros");
  var chkApenasErros = document.getElementById("chk-apenas-erros");
  var btnExportar = document.getElementById("btn-exportar");
  var corpoPrevia = document.getElementById("corpo-previa");

  function nomeDelimitador(sep) {
    if (sep === "\t") return "Tabulação (Excel)";
    if (sep === ",") return "Vírgula (,)";
    return "Ponto e vírgula (;)";
  }

  function renderizarSeletoresMapeamento() {
    gradeMapeamento.replaceChildren();
    var cabecalhos = estado.grade ? estado.grade.cabecalhos : [];

    ConversorPlanilha.CAMPOS_PADRAO.forEach(function (campo) {
      var caixa = document.createElement("div");
      caixa.className = "campo-mapa";

      var label = document.createElement("label");
      label.className = "rotulo";
      label.setAttribute("for", "mapa-" + campo.chave);
      label.textContent = campo.rotulo + (campo.obrigatorio ? " *" : " (opcional)");

      var select = document.createElement("select");
      select.id = "mapa-" + campo.chave;

      var optVazio = document.createElement("option");
      optVazio.value = "-1";
      optVazio.textContent = campo.obrigatorio ? "-- Selecione --" : "-- Não possui --";
      select.appendChild(optVazio);

      cabecalhos.forEach(function (nomeCol, idx) {
        var opt = document.createElement("option");
        opt.value = String(idx);
        opt.textContent = nomeCol;
        if (estado.mapeamento[campo.chave] === idx) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });

      select.addEventListener("change", function () {
        estado.mapeamento[campo.chave] = Number(select.value);
        recalcularResultado();
      });

      caixa.append(label, select);
      gradeMapeamento.appendChild(caixa);
    });
  }

  function renderizarTabelaPrevia() {
    corpoPrevia.replaceChildren();
    if (!estado.resultado) return;

    var apenasErros = chkApenasErros.checked;
    var lista = estado.resultado.registros.filter(function (reg) {
      return !apenasErros || !reg.valido;
    });

    if (lista.length === 0) {
      var trVazio = document.createElement("tr");
      var tdVazio = document.createElement("td");
      tdVazio.colSpan = 8;
      tdVazio.className = "vazio";
      tdVazio.textContent = apenasErros
        ? "Nenhuma linha com erro encontrada nesta planilha."
        : "Nenhuma linha de dados encontrada.";
      trVazio.appendChild(tdVazio);
      corpoPrevia.appendChild(trVazio);
      return;
    }

    lista.forEach(function (reg) {
      var tr = document.createElement("tr");
      if (!reg.valido) {
        tr.className = "linha-invalida";
      }

      var tdLinha = document.createElement("td");
      tdLinha.className = "num";
      tdLinha.textContent = "#" + reg.linhaOrigem;

      var tdCod = document.createElement("td");
      tdCod.className = "mono";
      tdCod.textContent = reg.codigo || "—";

      var tdDesc = document.createElement("td");
      tdDesc.textContent = reg.descricao || "—";

      var tdLote = document.createElement("td");
      tdLote.className = "mono";
      tdLote.textContent = reg.lote || "—";

      var tdQtd = document.createElement("td");
      tdQtd.className = "num";
      tdQtd.textContent = reg.quantidade !== "" ? String(reg.quantidade) : "—";

      var tdData = document.createElement("td");
      tdData.className = "mono";
      tdData.textContent = reg.data_ref || "—";

      var tdStatus = document.createElement("td");
      var badge = document.createElement("span");
      badge.className = "tag-status " + (reg.valido ? "tag-ok" : "tag-erro");
      badge.textContent = reg.valido ? "● Válida" : "▲ Revisar";
      tdStatus.appendChild(badge);

      var tdObs = document.createElement("td");
      tdObs.textContent = reg.valido ? "Pronta para importação" : reg.erros.join("; ");

      tr.append(tdLinha, tdCod, tdDesc, tdLote, tdQtd, tdData, tdStatus, tdObs);
      corpoPrevia.appendChild(tr);
    });
  }

  function recalcularResultado() {
    if (!estado.grade || estado.grade.cabecalhos.length === 0) {
      painelMapeamento.hidden = true;
      painelResultado.hidden = true;
      return;
    }

    painelMapeamento.hidden = false;
    var res = ConversorPlanilha.processarLinhas(estado.grade.linhas, estado.mapeamento);
    estado.resultado = res;

    if (res.erroMapeamento) {
      erroMapeamento.textContent = res.erroMapeamento;
      erroMapeamento.hidden = false;
      painelResultado.hidden = true;
      return;
    }

    erroMapeamento.hidden = true;
    painelResultado.hidden = false;

    contTotal.textContent = String(res.registros.length);
    contValidas.textContent = String(res.validos);
    contErros.textContent = String(res.comErro);
    btnExportar.disabled = res.validos === 0;

    renderizarTabelaPrevia();
  }

  function carregarTextoBruto(texto, origemDescricao) {
    var sepForcado = selectDelimitador.value || null;
    var grade = ConversorPlanilha.parsearGradeTabular(texto, sepForcado);
    estado.grade = grade;

    if (grade.cabecalhos.length === 0) {
      statusArquivo.textContent = "Nenhum dado válido identificado na entrada.";
      painelMapeamento.hidden = true;
      painelResultado.hidden = true;
      return;
    }

    statusArquivo.textContent =
      origemDescricao +
      " · Separador: " +
      nomeDelimitador(grade.delimitador) +
      " · " +
      grade.linhas.length +
      " linha(s) de dados.";

    estado.mapeamento = ConversorPlanilha.sugerirMapeamento(grade.cabecalhos);
    renderizarSeletoresMapeamento();
    recalcularResultado();
  }

  function lerArquivoSelecionado(arquivo) {
    if (!arquivo) return;
    estado.ultimoArquivo = arquivo;
    var leitor = new FileReader();
    var encoding = selectEncoding.value || "UTF-8";

    leitor.onload = function (ev) {
      var conteudo = String(ev.target.result || "");
      areaTexto.value = conteudo;
      carregarTextoBruto(conteudo, "Arquivo: " + arquivo.name + " (" + encoding + ")");
    };
    leitor.onerror = function () {
      statusArquivo.textContent = "Falha ao ler o arquivo local.";
    };
    leitor.readAsText(arquivo, encoding);
  }

  function baixarCsvPadronizado() {
    if (!estado.resultado || estado.resultado.validos === 0) return;

    var csv = ConversorPlanilha.gerarCsvImportacao(estado.resultado.registros, true);
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);

    var hoje = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    var link = document.createElement("a");
    link.href = url;
    link.download = "planilha_padronizada_" + hoje + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  inputArquivo.addEventListener("change", function () {
    if (inputArquivo.files && inputArquivo.files[0]) {
      lerArquivoSelecionado(inputArquivo.files[0]);
    }
  });

  selectEncoding.addEventListener("change", function () {
    if (estado.ultimoArquivo) {
      lerArquivoSelecionado(estado.ultimoArquivo);
    }
  });

  selectDelimitador.addEventListener("change", function () {
    if (areaTexto.value.trim()) {
      carregarTextoBruto(areaTexto.value, "Reprocessado com separador selecionado");
    }
  });

  btnProcessarTexto.addEventListener("click", function () {
    estado.ultimoArquivo = null;
    inputArquivo.value = "";
    carregarTextoBruto(areaTexto.value, "Dados lidos da área de texto");
  });

  btnLimpar.addEventListener("click", function () {
    estado.grade = null;
    estado.resultado = null;
    estado.ultimoArquivo = null;
    inputArquivo.value = "";
    areaTexto.value = "";
    chkApenasErros.checked = false;
    statusArquivo.textContent = "Nenhum arquivo selecionado.";
    painelMapeamento.hidden = true;
    painelResultado.hidden = true;
  });

  document.querySelectorAll("[data-exemplo]").forEach(function (botao) {
    botao.addEventListener("click", function () {
      var chave = botao.getAttribute("data-exemplo");
      var texto = EXEMPLOS[chave] || "";
      estado.ultimoArquivo = null;
      inputArquivo.value = "";
      selectDelimitador.value = "";
      chkApenasErros.checked = false;
      areaTexto.value = texto;
      carregarTextoBruto(texto, "Exemplo carregado (" + botao.textContent + ")");
    });
  });

  chkApenasErros.addEventListener("change", renderizarTabelaPrevia);
  btnExportar.addEventListener("click", baixarCsvPadronizado);
})();
