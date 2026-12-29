// As abas Escalas e Liturgia são a mesma tela: os eventos do período, cada um com a sua escala ou
// a sua liturgia. Quem tem a permissão monta e edita ali mesmo.
import { html, avisar, explicar, janela, MESES, hoje, paraIso, porData, dataCurta, horaCurta } from '../base.js';
import { icone } from '../icones.js';
import { capa, vazio, programaLargo, equipe, lembrarGrupos, participo } from '../pecas.js';
import { consultarTudo, pode } from '../dados.js';
import { criarEvento } from './agenda.js';
import { botaoIncluirNa, ligarMontagem, montagem } from './montagem.js';

const POR_VEZ = 8; // eventos na janela de escolher, antes de "Mostrar mais"

// A escala e a liturgia são sempre de um evento da Agenda; aqui a pessoa diz de qual.
async function escolherEvento({ parte, nome, inicio, perfil, aoEscolher }) {
  const futuros = await consultarTudo((b) => b.from('eventos').select(`id, data, hora, titulo, ${parte}(id)`)
    .gte('data', inicio).order('data').order('hora').order('id'));
  const eventos = futuros.filter((e) => !e[parte].length);
  janela({
    titulo: `Montar ${nome}`,
    corpo: html`${eventos.length ? html`<p>Escolha o evento.</p>
        <ul class="lista escolher">${eventos.map((e, i) => html`<li ${i < POR_VEZ ? '' : 'hidden'}>
          <button type="button" data-escolhido="${e.id}"><strong>${e.titulo}</strong>
            <span>${dataCurta(e.data)}${e.hora && `, às ${horaCurta(e.hora)}`}</span>${icone('proximo')}</button></li>`)}</ul>
        ${eventos.length > POR_VEZ && html`<button type="button" class="botao simples" data-mais>Mostrar mais</button>`}`
      : html`<p>Não há evento sem ${nome}.</p>`}
      ${pode(perfil, 'agenda', 'criar') ? html`<button type="button" class="botao simples" data-novo>${icone('incluir')}Criar evento</button>`
        : html`<p class="dica">O evento não está aqui? Peça a quem cuida da Agenda para criar.</p>`}`,
    aoAbrir(form) {
      form.addEventListener('click', (ev) => {
        const { dataset } = ev.target.closest('button') ?? {};
        if (!dataset) return;
        if ('mais' in dataset) {
          const escondidos = [...form.querySelectorAll('.escolher li[hidden]')];
          for (const li of escondidos.slice(0, 3 * POR_VEZ)) li.hidden = false;
          ev.target.closest('button').hidden = escondidos.length <= 3 * POR_VEZ;
        } else if ('escolhido' in dataset || 'novo' in dataset) {
          form.closest('dialog').close();
          if ('novo' in dataset) criarEvento(inicio, aoEscolher).catch((erro) => avisar(explicar(erro)));
          else aoEscolher(eventos.find((e) => e.id === dataset.escolhido));
        }
      });
    },
  });
}

// `parte` é a tabela e a área da permissão, `ver` desenha a escala ou a liturgia para quem só lê, e
// `aparece` diz quais eventos entram na lista. Com `dobra`, só o dia mais próximo já vem aberto.
export function aba({ parte, titulo, nome, ver, aparece, dobra = false }) {
  let soMinhas = false; // continua valendo ao trocar de mês
  let editando = null; // evento com os botões de editar à mostra
  let ficar = false; // a tela está só se redesenhando, e a edição continua aberta
  let destino = null; // evento recém-escolhido: a tela rola até ele
  const abertos = new Map(); // os que a pessoa abriu ou fechou

  return async function montar(el, { perfil, parametro, recarregar: abrirDeNovo }) {
    if (!ficar) editando = null;
    ficar = false;
    const recarregar = () => { ficar = true; return abrirDeNovo(); };
    // Sem mês escolhido, mostra de hoje até o fim do mês que vem.
    const mes = /^20\d\d-(0[1-9]|1[0-2])$/.test(parametro) ? parametro : null;
    const atual = hoje().slice(0, 7);
    const [ano, m] = (mes ?? atual).split('-').map(Number);
    const vizinho = (passo) => paraIso(new Date(ano, m - 1 + passo, 1)).slice(0, 7);
    const nomeMes = (iso) => MESES[Number(iso.slice(5)) - 1];
    const [inicio, fim] = [mes ? `${mes}-01` : hoje(), `${vizinho(mes ? 1 : 2)}-01`];
    const eventos = await consultarTudo((b) => b.from('eventos').select('id, data, hora, titulo, local, tags(cor), escalas(*), liturgia(*)')
      .gte('data', inicio).lt('data', fim).order('data').order('hora').order('id')
      .order('ordem', { referencedTable: 'liturgia' }).order('id', { referencedTable: 'liturgia' }));

    const botaoMes = (iso) => html`<a class="botao simples" href="#/${parte}/${iso}" ${iso === mes ? html`aria-current="true"` : ''}>${nomeMes(iso)}</a>`;
    el.innerHTML = html`${capa({
      titulo: mes ? `${titulo} de ${nomeMes(mes).toLowerCase()} de ${ano}` : titulo,
      desenho: parte,
      acoes: pode(perfil, parte, 'criar') && html`<button type="button" class="botao" data-montar>${icone('incluir')}Montar ${nome}</button>`,
      depois: html`<div class="escolha">
        <a class="botao simples" href="#/${parte}" ${mes ? '' : html`aria-current="true"`}>Próximas</a>
        ${(mes ? [-1, 0, 1] : [0, 1, 2]).map((passo) => botaoMes(vizinho(passo)))}
        <button type="button" class="botao simples separado" data-minhas>${icone('conta')}Só as minhas</button></div>`,
    })}<div class="corpo" data-lista></div>`;

    const abrir = (e, desenho, texto) => html`<button type="button" class="botao simples" data-abrir
      aria-label="${texto} ${e.titulo}, ${dataCurta(e.data)}">${icone(desenho)}${texto}</button>`;
    // Quem edita abre todos os botões da lista; quem só inclui não precisa dela para começar.
    const botoes = (e) => {
      const tem = e[parte].length > 0;
      return tem && pode(perfil, parte, 'editar') ? abrir(e, 'editar', 'Editar')
        : html`${pode(perfil, parte, 'criar') && botaoIncluirNa(parte, 'simples')}
          ${tem && pode(perfil, parte, 'excluir') && abrir(e, 'excluir', 'Excluir')}`;
    };
    const conteudo = (e, noPrimeiroDia) => {
      if (e.id === editando) {
        return html`<div class="editando">${montagem(parte, e, perfil,
          html`<button type="button" class="botao simples" data-pronto>${icone('sim')}Pronto</button>`)}</div>`;
      }
      const leitura = html`${ver(e, perfil)}<div class="acoes">${botoes(e)}</div>`;
      return !dobra || noPrimeiroDia ? leitura : html`<details class="dobra" data-grupo="${e.id}" ${abertos.get(e.id) ? 'open' : ''}>
        <summary><span class="fechada">Ver a ${nome}</span><span class="aberta">Fechar a ${nome}</span>${icone('proximo')}</summary>${leitura}</details>`;
    };
    const lista = el.querySelector('[data-lista]');
    const desenhar = () => {
      el.querySelector('[data-minhas]').setAttribute('aria-pressed', String(soMinhas));
      const dias = porData(eventos.filter((e) => e.id === editando
        || (aparece(e, perfil) && (!soMinhas || participo(e, perfil)))));
      lista.innerHTML = dias.length ? html`${dias.map(([, doDia], d) =>
        doDia.map((e, i) => programaLargo(e, conteudo(e, d === 0), i === 0)))}`
        : vazio(parte, soMinhas ? `Nenhuma ${nome} com o seu nome` : `Nenhuma ${nome} ainda`);
    };
    desenhar();
    lembrarGrupos(el, abertos);

    const aoEscolher = ({ id, data }) => {
      editando = destino = id;
      soMinhas = false;
      ficar = true;
      if (data >= inicio && data < fim) recarregar();
      else location.hash = `#/${parte}/${data.slice(0, 7)}`;
    };
    ligarMontagem(el, {
      perfil,
      recarregar,
      eventoDe: (botao) => eventos.find((e) => e.id === botao.closest('[data-evento]')?.dataset.evento),
      daTela: {
        minhas() { soMinhas = !soMinhas; desenhar(); },
        abrir(e) { editando = e.id; desenhar(); },
        pronto(e) { editando = null; abertos.set(e.id, true); desenhar(); },
        // No mês atual, os dias que já passaram não entram.
        montar: () => escolherEvento({ parte, nome, inicio: mes && mes !== atual ? inicio : hoje(), perfil, aoEscolher }),
      },
    });
    if (destino) {
      const id = destino;
      destino = null;
      requestAnimationFrame(() => el.querySelector(`[data-evento="${id}"]`)?.scrollIntoView());
    }
  };
}

export const montar = aba({
  parte: 'escalas',
  titulo: 'Escalas',
  nome: 'escala',
  ver: equipe,
  aparece: (e, perfil) => e.escalas.length > 0 || participo(e, perfil),
});
