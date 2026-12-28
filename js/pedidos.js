// Reservas, pedidos, entregas e retiradas. Toda gravação é feita pelas funções do banco.
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, texto = "", classe = "") => Object.assign(document.createElement(tag), { textContent: texto, className: classe });
  const reais = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const hoje = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const dia = d => d.slice(0, 10).split("-").reverse().join("/");
  const nomes = { reservado: "Reservado", aguardando_entrega: "Aguardando entrega", aguardando_retirada: "Aguardando retirada",
    entregue: "Entregue", retirado: "Retirado", cancelado: "Cancelado", devolvido: "Devolvido" };
  const eventos = { criacao: "Pedido criado", venda_confirmada: "Venda confirmada", entrega: "Entregue", retirada: "Retirado",
    cancelamento: "Cancelado", devolucao: "Devolvido", mudou_recebimento: "Mudou a forma de receber",
    dados_alterados: "Dados alterados", item_incluido: "Peça incluída", venda_associada: "Venda ligada à peça", venda_estornada: "Venda estornada" };
  const abertos = ["reservado", "aguardando_entrega", "aguardando_retirada"];
  const formas = [["", "Escolha"], ["pix", "Pix"], ["dinheiro", "Dinheiro"], ["credito", "Cartão de crédito"], ["debito", "Cartão de débito"]];
  let banco, pedidos = [], enviar = null, ocupado = false;

  // ---------- Janela de formulário ----------
  const janela = $("janela-pedido"), form = $("form-pedido");
  function campo([nome, rotulo, tipo = "text", valor = "", extra]) {
    const rot = el("label", rotulo);
    let c;
    if (tipo === "select") { c = el("select"); c.append(...extra.map(([v, t]) => new Option(t, v))); }
    else if (tipo === "area") { c = el("textarea"); c.rows = 2; }
    else { c = el("input"); c.type = tipo; Object.assign(c, extra); }
    c.name = nome; c.value = valor ?? "";
    rot.append(c); return rot;
  }
  function abrir(titulo, conteudo, aoEnviar) {
    $("titulo-pedido").textContent = titulo;
    $("campos-pedido").replaceChildren(...conteudo);
    $("aviso-pedido").textContent = "";
    enviar = aoEnviar; $("btn-pedido").hidden = !aoEnviar;
    janela.showModal(); ajustar();
  }
  // Endereço só aparece e é exigido quando for entrega
  function ajustar() {
    const { recebimento, endereco, telefone, data_combinada, obs_entrega } = form.elements;
    if (!recebimento || !endereco) return;
    const v = recebimento.value;
    for (const c of [endereco, telefone, data_combinada, obs_entrega]) {
      if (!c) continue;
      c.parentElement.hidden = v === "levou" || (c === endereco && v !== "entregar");
    }
    endereco.required = v === "entregar";
    if (telefone) telefone.required = v !== "levou";
  }
  form.addEventListener("change", ajustar);
  $("fechar-pedido").onclick = () => { if (!ocupado) janela.close(); };
  janela.addEventListener("cancel", e => { if (ocupado) e.preventDefault(); });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (ocupado || !enviar) return;
    ocupado = true; $("btn-pedido").disabled = true; $("aviso-pedido").textContent = "Salvando...";
    try {
      const { error } = await enviar(Object.fromEntries(new FormData(form)));
      if (error) throw error;
      janela.close(); atualizar("Pedido salvo.");
    } catch (erro) { $("aviso-pedido").textContent = erro.message; }
    ocupado = false; $("btn-pedido").disabled = false;
  });

  function atualizar(mensagem) {
    document.dispatchEvent(new CustomEvent("pedido-alterado"));
    document.dispatchEvent(new CustomEvent("venda-alterada", { detail: mensagem }));
  }

  const camposRecebimento = (p = {}, opcoes = [["retirar", "Buscar depois"], ["entregar", "Entregar"]], atual = "retirar") => [
    ["recebimento", "Como a cliente vai receber?", "select", atual, opcoes],
    ["telefone", "Telefone", "tel", p.telefone],
    ["endereco", "Endereço de entrega", "area", p.endereco],
    ["data_combinada", "Data combinada (pode ficar vazia)", "date", p.data_entrega || p.data_retirada],
    ["obs_entrega", "Observações da entrega ou retirada", "area", p.observacoes_entrega]
  ].map(campo);
  const dados = f => ({ p_recebimento: f.recebimento, p_telefone: f.telefone.trim(),
    p_endereco: f.endereco.trim(), p_data_combinada: f.data_combinada || null, p_obs_entrega: f.obs_entrega.trim() });

  // ---------- Nova reserva ----------
  async function novaReserva(tamanhoInicial) {
    const { data, error } = await banco.from("produtos")
      .select("nome, referencia, preco, tamanhos_produto(id, tamanho, disponivel)").order("nome");
    if (error) return alert(error.message);
    const livres = data.flatMap(p => p.tamanhos_produto.filter(t => t.disponivel > 0)
      .map(t => ({ ...t, preco: Number(p.preco), rotulo: `${p.nome} (${p.referencia}) · tam. ${t.tamanho} · ${t.disponivel} livre(s) · ${reais(p.preco)}` })));
    if (!livres.length) return alert("Não há peças livres para reservar.");
    const id = crypto.randomUUID(), linhas = el("div");
    function adicionar(escolhido) {
      const linha = el("fieldset", "", "linha-reserva");
      linha.dataset.id = crypto.randomUUID();
      const peca = campo(["peca", "Peça e tamanho", "select", escolhido || "", [["", "Escolha"], ...livres.map(t => [t.id, t.rotulo])]]);
      const qtd = campo(["qtd", "Quantidade", "number", 1, { min: 1, step: 1, required: true }]);
      peca.querySelector("select").required = true;
      const tirar = el("button", "Remover peça", "botao suave"); tirar.type = "button";
      tirar.onclick = () => { if (linhas.children.length > 1) linha.remove(); };
      linha.append(peca, qtd, tirar); linhas.append(linha);
    }
    adicionar(tamanhoInicial);
    const mais = el("button", "Adicionar outra peça", "botao suave"); mais.type = "button"; mais.onclick = () => adicionar();
    abrir("Nova reserva", [
      campo(["cliente", "Nome da cliente", "text", "", { required: true }]),
      campo(["telefone", "Telefone", "tel", "", { required: true }]),
      campo(["prazo", "Confirmar até", "date", hoje(), { required: true, min: hoje() }]),
      linhas, mais, campo(["obs", "Observações", "area"])
    ], f => {
      const itens = [...linhas.children].map(l => {
        const t = livres.find(x => x.id === l.querySelector("select").value);
        return { item_id: l.dataset.id, tamanho_id: t.id, quantidade: Number(l.querySelector("input").value), preco_unitario: t.preco };
      });
      if (new Set(itens.map(i => i.tamanho_id)).size !== itens.length) return { error: new Error("A mesma peça e tamanho aparece duas vezes. Ajuste a quantidade.") };
      return banco.rpc("criar_reserva", { p_pedido_id: id, p_cliente: f.cliente.trim(), p_telefone: f.telefone.trim(),
        p_prazo: f.prazo, p_itens: itens, p_obs: f.obs.trim() });
    });
  }
  window.abrirReserva = novaReserva;

  // Venda já registrada que precisa de entrega ou retirada
  window.agendarVenda = venda => {
    const id = crypto.randomUUID();
    abrir(`Agendar: ${venda.produto_nome} · ${venda.cliente_nome}`, camposRecebimento(),
      f => banco.rpc("criar_pedido_de_venda", { p_pedido_id: id, p_venda_id: venda.id, ...dados(f) }));
  };

  // ---------- Ações ----------
  function confirmarReserva(p) {
    abrir(`Confirmar venda: ${p.cliente_nome}`, [
      el("p", "Total das peças: " + reais(p.pedido_itens.reduce((s, i) => s + i.quantidade * i.preco_unitario, 0))),
      ...[["forma", "Forma de pagamento", "select", "", formas],
        ["desconto", "Desconto (R$)", "number", 0, { min: 0, step: 0.01 }],
        ["data", "Data da compra", "date", hoje(), { required: true, max: hoje() }],
        ["presente", "Foi presente?", "select", "", [["", "Não"], ["sim", "Sim"]]],
        ["obs", "Observações da venda", "area"]].map(campo),
      ...camposRecebimento(p, [["levou", "Leva agora"], ["retirar", "Buscar depois"], ["entregar", "Entregar"]], "levou")
    ], f => {
      if (!f.forma) return { error: new Error("Escolha a forma de pagamento.") };
      const d = dados(f); delete d.p_telefone;
      // O telefone da reserva é o que vale na confirmação
      return banco.rpc("confirmar_reserva", { p_pedido_id: p.id, p_forma: f.forma, p_desconto: Number(f.desconto || 0),
        p_data: f.data, p_presente: f.presente === "sim", p_obs: f.obs.trim(), ...d });
    });
    const tel = form.elements.telefone; tel.readOnly = true;
  }
  const editarReserva = p => abrir("Editar reserva", [
    ["telefone", "Telefone", "tel", p.telefone, { required: true }],
    ["prazo", "Confirmar até", "date", p.prazo_confirmacao, { required: true }],
    ["obs", "Observações", "area", p.observacoes]].map(campo),
    f => banco.rpc("atualizar_reserva", { p_pedido_id: p.id, p_telefone: f.telefone.trim(), p_prazo: f.prazo, p_obs: f.obs.trim() }));
  const editarRecebimento = p => abrir("Entrega ou retirada",
    camposRecebimento(p, undefined, p.status === "aguardando_entrega" ? "entregar" : "retirar"),
    f => banco.rpc("atualizar_recebimento", { p_pedido_id: p.id, ...dados(f) }));
  const comMotivo = (p, titulo, funcao, obrigatorio, aviso) => abrir(`${titulo}: ${p.cliente_nome}`,
    [el("p", aviso), campo(["motivo", "Motivo", "area"])], f => {
      if (obrigatorio && !f.motivo.trim()) return { error: new Error("Informe o motivo.") };
      return banco.rpc(funcao, { p_pedido_id: p.id, p_motivo: f.motivo.trim() });
    });
  async function marcar(p, funcao, texto) {
    if (ocupado || !confirm(`${texto}: pedido de ${p.cliente_nome}?`)) return;
    ocupado = true;
    let mensagem = "Pedido atualizado.";
    try {
      const { error } = await banco.rpc(funcao, { p_pedido_id: p.id });
      // Erro do banco tem código; falha de conexão não tem
      if (error) { if (!error.code) throw error; mensagem = error.message; alert(mensagem); }
    } catch (erro) {
      console.error(erro);
      mensagem = "Falha de conexão. Confira o status do pedido antes de tentar de novo.";
      alert(mensagem);
    } finally { ocupado = false; }
    atualizar(mensagem);
  }
  async function historico(p) {
    const { data, error } = await banco.from("pedido_historico").select("*").eq("pedido_id", p.id).order("id");
    if (error) return alert(error.message);
    const { data: s } = await banco.auth.getSession();
    abrir(`Histórico: ${p.cliente_nome}`, data.map(h => {
      const quem = h.usuario === s.session?.user.id ? "você" : "outra administradora";
      // esconde os códigos internos
      const detalhe = ["venda_associada", "venda_estornada"].includes(h.evento) ? "" :
        h.detalhe.replace(/item [0-9a-f-]{36}:\s*/, "").replace(/_/g, " ");
      return el("p", `${new Date(h.criado_em).toLocaleString("pt-BR")} · ${eventos[h.evento] || h.evento} (${quem})${detalhe ? ": " + detalhe : ""}`);
    }), null);
  }

  // ---------- Listas ----------
  const dataDe = p => (p.status === "reservado" ? p.prazo_confirmacao : p.status === "aguardando_entrega" ? p.data_entrega
    : p.status === "aguardando_retirada" ? p.data_retirada
    : (p.entregue_em || p.retirado_em || p.cancelado_em || p.devolvido_em)) || "";

  function cartao(p) {
    const item = el("article", "", "item");
    item.append(el("h2", p.cliente_nome), el("span", nomes[p.status], "selo"), el("p", p.telefone));
    for (const i of p.pedido_itens) item.append(el("p", `${i.quantidade}x ${i.produto_nome} (${i.referencia}) · tam. ${i.tamanho}`));
    const vendas = p.pedido_itens.map(i => [].concat(i.vendas || [])[0]).filter(Boolean);
    const total = vendas.length ? vendas.reduce((s, v) => s + Number(v.valor_final), 0)
      : p.pedido_itens.reduce((s, i) => s + i.quantidade * i.preco_unitario, 0);
    item.append(el("p", "Total: " + reais(total), "preco"));
    for (const [rotulo, texto] of [["Endereço", p.precisa_entrega && p.endereco], ["Obs.", p.observacoes],
      ["Entrega/retirada", p.observacoes_entrega], ["Devolução", p.motivo_devolucao]])
      if (texto) item.append(el("p", `${rotulo}: ${texto}`));
    const acoes = el("div", "", "acoes");
    const botao = (texto, fn, suave = true) => { const b = el("button", texto, suave ? "botao suave" : "botao"); b.type = "button"; b.onclick = fn; acoes.append(b); };
    const cancelar = () => comMotivo(p, "Cancelar pedido", "cancelar_pedido", false,
      p.status === "reservado" ? "A reserva será liberada." : "A venda será estornada e a peça voltará ao estoque.");
    if (p.status === "reservado") { botao("Confirmar venda", () => confirmarReserva(p), false); botao("Editar", () => editarReserva(p)); }
    if (p.status === "aguardando_entrega") {
      botao("Marcar entregue", () => marcar(p, "marcar_entregue", "Marcar como entregue"), false);
      botao("Cliente retirou", () => marcar(p, "marcar_retirado", "Marcar como retirado"));
    }
    if (p.status === "aguardando_retirada") botao("Marcar retirado", () => marcar(p, "marcar_retirado", "Marcar como retirado"), false);
    if (p.status.startsWith("aguardando")) botao("Alterar dados", () => editarRecebimento(p));
    if (abertos.includes(p.status)) botao("Cancelar", cancelar);
    if (["entregue", "retirado"].includes(p.status)) botao("Registrar devolução", () => comMotivo(p, "Devolução",
      "registrar_devolucao", true, "A venda será estornada e a peça voltará ao estoque."));
    botao("Histórico", () => historico(p));
    item.append(acoes);
    return item;
  }

  // Agrupa por data; "a combinar" fica no fim
  function desenhar(destino, lista, recentes) {
    lista.sort((a, b) => {
      const x = dataDe(a) || "9999", y = dataDe(b) || "9999";
      return recentes ? y.localeCompare(x) : x.localeCompare(y);
    });
    let anterior;
    const nos = [];
    for (const p of lista) {
      const d = dataDe(p).slice(0, 10);
      if (d !== anterior) {
        const atraso = d && d < hoje() && abertos.includes(p.status) ? " · atrasado" : d === hoje() ? " · hoje" : "";
        nos.push(el("h2", (d ? dia(d) : "Data a combinar") + atraso, "grupo-data"));
        anterior = d;
      }
      nos.push(cartao(p));
    }
    $(destino).replaceChildren(...(nos.length ? nos : [el("p", "Nenhum pedido aqui.", "vazio")]));
  }
  function filtrar() {
    const f = $("p-situacao").value, busca = $("p-busca").value.trim().toLowerCase();
    desenhar("lista-pedidos", pedidos.filter(p => p.cliente_nome.toLowerCase().includes(busca)
      && (f === "todos" || (f === "abertos" ? abertos.includes(p.status) : p.status === f))),
      !["abertos", ...abertos].includes(f));
    desenhar("lista-entregas", pedidos.filter(p => p.status.startsWith("aguardando")), false);
  }

  async function carregar() {
    const { data, error } = await banco.from("pedidos")
      .select("*, pedido_itens(id, produto_nome, referencia, tamanho, quantidade, preco_unitario, vendas(valor_final))")
      .order("criado_em", { ascending: false });
    if (error) return $("aviso-pedidos").textContent = "Não foi possível carregar os pedidos: " + error.message;
    $("aviso-pedidos").textContent = "";
    pedidos = data; filtrar();
  }

  $("p-situacao").replaceChildren(new Option("Em aberto", "abertos"), new Option("Todos", "todos"),
    ...Object.entries(nomes).map(([v, t]) => new Option(t, v)));
  $("p-situacao").onchange = $("p-busca").oninput = filtrar;
  $("nova-reserva").onclick = () => novaReserva();
  document.addEventListener("painel-aberto", e => { banco = e.detail; carregar(); });
  document.addEventListener("venda-alterada", () => carregar());
  for (const aba of ["pedidos", "entregas"]) document.querySelector(`[data-aba="${aba}"]`).addEventListener("click", () => banco && carregar());
  document.addEventListener("visibilitychange", () => { if (!document.hidden && banco && !$("painel").hidden) carregar(); });
})();
