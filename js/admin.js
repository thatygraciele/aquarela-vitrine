// Etapa 2: login real. Cadastro e estoque ainda não gravam dados.
const $ = id => document.getElementById(id);
const clonar = id => $(id).content.firstElementChild.cloneNode(true);

// ---------- Login com Supabase Auth ----------
// A segurança dos dados é garantida pelo RLS no banco.
// Este código apenas controla o que aparece na tela.
let banco = null;

const avisar = texto => { $("aviso-login").textContent = texto; };

function mostrarLogin(texto = "") {
  $("painel").hidden = true;
  $("tela-login").hidden = false;
  avisar(texto);
}

// Só abre o painel se o usuário estiver na tabela administradoras
async function abrirPainel(usuario) {
  const { data, error } = await banco.from("administradoras")
    .select("nome").eq("user_id", usuario.id).maybeSingle();

  if (error) {
    console.error(error);
    mostrarLogin("Não foi possível verificar seu acesso. Recarregue a página.");
    return;
  }
  if (!data) {
    await banco.auth.signOut({ scope: "local" });
    mostrarLogin("Esta conta não tem acesso ao painel.");
    return;
  }
  $("form-login").reset();
  avisar("");
  $("tela-login").hidden = true;
  $("painel").hidden = false;
}

$("form-login").addEventListener("submit", async e => {
  e.preventDefault();
  if (!banco) return;
  const campos = e.target.elements;
  $("btn-entrar").disabled = true;
  avisar("Entrando...");
  try {
    const { data, error } = await banco.auth.signInWithPassword({
      email: campos.email.value.trim(),
      password: campos.senha.value
    });
    if (error) {
      console.error(error);
      const mensagens = {
        invalid_credentials: "E-mail ou senha incorretos.",
        email_not_confirmed: "Este e-mail ainda não foi confirmado."
      };
      avisar(mensagens[error.code] || "Não foi possível entrar: " + error.message);
    } else {
      await abrirPainel(data.user);
    }
  } catch (erro) {
    console.error(erro);
    avisar("Falha de conexão. Tente novamente.");
  } finally {
    $("btn-entrar").disabled = false;
  }
});

$("btn-sair").addEventListener("click", async () => {
  await banco.auth.signOut({ scope: "local" });
  location.reload();
});

async function iniciar() {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: chave } = window.CONFIG || {};
  if (!window.supabase) return avisar("A biblioteca do Supabase não carregou. Verifique a internet.");
  if (!url || !chave) return avisar("Preencha a URL e a chave em js/config.js.");
  if (!chave.startsWith("sb_publishable_")) return avisar("Use somente a chave publishable em js/config.js.");

  try {
    banco = window.supabase.createClient(url.trim(), chave.trim());
    // Sessão encerrada (inclusive em outra aba): esconde o painel
    banco.auth.onAuthStateChange(evento => {
      if (evento === "SIGNED_OUT") $("painel").hidden = true, $("tela-login").hidden = false;
    });
    $("btn-entrar").disabled = false;
    const { data } = await banco.auth.getSession();
    if (data.session) await abrirPainel(data.session.user);
  } catch (erro) {
    console.error(erro);
    avisar("Confira a URL do projeto em js/config.js.");
  }
}
iniciar();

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
