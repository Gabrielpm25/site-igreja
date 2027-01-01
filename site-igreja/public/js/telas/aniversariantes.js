import { html, opcoes, MESES, hoje, somarDias, porData, semAcento } from '../base.js';
import { icone } from '../icones.js';
import { consultarTudo, pode } from '../dados.js';
import { aniversarios, capa, botaoIncluir, campoBusca, jornada, lembrarGrupos, recolhido, vazio } from '../pecas.js';
import { abrirCadastro, botaoDoItem, exigirTexto, ligarLista } from './cadastro.js';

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

// O dia e o mês em um calendário sem ano, que se fecha quando a pessoa toca no dia.
const calendario = ({ dia, mes }) => html`<fieldset class="calendario sem-ano"><legend>Data do aniversário</legend>
  <details ${dia ? '' : 'open'}><summary><span></span>${icone('agenda')}</summary>
    <div class="calendario-topo">
      <button type="button" class="botao simples" data-passo="-1" aria-label="Mês anterior">${icone('anterior')}</button>
      <select name="mes" aria-label="Mês">${opcoes(MESES.map((m, i) => [String(i + 1), m]), String(mes))}</select>
      <button type="button" class="botao simples" data-passo="1" aria-label="Próximo mês">${icone('proximo')}</button>
    </div>
    <div class="dias">${Array.from({ length: 31 }, (_, i) => html`<label class="dia"><input type="radio" name="dia" value="${i + 1}"
      required ${i + 1 === dia ? 'checked' : ''} data-falta="Escolha o dia do aniversário.">${i + 1}</label>`)}</div></details></fieldset>`;

function ligarCalendario(form) {
  const campo = form.querySelector('.sem-ano details');
  const titulo = campo.querySelector('summary');
  // Mostra a data escolhida e tira do calendário os dias que o mês não tem.
  const ajustar = () => {
    for (const opcao of form.dia) {
      opcao.disabled = Number(opcao.value) > DIAS_DO_MES[form.mes.value - 1];
      opcao.parentElement.hidden = opcao.disabled;
      if (opcao.disabled) opcao.checked = false;
    }
    const dia = form.dia.value;
    titulo.classList.toggle('sem-data', !dia);
    titulo.firstElementChild.textContent = dia ? `${dia} de ${MESES[form.mes.value - 1].toLowerCase()}` : 'Toque no dia';
  };
  campo.addEventListener('change', ajustar);
  campo.addEventListener('click', (ev) => {
    const passo = Number(ev.target.closest('button')?.dataset.passo);
    if (passo) {
      form.mes.value = ((Number(form.mes.value) + passo + 11) % 12) + 1;
      ajustar();
    } else if (ev.target.name === 'dia' && ev.detail) { // as setas do teclado também marcam, mas sem fechar
      campo.open = false;
      titulo.focus();
    }
  });
  ajustar();
}

function abrir(item, perfil, recarregar) {
  const p = item ?? { nome: '', dia: '', mes: Number(hoje().slice(5, 7)), grupo: '', mostrar: true };
  abrirCadastro({
    tabela: 'aniversariantes', item, nome: 'aniversariante', perfil, recarregar,
    campos: html`
      <label>Nome<input name="nome" autocapitalize="words" maxlength="120" required value="${p.nome}" data-falta="Informe o nome."></label>
      ${calendario(p)}
      <label>Grupo<input name="grupo" maxlength="80" value="${p.grupo}" placeholder="Ex.: Jovens"></label>
      <label class="opcao"><input type="checkbox" name="mostrar" ${p.mostrar ? 'checked' : ''}>
        <span>Anunciar o aniversário</span></label>`,
    aoAbrir: ligarCalendario,
    ler(form) {
      const dados = {
        nome: exigirTexto(form.nome), dia: Number(form.dia.value), mes: Number(form.mes.value),
        grupo: form.grupo.value.trim(), mostrar: form.mostrar.checked,
      };
      abertos.set(MESES[dados.mes - 1], true); // quem salvou vê o nome na lista
      return dados;
    },
  });
}

// O ano começa no mês atual, e o mês que já passou vai para o fim.
const mesesDaqui = () => MESES.map((_, i) => ((Number(hoje().slice(5, 7)) - 1 + i) % 12) + 1);
// No celular, cada mês é um grupo que abre e fecha. No computador, o ano inteiro fica à vista.
let largo;
const abertos = new Map(); // os meses que a pessoa abriu ou fechou

export async function montar(el, { perfil, recarregar }) {
  const pessoas = await buscar();
  const semana = noPeriodo(pessoas, hoje(), somarDias(hoje(), 6));
  const nome = (p) => html`<strong>${p.nome}</strong>${p.grupo && html`<span>${p.grupo}</span>`}
    ${!p.mostrar && html`<span class="etiqueta">Não anunciar</span>`}`;

  el.innerHTML = html`${capa({
    titulo: 'Aniversariantes', desenho: 'aniversariantes',
    acoes: pode(perfil, 'aniversariantes', 'criar') && botaoIncluir('Incluir aniversariante'),
    depois: pessoas.length > 0 && campoBusca('Buscar nome'),
  })}<div class="corpo">${pessoas.length ? html`<section class="grupo" data-semana><h2>Próximos 7 dias</h2>
      ${semana.length ? html`<div class="festa">${porData(semana).map(([data, doDia]) => jornada(data, aniversarios(doDia, nome)))}</div>`
        : vazio('aniversariantes', 'Ninguém nos próximos 7 dias')}</section>
      <section class="grupo"><h2>O ano todo</h2><div data-meses></div></section>`
      : vazio('aniversariantes', 'Nenhum aniversariante ainda')}</div>`;
  ligarLista(el, pessoas, (item) => abrir(item, perfil, recarregar), recarregar);
  if (!pessoas.length) return;

  const meses = el.querySelector('[data-meses]');
  const busca = el.querySelector('[type=search]');
  largo ??= matchMedia('(min-width:861px)');
  // Quem faz no mesmo dia que o anterior fica junto dele, e o número aparece uma vez só.
  const lista = (doMes) => html`<ul class="datas">${doMes.map((p, i) => html`<li class="${doMes[i - 1]?.dia === p.dia ? 'mesmo' : ''}"><b>${p.dia}</b><div>${nome(p)}</div>
    ${botaoDoItem(perfil, 'aniversariantes', p, p.nome)}</li>`)}</ul>`;
  const mostrar = () => {
    const procura = semAcento(busca.value.trim());
    const ano = mesesDaqui().map((mes) => [MESES[mes - 1],
      pessoas.filter((p) => p.mes === mes && semAcento(`${p.nome} ${p.grupo}`).includes(procura))]);
    const comGente = ano.filter(([, doMes]) => doMes.length);
    el.querySelector('[data-semana]').hidden = Boolean(procura); // o que a pessoa procura vem primeiro
    if (!comGente.length) meses.innerHTML = vazio('aniversariantes', 'Ninguém encontrado');
    else if (largo.matches) {
      meses.innerHTML = html`<div class="meses">${(procura ? comGente : ano).map(([mes, doMes]) =>
        html`<section class="${doMes.length ? '' : 'sem-ninguem'}"><h3>${mes}</h3>${doMes.length > 0 && lista(doMes)}</section>`)}</div>`;
    } else {
      meses.innerHTML = html`${comGente.map(([mes, doMes], i) =>
        recolhido(mes, doMes.length, lista(doMes), procura ? true : abertos.get(mes) ?? i === 0))}`;
    }
  };
  mostrar();
  busca.addEventListener('input', mostrar);
  largo.onchange = mostrar;
  lembrarGrupos(meses, abertos);
}
