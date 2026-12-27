// Vitrine pública: somente leitura, sempre como visitante.
(() => {
  const $ = id => document.getElementById(id);
  const botoes = document.querySelectorAll(".paleta button");
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: chave, WHATSAPP } = window.CONFIG || {};
  let banco, pecas = [], categoria = "";
  const el = (tag, texto = "", classe = "") => Object.assign(document.createElement(tag), { textContent: texto, className: classe });
  const vazio = texto => { $("vazio").textContent = texto; $("vazio").hidden = false; };

  function cartao(p) {
    const item = el("article", "", "peca");
    const foto = el("div", "", "foto");
    const fotos = [...p.fotos_produto].sort((a, b) => a.ordem - b.ordem);
    if (!fotos.length) foto.textContent = "Sem foto";
    else {
      foto.classList.add("galeria");
      for (const f of fotos) {
        const img = el("img"); img.loading = "lazy"; img.alt = p.nome;
        img.src = banco.storage.from("fotos-produtos").getPublicUrl(f.caminho).data.publicUrl;
        foto.append(img);
      }
    }
    item.append(foto);
    if (fotos.length > 1) item.append(el("small", `Deslize para ver ${fotos.length} fotos`));
    item.append(el("h2", p.nome),
      el("p", Number(p.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }), "preco"));
    const tamanhos = el("p", "Tamanhos: ", "tamanhos");
    p.tamanhos_produto.forEach(t => tamanhos.append(el("span", t.tamanho)));
    item.append(tamanhos);
    const numero = String(WHATSAPP || "").replace(/\D/g, "");
    if (numero) {
      const zap = el("a", "Tenho interesse", "botao");
      zap.target = "_blank"; zap.rel = "noopener";
      zap.href = `https://wa.me/${numero}?text=` + encodeURIComponent(`Olá! Tenho interesse na peça ${p.nome} (ref. ${p.referencia}).`);
      item.append(zap);
    }
    return item;
  }

  function desenhar() {
    const select = $("f-tamanho"), tam = select.value, busca = simples($("f-busca").value.trim()), ordem = $("f-ordem").value;
    const tamanhos = [...new Set(pecas.flatMap(p => p.tamanhos_produto.map(t => t.tamanho)))]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    if (tam && !tamanhos.includes(tam)) tamanhos.push(tam);
    select.replaceChildren(new Option("Todos os tamanhos", ""), ...tamanhos.map(t => new Option(t, t)));
    select.value = tam;
    const lista = pecas.filter(p => (!categoria || p.categoria === categoria) && simples(p.nome).includes(busca)
      && (!tam || p.tamanhos_produto.some(t => t.tamanho === tam && t.disponivel > 0)));
    if (ordem) lista.sort((a, b) => (ordem === "menor" ? 1 : -1) * (a.preco - b.preco));
    $("grade").replaceChildren(...lista.map(cartao));
    if (lista.length) $("vazio").hidden = true;
    else vazio(pecas.length ? "Nenhuma peça com esses filtros." : "Em breve, novidades por aqui.");
  }

  let anterior = "";
  async function carregar() {
    const { data, error } = await banco.from("produtos")
      .select("id, referencia, nome, descricao, preco, categoria, tamanhos_produto(id, tamanho, disponivel), fotos_produto(caminho, ordem)")
      .eq("status", "disponivel")
      .order("criado_em", { ascending: false });
    if (error) {
      console.error(error);
      if (!pecas.length) vazio("Não foi possível carregar as peças. Tente novamente.");
      return;
    }
    // Só redesenha se algo mudou
    const atual = JSON.stringify(data);
    if (atual === anterior) return;
    anterior = atual; pecas = data; desenhar();
  }

  const simples = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  for (const id of ["f-busca", "f-tamanho", "f-ordem"]) $(id).oninput = () => { if (anterior) desenhar(); };
  $("f-limpar").onclick = () => {
    for (const id of ["f-busca", "f-tamanho", "f-ordem"]) $(id).value = "";
    botoes[0].click();
  };

  botoes.forEach(botao => botao.addEventListener("click", () => {
    botoes.forEach(b => b.setAttribute("aria-pressed", b === botao));
    categoria = botao.dataset.categoria;
    if (anterior) desenhar();
  }));

  if (!window.supabase || !url || !chave?.startsWith("sb_publishable_")) return vazio("A loja está em configuração.");
  // Não usa o login do painel: a vitrine mostra o que o cliente vê
  banco = window.supabase.createClient(url.trim(), chave.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "aquarela-vitrine" }
  });
  vazio("Carregando peças...");
  carregar();
  setInterval(() => { if (!document.hidden) carregar(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });
})();
