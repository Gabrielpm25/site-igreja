// As abas Escalas e Liturgia são a mesma tela: os eventos do período, cada um com a sua escala ou
// a sua liturgia. Quem tem a permissão monta e edita ali mesmo.
import { html, avisar, explicar, janela, MESES, hoje, paraData, paraIso, porData, dataCurta, horaCurta, outroAno } from '../base.js';
import { icone } from '../icones.js';
import { capa, vazio, programaLargo, equipe, lembrarGrupos, participo } from '../pecas.js';
import { escolherPeriodo, nomePeriodo, porExtenso } from '../periodo.js';
import { consultar, consultarTudo, pode } from '../dados.js';
import { criarEvento } from './agenda.js';
import { botaoIncluirNa, ligarMontagem, montagem } from './montagem.js';

const POR_VEZ = 8; // eventos na janela de escolher, antes de "Mostrar mais"
const PASSADAS = 10; // eventos que já passaram, a cada "Mostrar mais antigas"
const PAGINA = 60; // eventos lidos por vez do banco, para achar esses

// O que vem depois de #/escalas/ no endereço: "passadas", um mês, um dia ou dois dias, como
// 2026-12-05_2026-12-20. Sem nada, ou com uma data que não existe, são as próximas.
function lerEndereco(parametro) {
  if (parametro === 'passadas') return { passadas: true };
  if (/^20\d\d-(0[1-9]|1[0-2])$/.test(parametro)) {
    const [ano, m] = parametro.split('-').map(Number);
    return { mes: parametro, inicio: `${parametro}-01`, fim: paraIso(new Date(ano, m, 0)) };
  }
  const [inicio, fim = inicio] = parametro.split('_');
  const existe = (iso) => /^20\d\d-\d\d-\d\d$/.test(iso) && paraIso(paraData(iso)) === iso;
  if (existe(inicio) && existe(fim) && inicio <= fim) return { datas: [inicio, fim], inicio, fim };
  // De hoje até o fim do mês que vem.
  const d = paraData(hoje());
  return { inicio: hoje(), fim: paraIso(new Date(d.getFullYear(), d.getMonth() + 2, 0)) };
}
// O mês inteiro escolhido no calendário vira o endereço do mês, que tem o anterior e o seguinte ao lado.
function paraEndereco([inicio, fim]) {
  const mes = inicio.slice(0, 7);
  return lerEndereco(mes).inicio === inicio && lerEndereco(mes).fim === fim ? mes : inicio === fim ? inicio : `${inicio}_${fim}`;
}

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

// `parte` é a tabela e a área da permissão, `passadas` é o título delas, `ver` desenha a escala ou a liturgia para quem só lê, e
// `aparece` diz quais eventos entram na lista. Com `dobra`, só o dia mais próximo já vem aberto.
export function aba({ parte, titulo, passadas, nome, ver, aparece, dobra = false }) {
  let soMinhas = false; // continua valendo ao trocar de data
  let quantas = PASSADAS; // as que já passaram e estão à mostra; vale também ao abrir uma e voltar
  let editando = null; // evento com os botões de editar à mostra
  let ficar = false; // a tela está só se redesenhando, e a edição continua aberta
  let destino = null; // evento recém-escolhido: a tela rola até ele
  const abertos = new Map(); // os que a pessoa abriu ou fechou
  let dono = null; // de quem são essas escolhas: outra pessoa pode entrar no mesmo aparelho

  return async function montar(el, { perfil, parametro, recarregar: abrirDeNovo }) {
    if (dono !== perfil.id) { dono = perfil.id; soMinhas = false; abertos.clear(); }
    if (!ficar) editando = null;
    ficar = false;
    const recarregar = () => { ficar = true; return abrirDeNovo(); };
    const { passadas: soPassadas, mes, datas, inicio, fim } = lerEndereco(parametro);
    const visiveis = () => eventos.filter((e) => e.id === editando
      || (aparece(e, perfil) && (!soMinhas || participo(e, perfil))));
    const buscar = (b, filtrar, ascending) => filtrar(b.from('eventos')
      .select('id, data, hora, titulo, local, tags(cor), escalas(*), liturgia(*)'))
      .order('data', { ascending }).order('hora').order('id')
      .order('ordem', { referencedTable: 'liturgia' }).order('id', { referencedTable: 'liturgia' });
    const eventos = soPassadas ? [] : await consultarTudo((b) => buscar(b, (q) => q.gte('data', inicio).lte('data', fim), true));
    // As que já passaram vêm da mais recente para a mais antiga, aos poucos. Lê até achar uma além
    // das que vai mostrar, para saber se o "Mostrar mais antigas" ainda tem o que trazer.
    let acabou = !soPassadas;
    const completar = async () => {
      while (!acabou && visiveis().length <= quantas) {
        const de = eventos.length;
        const lidos = await consultar((b) => buscar(b, (q) => q.lt('data', hoje()), false).range(de, de + PAGINA - 1));
        if (eventos.length !== de) continue; // outro toque já trouxe estas
        eventos.push(...lidos);
        acabou = lidos.length < PAGINA;
      }
    };
    if (!soPassadas) quantas = PASSADAS;
    await completar();

    const nomeMes = (iso) => MESES[Number(iso.slice(5, 7)) - 1];
    const vizinho = (passo) => {
      const iso = paraIso(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 + passo, 1)).slice(0, 7);
      return html`<a class="botao simples" href="#/${parte}/${iso}">${nomeMes(iso)}</a>`;
    };
    const atalho = (endereco, texto, marcado) => html`<a class="botao simples" href="#/${endereco}" ${marcado ? html`aria-current="true"` : ''}>${texto}</a>`;
    el.innerHTML = html`${capa({
      titulo: soPassadas ? passadas : mes ? `${titulo} de ${nomeMes(mes).toLowerCase()} de ${mes.slice(0, 4)}`
        : datas ? `${titulo} de ${porExtenso(datas)}` : titulo,
      desenho: parte,
      acoes: pode(perfil, parte, 'criar') && html`<button type="button" class="botao" data-montar>${icone('incluir')}Montar ${nome}</button>`,
      depois: html`<div class="escolha">
        ${atalho(parte, 'Próximas', !soPassadas && !mes && !datas)}${atalho(`${parte}/passadas`, 'Passadas', soPassadas)}
        ${mes && vizinho(-1)}<button type="button" class="botao simples" data-calendario
          aria-pressed="${Boolean(mes || datas)}">${icone('agenda')}${mes ? nomeMes(mes) : datas ? nomePeriodo(datas) : 'Escolher datas'}</button>${mes && vizinho(1)}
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
      const todos = visiveis();
      const dias = porData(soPassadas ? todos.slice(0, quantas) : todos);
      lista.innerHTML = dias.length ? html`${dias.map(([, doDia], d) =>
        doDia.map((e, i) => programaLargo(e, conteudo(e, d === 0), i === 0, soPassadas && outroAno(e.data))))}
        ${soPassadas && todos.length > quantas && html`<button type="button" class="botao simples antigas" data-antigas>Mostrar mais antigas</button>`}`
        : vazio(parte, `Nenhuma ${nome} ${soMinhas ? 'com o seu nome' : soPassadas ? 'passada' : datas || fim < hoje() ? 'nestas datas' : 'ainda'}`);
    };
    desenhar();
    lembrarGrupos(el, abertos);

    const aoEscolher = ({ id, data }) => {
      editando = destino = id;
      soMinhas = false;
      ficar = true;
      if (data >= inicio && data <= fim) recarregar();
      else location.hash = `#/${parte}/${data.slice(0, 7)}`;
    };
    ligarMontagem(el, {
      perfil,
      recarregar,
      eventoDe: (botao) => eventos.find((e) => e.id === botao.closest('[data-evento]')?.dataset.evento),
      daTela: {
        async minhas() {
          soMinhas = !soMinhas;
          quantas = PASSADAS;
          try { await completar(); } finally { desenhar(); }
        },
        async antigas() {
          quantas += PASSADAS;
          try { await completar(); } finally { desenhar(); }
        },
        calendario: () => escolherPeriodo(mes || datas ? [inicio, fim] : null,
          (novas) => { location.hash = `#/${parte}/${paraEndereco(novas)}`; }, { mesInteiro: true }),
        abrir(e) { editando = e.id; desenhar(); },
        pronto(e) { editando = null; abertos.set(e.id, true); desenhar(); },
        // Os dias que já passaram só entram quando a pessoa está em datas que já passaram inteiras.
        montar: () => escolherEvento({ parte, nome, inicio: inicio > hoje() || fim < hoje() ? inicio : hoje(), perfil, aoEscolher }),
      },
    });
    if (destino) {
      const id = destino;
      destino = null;
      el.querySelector(`[data-evento="${id}"]`)?.setAttribute('data-destino', ''); // app.js rola até ele
    }
  };
}

export const montar = aba({
  parte: 'escalas',
  titulo: 'Escalas',
  passadas: 'Escalas passadas',
  nome: 'escala',
  ver: equipe,
  aparece: (e, perfil) => e.escalas.length > 0 || participo(e, perfil),
});
