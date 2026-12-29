import { html, hoje, somarDias, dataCurta, dataLonga, horaCurta } from '../base.js';
import { icone } from '../icones.js';
import { consultarTudo, podeEditar } from '../dados.js';
import { capa, vazio, folhinha, ordem, recolhido } from '../pecas.js';

const DIAS = 60;
const DIAS_SEM = 30; // até quando avisar que falta a liturgia

export async function montar(el, { perfil }) {
  const edita = podeEditar(perfil, 'liturgia');
  const eventos = await consultarTudo((b) => b.from('eventos').select('id, data, hora, titulo, escalas(*), liturgia(*)')
    .gte('data', hoje()).lte('data', somarDias(hoje(), DIAS)).order('data').order('hora').order('id')
    .order('ordem', { referencedTable: 'liturgia' }));
  const prontas = eventos.filter((e) => e.liturgia.length);
  const faltam = edita ? eventos.filter((e) => !e.liturgia.length && e.data <= somarDias(hoje(), DIAS_SEM)) : [];

  // O culto mais próximo já vem aberto.
  el.innerHTML = html`${capa({ titulo: 'Liturgia', desenho: 'liturgia' })}<div class="corpo">
    ${prontas.length ? prontas.map((e, i) => html`<details class="culto-dia" ${i === 0 ? 'open' : ''}>
        <summary aria-label="${e.titulo}, ${dataLonga(e.data)}">${folhinha(e.data)}
          <span class="culto-nome"><time>${horaCurta(e.hora)}</time>${e.titulo}</span>${icone('proximo')}</summary>
        ${ordem(e, perfil)}
        <a class="botao simples" href="#/evento/${e.id}">${edita ? 'Editar' : 'Ver a escala'}</a></details>`)
      : vazio('liturgia', 'Nenhuma liturgia pronta')}
    ${recolhido('Eventos sem liturgia', faltam.length, html`<ul class="lista">${faltam.map((e) => html`<li>
      <div><strong>${e.titulo}</strong><span>${dataCurta(e.data)}</span></div>
      <a class="botao simples" href="#/evento/${e.id}" aria-label="Montar a liturgia de ${e.titulo}, ${dataCurta(e.data)}">Montar</a></li>`)}</ul>`)}</div>`;
}
