import { html, dataLonga, horaCurta } from '../base.js';
import { icone } from '../icones.js';
import { capa, vazio } from '../pecas.js';
import { consultar, pode } from '../dados.js';
import { editar, excluir } from './agenda.js';
import { ligarMontagem, montagem } from './montagem.js';

export async function montar(el, { perfil, parametro, recarregar, voltar }) {
  const evento = /^[0-9a-f-]{36}$/.test(parametro) ? await consultar((b) => b.from('eventos')
    .select('*, tags(nome, cor), liturgia(*), escalas(*)').eq('id', parametro)
    .order('ordem', { referencedTable: 'liturgia' }).order('id', { referencedTable: 'liturgia' })
    .maybeSingle()) : null;
  const botaoVoltar = html`<button type="button" class="voltar">${icone('anterior')}Voltar</button>`;
  if (!evento) {
    el.innerHTML = html`${capa({ titulo: 'Evento não encontrado', antes: botaoVoltar })}
      <div class="corpo">${vazio('agenda', 'Ele pode ter sido excluído')}</div>`;
    el.querySelector('.voltar').addEventListener('click', voltar);
    return;
  }

  el.innerHTML = html`${capa({
    titulo: evento.titulo,
    cor: evento.tags?.cor ?? 'cinza',
    antes: botaoVoltar,
    acoes: html`${pode(perfil, 'agenda', 'editar') && html`<button type="button" class="botao simples" data-editar>${icone('editar')}Editar evento</button>`}
      ${pode(perfil, 'agenda', 'excluir') && html`<button type="button" class="botao simples" data-apagar>${icone('excluir')}Excluir</button>`}`,
    dados: html`<p class="capa-dados">${dataLonga(evento.data)}${evento.hora && `, às\u00a0${horaCurta(evento.hora)}`}</p>
      ${evento.local && html`<p class="capa-dados">${icone('local')}${evento.local}</p>`}
      ${evento.observacoes && html`<p class="capa-dados">${evento.observacoes}</p>`}`,
  })}<div class="corpo colunas">
      <section><h2>Liturgia</h2>${montagem('liturgia', evento, perfil)}</section>
      <section><h2>Escala</h2>${montagem('escalas', evento, perfil)}</section>
    </div>`;
  el.querySelector('.voltar').addEventListener('click', voltar);
  ligarMontagem(el, {
    perfil, recarregar, eventoDe: () => evento,
    daTela: { editar: () => editar(evento, recarregar), apagar: () => excluir(evento) },
  });
}
