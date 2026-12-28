// Formulário de venda e histórico
(() => {
  const $ = id => document.getElementById(id);
  const janela = $("janela-venda"), form = $("form-venda"), c = form.elements;
  const formas = { pix: "Pix", dinheiro: "Dinheiro", credito: "Cartão de crédito", debito: "Cartão de débito" };
  const reais = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const el = (tag, texto = "") => Object.assign(document.createElement(tag), { textContent: texto });
  let banco, venda, enviando = false;

  const total = () => $("total-venda").textContent = "Total: " + reais((c.valor.value || 0) - (c.desconto.value || 0));

  window.abrirVenda = (produto, tamanho, daReserva) => {
    form.reset();
    venda = { id: crypto.randomUUID(), tamanho: tamanho.id, daReserva, preco: Number(produto.preco), pedido: crypto.randomUUID() };
    // Reserva avulsa antiga não muda: entrega pode ser agendada depois na aba Vendas
    $("rotulo-recebimento").hidden = daReserva;
    recebimento();
    $("item-venda").textContent = `${produto.nome} · tamanho ${tamanho.tamanho}${daReserva ? " (reservada)" : ""}`;
    c.quantidade.max = daReserva ? tamanho.reservada : tamanho.disponivel;
    c.valor.value = venda.preco.toFixed(2);
    c.data.value = c.data.max = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    $("aviso-venda").textContent = "";
    total(); janela.showModal();
  };
  function recebimento() {
    const v = c.recebimento.value;
    $("campos-entrega").hidden = v === "levou";
    $("rotulo-endereco").hidden = v !== "entregar";
    c.telefone.required = v !== "levou";
    c.endereco.required = v === "entregar";
  }
  c.recebimento.onchange = recebimento;
  c.quantidade.oninput = () => { c.valor.value = (venda.preco * c.quantidade.value).toFixed(2); total(); };
  c.valor.oninput = c.desconto.oninput = total;
  $("fechar-venda").onclick = () => { if (!enviando) janela.close(); };
  janela.addEventListener("cancel", e => { if (enviando) e.preventDefault(); });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (enviando) return;
    if (Number(c.desconto.value) > Number(c.valor.value)) return $("aviso-venda").textContent = "O desconto é maior que o valor.";
    enviando = true; $("btn-venda").disabled = true; $("aviso-venda").textContent = "Registrando...";
    const comPedido = !venda.daReserva && c.recebimento.value !== "levou";
    const dadosVenda = { p_tamanho_id: venda.tamanho, p_cliente: c.cliente.value.trim(),
      p_qtd: Number(c.quantidade.value), p_valor: Number(c.valor.value), p_desconto: Number(c.desconto.value || 0),
      p_forma: c.forma.value, p_data: c.data.value, p_presente: c.presente.checked,
      p_obs: c.observacoes.value.trim()
    };
    // Depois de uma falha de conexão, só permite repetir exatamente a mesma venda
    const envio = JSON.stringify([dadosVenda, c.recebimento.value, c.telefone.value,
      c.endereco.value, c.data_combinada.value, c.obs_entrega.value]);
    const soltar = () => { enviando = false; $("btn-venda").disabled = false; };
    if (venda.incerta && venda.incerta !== envio) {
      soltar();
      return $("aviso-venda").textContent = "Os dados mudaram após uma falha de conexão. Toque em Voltar e confira a aba Vendas antes de registrar de novo.";
    }
    try {
    const { error } = await (comPedido
      ? banco.rpc("registrar_venda_com_pedido", { ...dadosVenda, p_pedido_id: venda.pedido, p_venda_id: venda.id,
          p_recebimento: c.recebimento.value, p_telefone: c.telefone.value.trim(),
          p_endereco: c.recebimento.value === "entregar" ? c.endereco.value.trim() : "",
          p_data_combinada: c.data_combinada.value || null, p_obs_entrega: c.obs_entrega.value.trim() })
      : banco.rpc("registrar_venda", { ...dadosVenda, p_id: venda.id, p_da_reserva: venda.daReserva }));
    // Em caso de erro a janela fica aberta: tentar de novo não duplica
    if (error) { if (!error.code) throw error; return $("aviso-venda").textContent = error.message; }
    janela.close(); atualizar(comPedido ? "Venda registrada e pedido criado." : "Venda registrada.");
    } catch (erro) {
      console.error(erro);
      venda.incerta = envio;
      $("aviso-venda").textContent = "Falha de conexão: a venda pode ou não ter sido gravada. Sem mudar os dados, toque em Confirmar venda de novo.";
    } finally { soltar(); }
  });

  function atualizar(mensagem) {
    carregarVendas();
    document.dispatchEvent(new CustomEvent("venda-alterada", { detail: mensagem }));
  }

  async function carregarVendas() {
    const { data, error } = await banco.from("vendas").select("*, pedido_itens(pedidos(status))")
      .order("data_venda", { ascending: false }).order("criado_em", { ascending: false }).limit(100);
    if (error) return $("aviso-vendas").textContent = "Não foi possível carregar as vendas: " + error.message;
    $("aviso-vendas").textContent = data.length ? "" : "Nenhuma venda registrada.";
    $("lista-vendas").replaceChildren(...data.map(v => {
      const item = el("article"); item.className = "item";
      item.append(el("h2", `${v.produto_nome} · ${v.tamanho}`),
        el("p", `${v.data_venda.split("-").reverse().join("/")} · ${v.cliente_nome} · ${v.quantidade} un.`),
        el("p", `${reais(v.valor_final)} (desconto ${reais(v.desconto)}) · ${formas[v.forma_pagamento]}${v.presente ? " · Presente" : ""}`));
      if (v.observacoes) item.append(el("p", v.observacoes));
      if (v.estornada_em) item.append(el("strong", "Estornada"));
      else if ([].concat(v.pedido_itens || []).some(i => !["cancelado", "devolvido"].includes(i.pedidos?.status)))
        item.append(el("strong", "Venda de pedido: veja a aba Pedidos"));
      else {
        if (![].concat(v.pedido_itens || []).length) {
          const a = el("button", "Agendar entrega ou retirada"); a.type = "button"; a.className = "botao suave";
          a.onclick = () => agendarVenda(v);
          item.append(a);
        }
        const b = el("button", "Estornar venda"); b.type = "button"; b.className = "botao suave";
        b.onclick = async () => {
          if (!confirm(`Estornar a venda de ${v.quantidade} un. para ${v.cliente_nome}?`)) return;
          b.disabled = true;
          let mensagem = "Venda estornada.";
          try {
            const { error } = await banco.rpc("estornar_venda_registrada", { p_venda_id: v.id });
            if (error) { if (!error.code) throw error; mensagem = error.message; alert(mensagem); }
          } catch (erro) {
            console.error(erro);
            mensagem = "Falha de conexão. Confira na aba Vendas se o estorno foi feito.";
            alert(mensagem);
          } finally { b.disabled = false; }
          atualizar(mensagem);
        };
        item.append(b);
      }
      return item;
    }));
  }

  document.addEventListener("pedido-alterado", () => carregarVendas());
  document.addEventListener("painel-aberto", e => { banco = e.detail; carregarVendas(); });
  document.querySelector('[data-aba="vendas"]').addEventListener("click", () => banco && carregarVendas());
})();
