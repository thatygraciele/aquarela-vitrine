
 // Dashboard Aquarela Moda Kids
// Somente leitura: não altera produtos, vendas, estoque ou pedidos.
(() => {
  const $ = id => document.getElementById(id);

  let banco = null;
  let carregando = false;
  let ultimaAtualizacao = 0;

  const reais = valor => Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const inteiro = valor => Number(valor || 0).toLocaleString("pt-BR");

  const escapar = valor => String(valor ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);

  function dataLocal(data) {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
  }

  function formatarData(data) {
    return data.split("-").reverse().join("/");
  }

  function periodoSelecionado() {
    const hoje = new Date();
    const fimHoje = dataLocal(hoje);
    const opcao = $("dashboard-periodo")?.value || "mes";

    let inicio = new Date(hoje);
    let fim = fimHoje;

    if (opcao === "hoje") {
      inicio = new Date(hoje);
    } else if (opcao === "30dias") {
      inicio.setDate(inicio.getDate() - 29);
    } else if (opcao === "ano") {
      inicio = new Date(hoje.getFullYear(), 0, 1);
    } else if (opcao === "personalizado") {
      const dataInicio = $("dashboard-data-inicio")?.value;
      const dataFim = $("dashboard-data-fim")?.value;

      if (!dataInicio || !dataFim) {
        throw new Error("Escolha a data inicial e a data final.");
      }

      if (dataInicio > dataFim) {
        throw new Error("A data inicial não pode ser posterior à data final.");
      }

      if (dataFim > fimHoje) {
        throw new Error("A data final não pode ser posterior a hoje.");
      }

      return { inicio: dataInicio, fim: dataFim };
    } else {
      inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    }

    return { inicio: dataLocal(inicio), fim };
  }

  function atualizarCamposData() {
    const personalizado = $("dashboard-periodo")?.value === "personalizado";
    const campos = $("dashboard-datas");

    if (!campos) return;

    campos.hidden = !personalizado;

    if (personalizado) {
      const hoje = dataLocal(new Date());
      const inicio = $("dashboard-data-inicio");
      const fim = $("dashboard-data-fim");

      inicio.max = hoje;
      fim.max = hoje;

      if (!inicio.value) inicio.value = hoje;
      if (!fim.value) fim.value = hoje;
    }
  }

  async function buscarTodas(queryBase) {
    const resultado = [];
    const tamanhoPagina = 1000;

    for (let inicio = 0; ; inicio += tamanhoPagina) {
      const { data, error } = await queryBase.range(
        inicio,
        inicio + tamanhoPagina - 1
      );

      if (error) throw error;

      resultado.push(...(data || []));

      if (!data || data.length < tamanhoPagina) break;
    }

    return resultado;
  }

  function cartao(titulo, valor, detalhe, cor, icone) {
    return `
      <article class="dash-card dash-card-${cor}">
        <div class="dash-card-topo">
          <span class="dash-card-titulo">${titulo}</span>
          <span class="dash-icone" aria-hidden="true">${icone}</span>
        </div>
        <strong class="dash-card-valor">${valor}</strong>
        <small class="dash-card-detalhe">${detalhe}</small>
      </article>
    `;
  }

  function barra(titulo, valor, maximo, detalhe, posicao = "") {
    const percentual = maximo > 0
      ? Math.max(2, Math.round(valor / maximo * 100))
      : 0;

    return `
      <div class="dash-barra-item">
        <div class="dash-barra-cabecalho">
          <strong>${escapar(titulo)}</strong>
          <span>${escapar(detalhe)}</span>
        </div>
        <div class="dash-barra-fundo">
          <div class="dash-barra-preenchida ${posicao}"
            style="width:${percentual}%"></div>
        </div>
      </div>
    `;
  }

  function mostrarErro(mensagem) {
    const aviso = $("dashboard-aviso");
    if (aviso) aviso.textContent = mensagem;
  }

  function graficoFaturamento(vendas) {
    const dias = {};

    vendas.forEach(v => {
      const dia = v.data_venda;
      dias[dia] = (dias[dia] || 0) + Number(v.valor_final || 0);
    });

    const registros = Object.entries(dias).sort((a, b) =>
      a[0].localeCompare(b[0])
    );

    if (!registros.length) {
      return `<p class="dash-vazio">Ainda não há faturamento neste período.</p>`;
    }

    const maior = Math.max(...registros.map(item => item[1]), 1);

    return `
      <div class="dash-grafico">
        ${registros.map(([dia, valor]) => {
          const altura = Math.max(5, Math.round(valor / maior * 100));
          const data = dia.split("-").reverse().slice(0, 2).join("/");
          return `
            <div class="dash-coluna">
              <strong title="${reais(valor)}">${reais(valor)}</strong>
              <div class="dash-coluna-fundo">
                <div class="dash-coluna-preenchida"
                  style="height:${altura}%"></div>
              </div>
              <small>${data}</small>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  async function carregar() {
    if (!banco || carregando) return;

    carregando = true;
    mostrarErro("Atualizando os dados...");

    try {
      const periodo = periodoSelecionado();

      const consultaVendas = banco.from("vendas")
        .select("id, produto_nome, categoria, quantidade, valor_final, custo_unitario, taxa_unitaria, estornada_em, data_venda")
        .gte("data_venda", periodo.inicio)
        .lte("data_venda", periodo.fim)
        .order("data_venda", { ascending: true });

      const consultaProdutos = banco.from("produtos")
        .select("id, nome, status, tamanhos_produto(quantidade, reservada, vendida, disponivel)");

      const consultaPedidos = banco.from("pedidos")
        .select("id, status");

      const [vendas, produtos, pedidos] = await Promise.all([
        buscarTodas(consultaVendas),
        buscarTodas(consultaProdutos),
        buscarTodas(consultaPedidos)
      ]);

      const vendasValidas = vendas.filter(v => !v.estornada_em);

      const faturamento = vendasValidas.reduce(
        (soma, v) => soma + Number(v.valor_final || 0), 0
      );

      const pecasVendidas = vendasValidas.reduce(
        (soma, v) => soma + Number(v.quantidade || 0), 0
      );

      const vendasComCusto = vendasValidas.filter(v =>
        v.custo_unitario !== null &&
        v.custo_unitario !== undefined &&
        v.taxa_unitaria !== null &&
        v.taxa_unitaria !== undefined
      );

      const lucroEstimado = vendasComCusto.reduce((soma, v) => {
        const custoTotal =
          (Number(v.custo_unitario) + Number(v.taxa_unitaria)) *
          Number(v.quantidade || 0);

        return soma + Number(v.valor_final || 0) - custoTotal;
      }, 0);

      const semCusto = vendasValidas.length - vendasComCusto.length;

      const estoque = produtos.reduce((total, produto) => {
        for (const tamanho of produto.tamanhos_produto || []) {
          total.disponivel += Number(tamanho.disponivel || 0);
          total.reservado += Number(tamanho.reservada || 0);
          total.vendido += Number(tamanho.vendida || 0);
        }
        return total;
      }, { disponivel: 0, reservado: 0, vendido: 0 });

      const pendentes = pedidos.filter(p =>
        ["reservado", "aguardando_entrega", "aguardando_retirada"].includes(p.status)
      ).length;

      const entregas = pedidos.filter(p =>
        p.status === "aguardando_entrega"
      ).length;

      const retiradas = pedidos.filter(p =>
        p.status === "aguardando_retirada"
      ).length;

      const devolvidos = pedidos.filter(p =>
        p.status === "devolvido"
      ).length;

      const cancelados = pedidos.filter(p =>
        p.status === "cancelado"
      ).length;

      const ranking = {};

      for (const venda of vendasValidas) {
        const nome = venda.produto_nome || "Produto sem nome";
        ranking[nome] = (ranking[nome] || 0) + Number(venda.quantidade || 0);
      }

      const maisVendidos = Object.entries(ranking)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

      const maiorQuantidade = Math.max(
        0,
        ...maisVendidos.map(item => item[1])
      );

      const nomePeriodo = periodo.inicio === periodo.fim
        ? formatarData(periodo.inicio)
        : `${formatarData(periodo.inicio)} até ${formatarData(periodo.fim)}`;

      const conteudo = $("dashboard-conteudo");
      if (!conteudo) return;

      conteudo.innerHTML = `
        <div class="dash-periodo-info">
          <span>📅 Período analisado</span>
          <strong>${escapar(nomePeriodo)}</strong>
        </div>

        <div class="dash-grade">
          ${cartao("Faturamento", reais(faturamento), "Vendas não estornadas", "rosa", "💰")}
          ${cartao("Lucro estimado", reais(lucroEstimado), semCusto ? `${semCusto} venda(s) sem custo ou taxa` : "Custos considerados", "verde", "📈")}
          ${cartao("Peças vendidas", inteiro(pecasVendidas), "Unidades no período", "azul", "🛍️")}
          ${cartao("Pedidos pendentes", inteiro(pendentes), "Reservas e pedidos em aberto", "amarelo", "📦")}
        </div>

        <section class="dash-bloco">
          <h2>📊 Faturamento no período</h2>
          ${graficoFaturamento(vendasValidas)}
        </section>

        <section class="dash-bloco">
          <h2>📦 Estoque atual</h2>
          <div class="dash-grade">
            ${cartao("Disponíveis", inteiro(estoque.disponivel), "Podem ser vendidas", "verde", "🟢")}
            ${cartao("Reservadas", inteiro(estoque.reservado), "Aguardando confirmação", "amarelo", "🟡")}
            ${cartao("Vendidas", inteiro(estoque.vendido), "Unidades registradas", "rosa", "🛍️")}
          </div>
        </section>

        <section class="dash-bloco">
          <h2>🏆 Produtos mais vendidos</h2>
          ${
            maisVendidos.length
              ? `<div class="dash-barras">
                  ${maisVendidos.map((item, i) =>
                    barra(item[0], item[1], maiorQuantidade,
                      `${inteiro(item[1])} un.`, `dash-barra-cor-${i + 1}`)
                  ).join("")}
                </div>`
              : `<p class="dash-vazio">Ainda não há vendas neste período.</p>`
          }
        </section>

        <section class="dash-bloco">
          <h2>🚚 Acompanhamento dos pedidos</h2>
          <div class="dash-grade">
            ${cartao("Aguardando entrega", inteiro(entregas), "Pedidos para entregar", "azul", "🚚")}
            ${cartao("Aguardando retirada", inteiro(retiradas), "Pedidos para buscar", "amarelo", "🛍️")}
            ${cartao("Devolvidos", inteiro(devolvidos), "Pedidos devolvidos", "rosa", "↩️")}
            ${cartao("Cancelados", inteiro(cancelados), "Pedidos cancelados", "verde", "✖️")}
          </div>
        </section>

        ${
          semCusto
            ? `<p class="dash-observacao">ℹ️ O lucro estimado considera somente vendas com custo e taxa cadastrados. ${semCusto} registro(s) ficaram fora desse cálculo.</p>`
            : ""
        }
      `;

      mostrarErro("");
      ultimaAtualizacao = Date.now();

    } catch (erro) {
      console.error("Erro no Dashboard:", erro);
      mostrarErro(erro.message || "Não foi possível carregar os indicadores. Confira sua conexão e tente novamente.");
    } finally {
      carregando = false;
    }
  }

  document.addEventListener("painel-aberto", evento => {
    banco = evento.detail;
    atualizarCamposData();
    carregar();
  });

  document.addEventListener("venda-alterada", () => {
    if (banco) carregar();
  });

  document.addEventListener("pedido-alterado", () => {
    if (banco) carregar();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && banco && Date.now() - ultimaAtualizacao > 60000) {
      carregar();
    }
  });

  document.addEventListener("change", evento => {
    if (evento.target?.id === "dashboard-periodo") {
      atualizarCamposData();
      carregar();
    }

    if (
      evento.target?.id === "dashboard-data-inicio" ||
      evento.target?.id === "dashboard-data-fim"
    ) {
      if ($("dashboard-periodo")?.value === "personalizado") {
        carregar();
      }
    }
  });

  document.addEventListener("click", evento => {
    if (evento.target?.id === "dashboard-atualizar") {
      carregar();
    }
  });
})();
