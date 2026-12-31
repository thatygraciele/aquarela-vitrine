
// Crediário Aquarela Moda Kids
// Consulta contas, parcelas e registra recebimentos pelo Supabase.
(() => {
  const $ = id => document.getElementById(id);

  let banco = null;
  let contas = [];
  let recebimentos = [];
  let carregando = false;

  const nomesContas = {
    banco_renata: "Banco — Renata",
    dinheiro_comigo: "Dinheiro físico — Tati",
    dinheiro_renata: "Dinheiro físico — Renata"
  };

  const formas = {
    pix: "Pix",
    dinheiro: "Dinheiro",
    credito: "Cartão de crédito",
    debito: "Cartão de débito"
  };

  const reais = valor => Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const hoje = () => {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  };

  const dataBR = valor => {
    if (!valor) return "—";
    const [ano, mes, dia] = String(valor).slice(0, 10).split("-");
    return `${dia}/${mes}/${ano}`;
  };

  const criar = (tag, classe, texto) => {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
  };

  function avisar(texto, erro = false) {
    const el = $("crediario-aviso");
    el.textContent = texto;
    el.style.color = erro ? "#b42318" : "";
  }

  function centavos(valor) {
    return Math.round(Number(valor || 0) * 100);
  }

  function saldoParcela(parcela) {
    const recebido = (parcela.crediario_recebimento_parcelas || [])
      .reduce((soma, item) => soma + centavos(item.valor), 0);

    return Math.max(0, centavos(parcela.valor) - recebido);
  }

  function parcelasAbertas(conta) {
    return (conta.crediario_parcelas || [])
      .map(p => ({ ...p, restante: saldoParcela(p) }))
      .filter(p => p.restante > 0);
  }

  function saldoConta(conta) {
    return parcelasAbertas(conta)
      .reduce((soma, p) => soma + p.restante, 0);
  }

  function nomeStatusParcela(parcela) {
    if (parcela.restante <= 0) return "Paga";
    if (parcela.vencimento < hoje()) return "Atrasada";
    if (parcela.vencimento === hoje()) return "Vence hoje";
    return "Em aberto";
  }

  function criarResumo() {
    const area = $("crediario-resumo");

    const abertas = contas.filter(c => c.status === "aberta");
    const total = abertas.reduce((s, c) => s + saldoConta(c), 0);
    const atrasadas = abertas.reduce((s, c) =>
      s + parcelasAbertas(c).filter(p => p.vencimento < hoje()).length, 0);

    const cartoes = [
      ["Contas abertas", abertas.length],
      ["Total a receber", reais(total / 100)],
      ["Parcelas atrasadas", atrasadas]
    ];

    area.replaceChildren();

    cartoes.forEach(([titulo, valor]) => {
      const card = criar("article", "crediario-cartao");
      card.append(
        criar("span", "", titulo),
        criar("strong", "", String(valor))
      );
      area.append(card);
    });
  }

  function renderizarConta(conta) {
    const card = criar("article", "crediario-conta");
    const detalhes = criar("div", "crediario-conta-detalhes");

    detalhes.append(
      criar("h3", "", conta.cliente_nome),
      criar("p", "", "Telefone: " + (conta.telefone || "Não informado")),
      criar("p", "", "Valor original: " + reais(conta.valor_total)),
      criar("strong", "", "Saldo em aberto: " + reais(saldoConta(conta) / 100))
    );

    const parcelas = parcelasAbertas(conta);

    if (!parcelas.length) {
      detalhes.append(criar("p", "", "Todas as parcelas foram pagas."));
    } else {
      parcelas.forEach(p => {
        const linha = criar("div", "crediario-parcela");

        linha.append(
          criar("strong", "", `Parcela ${p.numero}`),
          criar("p", "", "Vencimento: " + dataBR(p.vencimento)),
          criar("p", "", "Valor: " + reais(p.valor)),
          criar("p", "", "Restante: " + reais(p.restante / 100)),
          criar("small", "", nomeStatusParcela(p))
        );

        detalhes.append(linha);
      });

      const botao = criar("button", "botao", "Registrar recebimento");
      botao.type = "button";
      botao.addEventListener("click", () => abrirRecebimento(conta));
      detalhes.append(botao);
    }

    card.append(detalhes);
    return card;
  }

  function renderizarContas() {
    const area = $("crediario-lista");
    const busca = $("crediario-busca").value.trim().toLowerCase();
    const filtro = $("crediario-filtro").value;

    const lista = contas.filter(conta => {
      if (conta.status !== "aberta") return false;

      if (!(conta.cliente_nome || "").toLowerCase().includes(busca)) {
        return false;
      }

      const parcelas = parcelasAbertas(conta);

      if (filtro === "atrasadas") {
        return parcelas.some(p => p.vencimento < hoje());
      }

      if (filtro === "hoje") {
        return parcelas.some(p => p.vencimento === hoje());
      }

      if (filtro === "proximas") {
        const limite = new Date();
        limite.setDate(limite.getDate() + 7);

        const dataLimite = [
          limite.getFullYear(),
          String(limite.getMonth() + 1).padStart(2, "0"),
          String(limite.getDate()).padStart(2, "0")
        ].join("-");

        return parcelas.some(p =>
          p.vencimento >= hoje() && p.vencimento <= dataLimite
        );
      }

      return true;
    });

    area.replaceChildren(
      ...(lista.length
        ? lista.map(renderizarConta)
        : [criar("p", "vazio", "Nenhuma conta encontrada neste filtro.")]
      )
    );
  }

  function renderizarHistorico() {
    const area = $("crediario-historico");
    area.replaceChildren();

    if (!recebimentos.length) {
      area.append(criar("p", "vazio", "Nenhum pagamento registrado ainda."));
      return;
    }

    recebimentos.forEach(r => {
      const card = criar("article", "crediario-pagamento");
      const detalhes = criar("div", "crediario-conta-detalhes");

      detalhes.append(
        criar("strong", "", r.cliente_nome || "Cliente"),
        criar("p", "", reais(r.valor)),
        criar("p", "", formas[r.forma_pagamento] || r.forma_pagamento),
        criar("p", "", "Data: " + dataBR(r.data_recebimento)),
        criar("p", "", nomesContas[r.conta_financeira_id] || "")
      );

      if (r.responsavel) {
        detalhes.append(criar(
          "p",
          "",
          "Recebido por: " + (r.responsavel === "tati" ? "Tati" : "Renata")
        ));
      }

      if (r.descricao) {
        detalhes.append(criar("p", "", r.descricao));
      }

      card.append(detalhes);
      area.append(card);
    });
  }

  async function carregar() {
    if (!banco || carregando) return;

    carregando = true;
    avisar("Carregando crediário...");

    try {
      const [resContas, resRecebimentos] = await Promise.all([
        banco.from("crediario_contas")
          .select(`
            id,
            cliente_nome,
            telefone,
            valor_total,
            status,
            criada_em,
            crediario_parcelas (
              id,
              numero,
              valor,
              vencimento,
              crediario_recebimento_parcelas (valor)
            )
          `)
          .order("criada_em", { ascending: false }),

        banco.from("crediario_recebimentos")
          .select(`
            id,
            conta_id,
            valor,
            forma_pagamento,
            conta_financeira_id,
            responsavel,
            data_recebimento,
            descricao
          `)
          .order("data_recebimento", { ascending: false })
      ]);

      if (resContas.error) throw resContas.error;
      if (resRecebimentos.error) throw resRecebimentos.error;

      contas = resContas.data || [];
      recebimentos = resRecebimentos.data || [];

      criarResumo();
      renderizarContas();
      await carregarNomesHistorico();

      avisar("Crediário atualizado.");
    } catch (erro) {
      console.error(erro);
      avisar(
        "Não foi possível carregar o crediário: " + (erro.message || ""),
        true
      );
    } finally {
      carregando = false;
    }
  }

  async function carregarNomesHistorico() {
    if (!recebimentos.length) {
      renderizarHistorico();
      return;
    }

    const ids = [...new Set(recebimentos.map(r => r.conta_id))];

    const { data, error } = await banco
      .from("crediario_contas")
      .select("id, cliente_nome")
      .in("id", ids);

    if (error) throw error;

    const nomes = Object.fromEntries(
      (data || []).map(c => [c.id, c.cliente_nome])
    );

    recebimentos = recebimentos.map(r => ({
      ...r,
      cliente_nome: nomes[r.conta_id] || "Cliente"
    }));

    renderizarHistorico();
  }

  function abrirRecebimento(conta) {
    const dialog = document.createElement("dialog");
    dialog.className = "crediario-dialog";

    const form = document.createElement("form");
    form.method = "dialog";

    form.append(
      criar("h2", "", "Registrar recebimento"),
      criar("p", "", conta.cliente_nome),
      criar("p", "", "Marque os valores que serão recebidos em cada parcela.")
    );

    const alocacoes = [];

    parcelasAbertas(conta).forEach(p => {
      const linha = criar("div", "crediario-parcela");
      const rotulo = document.createElement("label");

      rotulo.textContent =
        `Parcela ${p.numero} · Restante: ${reais(p.restante / 100)}`;

      const campo = document.createElement("input");
      campo.type = "number";
      campo.min = "0";
      campo.step = "0.01";
      campo.inputMode = "decimal";
      campo.placeholder = "Valor recebido nesta parcela";

      campo.addEventListener("input", atualizarTotal);

      rotulo.append(campo);
      linha.append(rotulo);
      form.append(linha);

      alocacoes.push({ parcela_id: p.id, campo, restante: p.restante });
    });

    const total = criar("strong", "", "Total do recebimento: R$ 0,00");
    form.append(total);

    const meio = document.createElement("select");
    meio.required = true;

    meio.append(new Option("Escolha a forma de pagamento", ""));
    Object.entries(formas).forEach(([valor, nome]) => {
      meio.append(new Option(nome, valor));
    });

    const labelMeio = criar("label", "", "Forma de pagamento");
    labelMeio.append(meio);
    form.append(labelMeio);

    const responsavel = document.createElement("select");
    responsavel.append(
      new Option("Escolha quem recebeu", ""),
      new Option("Tati", "tati"),
      new Option("Renata", "renata")
    );

    const labelResponsavel = criar("label", "", "Quem recebeu o dinheiro?");
    labelResponsavel.append(responsavel);
    labelResponsavel.hidden = true;
    form.append(labelResponsavel);

    meio.addEventListener("change", () => {
      labelResponsavel.hidden = meio.value !== "dinheiro";
      responsavel.required = meio.value === "dinheiro";
      if (meio.value !== "dinheiro") responsavel.value = "";
    });

    const data = document.createElement("input");
    data.type = "date";
    data.value = hoje();
    data.required = true;

    const labelData = criar("label", "", "Data do recebimento");
    labelData.append(data);
    form.append(labelData);

    const descricao = document.createElement("input");
    descricao.maxLength = 500;
    descricao.placeholder = "Observação (opcional)";

    const labelDescricao = criar("label", "", "Descrição");
    labelDescricao.append(descricao);
    form.append(labelDescricao);

    const botoes = criar("div", "filtros");
    const salvar = criar("button", "botao", "Confirmar recebimento");
    salvar.type = "submit";

    const fechar = criar("button", "botao suave", "Voltar");
    fechar.type = "button";
    fechar.addEventListener("click", () => dialog.close());

    botoes.append(salvar, fechar);
    form.append(botoes);

    form.addEventListener("submit", async e => {
      e.preventDefault();

      if (!meio.value) {
        alert("Escolha a forma de pagamento.");
        return;
      }

      if (meio.value === "dinheiro" && !responsavel.value) {
        alert("Escolha quem recebeu o dinheiro.");
        return;
      }

      const escolhidas = alocacoes
        .map(a => ({
          parcela_id: a.parcela_id,
          valor: Number(a.campo.value || 0)
        }))
        .filter(a => a.valor > 0);

      if (!escolhidas.length) {
        alert("Informe o valor recebido em pelo menos uma parcela.");
        return;
      }

      for (const item of escolhidas) {
        const parcela = alocacoes.find(a => a.parcela_id === item.parcela_id);

        if (
          !Number.isFinite(item.valor) ||
          item.valor <= 0 ||
          centavos(item.valor) > parcela.restante ||
          centavos(item.valor) !== Math.round(item.valor * 100)
        ) {
          alert("Confira os valores. Nenhum pagamento pode ultrapassar o saldo da parcela.");
          return;
        }
      }

      const valorTotal = escolhidas.reduce(
        (soma, a) => soma + centavos(a.valor),
        0
      ) / 100;

      salvar.disabled = true;
      salvar.textContent = "Registrando...";

      try {
        const { error } = await banco.rpc("crediario_registrar_recebimento", {
          p_recebimento_id: crypto.randomUUID(),
          p_conta_id: conta.id,
          p_valor: valorTotal,
          p_forma_pagamento: meio.value,
          p_data: data.value,
          p_responsavel: meio.value === "dinheiro" ? responsavel.value : null,
          p_descricao: descricao.value.trim(),
          p_alocacoes: escolhidas
        });

        if (error) throw error;

        dialog.close();
        dialog.remove();

        await carregar();

        document.dispatchEvent(new Event("financeiro-atualizar"));
        alert("Recebimento registrado com sucesso!");
      } catch (erro) {
        console.error(erro);
        alert("Não foi possível registrar o recebimento: " + (erro.message || ""));
        salvar.disabled = false;
        salvar.textContent = "Confirmar recebimento";
      }
    });

    function atualizarTotal() {
      const soma = alocacoes.reduce(
        (s, a) => s + centavos(a.campo.value),
        0
      );

      total.textContent = "Total do recebimento: " + reais(soma / 100);
    }

    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();

    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  }

  $("crediario-busca").addEventListener("input", renderizarContas);
  $("crediario-filtro").addEventListener("change", renderizarContas);
  $("crediario-atualizar").addEventListener("click", carregar);

  document.addEventListener("painel-aberto", e => {
    banco = e.detail;
    carregar();
  });

  document.addEventListener("venda-alterada", () => {
    if (banco) carregar();
  });

  document.querySelector('[data-aba="crediario"]')
    .addEventListener("click", () => {
      if (banco) carregar();
    });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && banco && !$("painel").hidden) carregar();
  });
})();
