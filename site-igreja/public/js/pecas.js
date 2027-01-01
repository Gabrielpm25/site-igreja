// Peças visuais que se repetem nas telas.
import { html, paraData, hoje, dataLonga, horaCurta, semAcento } from './base.js';
import { icone } from './icones.js';

export const classeCor = (tag) => `cor-${tag?.cor ?? 'nenhuma'}`;

// Faixa colorida no alto de cada tela. `dados` são as linhas logo abaixo do
// título, e `cor` é o nome da cor de uma tag.
export const capa = ({ titulo, desenho, dados, acoes, antes, depois, cor = 'azul' }) => html`<header class="capa cor-${cor}">
  ${antes}<div class="capa-titulo">${desenho && icone(desenho)}<div><h1>${titulo}</h1>${dados}</div>
    ${acoes && html`<div class="acoes">${acoes}</div>`}</div>${depois}</header>`;

export const botaoIncluir = (texto) =>
  html`<button type="button" class="botao" data-incluir>${icone('incluir')}${texto}</button>`;

// Campo de senha com o olho de mostrar o que foi digitado. `atributos` já vem escrito. O botão fica
// fora do <label>, para o nome dele não entrar no nome do campo.
export const campoSenha = (rotulo, atributos) => html`<div class="senha"><label>${rotulo}
  <input type="password" autocapitalize="none" spellcheck="false" required ${atributos}></label>
  <button type="button" class="olho" aria-label="Mostrar a senha" aria-pressed="false" title="Mostrar a senha">${icone('ver')}</button></div>`;
export const ligarOlhos = (el) => el.addEventListener('click', (ev) => {
  const olho = ev.target.closest('.olho');
  if (!olho) return;
  const mostra = olho.getAttribute('aria-pressed') === 'false';
  olho.parentElement.querySelector('input').type = mostra ? 'text' : 'password';
  olho.setAttribute('aria-pressed', String(mostra));
  olho.title = mostra ? 'Esconder a senha' : 'Mostrar a senha';
});

export const campoBusca = (rotulo) => html`<label class="busca">${icone('buscar')}
  <input type="search" autocomplete="off" placeholder="${rotulo}" aria-label="${rotulo}"></label>`;

// `atributo` já vem escrito, como em html`data-item="${id}"`.
const botaoDaLinha = (atributo, nome, verbo, desenho) => html`<button type="button" class="lapis" ${atributo}
  aria-label="${verbo} ${nome}" title="${verbo}">${icone(desenho)}</button>`;
export const lapis = (atributo, nome) => botaoDaLinha(atributo, nome, 'Editar', 'editar');
export const lixeira = (atributo, nome) => botaoDaLinha(atributo, nome, 'Excluir', 'excluir');

export const vazio = (desenho, texto) => html`<p class="vazio">${icone(desenho)}${texto}</p>`;

// Grupo que fica fechado até a pessoa tocar, para não encher a tela.
export const recolhido = (titulo, total, conteudo, aberto = false) => total > 0 && html`<details class="recolhido" data-grupo="${titulo}" ${aberto ? 'open' : ''}>
  <summary>${titulo}<span>${total}</span>${icone('proximo')}</summary>${conteudo}</details>`;
// Guarda em `grupos` os que a pessoa abriu ou fechou, para continuarem assim depois de incluir ou editar.
export const lembrarGrupos = (el, grupos) => el.addEventListener('click', (ev) => {
  const grupo = ev.target.closest('summary')?.parentElement;
  if (grupo?.dataset.grupo) grupos.set(grupo.dataset.grupo, !grupo.open);
});

// A data como uma folhinha de calendário. O `ano` entra nas listas que passam de um ano para outro.
export function folhinha(data, ano) {
  const d = paraData(data);
  const parte = (opcao) => d.toLocaleDateString('pt-BR', opcao).replace('.', '');
  return html`<h2 class="folhinha ${d.getDay() === 6 ? 'sabado' : ''}" aria-label="${dataLonga(data)}">
    <span>${data === hoje() ? 'hoje' : parte({ weekday: 'short' })}</span><b>${d.getDate()}</b><span>${parte({ month: 'short' })}</span>${ano && html`<span>${ano}</span>`}</h2>`;
}
export const jornada = (data, conteudo, ano) =>
  html`<section class="jornada">${folhinha(data, ano)}<div>${conteudo}</div></section>`;

// Um evento da agenda, com o caminho para abrir a página dele.
const nomeDoEvento = (e) => html`<h3><a href="#/evento/${e.id}">${e.titulo}${icone('proximo')}</a></h3>
    ${e.local && html`<p class="local">${icone('local')}${e.local}</p>`}`;
export const programa = (e, conteudo) => html`<article class="programa">
  <time>${horaCurta(e.hora)}</time><i class="${classeCor(e.tags)}"></i>
  <div>${nomeDoEvento(e)}${conteudo}</div></article>`;

// O mesmo para um conteúdo maior: no celular ele passa por baixo da folhinha e usa a largura toda.
// Em um dia com mais de um evento, só o primeiro leva a folhinha.
export const programaLargo = (e, conteudo, comData, ano) => html`<article class="programa largo" data-evento="${e.id}">
  ${comData && folhinha(e.data, ano)}<time>${horaCurta(e.hora)}</time><i class="${classeCor(e.tags)}"></i>
  <div class="nome">${nomeDoEvento(e)}</div><div class="dentro">${conteudo}</div></article>`;

// Quem faz aniversário no mesmo dia, com um bolo só. `escrever` desenha cada pessoa. Quando são
// muitas, os nomes usam a largura toda e, com `limite`, os outros esperam um toque para aparecer.
export const aniversarios = (pessoas, escrever, { titulo, classe = '', limite = pessoas.length } = {}) => html`<div class="aniversarios ${classe} ${pessoas.length > 3 ? 'muitos' : ''}">
  ${icone('aniversariantes')}<div>${titulo && html`<p>${titulo}</p>`}<ul>${pessoas.map((p, i) =>
    html`<li class="aniversario" ${i < limite ? '' : 'hidden'}>${escrever(p)}</li>`)}</ul>
  ${pessoas.length > limite && html`<button type="button" class="botao simples" data-aniversarios>Mostrar mais ${pessoas.length - limite}</button>`}</div></div>`;
export const ligarAniversarios = (el) => el.addEventListener('click', (ev) => {
  const botao = ev.target.closest('[data-aniversarios]');
  if (!botao) return;
  for (const li of botao.parentElement.querySelectorAll('[hidden]')) li.hidden = false;
  botao.remove();
});

// ----------------------------------------------------------------- Culto

export const FUNCOES = ['Dirigente', 'Pregador', 'Ancião', 'Recepção', 'Louvor', 'Mídia', 'Som'];
const lugar = (funcao) => {
  const i = FUNCOES.findIndex((f) => semAcento(f) === semAcento(funcao));
  return i < 0 ? FUNCOES.length : i;
};
// Primeiro quem conduz o culto, depois o apoio; funções criadas pela igreja vão no fim.
export const naOrdem = (escalas) => [...escalas].sort((a, b) => lugar(a.funcao) - lugar(b.funcao)
  || a.funcao.localeCompare(b.funcao, 'pt-BR') || a.responsavel.localeCompare(b.responsavel, 'pt-BR'));

// O nome igual também conta: a escala pode ter sido feita antes de a pessoa ter login.
export const souEu = (s, perfil) => (s.perfil_id ? s.perfil_id === perfil.id : semAcento(s.responsavel) === semAcento(perfil.nome));

const VOCE = html`<b class="voce">Você</b>`;
export const quem = (s, perfil) => (souEu(s, perfil) ? VOCE : s.responsavel);

// Um momento da liturgia sem nome usa o de quem está na mesma função da escala, para
// ninguém digitar duas vezes nem os dois lugares ficarem diferentes.
export const FUNCAO_DO_MOMENTO = { recepcao: 'Recepção', pregacao: 'Pregador' };
export const daEscala = (momento, escalas) => escalas.filter((s) => s.responsavel
  && semAcento(s.funcao) === semAcento(FUNCAO_DO_MOMENTO[momento.tipo] ?? momento.momento));

// Quem tem um momento da liturgia também participa, mesmo sem estar na escala.
export const participo = (evento, perfil) => [...evento.escalas, ...evento.liturgia].some((s) => souEu(s, perfil));

// Quem serve no culto. Duas pessoas na mesma função ficam juntas. No fim entram os
// momentos da liturgia que são da pessoa conectada e não estão na escala.
export function equipe({ escalas, liturgia }, perfil) {
  const linhas = naOrdem(escalas);
  const funcoes = [...new Set(linhas.map((s) => semAcento(s.funcao)))]
    .map((funcao) => linhas.filter((s) => semAcento(s.funcao) === funcao));
  const meus = new Set(liturgia.filter((l) => souEu(l, perfil) && !daEscala(l, escalas).some((s) => souEu(s, perfil)))
    .map((l) => l.momento));
  return (funcoes.length > 0 || meus.size > 0) && html`<dl class="equipe">
    ${funcoes.map((pessoas) => html`<div><dt>${pessoas[0].funcao}</dt>${pessoas.map((s) => (s.responsavel
      ? html`<dd>${quem(s, perfil)}</dd>` : html`<dd class="aberto">Em aberto</dd>`))}</div>`)}
    ${[...meus].map((momento) => html`<div><dt>${momento}</dt><dd>${VOCE}</dd></div>`)}</dl>`;
}

const conteudoMomento = (l) => [l.hino && `Hino ${l.hino}`, l.musica].filter(Boolean).join(', ');

// A ordem do culto. `acoes` recebe o momento e a posição e devolve os botões de quem edita.
export const ordem = ({ liturgia, escalas }, perfil, acoes) => html`<ol class="ordem">${liturgia.map((l, i) => html`<li>
  <time>${horaCurta(l.horario)}</time><span class="simbolo">${icone(l.tipo)}</span>
  <div><strong>${l.momento}</strong>
    ${conteudoMomento(l) && html`<span class="canto">${conteudoMomento(l)}</span>`}
    ${(l.responsavel ? [l] : daEscala(l, escalas)).map((s) => html`<span>${quem(s, perfil)}</span>`)}
    ${l.observacoes && html`<em>${l.observacoes}</em>`}</div>${acoes && acoes(l, i)}</li>`)}</ol>`;
