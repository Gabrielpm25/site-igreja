// Tags do calendário: nome e cor de cada tipo de evento.
import { html } from '../base.js';
import { icone } from '../icones.js';
import { consultar, pode } from '../dados.js';
import { capa, botaoIncluir, classeCor, vazio } from '../pecas.js';
import { abrirCadastro, botaoDoItem, exigirTexto, ligarLista } from './cadastro.js';

const CORES = [
  ['azul', 'Azul'], ['celeste', 'Celeste'], ['turquesa', 'Turquesa'], ['verde', 'Verde'],
  ['oliva', 'Oliva'], ['dourado', 'Dourado'], ['laranja', 'Laranja'], ['vermelho', 'Vermelho'],
  ['vinho', 'Vinho'], ['rosa', 'Rosa'], ['roxo', 'Roxo'], ['cinza', 'Cinza'],
];

export const buscarTags = () => consultar((b) => b.from('tags').select('*').order('ordem'));

function abrir(item, tags, perfil, recarregar) {
  // Tag nova começa com a primeira cor ainda livre.
  const livre = CORES.find(([id]) => !tags.some((t) => t.cor === id)) ?? CORES[0];
  const atual = item ?? { nome: '', cor: livre[0] };
  abrirCadastro({
    tabela: 'tags', item, nome: 'tag', perfil, recarregar,
    campos: html`
      <label>Nome<input name="nome" maxlength="40" required value="${atual.nome}" placeholder="Ex.: Vigília" data-falta="Informe o nome."></label>
      <fieldset><legend>Cor</legend><div class="cores">${CORES.map(([id, nome]) => html`<label>
        <input type="radio" name="cor" value="${id}" ${id === atual.cor ? 'checked' : ''}><i class="amostra cor-${id}"></i>${nome}</label>`)}</div></fieldset>`,
    ler: (form) => ({ nome: exigirTexto(form.nome), cor: form.cor.value }),
  });
}

export async function montar(el, { perfil, recarregar, voltar }) {
  const tags = await buscarTags();
  el.innerHTML = html`${capa({
    titulo: 'Tags do calendário', acoes: pode(perfil, 'agenda', 'criar') && botaoIncluir('Incluir tag'),
    antes: html`<button type="button" class="voltar">${icone('anterior')}Voltar</button>`,
  })}<div class="corpo">${tags.length ? html`<ul class="lista tags">${tags.map((t) => html`<li>
      <i class="amostra ${classeCor(t)}"></i><div><strong>${t.nome}</strong></div>
      ${botaoDoItem(perfil, 'tags', t, t.nome)}</li>`)}</ul>`
      : vazio('agenda', 'Nenhuma tag ainda')}</div>`;
  el.querySelector('.voltar').addEventListener('click', voltar);
  ligarLista(el, tags, (item) => abrir(item, tags, perfil, recarregar), recarregar);
}
