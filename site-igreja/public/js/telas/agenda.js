import { html, avisar, janela, opcoes, MESES, SEMANA, paraData, paraIso, hoje, dataLonga, horaCurta } from '../base.js';
import { icone } from '../icones.js';
import { consultar, consultarTudo, gravar, pode } from '../dados.js';
import { capa, classeCor, programa } from '../pecas.js';
import { buscarTags } from './tags.js';

const REPETICOES = [['', 'Não repete'], ['7', 'Toda semana'], ['14', 'A cada duas semanas'], ['mes', 'Todo mês']];
const LIMITE_REPETICAO = 200;

// ------------------------------------------------------------ Repetição

const semanaDoMes = (d) => Math.floor((d.getDate() - 1) / 7) + 1;

// O que "Todo mês" quer dizer para a data escolhida: "no 1º sábado", "na 2ª quarta".
export function vezNoMes(data) {
  const d = paraData(data);
  const [em, vez] = [0, 6].includes(d.getDay()) ? ['no', 'º'] : ['na', 'ª'];
  return `${em} ${semanaDoMes(d)}${vez} ${d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')}`;
}

export function datasDaRepeticao(inicio, regra, fim) {
  const datas = [inicio];
  if (!regra || !fim) return datas;
  const d = paraData(inicio);
  if (regra === 'mes') {
    // Ex.: primeiro sábado de cada mês. Mês sem o quinto sábado fica de fora.
    const diaSemana = d.getDay();
    for (let m = d.getMonth() + 1; ; m++) {
      const primeiro = new Date(d.getFullYear(), m, 1);
      if (paraIso(primeiro) > fim) return datas;
      const dia = 1 + ((diaSemana - primeiro.getDay() + 7) % 7) + (semanaDoMes(d) - 1) * 7;
      const data = new Date(d.getFullYear(), m, dia);
      if (data.getMonth() === primeiro.getMonth() && paraIso(data) <= fim) datas.push(paraIso(data));
    }
  }
  for (;;) {
    d.setDate(d.getDate() + Number(regra));
    if (paraIso(d) > fim) return datas;
    datas.push(paraIso(d));
  }
}

// ---------------------------------------------------------- Formulários

const campos = (e, tags) => html`
  <label>Título<input name="titulo" maxlength="160" required value="${e.titulo}" data-falta="Informe o título."></label>
  <div class="dupla solta">
    <label>Tag<select name="tag">${opcoes([...tags.map((t) => [t.id, t.nome]), ['', 'Sem tag']], e.tag_id ?? '')}</select></label>
    <label>Local<input name="local" maxlength="160" value="${e.local}" placeholder="Só se não for na igreja"></label>
  </div>
  <div class="dupla">
    <label>Data<input name="data" type="date" min="2000-01-01" max="2100-12-31" required value="${e.data}" data-falta="Informe uma data válida."></label>
    <label>Horário<input name="hora" type="time" value="${horaCurta(e.hora)}" data-falta="Informe um horário válido."></label>
  </div>
  <label>Observações<textarea name="observacoes" rows="2">${e.observacoes}</textarea></label>`;

const ler = (form) => ({
  titulo: form.titulo.value.trim(),
  tag_id: form.tag.value || null,
  data: form.data.value,
  hora: form.hora.value || null,
  local: form.local.value.trim(),
  observacoes: form.observacoes.value.trim(),
});

// Até quando repetir, se a pessoa não mudar: o fim do ano, ou do ano seguinte
// quando o ano já está acabando.
const fimDaRepeticao = (data) => `${Number(data.slice(0, 4)) + (data.slice(5, 7) > '09' ? 1 : 0)}-12-31`;

// `aoCriar` recebe o evento novo ou, em uma repetição, o primeiro.
function criar(data, tags, aoCriar) {
  const contar = (form) =>
    datasDaRepeticao(form.data.value, form.repetir.value, form.ate.value);
  janela({
    titulo: 'Criar evento',
    botao: 'Criar evento',
    corpo: html`${campos({ titulo: '', tag_id: tags[0]?.id, data, hora: '', local: '', observacoes: '' }, tags)}
      <div class="dupla solta">
        <label>Repetir<select name="repetir">${opcoes(REPETICOES, '')}</select></label>
        <label data-ate hidden>Até<input name="ate" type="date" max="2100-12-31" value="${fimDaRepeticao(data)}" data-falta="Informe até quando repetir."></label>
      </div>
      <p class="dica" data-conta hidden></p>`,
    aoAbrir(form) {
      const ajustar = () => {
        const repete = Boolean(form.repetir.value);
        form.repetir.lastElementChild.textContent = `Todo mês${form.data.value && `, ${vezNoMes(form.data.value)}`}`;
        form.querySelector('[data-ate]').hidden = !repete;
        form.ate.required = repete;
        const conta = form.querySelector('[data-conta]');
        conta.hidden = !(repete && form.data.value && form.ate.value);
        if (conta.hidden) return;
        const total = contar(form).length;
        conta.textContent = total === 1 ? 'Será criado 1 evento.' : `Serão criados ${total} eventos.`;
      };
      form.addEventListener('input', ajustar);
      ajustar();
    },
    async salvar(form) {
      const dados = ler(form);
      if (!dados.titulo) throw new Error('Informe o título.');
      const datas = contar(form);
      if (form.repetir.value && form.ate.value < dados.data) throw new Error('A data final precisa vir depois da data do evento.');
      if (datas.length > LIMITE_REPETICAO) throw new Error(`Crie no máximo ${LIMITE_REPETICAO} eventos por vez. Escolha uma data final mais próxima.`);
      const serie = datas.length > 1 ? crypto.randomUUID() : null;
      const [{ id }] = await gravar((b) => b.from('eventos').insert(datas.map((d) => ({ ...dados, data: d, serie }))));
      avisar(datas.length > 1 ? `${datas.length} eventos criados` : 'Evento criado');
      aoCriar({ id, data: datas[0] });
    },
  });
}

export const criarEvento = async (data, aoCriar) => criar(data, await buscarTags(), aoCriar);

const alcance = (e, verbo) => e.serie && html`<fieldset><legend>${verbo}</legend>
  <label class="opcao"><input type="radio" name="alcance" value="este" checked><span>Só este evento</span></label>
  <label class="opcao"><input type="radio" name="alcance" value="proximos"><span>Este e os próximos</span></label>
</fieldset>`;

// A página pode estar aberta há tempo: lê de novo, para não desfazer o que outra pessoa mudou.
async function reler({ id }) {
  const e = await consultar((b) => b.from('eventos').select('*').eq('id', id).maybeSingle());
  if (!e) throw new Error('Este evento já foi excluído.');
  return e;
}

export async function editar(aberto, recarregar) {
  const endereco = location.hash;
  const [tags, e] = await Promise.all([buscarTags(), reler(aberto)]);
  if (location.hash !== endereco) return; // a pessoa já foi para outra tela
  janela({
    titulo: 'Editar evento',
    botao: 'Salvar alterações',
    corpo: html`${campos(e, tags)}${alcance(e, 'Alterar')}`,
    async salvar(form) {
      const dados = ler(form);
      if (!dados.titulo) throw new Error('Informe o título.');
      await gravar((b) => (form.alcance?.value === 'proximos'
        ? b.rpc('alterar_proximos', { ...dados, id: e.id })
        : b.from('eventos').update(dados).eq('id', e.id)));
      avisar('Alterações salvas');
      recarregar();
    },
  });
}

export async function excluir(aberto) {
  const endereco = location.hash;
  const e = await reler(aberto);
  if (location.hash !== endereco) return;
  janela({
    titulo: `Excluir ${e.titulo}?`,
    botao: 'Excluir evento',
    perigo: true,
    corpo: html`<p>${dataLonga(e.data)}. A liturgia e a escala também são apagadas.</p>${alcance(e, 'Excluir')}`,
    async salvar(form) {
      await gravar((b) => (form.alcance?.value === 'proximos'
        ? b.from('eventos').delete().eq('serie', e.serie).gte('data', e.data)
        : b.from('eventos').delete().eq('id', e.id)));
      avisar('Evento excluído');
      location.hash = `#/agenda/${e.data.slice(0, 4)}`;
    },
  });
}

// ----------------------------------------------------------- Calendário

function abrirDia(data, eventos, cria, criarNoDia) {
  janela({
    titulo: dataLonga(data),
    corpo: html`<div class="do-dia">${eventos.map((e) => programa(e))}</div>
      ${cria && html`<button type="button" class="botao simples" data-novo>${icone('incluir')}Criar outro evento neste dia</button>`}`,
    aoAbrir(form) {
      const fechar = () => form.closest('dialog').close();
      for (const a of form.querySelectorAll('a')) a.addEventListener('click', fechar);
      form.querySelector('[data-novo]')?.addEventListener('click', () => { fechar(); criarNoDia(data); });
    },
  });
}

// Cada tipo de evento do dia pinta uma faixa do quadradinho.
function desenharDia(data, eventos, cria) {
  const numero = Number(data.slice(8));
  const classe = `dia ${data === hoje() ? 'hoje' : ''} ${data < hoje() ? 'passado' : ''}`;
  if (!eventos.length && !cria) return html`<span class="${classe}">${numero}</span>`;
  const nomes = eventos.map((e) => e.titulo).join(', ') || 'criar evento';
  const cores = [...new Set(eventos.map((e) => classeCor(e.tags)))];
  return html`<button type="button" class="${classe} ${cores.length ? 'cheio' : 'livre'}" data-dia="${data}"
    title="${nomes}" aria-label="${dataLonga(data)}: ${nomes}">${cores.map((c) => html`<i class="${c}"></i>`)}<b>${numero}</b></button>`;
}

function mes(primeiro, porDia, cria, comAno) {
  const [ano, m] = [primeiro.getFullYear(), primeiro.getMonth()];
  const total = new Date(ano, m + 1, 0).getDate();
  return html`<section class="mes"><h2>${MESES[m]}${comAno && ` de ${ano}`}</h2><div class="dias">
    ${SEMANA.map((d) => html`<span class="semana" aria-hidden="true">${d}</span>`)}
    ${Array.from({ length: primeiro.getDay() }, () => html`<span></span>`)}
    ${Array.from({ length: total }, (_, i) => {
      const data = paraIso(new Date(ano, m, i + 1));
      return desenharDia(data, porDia.get(data) ?? [], cria);
    })}</div></section>`;
}

export async function montar(el, { perfil, parametro, recarregar }) {
  // Sem ano escolhido, mostra um ano a partir do mês atual.
  const ano = /^20\d\d$/.test(parametro) ? Number(parametro) : null;
  const [anoAtual, mesAtual] = hoje().split('-').map(Number);
  const meses = Array.from({ length: 12 }, (_, i) => (ano ? new Date(ano, i, 1) : new Date(anoAtual, mesAtual - 1 + i, 1)));
  const inicio = paraIso(meses[0]);
  const fim = paraIso(new Date(meses[11].getFullYear(), meses[11].getMonth() + 1, 0));
  const cria = pode(perfil, 'agenda', 'criar');
  const edita = pode(perfil, 'agenda', 'editar'); // as tags também
  const [tags, eventos] = await Promise.all([buscarTags(), consultarTudo((b) => b.from('eventos')
    .select('id, data, hora, titulo, local, tag_id, tags(cor)').gte('data', inicio).lte('data', fim).order('data').order('hora').order('id'))]);
  const criarNoDia = (data) => criar(data, tags, () => recarregar());
  const porDia = new Map();
  for (const e of eventos) porDia.set(e.data, [...(porDia.get(e.data) ?? []), e]);

  // Só as cores que aparecem no calendário; quem edita as tags vê todas.
  const usadas = new Set(eventos.map((e) => e.tag_id));
  const legenda = [...tags.filter((t) => edita || usadas.has(t.id)), ...(usadas.has(null) ? [{ nome: 'Sem tag' }] : [])];
  const anos = ano ? [ano - 1, ano, ano + 1] : [anoAtual, anoAtual + 1];
  el.innerHTML = html`${capa({
    titulo: ano ? `Agenda de ${ano}` : 'Agenda',
    desenho: 'agenda',
    acoes: cria && html`<button type="button" class="botao" data-criar>${icone('incluir')}Criar evento</button>`,
    depois: html`<div class="escolha">
      <a class="botao simples" href="#/agenda" ${ano ? '' : html`aria-current="true"`}>Próximos 12 meses</a>
      ${anos.map((a) => html`<a class="botao simples" href="#/agenda/${a}" ${a === ano ? html`aria-current="true"` : ''}>${a}</a>`)}</div>`,
  })}<div class="corpo">
    <ul class="legenda">${legenda.map((t) => html`<li><i class="${classeCor(t)}"></i>${t.nome}</li>`)}
      ${edita && html`<li><a class="botao simples" href="#/tags">${icone('editar')}Editar tags</a></li>`}</ul>
    <div class="ano">${meses.map((m) => mes(m, porDia, cria, !ano))}</div></div>`;

  const padrao = !ano || ano === anoAtual ? hoje() : inicio;
  el.querySelector('[data-criar]')?.addEventListener('click', () => criarNoDia(padrao));
  el.querySelector('.ano').addEventListener('click', (ev) => {
    const data = ev.target.closest('[data-dia]')?.dataset.dia;
    if (!data) return;
    if (porDia.has(data)) abrirDia(data, porDia.get(data), cria, criarNoDia);
    else criarNoDia(data);
  });
}
