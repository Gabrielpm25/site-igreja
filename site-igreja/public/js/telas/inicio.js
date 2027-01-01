import { html, emLista, explicar, hoje, somarDias, paraData, dataCurta, diaEMes, diaMes, outroAno, porData, primeiroNome } from '../base.js';
import { icone } from '../icones.js';
import { aniversarios, capa, vazio, jornada, ligarAniversarios, programa, equipe, ordem, participo } from '../pecas.js';
import { escolherPeriodo, nomePeriodo, porExtenso } from '../periodo.js';
import { consultarTudo } from '../dados.js';
import { anunciosDoPeriodo, mural } from './anuncios.js';
import { aniversariantesDoPeriodo } from './aniversariantes.js';

// Um dos botões ou, se veio do calendário, um par de datas [início, fim].
// Continua valendo ao abrir um culto e voltar.
let escolha = '7';

// No próprio sábado, "Hoje" já o mostra, então este botão leva ao seguinte.
const proximoSabado = () => somarDias(hoje(), 6 - paraData(hoje()).getDay() || 7);

function periodo() {
  if (Array.isArray(escolha)) return escolha;
  if (escolha === 'hoje') return [hoje(), hoje()];
  if (escolha === 'sabado') return [proximoSabado(), proximoSabado()];
  return [hoje(), somarDias(hoje(), Number(escolha) - 1)];
}

// Quem escolhe no calendário um dia de outro ano vê o ano no título.
const comAno = (iso) => `${diaEMes(iso)}${Array.isArray(escolha) && outroAno(iso) ? ` de ${outroAno(iso)}` : ''}`;

const titulo = (datas) => `Programação de ${porExtenso(datas, comAno)}`;

// Diz se a pessoa está na escala e, em um período, em quais dias.
function minhaEscala(eventos, perfil, umDia) {
  const dias = porData(eventos.filter((e) => participo(e, perfil))).map(([data]) => diaMes(data));
  if (dias.length) {
    const quais = umDia ? '' : dias.length > 3 ? ` em ${dias.length} dias`
      : html`: <span>${emLista(dias)}</span>`;
    return html`<p class="resposta sim">${icone('sim')}<span>Você está na escala${quais}</span></p>`;
  }
  if (eventos.some((e) => e.escalas.some((s) => s.responsavel))) return html`<p class="resposta">Você não está na escala</p>`;
  // Sem ninguém escalado, dizer "você não está" faria a pessoa achar que está livre.
  return eventos.some((e) => e.data >= hoje()) && html`<p class="resposta">A escala ainda não saiu</p>`;
}

const ANIVERSARIOS = 6; // nomes de um dia à mostra em um período, para não empurrar o resto da programação

async function carregar(perfil) {
  const [inicio, fim] = periodo();
  const umDia = inicio === fim;
  const [eventos, anuncios, aniversariantes] = await Promise.all([
    consultarTudo((b) => b.from('eventos').select('id, data, hora, titulo, local, tags(cor), escalas(*), liturgia(*)')
      .gte('data', inicio).lte('data', fim).order('data').order('hora').order('id')
      .order('ordem', { referencedTable: 'liturgia' })),
    anunciosDoPeriodo(inicio, fim),
    aniversariantesDoPeriodo(inicio, fim),
  ]);

  // A ordem do culto só entra quando a escolha é um dia, para o período não ficar longo.
  // Ela já mostra os momentos da pessoa, que então não se repetem na equipe.
  const evento = (e) => programa(e, (e.liturgia.length > 0 || e.escalas.length > 0) && html`<div class="culto">
    ${umDia && e.liturgia.length > 0 && ordem(e, perfil)}${equipe(umDia ? { ...e, liturgia: [] } : e, perfil)}</div>`);
  const festa = (pessoas) => aniversarios(pessoas, (p) => html`<strong>${p.nome}</strong>${pessoas.length === 1 && html`<span>Aniversário</span>`}`, {
    classe: 'ao-lado', titulo: pessoas.length > 1 && `${pessoas.length} aniversários`, limite: umDia ? undefined : ANIVERSARIOS,
  });
  const doDia = (itens) => {
    const pessoas = itens.filter((i) => !i.titulo);
    return html`${itens.filter((i) => i.titulo).map(evento)}${pessoas.length > 0 && festa(pessoas)}`;
  };
  const dias = porData([...eventos, ...aniversariantes].sort((a, b) => a.data.localeCompare(b.data)));

  return {
    escala: minhaEscala(eventos, perfil, umDia),
    corpo: html`${!eventos.length && vazio('agenda', 'Sem programação')}
      ${umDia ? html`<div class="dia-unico">${dias.map(([, itens]) => doDia(itens))}</div>`
        : dias.map(([data, itens]) => jornada(data, doDia(itens)))}
      ${anuncios.length > 0 && html`<section class="avisos"><h2>${icone('anuncios')}Anúncios</h2>${mural(anuncios)}</section>`}`,
  };
}

export async function montar(el, { perfil }) {
  // No celular os nomes são mais curtos, para os seis botões caberem em duas linhas.
  const curto = (largo, celular) => html`<span class="so-largo">${largo}</span><span class="so-celular">${celular}</span>`;
  const botoes = [
    ['hoje', 'Hoje'], ['sabado', curto(dataCurta(proximoSabado()), `Sáb, ${diaMes(proximoSabado())}`)],
    ['7', '7 dias'], ['15', '15 dias'], ['30', '30 dias'],
  ];
  const primeira = await carregar(perfil);
  el.innerHTML = html`${capa({
    titulo: titulo(periodo()),
    antes: html`<p class="ola">Olá, ${primeiroNome(perfil.nome)}</p>`,
    depois: html`<div data-escala>${primeira.escala}</div>
      <div class="escolha" role="group" aria-label="Período">
        ${botoes.map(([id, nome]) => html`<button type="button" class="botao simples" data-periodo="${id}">${nome}</button>`)}
        <button type="button" class="botao simples" data-calendario>${icone('agenda')}${curto('', 'Datas')}</button>
      </div>`,
  })}<div class="corpo" data-resultado>${primeira.corpo}</div>`;

  const cabeca = el.querySelector('h1');
  const escala = el.querySelector('[data-escala]');
  const calendario = el.querySelector('[data-calendario]');
  const resultado = el.querySelector('[data-resultado]');
  const marcar = () => {
    for (const b of el.querySelectorAll('[data-periodo]')) b.setAttribute('aria-pressed', String(b.dataset.periodo === escolha));
    const outra = Array.isArray(escolha);
    calendario.setAttribute('aria-pressed', String(outra));
    calendario.querySelector('span').textContent = outra ? nomePeriodo(escolha) : 'Escolher datas';
    cabeca.textContent = titulo(periodo());
  };
  let vez = 0; // toques rápidos: só o último pedido aparece
  const escolher = async (nova) => {
    escolha = nova;
    marcar();
    const minha = ++vez;
    resultado.setAttribute('aria-busy', 'true');
    try {
      const dados = await carregar(perfil);
      if (minha !== vez) return;
      escala.innerHTML = dados.escala || '';
      resultado.innerHTML = dados.corpo;
    } catch (erro) {
      if (minha !== vez) return;
      escala.innerHTML = '';
      resultado.innerHTML = html`<p class="erro" role="alert">${explicar(erro)}</p>`;
    } finally {
      if (minha === vez) resultado.removeAttribute('aria-busy');
    }
  };
  cabeca.setAttribute('aria-live', 'polite');
  marcar();
  ligarAniversarios(resultado);
  el.querySelector('.escolha').addEventListener('click', (ev) => {
    const id = ev.target.closest('[data-periodo]')?.dataset.periodo;
    if (id) escolher(id);
  });
  calendario.addEventListener('click', () => escolherPeriodo(Array.isArray(escolha) ? escolha : null, escolher));
}
