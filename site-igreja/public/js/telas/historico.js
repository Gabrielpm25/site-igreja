// Quem mudou o quê. Mudanças seguidas da mesma pessoa na mesma área viram uma linha.
import { html, hoje, somarDias, paraIso, dataLonga, porData } from '../base.js';
import { icone } from '../icones.js';
import { AREAS, consultar } from '../dados.js';
import { capa, vazio } from '../pecas.js';

const nomeArea = (id) => AREAS.find((a) => a.id === id)?.nome ?? (id === 'usuarios' ? 'Usuários' : 'Configurações');
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const nomeDia = (data) => (data === hoje() ? 'Hoje' : data === somarDias(hoje(), -1) ? 'Ontem' : dataLonga(data));
const LIMITE = 500;
const A_VISTA = 3; // itens de um grupo que aparecem sem abrir

function agrupar(linhas) {
  const grupos = [];
  for (const l of linhas) {
    const data = paraIso(new Date(l.quando));
    const g = grupos.at(-1);
    if (g && g.data === data && g.quem === l.quem && g.area === l.area && g.acao === l.acao) g.itens.push(l.item);
    else grupos.push({ data, quem: l.quem, area: l.area, acao: l.acao, quando: l.quando, itens: [l.item] });
  }
  return grupos;
}

const lista = (itens) => html`<ul>${itens.map((i) => html`<li>${i}</li>`)}</ul>`;
const linha = (g) => html`<li><span class="simbolo">${icone(g.area)}</span>
  <div><p><strong>${g.quem}</strong> ${g.acao} ${g.acao === 'excluiu' ? 'de' : 'em'} ${nomeArea(g.area)}</p>${lista(g.itens.slice(0, A_VISTA))}
    ${g.itens.length > A_VISTA && html`<details class="dobra"><summary><span class="fechada">Mais ${g.itens.length - A_VISTA}</span><span class="aberta">Mostrar menos</span>${icone('proximo')}</summary>${lista(g.itens.slice(A_VISTA))}</details>`}</div>
  <time datetime="${g.quando}">${hora(g.quando)}</time></li>`;

export async function montar(el) {
  const linhas = await consultar((b) =>
    b.from('historico').select('*').order('id', { ascending: false }).limit(LIMITE));
  el.innerHTML = html`${capa({ titulo: 'Histórico', desenho: 'historico' })}<div class="corpo">
    ${linhas.length ? porData(agrupar(linhas)).map(([data, grupos]) => html`<section class="grupo"><h2>${nomeDia(data)}</h2>
        <ul class="lista mudancas">${grupos.map(linha)}</ul></section>`)
      : vazio('historico', 'Nenhuma mudança ainda')}</div>`;
}
