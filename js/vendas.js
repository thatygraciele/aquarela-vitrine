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
    venda = { id: crypto.randomUUID(), tamanho: tamanho.id, daReserva, preco: Number(produto.preco) };
    $("item-venda").textContent = `${produto.nome} · tamanho ${tamanho.tamanho}${daReserva ? " (reservada)" : ""}`;
    c.quantidade.max = daReserva ? tamanho.reservada : tamanho.disponivel;
    c.valor.value = venda.preco.toFixed(2);
    c.data.value = c.data.max = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    $("aviso-venda").textContent = "";
    total(); janela.showModal();
  };
  c.quantidade.oninput = () => { c.valor.value = (venda.preco * c.quantidade.value).toFixed(2); total(); };
  c.valor.oninput = c.desconto.oninput = total;
  $("fechar-venda").onclick = () => { if (!enviando) janela.close(); };
  janela.addEventListener("cancel", e => { if (enviando) e.preventDefault(); });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (enviando) return;
    if (Number(c.desconto.value) > Number(c.valor.value)) return $("aviso-venda").textContent = "O desconto é maior que o valor.";
    enviando = true; $("btn-venda").disabled = true; $("aviso-venda").textContent = "Registrando...";
    const { error } = await banco.rpc("registrar_venda", {
      p_id: venda.id, p_tamanho_id: venda.tamanho, p_cliente: c.cliente.value.trim(),
      p_qtd: Number(c.quantidade.value), p_valor: Number(c.valor.value), p_desconto: Number(c.desconto.value || 0),
      p_forma: c.forma.value, p_data: c.data.value, p_presente: c.presente.checked,
      p_obs: c.observacoes.value.trim(), p_da_reserva: venda.daReserva
    });
    enviando = false; $("btn-venda").disabled = false;
    // Em caso de erro a janela fica aberta: tentar de novo não duplica
    if (error) return $("aviso-venda").textContent = error.message;
    janela.close(); atualizar("Venda registrada.");
  });

  function atualizar(mensagem) {
    carregarVendas();
    document.dispatchEvent(new CustomEvent("venda-alterada", { detail: mensagem }));
  }

  async function carregarVendas() {
    const { data, error } = await banco.from("vendas").select("*")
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
      else {
        const b = el("button", "Estornar venda"); b.type = "button"; b.className = "botao suave";
        b.onclick = async () => {
          if (!confirm(`Estornar a venda de ${v.quantidade} un. para ${v.cliente_nome}?`)) return;
          b.disabled = true;
          const r = await banco.rpc("estornar_venda_registrada", { p_venda_id: v.id });
          if (r.error) alert(r.error.message);
          atualizar(r.error ? r.error.message : "Venda estornada.");
        };
        item.append(b);
      }
      return item;
    }));
  }

  document.addEventListener("painel-aberto", e => { banco = e.detail; carregarVendas(); });
  document.querySelector('[data-aba="vendas"]').addEventListener("click", () => banco && carregarVendas());
})();
