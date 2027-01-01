// Menu, navegação e controle de quem está conectado.
import { html, avisar, enviarFormulario, explicar, hoje, primeiroNome } from './base.js';
import { icone } from './icones.js';
import { capa } from './pecas.js';
import { ehUsuario, mostrarLogin } from './login.js';
import { conectar, consultar, criarPrimeiroAcesso, entrar, sair, meuPerfil, usarConvite, verConvite } from './dados.js';
import * as inicio from './telas/inicio.js';
import * as agenda from './telas/agenda.js';
import * as tags from './telas/tags.js';
import * as evento from './telas/evento.js';
import * as escalas from './telas/escalas.js';
import * as liturgia from './telas/liturgia.js';
import * as anuncios from './telas/anuncios.js';
import * as aniversariantes from './telas/aniversariantes.js';
import * as visitantes from './telas/visitantes.js';
import * as usuarios from './telas/usuarios.js';
import * as historico from './telas/historico.js';
import * as configuracoes from './telas/configuracoes.js';
import * as conta from './telas/conta.js';

// Para criar uma área nova: faça o arquivo em telas/ e inclua uma linha aqui.
// O que vem depois da rota chega à tela como `parametro`: #/agenda/2027.
// No celular, as quatro primeiras ficam na barra de baixo e as outras, em Menu.
const TELAS = [
  { rota: 'inicio', nome: 'Início', tela: inicio },
  { rota: 'agenda', nome: 'Agenda', tela: agenda },
  { rota: 'escalas', nome: 'Escalas', tela: escalas },
  { rota: 'liturgia', nome: 'Liturgia', tela: liturgia },
  { rota: 'anuncios', nome: 'Anúncios', tela: anuncios },
  { rota: 'aniversariantes', nome: 'Aniversariantes', tela: aniversariantes },
  { rota: 'visitantes', nome: 'Visitantes', tela: visitantes },
  { rota: 'usuarios', nome: 'Usuários', tela: usuarios, soAdmin: true },
  { rota: 'historico', nome: 'Histórico', tela: historico, soAdmin: true },
  { rota: 'configuracoes', nome: 'Configurações', tela: configuracoes, soAdmin: true },
  { rota: 'conta', nome: 'Minha conta', tela: conta },
  // Fora do menu; `menu` diz qual item fica marcado.
  { rota: 'evento', nome: 'Evento', tela: evento, menu: 'agenda' },
  { rota: 'tags', nome: 'Tags do calendário', tela: tags, menu: 'agenda' },
];
const NA_BARRA = 4;

const app = document.getElementById('app');
let perfil = null;
let local = false; // o site aberto no próprio computador, sem o painel do Supabase
let enderecoAberto = null;
let enderecoAnterior = null;
let alturaAnterior = 0; // onde a tela anterior estava rolada
let diaAberto = ''; // em que dia a tela foi desenhada
let convidando = false; // a tela do convite está no lugar do site
let abertura = 0; // descarta a resposta de uma tela que a pessoa já deixou

// Antes de entrar: a marca de um lado e um formulário do outro.
function telaEntrada(titulo, campos, enviar) {
  document.title = `${titulo} | ASDMR`;
  app.className = '';
  app.innerHTML = html`<main class="entrada">
    <div class="entrada-marca"><img src="/logo.png" alt=""><p>ASDMR</p></div>
    <form class="entrada-form" novalidate><h1>${titulo}</h1>${campos}</form>
  </main>`;
  const form = app.querySelector('form');
  enviarFormulario(form, async () => {
    await enviar(form);
    await iniciar(undefined, true);
  });
}

const telaPrimeiroAcesso = () => telaEntrada('Primeiro acesso', html`
      <p>Crie o seu usuário. Ele será o administrador do site.</p>
      <label>Nome<input name="nome" autocomplete="name" autocapitalize="words" maxlength="120" required data-falta="Informe o seu nome."></label>
      <label>Usuário ou e-mail<input name="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email"
        required data-falta="Escolha um usuário ou informe o seu e-mail."></label>
      <label>Senha<input name="senha" type="password" autocomplete="new-password" minlength="8" required
        data-falta="Crie uma senha com pelo menos 8 caracteres."></label>
      <p class="erro" role="alert" hidden></p>
      <button class="botao">Criar e entrar</button>`,
  (form) => criarPrimeiroAcesso({ nome: form.nome.value.trim(), email: form.email.value.trim(), senha: form.senha.value }));

const telaLogin = (mensagem = '') => telaEntrada('Entrar', html`
      <label>Usuário ou e-mail
        <input name="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email"
          required data-falta="Informe o seu usuário ou e-mail."></label>
      <label>Senha
        <input name="senha" type="password" autocomplete="current-password" required data-falta="Informe a sua senha."></label>
      <p class="erro" role="alert" ${mensagem ? '' : 'hidden'}>${mensagem}</p>
      <button class="botao">Entrar</button>
      <p class="dica">Esqueceu a senha? Fale com um administrador.${local
        && ' Se o administrador é você, abra o “Esqueci a senha” na pasta do site.'}</p>`,
  (form) => entrar(form.email.value.trim(), form.senha.value));

// O link que o administrador manda a quem criou: #/convite/código. A pessoa define a senha e já entra.
const codigoDoConvite = () => /^#\/convite\/(\w+)$/.exec(location.hash)?.[1];
async function telaConvite(codigo) {
  convidando = true;
  perfil = null; // neste aparelho pode haver outra pessoa conectada
  const vez = ++abertura;
  let pessoa;
  let motivo;
  try {
    pessoa = await verConvite(codigo);
  } catch (erro) {
    motivo = { texto: explicar(erro), passageiro: ![403, 410].includes(erro.status) };
  }
  if (vez !== abertura) return; // a pessoa já saiu do link
  if (motivo?.passageiro) {
    telaEntrada('Crie a sua senha', html`<p class="erro" role="alert">${motivo.texto}</p>
      <button type="button" class="botao">Tentar de novo</button>`);
    app.querySelector('button').addEventListener('click', () => telaConvite(codigo));
    return;
  }
  if (motivo) {
    // Quem já criou a senha costuma tocar de novo no mesmo link, só para abrir o site.
    deixarConvite();
    const conectado = await meuPerfil().catch(() => null);
    if (!conectado) return telaLogin(motivo.texto);
    await iniciar(conectado);
    return avisar(motivo.texto);
  }
  telaEntrada('Crie a sua senha', html`
      <p>Olá, ${primeiroNome(pessoa.nome)}! Você vai entrar no site com ${ehUsuario(pessoa.email) ? 'o usuário' : 'o e-mail'}
        <strong>${mostrarLogin(pessoa.email)}</strong> e a senha que escolher agora.</p>
      <input autocomplete="username" value="${mostrarLogin(pessoa.email)}" hidden>
      <label>Senha<input name="senha" type="password" autocomplete="new-password" minlength="8" required
        aria-describedby="regra" data-falta="Crie uma senha com pelo menos 8 caracteres."></label>
      <p class="dica" id="regra">Pelo menos 8 caracteres.</p>
      <label>Repita a senha<input name="repetida" type="password" autocomplete="new-password" required
        data-falta="Repita a senha."></label>
      <p class="erro" role="alert" hidden></p>
      <button class="botao">Salvar e entrar</button>`,
  async (form) => {
    if (form.senha.value !== form.repetida.value) throw new Error('As duas senhas não são iguais.');
    await usarConvite(codigo, pessoa.email, form.senha.value);
    deixarConvite();
  });
}
// O código sai do endereço e do histórico do navegador: ele só serve uma vez.
function deixarConvite(depois) {
  convidando = false;
  abertura++;
  enderecoAberto = null;
  enderecoAnterior = null;
  history.replaceState(null, '', '#/inicio');
  depois?.();
}

function moldura() {
  const itens = TELAS.filter((t) => !t.menu && (!t.soAdmin || perfil.papel === 'admin'));
  const link = (t) => html`<a href="#/${t.rota}" class="${t.soAdmin ? 'admin' : ''}">${icone(t.rota)}${t.nome}</a>`;
  app.className = `casca ${perfil.trocar_senha ? 'so-senha' : ''}`;
  app.innerHTML = html`<header class="lateral">
      <a class="marca" href="#/inicio"><img src="/logo.png" alt=""><span>ASDMR</span></a>
      <nav aria-label="Principal">
        ${itens.slice(0, NA_BARRA).map(link)}
        <button class="menu-botao" type="button" aria-expanded="false" aria-controls="mais">${icone('menu')}Menu</button>
        <div id="mais">${itens.slice(NA_BARRA).map(link)}
          <button type="button" class="sair">${icone('sair')}Sair</button></div>
      </nav>
    </header>
    <main id="tela" tabindex="-1"></main>`;
  const menu = app.querySelector('.menu-botao');
  const abrirMenu = (aberto) => menu.setAttribute('aria-expanded', String(aberto));
  // Fecha ao tocar fora, ao escolher uma tela e com a tecla Esc.
  app.querySelector('.lateral').addEventListener('click', (ev) => {
    const aberto = menu.getAttribute('aria-expanded') === 'true';
    abrirMenu(menu.contains(ev.target) && !aberto);
  });
  app.querySelector('.lateral').addEventListener('keydown', (ev) => ev.key === 'Escape' && abrirMenu(false));
  document.getElementById('tela').addEventListener('click', () => abrirMenu(false));
  app.querySelector('.sair').addEventListener('click', () => sair());
  if (perfil.papel === 'admin') avisarBackup();
}

// Um ponto vermelho no menu, para o administrador não descobrir tarde que o backup parou.
async function avisarBackup() {
  const atrasado = await consultar((b) => b.rpc('backup_atrasado')).catch(() => false);
  for (const el of app.querySelectorAll('.pendente')) el.remove();
  if (!atrasado) return;
  for (const el of app.querySelectorAll('.menu-botao, nav [href="#/configuracoes"]')) {
    el.insertAdjacentHTML('beforeend', '<i class="pendente" role="img" title="Backup atrasado"></i>');
  }
}

// Volta para a tela de onde a pessoa veio, na mesma altura; sem uma, abre a agenda.
function voltar() {
  if (enderecoAnterior === null) { location.hash = '#/agenda'; return; }
  history.back();
}

// `virada`: o dia mudou com o site aberto. Sem internet, a tela de ontem continua à vista.
async function abrirTela({ virada = false } = {}) {
  if (!perfil) return;
  const endereco = location.hash;
  const [rota, parametro = ''] = endereco.replace(/^#\/?/, '').split('/');
  const pedida = rota || 'inicio';
  let item = TELAS.find((t) => t.rota === pedida && (!t.soAdmin || perfil.papel === 'admin'));
  // A senha provisória foi definida por outra pessoa: troca antes de usar o site.
  if (perfil.trocar_senha) item = TELAS.find((t) => t.rota === 'conta');
  if (!item) { location.replace('#/inicio'); return; }

  const vez = ++abertura;
  diaAberto = hoje();
  const mudou = endereco !== enderecoAberto;
  const altura = window.scrollY;
  document.title = `${item.nome} | ASDMR`;
  for (const a of app.querySelectorAll('nav a')) {
    if (a.hash === `#/${item.menu ?? item.rota}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }

  // A tela atual fica à vista até a próxima chegar; se demorar, uma faixa mostra que está vindo.
  const tela = document.getElementById('tela');
  const demora = setTimeout(() => vez === abertura && tela.setAttribute('aria-busy', 'true'), 300);
  const area = document.createElement('div');
  area.className = 'conteudo';
  // O perfil vem junto: uma permissão dada ou retirada já vale nesta tela, sem entrar de novo.
  const lendo = meuPerfil().catch(() => perfil);
  try {
    await item.tela.montar(area, { perfil, parametro, recarregar: () => abrirTela(), avisarBackup, voltar });
  } catch (erro) {
    if (virada) {
      clearTimeout(demora);
      if (vez !== abertura) return;
      tela.removeAttribute('aria-busy');
      diaAberto = ''; // tenta de novo quando a pessoa voltar ao site
      return;
    }
    area.innerHTML = html`${capa({ titulo: item.nome })}<div class="corpo"><p class="erro">${explicar(erro)}</p>
      <button type="button" class="botao simples">Tentar de novo</button></div>`;
    area.querySelector('button').addEventListener('click', () => abrirTela());
  }
  const agora = await lendo;
  clearTimeout(demora);
  if (vez !== abertura) return;
  if (JSON.stringify(agora) !== JSON.stringify(perfil)) { await iniciar(agora); return; }
  tela.removeAttribute('aria-busy');
  tela.replaceChildren(area);
  requestAnimationFrame(() => area.querySelector('[data-destino]')?.scrollIntoView());
  if (!mudou) {
    // O botão que tinha o foco foi redesenhado: quem usa o teclado continua no conteúdo.
    if (document.activeElement === document.body) tela.focus({ preventScroll: true });
    return;
  }
  // Ao voltar, pelo botão da tela ou pelo do celular, a lista fica onde estava. Um endereço novo
  // ainda não tem a marca e abre no alto.
  window.scrollTo(0, history.state?.vista && endereco === enderecoAnterior ? alturaAnterior : 0);
  history.replaceState({ vista: true }, '');
  alturaAnterior = altura;
  enderecoAnterior = enderecoAberto;
  enderecoAberto = endereco;
}

// `lido` é o perfil, quando quem chama já o tem. `entrou`: a pessoa acabou de digitar a senha.
async function iniciar(lido, entrou = false) {
  perfil = lido ?? await meuPerfil();
  if (!perfil) return telaLogin();
  if (!perfil.ativo) {
    await sair();
    return telaLogin('Seu acesso está desativado. Fale com um administrador da igreja.');
  }
  // Redefinida com o site aberto neste aparelho: a senha nova vem do link ou do administrador.
  if (perfil.trocar_senha && !entrou) {
    await sair();
    return telaLogin('A sua senha foi redefinida. Abra o link que você recebeu ou entre com a senha provisória.');
  }
  moldura();
  await abrirTela();
}

// Sem isto, o "voltar" do celular mudaria a tela por trás de uma janela aberta.
const fecharJanelas = () => { for (const d of document.querySelectorAll('dialog')) d.close(); };
window.addEventListener('hashchange', () => {
  fecharJanelas();
  const codigo = codigoDoConvite();
  if (codigo) telaConvite(codigo);
  else if (convidando) deixarConvite(() => iniciar().catch((erro) => telaLogin(explicar(erro))));
  else abrirTela();
});
// O site que ficou aberto no celular de um dia para o outro mostra o dia certo.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && perfil && diaAberto !== hoje() && !document.querySelector('dialog, #tela form')) abrirTela({ virada: true });
});

try {
  const situacao = await conectar(() => {
    if (!perfil) return;
    perfil = null;
    enderecoAberto = null;
    enderecoAnterior = null;
    abertura++;
    fecharJanelas();
    telaLogin();
  });
  ({ local } = situacao);
  // Um servidor aberto antes desta mudança nem responde `reabrir`.
  if (local && situacao.reabrir !== false) {
    document.body.insertAdjacentHTML('afterbegin', '<p class="reabrir" role="status">O site foi atualizado. Para terminar, feche a janela preta e abra o site de novo.</p>');
  }
  if (situacao.primeiro) telaPrimeiroAcesso();
  else if (codigoDoConvite()) await telaConvite(codigoDoConvite());
  else await iniciar();
} catch (erro) {
  app.innerHTML = html`<main>${capa({ titulo: 'O site não abriu' })}<div class="corpo"><p class="erro">${explicar(erro)}</p></div></main>`;
}
