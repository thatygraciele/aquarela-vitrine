
// Vitrine pública + sacola de compras Aquarela Moda Kids
(() => {
  const $ = id => document.getElementById(id);
  const botoes = document.querySelectorAll(".paleta button");
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: chave, WHATSAPP } = window.CONFIG || {};

  const CHAVE_SACOLA = "aquarela-sacola-v1";
  let banco, pecas = [], categoria = "", anterior = "";

  const el = (tag, texto = "", classe = "") =>
    Object.assign(document.createElement(tag), { textContent: texto, className: classe });

  const reais = valor => Number(valor).toLocaleString("pt-BR", {
    style: "currency", currency: "BRL"
  });

  const simples = t => String(t || "")
    .normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  const vazio = texto => {
    $("vazio").textContent = texto;
    $("vazio").hidden = false;
  };

  // ---------- Sacola persistente ----------
  function lerSacola() {
    try {
      const dados = JSON.parse(localStorage.getItem(CHAVE_SACOLA) || "[]");
      return Array.isArray(dados) ? dados.filter(i =>
        i && typeof i.produtoId === "string" &&
        typeof i.tamanhoId === "string" &&
        Number.isInteger(i.quantidade) && i.quantidade > 0
      ) : [];
    } catch {
      return [];
    }
  }

  let sacola = lerSacola();

  function salvarSacola() {
    try {
      localStorage.setItem(CHAVE_SACOLA, JSON.stringify(sacola));
    } catch (erro) {
      console.error("Não foi possível salvar a sacola:", erro);
      alert("Não foi possível guardar sua sacola neste aparelho.");
    }
    desenharSacola();
  }

  function quantidadeSacola() {
    return sacola.reduce((soma, item) => soma + item.quantidade, 0);
  }

  function totalSacola() {
    return sacola.reduce((soma, item) =>
      soma + Number(item.preco) * item.quantidade, 0);
  }

  function primeiraFoto(produto) {
    const fotos = [...(produto.fotos_produto || [])]
      .sort((a, b) => Number(a.ordem || 0) - Number(b.ordem || 0));

    if (!fotos.length) return "";

    return banco.storage
      .from("fotos-produtos")
      .getPublicUrl(fotos[0].caminho).data.publicUrl || "";
  }

  function sincronizarSacola() {
    for (const item of sacola) {
      const produto = pecas.find(p => p.id === item.produtoId);
      const tamanho = produto?.tamanhos_produto?.find(t => t.id === item.tamanhoId);

      if (!produto || !tamanho || produto.status !== "disponivel") {
        item.disponivel = 0;
        continue;
      }

      item.nome = produto.nome;
      item.referencia = produto.referencia;
      item.tamanho = tamanho.tamanho;
      item.preco = Number(produto.preco);
      item.disponivel = Number(tamanho.disponivel);
      item.foto = primeiraFoto(produto);
    }
    salvarSacola();
  }

  // ---------- Cartões de produtos ----------
  function cartao(p) {
    const item = el("article", "", "peca");
    const foto = el("div", "", "foto");
    const fotos = [...(p.fotos_produto || [])].sort((a, b) => a.ordem - b.ordem);

    if (!fotos.length) {
      foto.textContent = "Sem foto";
    } else {
      foto.classList.add("galeria");
      for (const f of fotos) {
        const img = el("img");
        img.loading = "lazy";
        img.alt = p.nome;
        img.src = banco.storage.from("fotos-produtos").getPublicUrl(f.caminho).data.publicUrl;
        foto.append(img);
      }
    }
    item.append(foto);

    if (fotos.length > 1) {
      item.append(el("small", `Deslize para ver ${fotos.length} fotos`));
    }

    item.append(
      el("h2", p.nome),
      el("p", Number(p.preco).toLocaleString("pt-BR", {
        style: "currency", currency: "BRL"
      }), "preco")
    );

    if (p.descricao) {
      item.append(el("p", p.descricao, "descricao-peca"));
    }

    const disponiveis = (p.tamanhos_produto || [])
      .filter(t => Number(t.disponivel) > 0);
    const grupo = el("div", "", "compra-peca");

    if (!disponiveis.length) {
      grupo.append(el("p", "Esgotado no momento.", "aviso-esgotado"));
      item.append(grupo);
      return item;
    }

    const rotulo = el("label", "Escolha o tamanho");
    const select = document.createElement("select");
    select.className = "seletor-tamanho";
    select.setAttribute("aria-label", `Tamanho de ${p.nome}`);

    for (const t of disponiveis) {
      select.add(new Option(`${t.tamanho} (${t.disponivel} disponível)`, t.id));
    }
    rotulo.append(select);

    const rotuloQtd = el("label", "Quantidade");
    const quantidade = document.createElement("input");
    quantidade.type = "number";
    quantidade.min = "1";
    quantidade.step = "1";
    quantidade.value = "1";
    quantidade.max = String(disponiveis[0].disponivel);
    quantidade.className = "quantidade-peca";
    quantidade.setAttribute("aria-label", `Quantidade de ${p.nome}`);
    rotuloQtd.append(quantidade);

    select.addEventListener("change", () => {
      const tamanho = disponiveis.find(t => t.id === select.value);
      quantidade.max = String(tamanho?.disponivel || 1);
      quantidade.value = "1";
    });

    const adicionar = el("button", "Adicionar à sacola 🛍️", "botao");
    adicionar.type = "button";
    adicionar.addEventListener("click", () => {
      const tamanho = disponiveis.find(t => t.id === select.value);
      const qtd = Number(quantidade.value);

      if (!tamanho || !Number.isInteger(qtd) || qtd < 1) {
        alert("Escolha um tamanho e uma quantidade válida.");
        return;
      }

      if (qtd > Number(tamanho.disponivel)) {
        alert(`Temos somente ${tamanho.disponivel} unidade(s) desse tamanho.`);
        quantidade.value = String(tamanho.disponivel);
        return;
      }

      const existente = sacola.find(i =>
        i.produtoId === p.id && i.tamanhoId === tamanho.id
      );
      const total = (existente?.quantidade || 0) + qtd;
      const fotoUrl = primeiraFoto(p);

      if (total > Number(tamanho.disponivel)) {
        alert(`Você já tem esse tamanho na sacola. Temos ${tamanho.disponivel} unidade(s) disponíveis no total.`);
        return;
      }

      if (existente) {
        existente.quantidade = total;
        existente.foto = fotoUrl;
      } else {
        sacola.push({
          produtoId: p.id,
          tamanhoId: tamanho.id,
          nome: p.nome,
          referencia: p.referencia,
          tamanho: tamanho.tamanho,
          preco: Number(p.preco),
          quantidade: qtd,
          disponivel: Number(tamanho.disponivel),
          foto: fotoUrl
        });
      }

      salvarSacola();
      adicionar.textContent = "Adicionado! ✓";
      setTimeout(() => adicionar.textContent = "Adicionar à sacola 🛍️", 1500);
    });

    grupo.append(rotulo, rotuloQtd, adicionar);
    item.append(grupo);
    return item;
  }

  // ---------- Filtros e vitrine ----------
  function desenhar() {
    const select = $("f-tamanho");
    const tam = select.value;
    const busca = simples($("f-busca").value.trim());
    const ordem = $("f-ordem").value;

    const tamanhos = [...new Set(pecas.flatMap(p =>
      (p.tamanhos_produto || []).filter(t => t.disponivel > 0).map(t => t.tamanho)
    ))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

    if (tam && !tamanhos.includes(tam)) tamanhos.push(tam);

    select.replaceChildren(
      new Option("Todos os tamanhos", ""),
      ...tamanhos.map(t => new Option(t, t))
    );
    select.value = tam;

    const lista = pecas.filter(p =>
      (!categoria || p.categoria === categoria) &&
      simples(p.nome).includes(busca) &&
      (!tam || (p.tamanhos_produto || []).some(t =>
        t.tamanho === tam && Number(t.disponivel) > 0
      ))
    );

    if (ordem) {
      lista.sort((a, b) =>
        (ordem === "menor" ? 1 : -1) * (Number(a.preco) - Number(b.preco))
      );
    }

    $("grade").replaceChildren(...lista.map(cartao));

    if (lista.length) {
      $("vazio").hidden = true;
    } else {
      vazio(pecas.length ? "Nenhuma peça com esses filtros." : "Em breve, novidades por aqui.");
    }
  }

  // ---------- Desenho da sacola ----------
  function desenharSacola() {
    const lista = $("lista-carrinho");
    const vazia = $("carrinho-vazio");
    const resumo = $("resumo-carrinho");
    const contador = $("contador-carrinho");
    const finalizar = $("finalizar-carrinho");

    contador.textContent = String(quantidadeSacola());
    vazia.hidden = sacola.length > 0;
    resumo.hidden = sacola.length === 0;
    finalizar.disabled = sacola.length === 0;

    lista.replaceChildren();

    for (const item of sacola) {
      const linha = el("article", "", "item-carrinho");

      // Miniatura da peça
      if (item.foto) {
        const img = document.createElement("img");
        img.src = item.foto;
        img.alt = `Foto de ${item.nome}`;
        img.loading = "lazy";
        img.className = "foto-item-carrinho";
        linha.append(img);
      } else {
        linha.append(el("div", "Sem foto", "foto-item-carrinho sem-foto"));
      }

      const detalhes = el("div", "", "detalhes-item-carrinho");
      detalhes.append(
        el("strong", item.nome),
        el("p", `Tamanho: ${item.tamanho}`),
        el("p", `${reais(item.preco)} cada`)
      );

      const controles = el("div", "", "controles-carrinho");
      const rotulo = el("label", "Quantidade");
      const qtd = document.createElement("input");
      qtd.type = "number";
      qtd.min = "1";
      qtd.max = String(Math.max(1, Number(item.disponivel) || 1));
      qtd.step = "1";
      qtd.value = String(item.quantidade);
      qtd.setAttribute("aria-label", `Quantidade de ${item.nome}, tamanho ${item.tamanho}`);

      qtd.addEventListener("change", () => {
        const nova = Number(qtd.value);
        const max = Number(item.disponivel);
        if (!Number.isInteger(nova) || nova < 1 || nova > max) {
          alert(`A quantidade disponível para esse tamanho é ${max}.`);
          qtd.value = String(item.quantidade);
          return;
        }
        item.quantidade = nova;
        salvarSacola();
      });
      rotulo.append(qtd);

      const remover = el("button", "Remover", "remover-carrinho");
      remover.type = "button";
      remover.addEventListener("click", () => {
        sacola = sacola.filter(i =>
          !(i.produtoId === item.produtoId && i.tamanhoId === item.tamanhoId)
        );
        salvarSacola();
      });

      controles.append(rotulo, remover);
      detalhes.append(controles);
      detalhes.append(el("p", `Subtotal: ${reais(item.preco * item.quantidade)}`, "subtotal-carrinho"));

      if (!Number(item.disponivel)) {
        detalhes.append(el("p", "Peça indisponível. Remova este item para continuar.", "aviso-esgotado"));
      } else if (item.quantidade > Number(item.disponivel)) {
        detalhes.append(el("p", `Disponibilidade atual: ${item.disponivel} unidade(s). Ajuste a quantidade.`, "aviso-esgotado"));
      }

      linha.append(detalhes);
      lista.append(linha);
    }

    $("total-carrinho").textContent = reais(totalSacola());
    finalizar.disabled = !sacola.length || sacola.some(i =>
      !Number(i.disponivel) || i.quantidade > Number(i.disponivel)
    );
  }

  $("abrir-carrinho").addEventListener("click", () => {
    desenharSacola();
    $("janela-carrinho").showModal();
  });

  $("fechar-carrinho").addEventListener("click", () => {
    $("janela-carrinho").close();
  });

  // ---------- Conferência atual do estoque ----------
  async function conferirDisponibilidade() {
    const ids = [...new Set(sacola.map(i => i.produtoId))];
    if (!ids.length) return false;

    const { data, error } = await banco.from("produtos")
      .select("id, referencia, nome, preco, status, tamanhos_produto(id, tamanho, disponivel), fotos_produto(caminho, ordem)")
      .in("id", ids);
    if (error) throw error;

    const mudou = new Set();
    for (const item of sacola) {
      const produto = data.find(p => p.id === item.produtoId);
      const tamanho = produto?.tamanhos_produto?.find(t => t.id === item.tamanhoId);

      if (!produto || produto.status !== "disponivel" || !tamanho || Number(tamanho.disponivel) < 1) {
        item.disponivel = 0;
        mudou.add(item);
        continue;
      }

      if (
        item.nome !== produto.nome ||
        Number(item.preco) !== Number(produto.preco) ||
        item.quantidade > Number(tamanho.disponivel)
      ) mudou.add(item);

      item.nome = produto.nome;
      item.referencia = produto.referencia;
      item.tamanho = tamanho.tamanho;
      item.preco = Number(produto.preco);
      item.disponivel = Number(tamanho.disponivel);
      item.foto = primeiraFoto(produto);
    }

    if (mudou.size) {
      salvarSacola();
      return true;
    }
    return false;
  }

  // ---------- Finalização pelo WhatsApp ----------
  $("finalizar-carrinho").addEventListener("click", async () => {
    const numero = String(WHATSAPP || "").replace(/\D/g, "");
    if (!numero) {
      alert("O WhatsApp da loja ainda não está configurado.");
      return;
    }
    if (!sacola.length) return;

    const aba = window.open("about:blank", "_blank");
    if (!aba) {
      alert("Permita a abertura de janelas para continuar pelo WhatsApp.");
      return;
    }

    const botao = $("finalizar-carrinho");
    botao.disabled = true;
    botao.textContent = "Conferindo disponibilidade...";

    try {
      const mudou = await conferirDisponibilidade();
      if (mudou) {
        aba.close();
        alert("A disponibilidade ou o preço de uma ou mais peças mudou. Confira sua sacola e tente novamente.");
        return;
      }

      const codigo = "AH-" + Date.now().toString().slice(-8);
      const linhas = sacola.map(item =>
        `• ${item.nome} — Tam. ${item.tamanho} — ${item.quantidade} un. — ${reais(item.preco)} cada — Subtotal: ${reais(item.preco * item.quantidade)}`
      );
      const mensagem = [
        "Oi, Aquarela! 💕",
        "",
        `Solicitação: ${codigo}`,
        "",
        "Gostaria de fazer este pedido:",
        "",
        "🛍️ MEUS PRODUTOS",
        "",
        ...linhas,
        "",
        `Total: ${reais(totalSacola())}`,
        "",
        "Gostaria de confirmar a disponibilidade e combinar a entrega ou retirada. 💗"
      ].join("\n");

      aba.location.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
    } catch (erro) {
      console.error("Erro ao conferir a sacola:", erro);
      aba.close();
      alert("Não foi possível conferir as peças agora. Verifique sua conexão e tente novamente.");
    } finally {
      botao.textContent = "Finalizar pelo WhatsApp";
      desenharSacola();
    }
  });

  // ---------- Eventos dos filtros ----------
  for (const id of ["f-busca", "f-tamanho", "f-ordem"]) {
    $(id).oninput = () => {
      if (anterior) desenhar();
    };
  }

  $("f-limpar").onclick = () => {
    for (const id of ["f-busca", "f-tamanho", "f-ordem"]) {
      $(id).value = "";
    }
    botoes[0].click();
  };

  botoes.forEach(botao => botao.addEventListener("click", () => {
    botoes.forEach(b => b.setAttribute("aria-pressed", String(b === botao)));
    categoria = botao.dataset.categoria;
    if (anterior) desenhar();
  }));

  // ---------- Carregamento dos produtos ----------
  async function carregar() {
    const { data, error } = await banco.from("produtos")
      .select("id, referencia, nome, descricao, preco, categoria, status, tamanhos_produto(id, tamanho, disponivel), fotos_produto(caminho, ordem)")
      .eq("status", "disponivel")
      .order("criado_em", { ascending: false });

    if (error) {
      console.error(error);
      if (!pecas.length) vazio("Não foi possível carregar as peças. Tente novamente.");
      return;
    }

    const atual = JSON.stringify(data);
    if (atual === anterior) return;

    anterior = atual;
    pecas = data;
    desenhar();
    sincronizarSacola();
  }

  // ---------- Inicialização ----------
  desenharSacola();

  if (!window.supabase || !url || !chave?.startsWith("sb_publishable_")) {
    return vazio("A loja está em configuração.");
  }

  banco = window.supabase.createClient(url.trim(), chave.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "aquarela-vitrine"
    }
  });

  vazio("Carregando peças...");
  carregar();

  setInterval(() => {
    if (!document.hidden) carregar();
  }, 60000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) carregar();
  });
})();
