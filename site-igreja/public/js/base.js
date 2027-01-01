// Peças usadas por todas as telas: HTML seguro, avisos e formulários.

class Html {
  constructor(texto) { this.texto = texto; }
  toString() { return this.texto; }
}

const escapar = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const paraTexto = (v) => {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Html) return v.texto;
  if (Array.isArray(v)) return v.map(paraTexto).join('');
  return escapar(v);
};

// Todo valor entre ${} é escapado, a não ser que venha de outro html``.
export const html = (partes, ...valores) =>
  new Html(partes.reduce((s, parte, i) => s + paraTexto(valores[i - 1]) + parte));

// Os erros previstos já trazem a explicação em português. Os outros são falhas do
// site: o detalhe vai para o console, e a pessoa vê um texto que ela entende.
export function explicar(erro) {
  if (erro.constructor === Error) return erro.message;
  console.error(erro);
  return 'Algo deu errado. Tente de novo.';
}

let relogio;
export function avisar(mensagem) {
  const el = document.getElementById('aviso');
  el.textContent = mensagem;
  el.hidePopover?.();
  el.showPopover?.(); // de novo, para ficar por cima de uma janela aberta
  el.classList.add('visivel');
  clearTimeout(relogio);
  relogio = setTimeout(() => el.classList.remove('visivel'), 4000);
}

// Copia o texto; se o navegador não deixar, seleciona o elemento que o mostra.
export async function copiar(texto, elemento, mensagem) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(mensagem);
  } catch {
    getSelection().selectAllChildren(elemento);
    avisar('Texto selecionado. Copie com Ctrl+C');
  }
}

// Abre uma janela com um <form>. `salvar` recebe o formulário e pode lançar um
// erro, que aparece dentro da janela sem perder o que foi digitado.
export function janela({ titulo, corpo, botao, perigo = false, salvar, aoAbrir }) {
  const el = document.createElement('dialog');
  el.setAttribute('aria-labelledby', 'janela-titulo');
  el.innerHTML = html`<form novalidate>
    <h2 id="janela-titulo">${titulo}</h2>
    ${corpo}
    <div class="acoes">
      <p class="erro" role="alert" hidden></p>
      <button type="button" class="botao simples" data-fechar>${salvar ? 'Cancelar' : 'Fechar'}</button>
      ${salvar && html`<button class="botao ${perigo ? 'perigo' : ''}">${botao}</button>`}
    </div>
  </form>`;
  const form = el.querySelector('form');
  el.querySelector('[data-fechar]').addEventListener('click', () => el.close());
  el.addEventListener('close', () => el.remove());
  enviarFormulario(form, async () => {
    if (salvar) await salvar(form);
    el.close();
  });
  document.body.append(el);
  aoAbrir?.(form);
  el.showModal();
  // Em uma janela que rola, o navegador deixa o foco na rolagem. Quem inclui já começa a escrever.
  if (document.activeElement === form) form.querySelector('input,select,textarea,button')?.focus();
}

// Trata envio, botão ocupado e mensagem de erro de qualquer formulário.
export function enviarFormulario(form, enviar) {
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const erro = form.querySelector('[role=alert]');
    const botao = form.querySelector('button:not([type=button])');
    erro.hidden = true;
    const invalido = form.querySelector(':invalid:not(fieldset)');
    if (invalido) {
      erro.textContent = invalido.dataset.falta || invalido.validationMessage;
      erro.hidden = false;
      const fechado = invalido.closest('details:not([open])');
      if (fechado) fechado.open = true;
      invalido.focus();
      return;
    }
    if (botao) botao.disabled = true;
    try {
      await enviar();
    } catch (e) {
      erro.textContent = explicar(e);
      erro.hidden = false;
    } finally {
      if (botao) botao.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- Datas
// No banco a data é um texto "2027-01-02". Montar a data pelas partes evita
// que o fuso horário mude o dia.

const dois = (n) => String(n).padStart(2, '0');
export const paraData = (iso) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const paraIso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export const hoje = () => paraIso(new Date());
export const somarDias = (iso, dias) => {
  const d = paraData(iso);
  d.setDate(d.getDate() + dias);
  return paraIso(d);
};

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
export const dataLonga = (iso) => maiuscula(paraData(iso).toLocaleDateString('pt-BR',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
export const dataCurta = (iso) => maiuscula(paraData(iso).toLocaleDateString('pt-BR',
  { weekday: 'long', day: '2-digit', month: '2-digit' }));
// Com espaços fixos, para "2 de janeiro" não se partir em duas linhas.
export const diaEMes = (iso) => paraData(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }).replaceAll(' ', '\u00a0');
export const diaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// O ano da data, só quando não é o atual; no ano atual ele não faz falta.
export const outroAno = (iso) => (iso.slice(0, 4) === hoje().slice(0, 4) ? '' : iso.slice(0, 4));
export const horaCurta = (hora) => (hora ? hora.slice(0, 5) : '');

// Junta os itens de cada data: [['2027-01-02', [item, item]], ...]
export const porData = (itens) => [...new Set(itens.map((i) => i.data))]
  .map((data) => [data, itens.filter((i) => i.data === data)]);

// "Pr. Marcos Almeida" vira "Pr. Marcos", e "Ana Souza" vira "Ana".
export const primeiroNome = (nome) =>
  nome.trim().match(/^(?:(?:\S+\.|pastor|irm[ãa]o?|dona|seu)\s+)?\S+/i)[0];

export const semAcento = (t) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

// "Escalas, Liturgia e Visitantes"
export const emLista = (nomes) => new Intl.ListFormat('pt-BR').format(nomes);

export const opcoes = (lista, atual) => html`${lista.map(([valor, nome]) =>
  html`<option value="${valor}" ${valor === atual ? 'selected' : ''}>${nome}</option>`)}`;
