import { html, avisar, copiar, emLista, explicar, janela, primeiroNome, semAcento } from '../base.js';
import { icone } from '../icones.js';
import { ACOES, AREAS, acessos, consultar, servidor } from '../dados.js';
import { ehUsuario, erroNoLogin, mostrarLogin, paraEmail, sugerirUsuario } from '../login.js';
import { capa, campoBusca, lapis, vazio } from '../pecas.js';

// Sem caracteres que se confundem ao ditar ou copiar (0/o, 1/l).
function gerarSenha() {
  const letras = 'abcdefghijkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => letras[n % letras.length]).join('');
}

// Uma linha para cada grupo de áreas em que a pessoa pode o mesmo.
function descrever(u) {
  if (u.papel === 'admin') return ['Administrador'];
  if (!u.permissoes.length) return ['Só vê'];
  return [...acessos(u)].filter(([oque]) => oque).map(([oque, areas]) =>
    `${areas.length === AREAS.length ? 'Todas as áreas' : emLista(areas.map((a) => a.nome))}: ${oque}`);
}
const iniciais = (nome) => nome.split(/\s+/).filter((p) => /^\p{Lu}/u.test(p) && !p.endsWith('.'))
  .map((p) => p[0]).filter((_, i, todas) => i === 0 || i === todas.length - 1).join('') || nome[0];

const camposAcesso = (u) => html`
  <fieldset><legend>Perfil de acesso</legend>
    <label class="opcao"><input type="radio" name="papel" value="membro" ${u.papel === 'admin' ? '' : 'checked'}>
      <span><strong>Membro</strong>Vê tudo e faz o que você marcar</span></label>
    <label class="opcao"><input type="radio" name="papel" value="admin" ${u.papel === 'admin' ? 'checked' : ''}>
      <span><strong>Administrador</strong>Faz tudo e cuida dos usuários</span></label>
  </fieldset>
  <fieldset class="permissoes"><legend>O que pode fazer</legend>
    ${AREAS.map((a) => html`<div role="group" aria-label="${a.nome}"><strong>${icone(a.id)}${a.nome}</strong>
      ${ACOES.map((acao) => [`${a.id}.${acao}`, acao]).map(([id, acao]) => html`<label class="opcao"><input type="checkbox"
        name="permissoes" value="${id}" ${u.permissoes.includes(id) ? 'checked' : ''}><span>${acao}</span></label>`)}</div>`)}
  </fieldset>`;

// O administrador já pode tudo, então não há o que marcar.
function ligarPerfil(form) {
  const ajustar = () => { form.querySelector('.permissoes').hidden = form.papel.value === 'admin'; };
  form.addEventListener('change', ajustar);
  ajustar();
}

const campoLogin = (login) => html`<label>Usuário ou e-mail<input name="email" autocapitalize="none" autocomplete="off"
    spellcheck="false" maxlength="120" required value="${login}" aria-describedby="regra-login" data-falta="Informe um usuário ou um e-mail."></label>
  <p class="dica" id="regra-login">É com ele que a pessoa entra no site. Não precisa ter e-mail.</p>`;
function lerLogin(form) {
  const email = paraEmail(form.email.value);
  const erro = erroNoLogin(email);
  if (erro) throw new Error(erro);
  return email;
}

const lerAcesso = (form) => ({
  nome: form.nome.value.trim(),
  papel: form.papel.value,
  permissoes: [...form.querySelectorAll('[name=permissoes]:checked')].map((c) => c.value),
});

// Com o link, a pessoa define a senha dela e já entra. Com a senha provisória, ela entra e o site pede outra.
function mostrarConvite({ nome, email, convite, senha }) {
  const texto = senha ? `Olá, ${primeiroNome(nome)}! Seu acesso ao site da igreja:\n${location.origin}\n${ehUsuario(email) ? 'Usuário' : 'E-mail'}: ${mostrarLogin(email)}\nSenha provisória: ${senha}\nAo entrar, você cria a sua própria senha.`
    : `Olá, ${primeiroNome(nome)}! Abra este link para criar a sua senha no site da igreja:\n${location.origin}/#/convite/${convite}\n\nDepois, entre com ${ehUsuario(email) ? 'o usuário' : 'o e-mail'} ${mostrarLogin(email)}. O link vale por 7 dias.`;
  janela({
    titulo: `Acesso de ${nome}`,
    corpo: html`<p>${senha ? 'Envie só para a pessoa. A senha não aparece de novo.' : 'Envie só para a pessoa: quem abrir o link primeiro define a senha.'}</p>
      <pre class="convite">${texto}</pre>
      <button type="button" class="botao" data-copiar>${icone('copiar')}Copiar mensagem</button>`,
    aoAbrir(form) {
      form.querySelector('[data-copiar]').addEventListener('click', () => copiar(texto, form.querySelector('.convite'), 'Mensagem copiada'));
    },
  });
}

function criar(recarregar) {
  janela({
    titulo: 'Criar usuário',
    botao: 'Criar usuário',
    corpo: html`
      <label>Nome<input name="nome" autocapitalize="words" maxlength="120" required data-falta="Informe o nome."></label>
      ${campoLogin('')}
      ${camposAcesso({ papel: 'membro', permissoes: [] })}`,
    aoAbrir(form) {
      ligarPerfil(form);
      // Sugere um usuário pelo nome, até a pessoa escrever outro.
      let sugerido = '';
      form.nome.addEventListener('input', () => {
        if (form.email.value !== sugerido) return;
        sugerido = sugerirUsuario(form.nome.value);
        form.email.value = sugerido;
      });
    },
    async salvar(form) {
      const novo = { ...lerAcesso(form), email: lerLogin(form) };
      const criado = await servidor('POST', '/api/usuarios', novo);
      avisar('Usuário criado');
      recarregar();
      mostrarConvite(criado);
    },
  });
}

function editar(u, eu, recarregar) {
  const souEu = u.id === eu.id;
  janela({
    titulo: 'Editar usuário',
    botao: 'Salvar alterações',
    corpo: html`
      <label>Nome<input name="nome" autocapitalize="words" maxlength="120" required value="${u.nome}" data-falta="Informe o nome."></label>
      ${campoLogin(mostrarLogin(u.email))}
      ${souEu
        ? html`<p>Esta é a sua conta.</p>`
        : html`${camposAcesso(u)}
          <label class="opcao"><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}>
            <span>Acesso ativo</span></label>
          <button type="button" class="botao simples" data-senha>${icone('usuarios')}Redefinir senha</button>
          <button type="button" class="link-perigo" data-excluir>Excluir usuário</button>`}`,
    aoAbrir(form) {
      if (souEu) return;
      ligarPerfil(form);
      const trocarPor = (botao, abrir) => form.querySelector(botao).addEventListener('click', () => {
        form.closest('dialog').close();
        abrir(u, recarregar);
      });
      trocarPor('[data-senha]', redefinirSenha);
      trocarPor('[data-excluir]', excluir);
    },
    async salvar(form) {
      const mudancas = souEu
        ? { nome: form.nome.value.trim(), papel: u.papel, permissoes: u.permissoes, ativo: true }
        : { ...lerAcesso(form), ativo: form.ativo.checked };
      if (form.email.value.trim() !== mostrarLogin(u.email)) mudancas.email = lerLogin(form);
      await servidor('PATCH', `/api/usuarios/${u.id}`, { ...mudancas, antes: u });
      avisar('Alterações salvas');
      recarregar();
    },
  });
}

function redefinirSenha(u, recarregar) {
  janela({
    titulo: 'Redefinir senha',
    botao: 'Redefinir senha',
    corpo: html`<p>A senha que ${primeiroNome(u.nome)} usa hoje deixa de valer.</p>
      <fieldset><legend>Como a pessoa vai receber a nova</legend>
        <label class="opcao"><input type="radio" name="como" value="link" checked>
          <span><strong>Por um link</strong>Ela abre, escolhe a senha e já entra</span></label>
        <label class="opcao"><input type="radio" name="como" value="senha">
          <span><strong>Com uma senha provisória</strong>Você informa, e o site pede outra quando ela entrar</span></label>
      </fieldset>
      <label>Senha provisória<input name="senha" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="8" maxlength="72"
        required value="${gerarSenha()}" data-falta="A senha provisória precisa ter pelo menos 8 caracteres."></label>`,
    aoAbrir(form) {
      const ajustar = () => {
        form.senha.disabled = form.como.value !== 'senha';
        form.senha.closest('label').hidden = form.senha.disabled;
        if (!form.senha.disabled) form.senha.scrollIntoView({ block: 'nearest' });
      };
      form.addEventListener('change', ajustar);
      ajustar();
    },
    async salvar(form) {
      const senha = form.como.value === 'senha' ? form.senha.value : undefined;
      const salvo = await servidor('POST', `/api/usuarios/${u.id}/senha`, { senha });
      recarregar();
      mostrarConvite({ ...salvo, senha });
    },
  });
}

function excluir(u, recarregar) {
  janela({
    titulo: `Excluir ${u.nome}?`,
    corpo: html`<p>A conta é apagada e não volta.</p>`,
    botao: 'Excluir usuário',
    perigo: true,
    async salvar() {
      await servidor('DELETE', `/api/usuarios/${u.id}`);
      avisar('Usuário excluído');
      recarregar();
    },
  });
}

export async function montar(el, { perfil, recarregar }) {
  const usuarios = await consultar((b) => b.from('perfis').select('*').order('nome').range(0, 999));

  el.innerHTML = html`${capa({
    titulo: 'Usuários', desenho: 'usuarios',
    acoes: html`<button type="button" class="botao" data-criar>${icone('incluir')}Criar usuário</button>`,
    depois: campoBusca('Buscar nome ou usuário'),
  })}<div class="corpo" data-lista></div>`;
  const lista = el.querySelector('[data-lista]');

  const mostrar = (busca) => {
    const achados = usuarios.filter((u) => semAcento(`${u.nome} ${mostrarLogin(u.email)}`).includes(semAcento(busca)));
    lista.innerHTML = achados.length
      ? html`<ul class="lista pessoas">${achados.map((u) => html`<li class="${u.ativo ? '' : 'inativo'}">
          <span class="retrato ${u.papel}" aria-hidden="true">${iniciais(u.nome)}</span>
          <div><strong>${u.nome}</strong>${descrever(u).map((linha) => html`<span>${linha}</span>`)}<span>${mostrarLogin(u.email)}</span></div>
          ${u.id === perfil.id ? html`<b class="voce">Você</b>`
            : !u.ativo ? html`<span class="etiqueta alerta">Desativado</span>`
            : u.trocar_senha ? html`<span class="etiqueta">Falta criar a senha</span>` : ''}
          ${lapis(html`data-editar="${u.id}"`, u.nome)}</li>`)}</ul>`
      : vazio('usuarios', 'Ninguém encontrado');
  };
  mostrar('');

  el.querySelector('[type=search]').addEventListener('input', (e) => mostrar(e.target.value));
  el.querySelector('[data-criar]').addEventListener('click', () => criar(recarregar));
  lista.addEventListener('click', async (e) => {
    const botao = e.target.closest('[data-editar]');
    if (!botao) return;
    const endereco = location.hash;
    botao.disabled = true; // dois toques abririam duas janelas
    try {
      // Busca de novo: salvar com uma lista antiga devolveria o que outro administrador já retirou.
      const u = await consultar((b) => b.from('perfis').select('*').eq('id', botao.dataset.editar).maybeSingle());
      if (!u) throw new Error('Este usuário já foi excluído.');
      if (location.hash === endereco) editar(u, perfil, recarregar); // a pessoa pode já ter ido para outra tela
    } catch (erro) {
      avisar(explicar(erro));
    } finally {
      botao.disabled = false;
    }
  });
}
