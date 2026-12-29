import { html, hoje, porData, semAcento } from '../base.js';
import { consultarTudo, podeEditar } from '../dados.js';
import { capa, botaoIncluir, campoBusca, lapis, jornada, vazio } from '../pecas.js';
import { abrirCadastro, exigirTexto, ligarLista } from './cadastro.js';

function abrir(item, recarregar) {
  const v = item ?? { nome: '', data: hoje(), origem: '', contato: '', observacoes: '' };
  abrirCadastro({
    tabela: 'visitantes', item, nome: 'visitante', recarregar,
    campos: html`
      <label>Nome<input name="nome" maxlength="120" required value="${v.nome}" data-falta="Informe o nome."></label>
      <label>Data da visita<input name="data" type="date" required value="${v.data}" data-falta="Informe a data da visita."></label>
      <label>De onde veio<input name="origem" maxlength="160" value="${v.origem}" placeholder="Ex.: Bairro Centro"></label>
      <label>Contato<input name="contato" maxlength="160" value="${v.contato}" aria-describedby="regra-contato"></label>
      <p class="dica" id="regra-contato">Só com a permissão da pessoa.</p>
      <label>Observações<textarea name="observacoes" rows="2">${v.observacoes}</textarea></label>`,
    ler: (form) => ({
      nome: exigirTexto(form.nome), data: form.data.value, origem: form.origem.value.trim(),
      contato: form.contato.value.trim(), observacoes: form.observacoes.value.trim(),
    }),
  });
}

export async function montar(el, { perfil, recarregar }) {
  const visitantes = await consultarTudo((b) => b.from('visitantes').select('*')
    .order('data', { ascending: false }).order('nome').order('id'));
  const edita = podeEditar(perfil, 'visitantes');
  el.innerHTML = html`${capa({
    titulo: 'Visitantes', desenho: 'visitantes', acoes: edita && botaoIncluir('Incluir visitante'),
    depois: visitantes.length > 0 && campoBusca('Buscar nome ou lugar'),
  })}<div class="corpo" data-dias></div>`;

  const dias = el.querySelector('[data-dias]');
  const linha = (v) => html`<li><div><strong>${v.nome}</strong>${v.origem && html`<span>${v.origem}</span>`}
      ${v.contato && html`<span>${v.contato}</span>`}${v.observacoes && html`<em>${v.observacoes}</em>`}</div>
    ${edita && lapis(html`data-item="${v.id}"`, v.nome)}</li>`;
  const mostrar = (busca) => {
    const achados = visitantes.filter((v) => semAcento(`${v.nome} ${v.origem}`).includes(semAcento(busca)));
    dias.innerHTML = achados.length
      ? html`${porData(achados).map(([data, doDia]) => jornada(data, html`<ul class="lista">${doDia.map(linha)}</ul>`))}`
      : vazio('visitantes', visitantes.length ? 'Ninguém encontrado' : 'Nenhum visitante ainda');
  };
  mostrar('');
  el.querySelector('[type=search]')?.addEventListener('input', (ev) => mostrar(ev.target.value));
  ligarLista(el, visitantes, (item) => abrir(item, recarregar));
}
