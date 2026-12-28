// Cadastro, edição e estoque. Só funciona depois do login (o RLS protege os dados).
(() => {
  const $ = id => document.getElementById(id);
  const BALDE = "fotos-produtos";
  const form = $("form-produto");
  const campos = form.elements;
  let pecas = [];
  let banco, editando = null, novas = [], antigas = [], apagarFotos = [], apagarTamanhos = [], ocupado = false;

  const aviso = t => { $("aviso-produto").textContent = t; };
  const avisoLista = t => { $("aviso-estoque").textContent = t; };
  const el = (tag, texto = "", classe = "") => Object.assign(document.createElement(tag), { textContent: texto, className: classe });
  const botao = (texto, fn, suave) => {
    const b = el("button", texto, suave ? "botao suave" : "botao");
    b.type = "button"; b.onclick = fn; return b;
  };
  const verificar = ({ data, error }) => { if (error) throw error; return data; };
  const explicar = e => {
    console.error(e);
    if (e.code === "23505") return "Essa referência ou esse tamanho já existe.";
    if (e.code === "23514") return "Valor não permitido. A quantidade não pode ser menor que as peças reservadas.";
    return e.message || "Falha de conexão.";
  };
  const abrirAba = nome => document.querySelector(`[data-aba="${nome}"]`).click();
  const urlFoto = caminho => banco.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl;

  // ---------- Preço ----------
  let precoManual = false;
  const reais = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  // Mínimo = (custo + taxa) x 1,50. Conta em centavos, arredondando para cima.
  function minimo() {
    const { custo, taxa } = campos;
    if (custo.value === "" || taxa.value === "") return null;
    const centavos = Math.round(custo.value * 100) + Math.round(taxa.value * 100);
    return Math.ceil(centavos * 3 / 2) / 100;
  }
  function calcular() {
    const m = minimo();
    $("minimo").value = m === null ? "" : reais(m);
    if (!precoManual) campos.preco.value = m > 0 ? m.toFixed(2) : "";
    const abaixo = m !== null && campos.preco.value !== "" && Number(campos.preco.value) < m;
    $("aviso-preco").textContent = abaixo ? "Atenção: o preço está abaixo do mínimo sugerido." : "";
  }
  campos.custo.addEventListener("input", calcular);
  campos.taxa.addEventListener("input", calcular);
  campos.preco.addEventListener("input", () => { precoManual = campos.preco.value !== ""; calcular(); });
  // Ao sair do campo vazio, volta a sugestão
  campos.preco.addEventListener("change", calcular);

  // ---------- Formulário ----------
  function linhaTamanho(t) {
    const linha = $("modelo-tamanho").content.firstElementChild.cloneNode(true);
    const [nome, qtd] = linha.querySelectorAll("input");
    const remover = linha.querySelector(".remover");
    if (t) {
      nome.value = t.tamanho; qtd.value = t.quantidade;
      Object.assign(linha.dataset, { id: t.id, tamanho: t.tamanho, quantidade: t.quantidade });
      // Tamanho com venda ou reserva não pode ser apagado: preserva o histórico
      remover.disabled = t.vendida > 0 || t.reservada > 0;
    }
    remover.onclick = () => {
      if (linha.dataset.id) apagarTamanhos.push(linha.dataset.id);
      linha.remove();
    };
    $("tamanhos").append(linha);
  }

  function desenharFotos() {
    $("previas").querySelectorAll("img.local").forEach(i => URL.revokeObjectURL(i.src));
    const miniatura = (src, classe, remover) => {
      const caixa = el("div", "", "mini");
      const img = el("img", "", classe); img.src = src; img.alt = "Foto da peça";
      const x = el("button", "×"); x.type = "button"; x.ariaLabel = "Remover foto"; x.onclick = remover;
      caixa.append(img, x); return caixa;
    };
    $("previas").replaceChildren(
      ...antigas.map(f => miniatura(urlFoto(f.caminho), "", () => {
        apagarFotos.push(f); antigas = antigas.filter(a => a !== f); desenharFotos();
      })),
      ...novas.map(a => miniatura(URL.createObjectURL(a), "local", () => {
        novas = novas.filter(n => n !== a); desenharFotos();
      })));
  }

  function limpar(p) {
    form.reset();
    editando = p ? p.id : null;
    novas = []; apagarFotos = []; apagarTamanhos = [];
    antigas = p ? [...p.fotos_produto].sort((a, b) => a.ordem - b.ordem) : [];
    $("tamanhos").replaceChildren();
    if (p) {
      for (const c of ["nome", "referencia", "custo", "taxa", "preco", "categoria", "descricao"]) campos[c].value = p[c] ?? "";
      p.tamanhos_produto.forEach(linhaTamanho);
    }
    if (!p || !p.tamanhos_produto.length) linhaTamanho();
    // Peça nova exige custo e taxa; as antigas podem ser editadas sem eles
    campos.custo.required = campos.taxa.required = !p;
    precoManual = !!p; // na edição, o preço atual não é sobrescrito
    calcular();
    $("titulo-form").textContent = p ? "Editar peça" : "Nova peça";
    $("cancelar-edicao").hidden = !p;
    desenharFotos(); aviso("");
  }

  // Reduz a foto do celular para JPG antes de enviar
  async function reduzir(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(img.width * escala); tela.height = Math.round(img.height * escala);
      const ctx = tela.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.drawImage(img, 0, 0, tela.width, tela.height);
      const blob = await new Promise(ok => tela.toBlob(ok, "image/jpeg", 0.85));
      if (!blob) throw new Error("Não foi possível preparar a foto.");
      return blob;
    } finally { URL.revokeObjectURL(url); }
  }

  async function salvar(e) {
    e.preventDefault();
    if (ocupado) return;
    const linhas = [...$("tamanhos").children].map(l => {
      const [nome, qtd] = l.querySelectorAll("input");
      return { dados: l.dataset, linha: l, tamanho: nome.value.trim().toUpperCase(), quantidade: Number(qtd.value) };
    });
    if (!campos.nome.value.trim()) return aviso("Informe o nome.");
    if (linhas.some(l => !l.tamanho)) return aviso("Preencha todos os tamanhos.");
    if (new Set(linhas.map(l => l.tamanho)).size !== linhas.length) return aviso("Há tamanhos repetidos.");

    const produto = {
      nome: campos.nome.value.trim(), descricao: campos.descricao.value.trim(),
      preco: Number(campos.preco.value), categoria: campos.categoria.value,
      custo: campos.custo.value === "" ? null : Number(campos.custo.value),
      taxa: campos.taxa.value === "" ? null : Number(campos.taxa.value)
    };
    const ref = campos.referencia.value.trim().toUpperCase();
    if (ref) produto.referencia = ref;

    ocupado = true; $("btn-salvar").disabled = true; aviso("Salvando...");
    try {
      const tabela = banco.from("produtos");
      const salvo = verificar(await (editando
        ? tabela.update(produto).eq("id", editando)
        : tabela.insert(produto)).select("id").single());
      editando = salvo.id; // se algo falhar depois, não duplica a peça
      $("titulo-form").textContent = "Editar peça"; $("cancelar-edicao").hidden = false;

      // 1º fotos, 2º tamanhos: a peça só aparece na vitrine já completa
      let ordem = Math.max(-1, ...antigas.map(f => f.ordem)) + 1;
      for (const arquivo of [...novas]) {
        aviso("Enviando fotos...");
        const caminho = `${editando}/${crypto.randomUUID()}.jpg`;
        verificar(await banco.storage.from(BALDE).upload(caminho, await reduzir(arquivo), { contentType: "image/jpeg" }));
        const r = await banco.from("fotos_produto").insert({ produto_id: editando, caminho, ordem }).select("id, caminho, ordem").single();
        if (r.error) { await banco.storage.from(BALDE).remove([caminho]); throw r.error; }
        antigas.push(r.data); novas = novas.filter(n => n !== arquivo); ordem++;
      }
      for (const f of [...apagarFotos]) {
        verificar(await banco.from("fotos_produto").delete().eq("id", f.id));
        verificar(await banco.storage.from(BALDE).remove([f.caminho]));
        apagarFotos = apagarFotos.filter(a => a !== f);
      }

      for (const id of [...apagarTamanhos]) {
        const r = verificar(await banco.from("tamanhos_produto").delete().eq("id", id).select("id"));
        if (!r.length) throw new Error("Um tamanho não pôde ser removido. Cancele a edição e abra a peça novamente.");
        apagarTamanhos = apagarTamanhos.filter(a => a !== id);
      }
      for (const l of linhas) {
        const d = l.dados;
        if (d.id && d.tamanho === l.tamanho && Number(d.quantidade) === l.quantidade) continue;
        const valores = { tamanho: l.tamanho, quantidade: l.quantidade };
        let r;
        if (d.id) {
          // Só grava se a outra administradora não mudou a quantidade nesse meio tempo
          r = verificar(await banco.from("tamanhos_produto").update(valores)
            .eq("id", d.id).eq("quantidade", d.quantidade).select("id"));
          if (!r.length) throw new Error("O estoque mudou. Cancele a edição e abra a peça novamente.");
        } else {
          r = verificar(await banco.from("tamanhos_produto")
            .insert({ produto_id: editando, ...valores }).select("id").single());
          d.id = r.id;
        }
        Object.assign(d, valores);
      }
      limpar(); abrirAba("estoque");
      await carregar(); avisoLista("Peça salva.");
    } catch (erro) {
      desenharFotos();
      aviso("Não foi possível concluir: " + explicar(erro));
      carregar();
    } finally { ocupado = false; $("btn-salvar").disabled = false; }
  }

  // ---------- Lista de estoque ----------
  async function movimentar(funcao, args, pergunta, caixa) {
    if (!confirm(pergunta)) return;
    caixa.querySelectorAll("button").forEach(b => b.disabled = true);
    const { error } = await banco.rpc(funcao, args);
    await carregar();
    avisoLista(error ? explicar(error) : "Estoque atualizado.");
  }

  async function excluir(p) {
    if (!confirm(`Excluir "${p.nome}" para sempre?`)) return;
    try {
      const r = verificar(await banco.from("produtos").delete().eq("id", p.id).select("id"));
      if (!r.length) return avisoLista("Há reserva ou venda antiga sem registro: esta peça não pode ser excluída.");
      if (p.fotos_produto.length)
        verificar(await banco.storage.from(BALDE).remove(p.fotos_produto.map(f => f.caminho)));
      if (editando === p.id) limpar();
      await carregar(); avisoLista("Peça excluída.");
    } catch (erro) { avisoLista(explicar(erro)); }
  }

  function cartao(p) {
    const item = el("article", "", "item");
    const nomes = { disponivel: "Disponível", reservado: "Reservado", vendido: "Vendido", sem_estoque: "Sem estoque" };
    const foto = [...p.fotos_produto].sort((a, b) => a.ordem - b.ordem)[0];
    if (foto) {
      const img = el("img", "", "capa"); img.src = urlFoto(foto.caminho); img.alt = ""; item.append(img);
    }
    item.append(el("h2", p.nome),
      el("p", `${p.referencia} · ${p.categoria} · R$ ${Number(p.preco).toFixed(2).replace(".", ",")}`),
      el("span", nomes[p.status], "selo " + p.status));
    for (const t of p.tamanhos_produto) {
      const bloco = el("div", "", "tam");
      bloco.append(el("p", `Tamanho ${t.tamanho}: ${t.disponivel} livre(s), ${t.reservada} reservada(s), ${t.vendida} vendida(s)`));
      const acoes = el("div", "", "acoes");
      // Reservas de pedido são tratadas na aba Pedidos; o restante é "avulso"
      const emPedido = (t.pedido_itens || []).filter(i => i.pedidos?.status === "reservado").reduce((s, i) => s + i.quantidade, 0);
      const avulsa = t.reservada - emPedido;
      if (emPedido) bloco.append(el("p", `${emPedido} reservada(s) em pedido`));
      const acao = (mostrar, texto, funcao, extra, suave) => {
        if (mostrar) acoes.append(botao(texto, () => movimentar(funcao,
          { p_tamanho_id: t.id, p_qtd: 1, ...extra }, `${texto}: 1 peça de "${p.nome}", tamanho ${t.tamanho}?`, bloco), suave));
      };
      if (t.disponivel > 0) acoes.append(botao("Reservar", () => abrirReserva(t.id)));
      if (t.disponivel > 0) acoes.append(botao("Vender", () => abrirVenda(p, t, false)));
      if (avulsa > 0) acoes.append(botao("Vender reservada", () => abrirVenda(p, { ...t, reservada: avulsa }, true)));
      acao(avulsa > 0, "Cancelar reserva", "cancelar_reserva", {}, true);
      const registradas = (t.vendas || []).filter(v => !v.estornada_em).reduce((s, v) => s + v.quantidade, 0);
      acao(t.vendida > registradas, "Estornar antiga", "estornar_venda", {}, true);
      bloco.append(acoes); item.append(bloco);
    }
    const rodape = el("div", "", "acoes tam");
    rodape.append(
      botao("Editar", () => {
        if (ocupado) return;
        limpar(p); abrirAba("cadastro"); scrollTo(0, 0);
      }, true),
      botao("Excluir peça", () => excluir(p), true));
    item.append(rodape);
    return item;
  }

  async function carregar() {
    const { data, error } = await banco.from("produtos")
      .select("id, referencia, nome, descricao, preco, custo, taxa, categoria, status, tamanhos_produto(id, tamanho, quantidade, reservada, vendida, disponivel, vendas(quantidade, estornada_em), pedido_itens(quantidade, pedidos(status))), fotos_produto(id, caminho, ordem)")
      .order("criado_em", { ascending: false });
    if (error) return avisoLista(explicar(error));
    pecas = data;
    opcoesTamanho();
    filtrar();
  }

  function opcoesTamanho() {
    const s = $("e-tamanho"), atual = s.value;
    const lista = [...new Set(pecas.flatMap(p => p.tamanhos_produto.map(t => t.tamanho)))]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    if (atual && !lista.includes(atual)) lista.push(atual);
    s.replaceChildren(new Option("Todos os tamanhos", ""), ...lista.map(t => new Option(t, t)));
    s.value = atual;
  }
  const simples = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  function filtrar() {
    const busca = simples($("e-busca").value.trim()), cat = $("e-categoria").value,
      tam = $("e-tamanho").value, sit = $("e-situacao").value;
    const lista = pecas.filter(p => simples(p.nome).includes(busca) && (!cat || p.categoria === cat)
      && (!sit || p.status === sit) && (!tam || p.tamanhos_produto.some(t => t.tamanho === tam)));
    $("sem-pecas").hidden = lista.length > 0;
    $("lista").replaceChildren(...lista.map(cartao));
  }
  for (const id of ["e-busca", "e-categoria", "e-tamanho", "e-situacao"]) $(id).oninput = filtrar;
  $("e-limpar").onclick = () => {
    for (const id of ["e-busca", "e-categoria", "e-tamanho", "e-situacao"]) $(id).value = "";
    filtrar();
  };
  document.addEventListener("venda-alterada", async e => { await carregar(); avisoLista(e.detail); });

  $("mais-tamanho").onclick = () => linhaTamanho();
  $("cancelar-edicao").onclick = () => limpar();
  for (const id of ["fotos", "camera"]) $(id).onchange = e => {
    novas.push(...e.target.files); e.target.value = ""; desenharFotos();
  };
  form.addEventListener("submit", salvar);
  document.addEventListener("painel-aberto", e => { banco = e.detail; limpar(); carregar(); });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && banco && !$("painel").hidden) carregar();
  });
})();
