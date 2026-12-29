// Salvar e excluir itens, usado pelas áreas que têm uma lista simples.
import { html, avisar, janela } from '../base.js';
import { gravar, pode } from '../dados.js';
import { lapis, lixeira } from '../pecas.js';

// O texto do botão que exclui um item de cada tabela.
const EXCLUIR = {
  tags: 'Excluir tag', escalas: 'Excluir da escala', liturgia: 'Excluir momento', anuncios: 'Excluir anúncio',
  aniversariantes: 'Excluir aniversariante', visitantes: 'Excluir visitante',
};
const areaDe = (tabela) => (tabela === 'tags' ? 'agenda' : tabela);

// O lápis de cada item ou, para quem pode excluir mas não editar, a lixeira.
export function botaoDoItem(perfil, tabela, item, nome, atributo = html`data-item="${item.id}"`) {
  if (pode(perfil, areaDe(tabela), 'editar')) return lapis(atributo, nome);
  return pode(perfil, areaDe(tabela), 'excluir') && lixeira(html`data-lixeira="${tabela}" data-id="${item.id}"`, nome);
}

// O item não volta, então pergunta antes.
export function excluirItem(tabela, item, recarregar) {
  janela({
    titulo: `Excluir ${item.nome ?? item.titulo ?? item.momento ?? item.funcao}?`,
    corpo: html`<p>O registro é apagado e não volta.</p>`,
    botao: EXCLUIR[tabela],
    perigo: true,
    async salvar() {
      await gravar((b) => b.from(tabela).delete().eq('id', item.id));
      avisar('Excluído');
      recarregar();
    },
  });
}

// O mesmo dentro da janela de editar: o botão só aparece em um item que já existe.
export const botaoExcluir = (perfil, tabela, item) => item && pode(perfil, areaDe(tabela), 'excluir')
  && html`<button type="button" class="link-perigo" data-excluir>${EXCLUIR[tabela]}</button>`;
export const ligarExcluir = (form, tabela, item, recarregar) =>
  form.querySelector('[data-excluir]')?.addEventListener('click', () => {
    form.closest('dialog').close();
    excluirItem(tabela, item, recarregar);
  });

export const salvarItem = (tabela, item, dados) => gravar((b) => (item
  ? b.from(tabela).update(dados).eq('id', item.id)
  : b.from(tabela).insert(dados)));

// Janela completa de um item. `item` vazio inclui; preenchido edita e, com a permissão, exclui.
export function abrirCadastro({ tabela, item, nome, perfil, campos, ler, recarregar, aoAbrir }) {
  janela({
    titulo: `${item ? 'Editar' : 'Incluir'} ${nome}`,
    botao: item ? 'Salvar alterações' : `Incluir ${nome}`,
    corpo: html`${campos}${botaoExcluir(perfil, tabela, item)}`,
    aoAbrir(form) {
      ligarExcluir(form, tabela, item, recarregar);
      aoAbrir?.(form);
    },
    async salvar(form) {
      await salvarItem(tabela, item, ler(form));
      avisar(item ? 'Alterações salvas' : 'Incluído');
      recarregar();
    },
  });
}

// Texto obrigatório: só espaços também conta como vazio.
export function exigirTexto(campo) {
  const texto = campo.value.trim();
  if (!texto) throw new Error(campo.dataset.falta);
  return texto;
}

// Os botões de incluir, o lápis e a lixeira de uma lista. `abrir` recebe o item, ou null para incluir.
export function ligarLista(el, itens, abrir, recarregar) {
  el.addEventListener('click', (ev) => {
    const { dataset } = ev.target.closest('button') ?? {};
    if (!dataset) return;
    if ('incluir' in dataset) abrir(null);
    else if ('item' in dataset) abrir(itens.find((i) => i.id === dataset.item));
    else if ('lixeira' in dataset) excluirItem(dataset.lixeira, itens.find((i) => i.id === dataset.id), recarregar);
  });
}
