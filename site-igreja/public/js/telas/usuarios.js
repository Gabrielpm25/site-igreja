import { html, avisar, copiar, janela, primeiroNome, semAcento } from '../base.js';
import { icone } from '../icones.js';
import { AREAS, consultar, servidor } from '../dados.js';
import { capa, campoBusca, lapis, vazio } from '../pecas.js';

// Sem caracteres que se confundem ao ditar ou copiar (0/O, 1/l/I).
function gerarSenha() {
  const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const sorteio = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(sorteio, (n) => letras[n % letras.length]).join('');
}

const descrever = (u) => {
  if (u.papel === 'admin') return 'Administrador';
  const areas = AREAS.filter((a) => u.areas.includes(a.id)).map((a) => a.nome);
  return areas.length ? `Edita ${new Intl.ListFormat('pt-BR').format(areas)}` : 'Membro';
};
const iniciais = (nome) => nome.split(/\s+/).filter((p) => /^\p{Lu}/u.test(p) && !p.endsWith('.'))
  .map((p) => p[0]).filter((_, i, todas) => i === 0 || i === todas.length - 1).join('') || nome[0];

const camposAcesso = (u) => html`
  <fieldset><legend>Perfil de acesso</legend>
    <label class="opcao"><input type="radio" name="papel" value="membro" ${u.papel === 'admin' ? '' : 'checked'}>
      <span><strong>Membro</strong>Vê tudo</span></label>
    <label class="opcao"><input type="radio" name="papel" value="admin" ${u.papel === 'admin' ? 'checked' : ''}>
      <span><strong>Administrador</strong>Edita tudo e cuida dos usuários</span></label>
  </fieldset>
  <fieldset data-areas><legend>Pode editar</legend><div class="opcoes">
    ${AREAS.map((a) => html`<label class="opcao"><input type="checkbox" name="areas" value="${a.id}"
      ${u.areas.includes(a.id) ? 'checked' : ''}>${icone(a.id)}<span>${a.nome}</span></label>`)}
  </div></fieldset>`;

// Administrador já edita tudo, então a lista de áreas some.
function ligarPerfil(form) {
  const areas = form.querySelector('[data-areas]');
  const ajustar = () => { areas.hidden = form.papel.value === 'admin'; };
  form.addEventListener('change', ajustar);
  ajustar();
}

const lerAcesso = (form) => ({
  nome: form.nome.value.trim(),
  papel: form.papel.value,
  areas: [...form.querySelectorAll('[name=areas]:checked')].map((c) => c.value),
});

function mostrarConvite({ nome, email, senha }) {
  const texto = `Olá, ${primeiroNome(nome)}! Seu acesso ao site da igreja:\n${location.origin}\nE-mail: ${email}\nSenha provisória: ${senha}\nAo entrar, você cria a sua própria senha.`;
  janela({
    titulo: `Acesso de ${nome}`,
    corpo: html`<p>Envie só para a pessoa. A senha não aparece de novo.</p>
      <pre class="convite">${texto}</pre>
      <button type="button" class="botao" data-copiar>Copiar mensagem</button>`,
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
      <label>E-mail<input name="email" type="email" required data-falta="Informe um e-mail válido."></label>
      ${camposAcesso({ papel: 'membro', areas: [] })}`,
    aoAbrir: ligarPerfil,
    async salvar(form) {
      const novo = { ...lerAcesso(form), email: form.email.value.trim(), senha: gerarSenha() };
      const { email } = await servidor('POST', '/api/usuarios', novo);
      avisar('Usuário criado');
      recarregar();
      mostrarConvite({ ...novo, email });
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
      <p class="dica">${u.email}</p>
      ${souEu
        ? html`<p>Esta é a sua conta.</p>`
        : html`${camposAcesso(u)}
          <label class="opcao"><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}>
            <span>Acesso ativo</span></label>
          <label class="opcao"><input type="checkbox" name="novaSenha">
            <span>Criar nova senha provisória</span></label>
          <button type="button" class="link-perigo" data-excluir>Excluir usuário</button>`}`,
    aoAbrir(form) {
      if (souEu) return;
      ligarPerfil(form);
      form.querySelector('[data-excluir]').addEventListener('click', () => {
        form.closest('dialog').close();
        excluir(u, recarregar);
      });
    },
    async salvar(form) {
      const mudancas = souEu
        ? { nome: form.nome.value.trim(), papel: u.papel, areas: u.areas, ativo: true }
        : { ...lerAcesso(form), ativo: form.ativo.checked };
      if (form.novaSenha?.checked) mudancas.senha = gerarSenha();
      await servidor('PATCH', `/api/usuarios/${u.id}`, mudancas);
      avisar('Alterações salvas');
      recarregar();
      if (mudancas.senha) mostrarConvite({ nome: mudancas.nome, email: u.email, senha: mudancas.senha });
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

export async function montar(el, { perfil, recarregar, reiniciar }) {
  const usuarios = await consultar((b) => b.from('perfis').select('*').order('nome').range(0, 999));
  // Se mudou a própria conta, o nome no início também precisa atualizar.
  const atualizar = (u) => (u?.id === perfil.id ? reiniciar : recarregar);

  el.innerHTML = html`${capa({
    titulo: 'Usuários', desenho: 'usuarios',
    acoes: html`<button type="button" class="botao" data-criar>${icone('incluir')}Criar usuário</button>`,
    depois: campoBusca('Buscar nome ou e-mail'),
  })}<div class="corpo" data-lista></div>`;
  const lista = el.querySelector('[data-lista]');

  const mostrar = (busca) => {
    const achados = usuarios.filter((u) => semAcento(`${u.nome} ${u.email}`).includes(semAcento(busca)));
    lista.innerHTML = achados.length
      ? html`<ul class="lista pessoas">${achados.map((u) => html`<li class="${u.ativo ? '' : 'inativo'}">
          <span class="retrato ${u.papel}" aria-hidden="true">${iniciais(u.nome)}</span>
          <div><strong>${u.nome}</strong><span>${descrever(u)}</span><span>${u.email}</span></div>
          ${u.id === perfil.id ? html`<b class="voce">Você</b>`
            : !u.ativo ? html`<span class="etiqueta alerta">Desativado</span>`
            : u.trocar_senha ? html`<span class="etiqueta">Falta criar a senha</span>` : ''}
          ${lapis(html`data-editar="${u.id}"`, u.nome)}</li>`)}</ul>`
      : vazio('usuarios', 'Ninguém encontrado');
  };
  mostrar('');

  el.querySelector('[type=search]').addEventListener('input', (e) => mostrar(e.target.value));
  el.querySelector('[data-criar]').addEventListener('click', () => criar(recarregar));
  lista.addEventListener('click', (e) => {
    const id = e.target.closest('[data-editar]')?.dataset.editar;
    const u = usuarios.find((x) => x.id === id);
    if (u) editar(u, perfil, atualizar(u));
  });
}
