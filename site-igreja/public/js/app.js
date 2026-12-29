// Menu, navegação e controle de quem está conectado.
import { html, enviarFormulario, explicar } from './base.js';
import { icone } from './icones.js';
import { capa } from './pecas.js';
import { conectar, consultar, criarPrimeiroAcesso, entrar, sair, meuPerfil } from './dados.js';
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
let voltando = false;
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
    await iniciar();
  });
}

const telaPrimeiroAcesso = () => telaEntrada('Primeiro acesso', html`
      <p>Crie o seu usuário. Ele será o administrador do site.</p>
      <label>Nome<input name="nome" autocomplete="name" autocapitalize="words" maxlength="120" required data-falta="Informe o seu nome."></label>
      <label>E-mail<input name="email" type="email" autocomplete="username" required data-falta="Informe o seu e-mail."></label>
      <label>Senha<input name="senha" type="password" autocomplete="new-password" minlength="8" required
        data-falta="Crie uma senha com pelo menos 8 caracteres."></label>
      <p class="erro" role="alert" hidden></p>
      <button class="botao">Criar e entrar</button>`,
  (form) => criarPrimeiroAcesso({ nome: form.nome.value.trim(), email: form.email.value.trim(), senha: form.senha.value }));

const telaLogin = (mensagem = '') => telaEntrada('Entrar', html`
      <label>E-mail
        <input name="email" type="email" autocomplete="username" required data-falta="Informe o seu e-mail."></label>
      <label>Senha
        <input name="senha" type="password" autocomplete="current-password" required data-falta="Informe a sua senha."></label>
      <p class="erro" role="alert" ${mensagem ? '' : 'hidden'}>${mensagem}</p>
      <button class="botao">Entrar</button>
      <p class="dica">Esqueceu a senha? Fale com um administrador.${local
        && ' Se o administrador é você, abra o “Esqueci a senha” na pasta do site.'}</p>`,
  (form) => entrar(form.email.value.trim(), form.senha.value));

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
  voltando = true;
  history.back();
}

async function abrirTela() {
  if (!perfil) return;
  const endereco = location.hash;
  const [rota, parametro = ''] = endereco.replace(/^#\/?/, '').split('/');
  const pedida = rota || 'inicio';
  let item = TELAS.find((t) => t.rota === pedida && (!t.soAdmin || perfil.papel === 'admin'));
  // A senha provisória foi definida por outra pessoa: troca antes de usar o site.
  if (perfil.trocar_senha) item = TELAS.find((t) => t.rota === 'conta');
  if (!item) { location.replace('#/inicio'); return; }

  const vez = ++abertura;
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
    await item.tela.montar(area, { perfil, parametro, recarregar: abrirTela, avisarBackup, voltar });
  } catch (erro) {
    area.innerHTML = html`${capa({ titulo: item.nome })}<div class="corpo"><p class="erro">${explicar(erro)}</p>
      <button type="button" class="botao simples">Tentar de novo</button></div>`;
    area.querySelector('button').addEventListener('click', abrirTela);
  }
  const agora = await lendo;
  clearTimeout(demora);
  if (vez !== abertura) return;
  if (JSON.stringify(agora) !== JSON.stringify(perfil)) { await iniciar(agora); return; }
  tela.removeAttribute('aria-busy');
  tela.replaceChildren(area);
  if (!mudou) return;
  window.scrollTo(0, voltando ? alturaAnterior : 0);
  voltando = false;
  alturaAnterior = altura;
  enderecoAnterior = enderecoAberto;
  enderecoAberto = endereco;
}

// `lido` é o perfil, quando quem chama já o tem.
async function iniciar(lido) {
  perfil = lido ?? await meuPerfil();
  if (!perfil) return telaLogin();
  if (!perfil.ativo) {
    await sair();
    return telaLogin('Seu acesso está desativado. Fale com um administrador da igreja.');
  }
  moldura();
  await abrirTela();
}

// Sem isto, o "voltar" do celular mudaria a tela por trás de uma janela aberta.
const fecharJanelas = () => { for (const d of document.querySelectorAll('dialog')) d.close(); };
window.addEventListener('hashchange', () => { fecharJanelas(); abrirTela(); });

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
  else await iniciar();
} catch (erro) {
  app.innerHTML = html`<main>${capa({ titulo: 'O site não abriu' })}<div class="corpo"><p class="erro">${explicar(erro)}</p></div></main>`;
}
