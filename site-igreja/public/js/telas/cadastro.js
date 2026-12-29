// Salvar e excluir itens, usado pelas áreas que têm uma lista simples.
import { html, avisar, explicar, janela } from '../base.js';
import { gravar } from '../dados.js';

// Liga o botão [data-excluir] da janela aberta.
export function excluirItem(form, tabela, item, recarregar) {
  form.querySelector('[data-excluir]')?.addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try {
      await gravar((b) => b.from(tabela).delete().eq('id', item.id));
      form.closest('dialog').close();
      avisar('Excluído');
      recarregar();
    } catch (erro) {
      ev.target.disabled = false;
      avisar(explicar(erro));
    }
  });
}

export const salvarItem = (tabela, item, dados) => gravar((b) => (item
  ? b.from(tabela).update(dados).eq('id', item.id)
  : b.from(tabela).insert(dados)));

// Janela completa de um item. `item` vazio inclui; preenchido edita e permite excluir.
export function abrirCadastro({ tabela, item, nome, campos, ler, recarregar, aoAbrir }) {
  janela({
    titulo: `${item ? 'Editar' : 'Incluir'} ${nome}`,
    botao: item ? 'Salvar alterações' : `Incluir ${nome}`,
    corpo: html`${campos}${item && html`<button type="button" class="link-perigo" data-excluir>Excluir ${nome}</button>`}`,
    aoAbrir(form) {
      excluirItem(form, tabela, item, recarregar);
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

// Botões [data-incluir] e [data-item] de uma lista.
export function ligarLista(el, itens, abrir) {
  el.addEventListener('click', (ev) => {
    const { dataset } = ev.target.closest('button') ?? {};
    if (!dataset) return;
    if ('incluir' in dataset) abrir(null);
    else if ('item' in dataset) abrir(itens.find((i) => i.id === dataset.item));
  });
}
