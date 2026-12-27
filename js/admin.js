// Etapa 1: apenas interface. Nada é enviado ao Supabase ainda.
const $ = id => document.getElementById(id);
const clonar = id => $(id).content.firstElementChild.cloneNode(true);

$("form-login").addEventListener("submit", e => {
  e.preventDefault();
  $("aviso-login").textContent = "O login será ativado na próxima etapa.";
});

// admin.html#previa mostra o visual do painel (sem acesso a dados)
if (location.hash === "#previa") {
  $("tela-login").hidden = true;
  $("painel").hidden = false;
  $("lista").append(clonar("modelo-estoque"));
}

const abas = document.querySelectorAll("[data-aba]");
abas.forEach(aba => aba.addEventListener("click", () => {
  abas.forEach(a => {
    a.setAttribute("aria-pressed", a === aba);
    $("aba-" + a.dataset.aba).hidden = a !== aba;
  });
}));

function novoTamanho() {
  const linha = clonar("modelo-tamanho");
  linha.querySelector(".remover").addEventListener("click", () => linha.remove());
  $("tamanhos").append(linha);
}
$("mais-tamanho").addEventListener("click", novoTamanho);
novoTamanho();

$("fotos").addEventListener("change", e => {
  $("previas").querySelectorAll("img").forEach(img => URL.revokeObjectURL(img.src));
  $("previas").replaceChildren(...[...e.target.files].map(arquivo => {
    const img = new Image();
    img.src = URL.createObjectURL(arquivo);
    img.alt = "Prévia da foto";
    return img;
  }));
});

$("form-produto").addEventListener("submit", e => {
  e.preventDefault();
  $("aviso-produto").textContent = "A peça ainda não foi salva. O cadastro será ativado nas próximas etapas.";
});
