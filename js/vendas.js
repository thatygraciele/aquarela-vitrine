// Formulário de venda e histórico
(() => {
  const $ = id => document.getElementById(id);
  const janela = $("janela-venda"), form = $("form-venda"), c = form.elements;
  const formas = {
    pix: "Pix",
    dinheiro: "Dinheiro",
    credito: "Cartão de crédito",
    debito: "Cartão de débito",
    crediario: "Crediário"
  };

  const reais = v => Number(v).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const el = (tag, texto = "") =>
    Object.assign(document.createElement(tag), { textContent: texto });

  let banco, venda, enviando = false;

  // Adiciona a opção Crediário sem precisar alterar o HTML nesta etapa
  if (![...c.forma.options].some(o => o.value === "crediario")) {
    c.forma.append(new Option("Crediário", "crediario"));
  }

  // Campo adicional: aparece somente para pagamento em dinheiro
  const rotuloRecebedor = el("label", "Quem recebeu o dinheiro?");
  const seletorRecebedor = el("select");

  seletorRecebedor.name = "recebido_por";
  seletorRecebedor.required = true;

  seletorRecebedor.append(
    new Option("Escolha quem recebeu", ""),
    new Option("Tati", "tati"),
    new Option("Renata", "renata")
  );

  rotuloRecebedor.append(seletorRecebedor);
  form.append(rotuloRecebedor);
  rotuloRecebedor.hidden = true;

  // Área de parcelas do crediário
  const areaParcelas = el("fieldset");
  areaParcelas.id = "area-parcelas-crediario";
  areaParcelas.hidden = true;

  const tituloParcelas = el("legend", "Parcelamento do crediário");
  const orientacaoParcelas = el(
    "p",
    "Informe a quantidade de parcelas e os vencimentos combinados com a cliente."
  );

  const rotuloQuantidadeParcelas = el("label", "Quantidade de parcelas");

  const quantidadeParcelas = document.createElement("input");
  quantidadeParcelas.type = "number";
  quantidadeParcelas.min = "1";
  quantidadeParcelas.max = "60";
  quantidadeParcelas.step = "1";
  quantidadeParcelas.value = "1";
  quantidadeParcelas.required = true;
  quantidadeParcelas.inputMode = "numeric";

  rotuloQuantidadeParcelas.append(quantidadeParcelas);

  const listaParcelas = el("div");
  listaParcelas.id = "lista-parcelas-crediario";

  const resumoParcelas = el("p");
  resumoParcelas.id = "resumo-parcelas-crediario";

  areaParcelas.append(
    tituloParcelas,
    orientacaoParcelas,
    rotuloQuantidadeParcelas,
    listaParcelas,
    resumoParcelas
  );

  form.insertBefore(areaParcelas, $("btn-venda"));

  let parcelasEditadas = false;

  function ajustarRecebedor() {
    const dinheiro = c.forma.value === "dinheiro";

    rotuloRecebedor.hidden = !dinheiro;
    seletorRecebedor.required = dinheiro;

    if (!dinheiro) seletorRecebedor.value = "";
  }

  function valorFinal() {
    return Math.round(
      (Number(c.valor.value || 0) - Number(c.desconto.value || 0)) * 100
    );
  }

  function gerarValoresParcelas(totalCentavos, quantidade) {
    const base = Math.floor(totalCentavos / quantidade);
    const sobra = totalCentavos % quantidade;

    return Array.from({ length: quantidade }, (_, i) => {
      return base + (i < sobra ? 1 : 0);
    });
  }

  function montarParcelas() {
    const quantidade = Number(quantidadeParcelas.value);
    const totalCentavos = valorFinal();

    listaParcelas.replaceChildren();

    if (
      !Number.isInteger(quantidade) ||
      quantidade < 1 ||
      quantidade > 60
    ) {
      resumoParcelas.textContent =
        "Informe uma quantidade entre 1 e 60 parcelas.";
      return;
    }

    if (totalCentavos <= 0) {
      resumoParcelas.textContent =
        "Informe um valor final maior que zero.";
      return;
    }

    const valores = gerarValoresParcelas(totalCentavos, quantidade);

    valores.forEach((centavos, indice) => {
      const linha = el("div");
      linha.className = "linha-parcela-crediario";

      const titulo = el("strong", `Parcela ${indice + 1}`);

      const rotuloValor = el("label", "Valor (R$)");

      const campoValor = document.createElement("input");
      campoValor.type = "number";
      campoValor.min = "0.01";
      campoValor.step = "0.01";
      campoValor.required = true;
      campoValor.value = (centavos / 100).toFixed(2);
      campoValor.dataset.parcelaValor = "true";

      const rotuloVencimento = el("label", "Vencimento");

      const campoVencimento = document.createElement("input");
      campoVencimento.type = "date";
      campoVencimento.required = true;
      campoVencimento.dataset.parcelaVencimento = "true";

      campoValor.addEventListener("input", () => {
        parcelasEditadas = true;
        atualizarResumoParcelas();
      });

      campoVencimento.addEventListener("change", () => {
        atualizarResumoParcelas();
      });

      rotuloValor.append(campoValor);
      rotuloVencimento.append(campoVencimento);

      linha.append(titulo, rotuloValor, rotuloVencimento);
      listaParcelas.append(linha);
    });

    atualizarResumoParcelas();
  }

  function atualizarResumoParcelas() {
    const campos = [
      ...listaParcelas.querySelectorAll("[data-parcela-valor]")
    ];

    const soma = campos.reduce((total, campo) => {
      return total + Math.round(Number(campo.value || 0) * 100);
    }, 0);

    resumoParcelas.textContent =
      `Total das parcelas: ${reais(soma / 100)} · ` +
      `Valor da venda: ${reais(valorFinal() / 100)}`;

    if (soma !== valorFinal()) {
      resumoParcelas.textContent += " · Os valores precisam fechar com a venda.";
    }
  }

  function obterParcelas() {
    const valores = [
      ...listaParcelas.querySelectorAll("[data-parcela-valor]")
    ];

    const vencimentos = [
      ...listaParcelas.querySelectorAll("[data-parcela-vencimento]")
    ];

    if (!valores.length) {
      throw new Error("Informe a quantidade de parcelas.");
    }

    const parcelas = valores.map((campo, indice) => {
      const valor = Number(campo.value);
      const vencimento = vencimentos[indice].value;

      if (!Number.isFinite(valor) || valor <= 0) {
        throw new Error(`Informe um valor válido para a parcela ${indice + 1}.`);
      }

      if (!vencimento) {
        throw new Error(`Informe o vencimento da parcela ${indice + 1}.`);
      }

      return {
        numero: indice + 1,
        valor: Math.round(valor * 100) / 100,
        vencimento
      };
    });

    const soma = parcelas.reduce(
      (total, parcela) => total + Math.round(parcela.valor * 100),
      0
    );

    if (soma !== valorFinal()) {
      throw new Error(
        "A soma das parcelas precisa ser exatamente igual ao valor final da venda."
      );
    }

    return parcelas;
  }

  c.forma.addEventListener("change", () => {
    ajustarRecebedor();

    const crediario = c.forma.value === "crediario";
    areaParcelas.hidden = !crediario;

    if (crediario) {
      parcelasEditadas = false;
      montarParcelas();
    }
  });

  quantidadeParcelas.addEventListener("change", () => {
    parcelasEditadas = false;
    montarParcelas();
  });

  window.abrirVenda = (produto, tamanho, daReserva) => {
    form.reset();

    venda = {
      id: crypto.randomUUID(),
      conta: crypto.randomUUID(),
      tamanho: tamanho.id,
      daReserva,
      preco: Number(produto.preco),
      pedido: crypto.randomUUID()
    };

    $("rotulo-recebimento").hidden = daReserva;

    recebimento();
    ajustarRecebedor();

    areaParcelas.hidden = true;
    quantidadeParcelas.value = "1";
    parcelasEditadas = false;
    listaParcelas.replaceChildren();
    resumoParcelas.textContent = "";

    $("item-venda").textContent =
      `${produto.nome} · tamanho ${tamanho.tamanho}${daReserva ? " (reservada)" : ""}`;

    c.quantidade.max = daReserva ? tamanho.reservada : tamanho.disponivel;
    c.valor.value = venda.preco.toFixed(2);

    c.data.value = c.data.max =
      new Date().toLocaleDateString("sv-SE", {
        timeZone: "America/Sao_Paulo"
      });

    $("aviso-venda").textContent = "";
    total();

    janela.showModal();
  };

  function recebimento() {
    const v = c.recebimento.value;

    $("campos-entrega").hidden = v === "levou";
    $("rotulo-endereco").hidden = v !== "entregar";

    c.telefone.required = v !== "levou";
    c.endereco.required = v === "entregar";
  }

  function total() {
    $("total-venda").textContent =
      "Total: " + reais(
        Number(c.valor.value || 0) - Number(c.desconto.value || 0)
      );

    if (c.forma.value === "crediario" && !parcelasEditadas) {
      montarParcelas();
    } else if (c.forma.value === "crediario") {
      atualizarResumoParcelas();
    }
  }

  c.recebimento.onchange = recebimento;

  c.quantidade.oninput = () => {
    c.valor.value =
      (venda.preco * c.quantidade.value).toFixed(2);
    total();
  };

  c.valor.oninput = c.desconto.oninput = total;

  $("fechar-venda").onclick = () => {
    if (!enviando) janela.close();
  };

  janela.addEventListener("cancel", e => {
    if (enviando) e.preventDefault();
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();

    if (enviando) return;

    if (Number(c.desconto.value) > Number(c.valor.value)) {
      return $("aviso-venda").textContent =
        "O desconto é maior que o valor.";
    }

    if (
      Number(c.valor.value) - Number(c.desconto.value) <= 0
    ) {
      return $("aviso-venda").textContent =
        "O valor final da venda precisa ser maior que zero.";
    }

    if (c.forma.value === "dinheiro" && !seletorRecebedor.value) {
      return $("aviso-venda").textContent =
        "Escolha quem recebeu o dinheiro.";
    }

    let parcelas = null;

    if (c.forma.value === "crediario") {
      try {
        parcelas = obterParcelas();
      } catch (erro) {
        return $("aviso-venda").textContent = erro.message;
      }
    }

    enviando = true;
    $("btn-venda").disabled = true;
    $("aviso-venda").textContent = "Registrando...";

    const comPedido =
      !venda.daReserva && c.recebimento.value !== "levou";

    const dadosVenda = {
      p_tamanho_id: venda.tamanho,
      p_cliente: c.cliente.value.trim(),
      p_qtd: Number(c.quantidade.value),
      p_valor: Number(c.valor.value),
      p_desconto: Number(c.desconto.value || 0),
      p_data: c.data.value,
      p_presente: c.presente.checked,
      p_obs: c.observacoes.value.trim()
    };

    const recebidoPor =
      c.forma.value === "dinheiro"
        ? seletorRecebedor.value
        : null;

    const envio = JSON.stringify([
      dadosVenda,
      c.forma.value,
      recebidoPor,
      c.recebimento.value,
      c.telefone.value,
      c.endereco.value,
      c.data_combinada.value,
      c.obs_entrega.value,
      parcelas,
      venda.conta
    ]);

    const soltar = () => {
      enviando = false;
      $("btn-venda").disabled = false;
    };

    if (venda.incerta && venda.incerta !== envio) {
      soltar();

      return $("aviso-venda").textContent =
        "Os dados mudaram após uma falha de conexão. " +
        "Confira a aba Vendas antes de tentar registrar novamente.";
    }

    try {
      let resultado;

      if (c.forma.value === "crediario") {
        if (comPedido) {
          resultado = await banco.rpc(
            "registrar_venda_com_pedido_crediario",
            {
              p_pedido_id: venda.pedido,
              p_venda_id: venda.id,
              p_conta_id: venda.conta,
              ...dadosVenda,
              p_telefone: c.telefone.value.trim(),
              p_recebimento: c.recebimento.value,
              p_endereco: c.recebimento.value === "entregar"
                ? c.endereco.value.trim()
                : "",
              p_data_combinada: c.data_combinada.value || null,
              p_obs_entrega: c.obs_entrega.value.trim(),
              p_parcelas: parcelas
            }
          );
        } else {
          resultado = await banco.rpc(
            "registrar_venda_crediario",
            {
              p_id: venda.id,
              p_conta_id: venda.conta,
              ...dadosVenda,
              p_da_reserva: venda.daReserva,
              p_parcelas: parcelas
            }
          );
        }
      } else {
        const dadosFinanceiros = {
          ...dadosVenda,
          p_forma: c.forma.value,
          p_recebido_por: recebidoPor
        };

        resultado = await (comPedido
          ? banco.rpc("registrar_venda_com_pedido_financeiro", {
              ...dadosFinanceiros,
              p_pedido_id: venda.pedido,
              p_venda_id: venda.id,
              p_recebimento: c.recebimento.value,
              p_telefone: c.telefone.value.trim(),
              p_endereco: c.recebimento.value === "entregar"
                ? c.endereco.value.trim()
                : "",
              p_data_combinada: c.data_combinada.value || null,
              p_obs_entrega: c.obs_entrega.value.trim()
            })
          : banco.rpc("registrar_venda_financeiro", {
              ...dadosFinanceiros,
              p_id: venda.id,
              p_da_reserva: venda.daReserva
            }));
      }

      const { error } = resultado;

      if (error) {
        if (!error.code) throw error;

        return $("aviso-venda").textContent = error.message;
      }

      janela.close();

      atualizar(
        c.forma.value === "crediario"
          ? "Venda registrada no crediário."
          : comPedido
            ? "Venda registrada e pedido criado."
            : "Venda registrada."
      );

    } catch (erro) {
      console.error(erro);

      venda.incerta = envio;

      $("aviso-venda").textContent =
        "Falha de conexão: a venda pode ou não ter sido gravada. " +
        "Sem mudar os dados, toque em Confirmar venda de novo.";
    } finally {
      soltar();
    }
  });

  function atualizar(mensagem) {
    carregarVendas();

    document.dispatchEvent(
      new CustomEvent("venda-alterada", { detail: mensagem })
    );
  }

  async function carregarVendas() {
    const { data, error } = await banco.from("vendas")
      .select("*, pedido_itens(pedidos(status))")
      .order("data_venda", { ascending: false })
      .order("criado_em", { ascending: false })
      .limit(100);

    if (error) {
      return $("aviso-vendas").textContent =
        "Não foi possível carregar as vendas: " + error.message;
    }

    $("aviso-vendas").textContent =
      data.length ? "" : "Nenhuma venda registrada.";

    $("lista-vendas").replaceChildren(...data.map(v => {
      const item = el("article");
      item.className = "item";

      item.append(
        el("h2", `${v.produto_nome} · ${v.tamanho}`),
        el(
          "p",
          `${v.data_venda.split("-").reverse().join("/")} · ` +
          `${v.cliente_nome} · ${v.quantidade} un.`
        ),
        el(
          "p",
          `${reais(v.valor_final)} (desconto ${reais(v.desconto)}) · ` +
          `${formas[v.forma_pagamento] || v.forma_pagamento}` +
          `${v.presente ? " · Presente" : ""}`
        )
      );

      if (v.observacoes) item.append(el("p", v.observacoes));

      if (v.estornada_em) {
        item.append(el("strong", "Estornada"));
      } else if ([].concat(v.pedido_itens || []).some(i =>
        !["cancelado", "devolvido"].includes(i.pedidos?.status)
      )) {
        item.append(
          el("strong", "Venda de pedido: veja a aba Pedidos")
        );
      } else {
        if (![].concat(v.pedido_itens || []).length) {
          const a = el("button", "Agendar entrega ou retirada");

          a.type = "button";
          a.className = "botao suave";
          a.onclick = () => agendarVenda(v);

          item.append(a);
        }

        const b = el("button", "Estornar venda");

        b.type = "button";
        b.className = "botao suave";

        b.onclick = async () => {
          if (!confirm(
            `Estornar a venda de ${v.quantidade} un. para ${v.cliente_nome}?`
          )) return;

          b.disabled = true;

          let mensagem = "Venda estornada.";

          try {
            const { error } = await banco.rpc(
              "estornar_venda_registrada",
              { p_venda_id: v.id }
            );

            if (error) {
              if (!error.code) throw error;

              mensagem = error.message;
              alert(mensagem);
            }
          } catch (erro) {
            console.error(erro);

            mensagem =
              "Falha de conexão. Confira na aba Vendas se o estorno foi feito.";

            alert(mensagem);
          } finally {
            b.disabled = false;
          }

          atualizar(mensagem);
        };

        item.append(b);
      }

      return item;
    }));
  }

  document.addEventListener("pedido-alterado", () => carregarVendas());

  document.addEventListener("painel-aberto", e => {
    banco = e.detail;
    carregarVendas();
  });

  document.querySelector('[data-aba="vendas"]').addEventListener(
    "click",
    () => {
      if (banco) carregarVendas();
    }
  );
})();
