import { html, avisar, enviarFormulario } from '../base.js';
import { icone } from '../icones.js';
import { acessos, trocarSenha } from '../dados.js';
import { mostrarLogin } from '../login.js';
import { capa } from '../pecas.js';

const areas = (oque, desenho, lista) => html`<h2>${icone(desenho)}Você pode ${oque}</h2>
  <ul class="areas">${lista.map((a) => html`<li><a href="#/${a.id}">${icone(a.id)}${a.nome}</a></li>`)}</ul>`;

function acesso(perfil) {
  const grupos = acessos(perfil);
  const soVer = grupos.get('');
  grupos.delete('');
  return html`<section class="acesso">${[...grupos].map(([oque, lista]) => areas(oque, 'sim', lista))}
    ${soVer && areas('ver', 'ver', soVer)}</section>`;
}

export async function montar(el, { perfil, recarregar }) {
  const provisoria = perfil.trocar_senha;
  el.innerHTML = html`${capa({
    titulo: provisoria ? 'Crie a sua senha' : perfil.nome,
    desenho: 'conta',
    dados: html`<p class="capa-dados">${provisoria ? 'Escolha uma senha só sua.' : mostrarLogin(perfil.email)}</p>`,
  })}<div class="corpo ${provisoria ? '' : 'colunas'}">
    ${!provisoria && acesso(perfil)}
    <form class="bloco" novalidate>
      ${!provisoria && html`<h2>${icone('usuarios')}Trocar a senha</h2>`}
      <input autocomplete="username" value="${mostrarLogin(perfil.email)}" hidden>
      <label>${provisoria ? 'Senha provisória' : 'Senha atual'}
        <input name="atual" type="password" autocomplete="current-password" required data-falta="Informe a senha que você usa agora."></label>
      <label>Senha nova
        <input name="nova" type="password" autocomplete="new-password" minlength="8" required
          aria-describedby="regra" data-falta="A senha nova precisa ter pelo menos 8 caracteres."></label>
      <p class="dica" id="regra">Pelo menos 8 caracteres.</p>
      <label>Repita a senha nova
        <input name="repetida" type="password" autocomplete="new-password" required data-falta="Repita a senha nova."></label>
      <p class="erro" role="alert" hidden></p>
      <button class="botao">Salvar senha</button>
    </form></div>`;
  const form = el.querySelector('form');
  enviarFormulario(form, async () => {
    if (form.nova.value !== form.repetida.value) throw new Error('As duas senhas novas não são iguais.');
    await trocarSenha(form.atual.value, form.nova.value);
    avisar('Senha salva');
    location.hash = '#/inicio';
    await recarregar();
  });
}
