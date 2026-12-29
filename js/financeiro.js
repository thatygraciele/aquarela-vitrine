
// Financeiro Aquarela Moda Kids
// Consulta saldos e registra movimentações pelas funções seguras do Supabase.
(() => {
  const $ = id => document.getElementById(id);

  let banco = null;
  let carregando = false;

  const contas = {
    banco_renata: "Banco — Renata",
    dinheiro_comigo: "Dinheiro físico — Tati",
    dinheiro_renata: "Dinheiro físico — Renata"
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

  function avisar(texto, erro = false) {
    const el = $("financeiro-aviso");
    if (!el) return;
    el.textContent = texto;
    el.style.color = erro ? "#b42318" : "";
  }

  function criar(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function preencherContas() {
    ["f-conta", "f-origem", "f-destino"].forEach(id => {
      const select = $(id);
      if (!select) return;

      select.replaceChildren();

      Object.entries(contas).forEach(([idConta, nome]) => {
        const opcao = document.createElement("option");
        opcao.value = idConta;
        opcao.textContent = nome;
        select.append(opcao);
      });
    });

    if ($("f-destino")) {
      $("f-destino").value = "dinheiro_comigo";
    }
  }

  function ajustarResponsavel() {
    const retirada = $("f-tipo").value === "retirada";
    $("f-responsavel-area").hidden = !retirada;
    $("f-responsavel").required = retirada;

    if (!retirada) $("f-responsavel").value = "";
  }

  async function carregarSaldos() {
    const { data, error } = await banco.rpc("financeiro_consultar_saldos");

    if (error) throw error;

    const area = $("financeiro-saldos");
    area.replaceChildren();

    let total = 0;

    (data || []).forEach(item => {
      total += Number(item.saldo || 0);

      const cartao = criar("article", "financeiro-cartao");
      const nome = criar("div", "financeiro-cartao-nome", item.nome);
      const valor = criar("strong", "financeiro-cartao-valor", reais(item.saldo));

      cartao.append(nome, valor);
      area.append(cartao);
    });

    $("financeiro-total").textContent = reais(total);
  }

  function nomeTipo(tipo) {
    const nomes = {
      saldo_inicial: "Saldo inicial",
      venda: "Venda",
      estorno_venda: "Estorno de venda",
      entrada: "Entrada",
      despesa: "Despesa",
      retirada: "Retirada",
      transferencia: "Transferência"
    };

    return nomes[tipo] || tipo;
  }

  function renderizarHistorico(movimentos) {
    const area = $("financeiro-historico");
    area.replaceChildren();

    if (!movimentos || movimentos.length === 0) {
      area.append(criar("p", "vazio", "Nenhuma movimentação registrada."));
      return;
    }

    movimentos.forEach(m => {
      const linha = criar("article", "financeiro-movimento");
      const detalhes = criar("div", "financeiro-detalhes");

      detalhes.append(
        criar("strong", "", nomeTipo(m.tipo)),
        criar("span", "", contas[m.conta_id] || m.conta_id),
        criar("span", "", dataBR(m.data_movimento))
      );

      if (m.categoria) {
        detalhes.append(criar("span", "", "Categoria: " + m.categoria));
      }

      if (m.descricao) {
        detalhes.append(criar("span", "", m.descricao));
      }

      if (m.responsavel) {
        const responsavel = m.responsavel === "tati" ? "Tati" : "Renata";
        detalhes.append(criar("span", "", "Responsável: " + responsavel));
      }

      if (m.venda_id) {
        detalhes.append(criar("small", "", "Venda vinculada"));
      }

      const valor = criar(
        "strong",
        m.natureza === "entrada" ? "financeiro-entrada" : "financeiro-saida",
        (m.natureza === "entrada" ? "+ " : "− ") + reais(m.valor)
      );

      linha.append(detalhes, valor);
      area.append(linha);
    });
  }

  async function carregarHistorico() {
    const { data, error } = await banco
      .from("financeiro_movimentos")
      .select("id, conta_id, tipo, natureza, valor, categoria, descricao, responsavel, data_movimento, criado_em, venda_id, transferencia_id")
      .order("data_movimento", { ascending: false })
      .order("criado_em", { ascending: false })
      .limit(100);

    if (error) throw error;

    renderizarHistorico(data);
  }

  async function atualizar() {
    if (!banco || carregando) return;

    carregando = true;
    avisar("Atualizando informações...");

    try {
      await carregarSaldos();
      await carregarHistorico();
      avisar("Informações atualizadas.");
    } catch (erro) {
      console.error(erro);
      avisar("Não foi possível carregar o financeiro. " + (erro.message || ""), true);
    } finally {
      carregando = false;
    }
  }

  $("f-tipo").addEventListener("change", ajustarResponsavel);

  $("form-financeiro-movimento").addEventListener("submit", async e => {
    e.preventDefault();
    if (!banco) return;

    const form = e.currentTarget;
    const btn = $("f-salvar");
    const tipo = $("f-tipo").value;
    const responsavel = tipo === "retirada" ? $("f-responsavel").value : null;
    const valor = Number($("f-valor").value);

    if (!Number.isFinite(valor) || valor <= 0 || Math.round(valor * 100) !== valor * 100) {
      avisar("Informe um valor positivo com até duas casas decimais.", true);
      return;
    }

    if (tipo === "retirada" && !responsavel) {
      avisar("Escolha quem está fazendo a retirada.", true);
      return;
    }

    btn.disabled = true;
    avisar("Registrando movimentação...");

    try {
      const { error } = await banco.rpc("financeiro_registrar_movimento", {
        p_movimento_id: crypto.randomUUID(),
        p_conta_id: $("f-conta").value,
        p_tipo: tipo,
        p_valor: valor,
        p_categoria: $("f-categoria").value.trim(),
        p_descricao: $("f-descricao").value.trim(),
        p_responsavel: responsavel,
        p_data: $("f-data").value || null
      });

      if (error) throw error;

      form.reset();
      $("f-data").value = hoje();
      ajustarResponsavel();

      await atualizar();
      avisar("Movimentação registrada com sucesso!");
    } catch (erro) {
      console.error(erro);
      avisar("Não foi possível registrar: " + (erro.message || "erro inesperado"), true);
    } finally {
      btn.disabled = false;
    }
  });

  $("form-financeiro-transferencia").addEventListener("submit", async e => {
    e.preventDefault();
    if (!banco) return;

    const btn = $("f-transferir");
    const origem = $("f-origem").value;
    const destino = $("f-destino").value;
    const valor = Number($("f-valor-transferencia").value);

    if (origem === destino) {
      avisar("Escolha contas diferentes para a transferência.", true);
      return;
    }

    if (!Number.isFinite(valor) || valor <= 0 || Math.round(valor * 100) !== valor * 100) {
      avisar("Informe um valor positivo com até duas casas decimais.", true);
      return;
    }

    btn.disabled = true;
    avisar("Realizando transferência...");

    try {
      const { error } = await banco.rpc("financeiro_transferir", {
        p_transferencia_id: crypto.randomUUID(),
        p_conta_origem: origem,
        p_conta_destino: destino,
        p_valor: valor,
        p_descricao: $("f-descricao-transferencia").value.trim(),
        p_data: $("f-data-transferencia").value || null
      });

      if (error) throw error;

      $("form-financeiro-transferencia").reset();
      $("f-data-transferencia").value = hoje();
      preencherContas();

      await atualizar();
      avisar("Transferência realizada com sucesso!");
    } catch (erro) {
      console.error(erro);
      avisar("Não foi possível transferir: " + (erro.message || "erro inesperado"), true);
    } finally {
      btn.disabled = false;
    }
  });

  $("financeiro-atualizar").addEventListener("click", atualizar);

  document.addEventListener("painel-aberto", e => {
    banco = e.detail;
    preencherContas();
    $("f-data").value = hoje();
    $("f-data-transferencia").value = hoje();
    ajustarResponsavel();
    atualizar();
  });
})();
