// Etapa 1: apenas interface. Os produtos reais entram na próxima etapa.
const botoes = document.querySelectorAll(".paleta button");
botoes.forEach(botao => botao.addEventListener("click", () => {
  botoes.forEach(b => b.setAttribute("aria-pressed", b === botao));
}));

// index.html#previa mostra o modelo de um cartão, sem dados
if (location.hash === "#previa") {
  document.getElementById("vazio").hidden = true;
  document.getElementById("grade")
    .append(document.getElementById("modelo-produto").content.cloneNode(true));
}
