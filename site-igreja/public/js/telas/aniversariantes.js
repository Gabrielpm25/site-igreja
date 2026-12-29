import { html, opcoes, MESES, hoje, somarDias, porData, semAcento } from '../base.js';
import { icone } from '../icones.js';
import { consultarTudo, podeEditar } from '../dados.js';
import { capa, botaoIncluir, campoBusca, lapis, jornada, vazio } from '../pecas.js';
import { abrirCadastro, exigirTexto, ligarLista } from './cadastro.js';

const DIAS_DO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const buscar = () => consultarTudo((b) => b.from('aniversariantes').select('*').order('mes').order('dia').order('nome').order('id'));

// Quem faz aniversário de `inicio` a `fim`, inclusive na virada do ano. Quem
// nasceu em 29/02 aparece no dia 28 quando o ano não é bissexto.
export function noPeriodo(pessoas, inicio, fim) {
  const datas = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) datas.push(d);
  return datas.flatMap((data) => {
    const [ano, mes, dia] = data.split('-').map(Number);
    const semDia29 = mes === 2 && dia === 28 && new Date(ano, 1, 29).getMonth() !== 1;
    return pessoas.filter((p) => p.mostrar && p.mes === mes && (p.dia === dia || (semDia29 && p.dia === 29)))
      .map((p) => ({ ...p, data }));
  });
}
export const aniversariantesDoPeriodo = async (inicio, fim) => noPeriodo(await buscar(), inicio, fim);

function abrir(item, recarregar) {
  const p = item ?? { nome: '', dia: '', mes: Number(hoje().slice(5, 7)), grupo: '', mostrar: true };
  abrirCadastro({
    tabela: 'aniversariantes', item, nome: 'aniversariante', recarregar,
    campos: html`
      <label>Nome<input name="nome" maxlength="120" required value="${p.nome}" data-falta="Informe o nome."></label>
      <div class="dupla">
        <label>Dia<input name="dia" type="number" min="1" max="31" step="1" required value="${p.dia}" data-falta="Informe um dia de 1 a 31."></label>
        <label>Mês<select name="mes">${opcoes(MESES.map((m, i) => [String(i + 1), m]), String(p.mes))}</select></label>
      </div>
      <label>Grupo<input name="grupo" maxlength="80" value="${p.grupo}" placeholder="Ex.: Jovens"></label>
      <label class="opcao"><input type="checkbox" name="mostrar" ${p.mostrar ? 'checked' : ''}>
        <span>Anunciar o aniversário</span></label>`,
    ler(form) {
      const dia = Number(form.dia.value);
      const mes = Number(form.mes.value);
      if (dia > DIAS_DO_MES[mes - 1]) throw new Error(`${MESES[mes - 1]} não tem dia ${dia}.`);
      return { nome: exigirTexto(form.nome), dia, mes, grupo: form.grupo.value.trim(), mostrar: form.mostrar.checked };
    },
  });
}

// O ano começa no mês atual, e o mês que já passou vai para o fim.
const mesesDaqui = () => MESES.map((_, i) => ((Number(hoje().slice(5, 7)) - 1 + i) % 12) + 1);

export async function montar(el, { perfil, recarregar }) {
  const pessoas = await buscar();
  const edita = podeEditar(perfil, 'aniversariantes');
  const semana = noPeriodo(pessoas, hoje(), somarDias(hoje(), 6));
  const nome = (p) => html`<strong>${p.nome}</strong>${p.grupo && html`<span>${p.grupo}</span>`}
    ${!p.mostrar && html`<span class="etiqueta">Não anunciar</span>`}`;

  el.innerHTML = html`${capa({ titulo: 'Aniversariantes', desenho: 'aniversariantes', acoes: edita && botaoIncluir('Incluir aniversariante') })}
    <div class="corpo"><section class="grupo"><h2>Próximos 7 dias</h2>
      ${semana.length ? html`<div class="festa">${porData(semana).map(([data, doDia]) => jornada(data,
        html`${doDia.map((p) => html`<p class="aniversario">${icone('aniversariantes')}<span>${nome(p)}</span></p>`)}`))}</div>`
        : vazio('aniversariantes', 'Ninguém nos próximos 7 dias')}</section>
      <section class="grupo"><div class="grupo-topo"><h2>O ano todo</h2>${pessoas.length > 0 && campoBusca('Buscar nome')}</div>
        <div data-meses></div></section></div>`;

  const meses = el.querySelector('[data-meses]');
  const mostrar = (busca) => {
    const achados = pessoas.filter((p) => semAcento(`${p.nome} ${p.grupo}`).includes(semAcento(busca)));
    meses.innerHTML = achados.length
      ? html`<div class="meses">${mesesDaqui().map((mes) => {
          const doMes = achados.filter((p) => p.mes === mes);
          return doMes.length > 0 && html`<section><h3>${MESES[mes - 1]}</h3><ul>${doMes.map((p) => html`<li>
            <b>${p.dia}</b><div>${nome(p)}</div>${edita && lapis(html`data-item="${p.id}"`, p.nome)}</li>`)}</ul></section>`;
        })}</div>`
      : vazio('aniversariantes', pessoas.length ? 'Ninguém encontrado' : 'Nenhum aniversariante ainda');
  };
  mostrar('');
  el.querySelector('[type=search]')?.addEventListener('input', (ev) => mostrar(ev.target.value));
  ligarLista(el, pessoas, (item) => abrir(item, recarregar));
}
