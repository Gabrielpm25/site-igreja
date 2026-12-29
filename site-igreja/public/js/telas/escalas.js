import { html, MESES, hoje, paraIso, porData, dataCurta } from '../base.js';
import { icone } from '../icones.js';
import { capa, vazio, jornada, programa, equipe, recolhido, participo } from '../pecas.js';
import { consultarTudo, podeEditar } from '../dados.js';

let soMinhas = false; // continua valendo ao trocar de mês

export async function montar(el, { perfil, parametro }) {
  // Sem mês escolhido, mostra de hoje até o fim do mês que vem.
  const mes = /^20\d\d-(0[1-9]|1[0-2])$/.test(parametro) ? parametro : null;
  const atual = mes ?? hoje().slice(0, 7);
  const [ano, m] = atual.split('-').map(Number);
  const vizinho = (passo) => paraIso(new Date(ano, m - 1 + passo, 1)).slice(0, 7);
  const nomeMes = (iso) => MESES[Number(iso.slice(5)) - 1];
  const inicio = mes ? `${mes}-01` : hoje();
  const eventos = await consultarTudo((b) => b.from('eventos').select('id, data, hora, titulo, local, tags(cor), escalas(*), liturgia(*)')
    .gte('data', inicio).lt('data', `${vizinho(mes ? 1 : 2)}-01`).order('data').order('hora').order('id'));
  const comEscala = eventos.filter((e) => e.escalas.length || participo(e, perfil));
  const semEscala = podeEditar(perfil, 'escalas') ? eventos.filter((e) => !e.escalas.length) : [];

  const botaoMes = (iso) => html`<a class="botao simples" href="#/escalas/${iso}" ${iso === mes ? html`aria-current="true"` : ''}>${nomeMes(iso)}</a>`;
  el.innerHTML = html`${capa({
    titulo: mes ? `Escalas de ${nomeMes(mes).toLowerCase()} de ${ano}` : 'Escalas',
    desenho: 'escalas',
    depois: html`<div class="escolha">
      <a class="botao simples" href="#/escalas" ${mes ? '' : html`aria-current="true"`}>Próximas</a>
      ${(mes ? [-1, 0, 1] : [0, 1, 2]).map((passo) => botaoMes(vizinho(passo)))}
      <button type="button" class="botao simples separado" data-minhas>${icone('conta')}Só as minhas</button></div>`,
  })}<div class="corpo"><div data-lista></div>
    ${recolhido('Eventos sem escala', semEscala.length, html`<ul class="lista">${semEscala.map((e) => html`<li>
      <div><strong>${e.titulo}</strong><span>${dataCurta(e.data)}</span></div>
      <a class="botao simples" href="#/evento/${e.id}" aria-label="Escalar ${e.titulo}, ${dataCurta(e.data)}">Escalar</a></li>`)}</ul>`)}</div>`;

  const lista = el.querySelector('[data-lista]');
  const botao = el.querySelector('[data-minhas]');
  const mostrar = () => {
    botao.setAttribute('aria-pressed', String(soMinhas));
    const visiveis = soMinhas ? comEscala.filter((e) => participo(e, perfil)) : comEscala;
    lista.innerHTML = visiveis.length
      ? html`${porData(visiveis).map(([data, doDia]) => jornada(data, doDia.map((e) => programa(e, equipe(e, perfil)))))}`
      : vazio('escalas', soMinhas ? 'Você não está na escala' : 'Nenhuma escala ainda');
  };
  mostrar();
  botao.addEventListener('click', () => { soMinhas = !soMinhas; mostrar(); });
}
