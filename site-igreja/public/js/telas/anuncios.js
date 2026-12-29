import { html, hoje, somarDias, diaMes, outroAno } from '../base.js';
import { consultar, consultarTudo, pode, podeAlgo } from '../dados.js';
import { capa, botaoIncluir, vazio, recolhido } from '../pecas.js';
import { abrirCadastro, botaoDoItem, exigirTexto, ligarLista } from './cadastro.js';

const TODOS = 'Toda a igreja';
// A planilha antiga escrevia "Toda igreja".
const paraTodos = (destino) => /^(toda( a)? igreja)?$/i.test(destino.trim());

// Anúncios ativos que valem em pelo menos um dia do período.
export const anunciosDoPeriodo = (inicio, fim) => consultar((b) => b.from('anuncios').select('*').eq('ativo', true)
  .lte('data_inicial', fim).gte('data_final', inicio).order('data_inicial').order('titulo'));

const data = (iso) => [diaMes(iso), outroAno(iso)].filter(Boolean).join('/');

// As datas dizem quando o anúncio aparece, não quando o evento acontece: só interessam a quem cuida
// dos anúncios. `botoes` recebe o anúncio e devolve os botões dessa pessoa.
export const mural = (anuncios, botoes, nivel = 3) => html`<div class="mural">${anuncios.map((a) => html`<article class="bilhete">
  <h${nivel}>${a.titulo}</h${nivel}>${a.mensagem && html`<p>${a.mensagem}</p>`}
  ${!paraTodos(a.destino) && html`<span class="etiqueta">${a.destino}</span>`}
  ${botoes && html`<footer><span>Aparece de ${data(a.data_inicial)} a ${data(a.data_final)}</span>${botoes(a)}</footer>`}
</article>`)}</div>`;

function abrir(item, perfil, recarregar) {
  const a = item ?? { titulo: '', mensagem: '', destino: TODOS, data_inicial: hoje(), data_final: somarDias(hoje(), 6), ativo: true };
  abrirCadastro({
    tabela: 'anuncios', item, nome: 'anúncio', perfil, recarregar,
    campos: html`
      <label>Título<input name="titulo" maxlength="160" required value="${a.titulo}" data-falta="Informe o título."></label>
      <label>Mensagem<textarea name="mensagem" rows="3">${a.mensagem}</textarea></label>
      <label>Para quem<input name="destino" maxlength="120" value="${a.destino}"></label>
      <div class="dupla">
        <label>Mostrar de<input name="inicio" type="date" min="2000-01-01" max="2100-12-31" required value="${a.data_inicial}" data-falta="Informe a data inicial."></label>
        <label>Até<input name="fim" type="date" min="2000-01-01" max="2100-12-31" required value="${a.data_final}" data-falta="Informe a data final."></label>
      </div>
      <label class="opcao"><input type="checkbox" name="ativo" ${a.ativo ? 'checked' : ''}>
        <span>Mostrar este anúncio</span></label>`,
    ler(form) {
      if (form.fim.value < form.inicio.value) throw new Error('A data final não pode vir antes da inicial.');
      return {
        titulo: exigirTexto(form.titulo), mensagem: form.mensagem.value.trim(), destino: form.destino.value.trim(),
        data_inicial: form.inicio.value, data_final: form.fim.value, ativo: form.ativo.checked,
      };
    },
  });
}

export async function montar(el, { perfil, recarregar }) {
  const dia = hoje();
  const limite = somarDias(dia, 6);
  const cuida = podeAlgo(perfil, 'anuncios');
  const [atuais, encerrados] = await Promise.all([
    cuida ? consultarTudo((b) => b.from('anuncios').select('*').gte('data_final', dia).order('data_inicial').order('titulo').order('id'))
      : anunciosDoPeriodo(dia, limite),
    cuida ? consultar((b) => b.from('anuncios').select('*').lt('data_final', dia).order('data_final', { ascending: false }).limit(30)) : [],
  ]);
  const daSemana = atuais.filter((a) => a.ativo && a.data_inicial <= limite);
  const quadro = (itens) => mural(itens, cuida && ((a) => botaoDoItem(perfil, 'anuncios', a, a.titulo)), 2);
  const grupo = (titulo, itens) => recolhido(titulo, itens.length, quadro(itens));

  el.innerHTML = html`${capa({
    titulo: 'Anúncios', desenho: 'anuncios', acoes: pode(perfil, 'anuncios', 'criar') && botaoIncluir('Incluir anúncio'),
  })}
    <div class="corpo">${daSemana.length ? quadro(daSemana) : vazio('anuncios', 'Nenhum anúncio nos próximos 7 dias')}
      ${grupo('Aparecem depois', atuais.filter((a) => a.ativo && a.data_inicial > limite))}
      ${grupo('Escondidos', atuais.filter((a) => !a.ativo))}
      ${grupo('Encerrados', encerrados)}</div>`;
  ligarLista(el, [...atuais, ...encerrados], (item) => abrir(item, perfil, recarregar), recarregar);
}
