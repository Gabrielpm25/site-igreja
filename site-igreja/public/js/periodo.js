// Calendário para escolher um dia ou um período: um toque marca o dia, o
// segundo toque fecha o período, e um terceiro começa de novo.
import { html, janela, MESES, SEMANA, hoje, paraData, paraIso, dataLonga, diaMes } from './base.js';
import { icone } from './icones.js';

export const nomePeriodo = ([inicio, fim]) => (inicio === fim ? diaMes(inicio) : `${diaMes(inicio)} a ${diaMes(fim)}`);

export function escolherPeriodo(atual, aoEscolher) {
  let [inicio, fim] = atual ?? [null, null];
  const base = paraData(inicio ?? hoje());
  let ano = base.getFullYear();
  let mes = base.getMonth();

  janela({
    titulo: 'Escolher datas',
    botao: 'Ver',
    corpo: html`<p class="dica">Toque no dia. Para um período, toque também no último dia.</p><div class="calendario">
      <div class="calendario-topo">
        <button type="button" class="botao simples" data-passo="-1" aria-label="Mês anterior">${icone('anterior')}</button>
        <strong aria-live="polite"></strong>
        <button type="button" class="botao simples" data-passo="1" aria-label="Próximo mês">${icone('proximo')}</button>
      </div>
      <div class="dias"></div></div>`,
    aoAbrir(form) {
      const dias = form.querySelector('.dias');
      const ver = form.querySelector('.acoes .botao:not(.simples)');

      const marcar = () => {
        const ultimo = fim ?? inicio;
        for (const b of dias.querySelectorAll('[data-dia]')) {
          const d = b.dataset.dia;
          const ponta = d === inicio || d === ultimo;
          b.classList.toggle('ponta', ponta);
          b.classList.toggle('comeco', d === inicio && inicio !== ultimo);
          b.classList.toggle('final', d === ultimo && inicio !== ultimo);
          b.classList.toggle('meio', Boolean(inicio) && d > inicio && d < ultimo);
          b.setAttribute('aria-pressed', String(Boolean(inicio) && d >= inicio && d <= ultimo));
        }
        ver.disabled = !inicio;
        ver.textContent = inicio ? `Ver ${nomePeriodo([inicio, ultimo])}` : 'Ver';
      };
      const desenhar = () => {
        form.querySelector('.calendario-topo strong').textContent = `${MESES[mes]} de ${ano}`;
        const vazios = new Date(ano, mes, 1).getDay();
        const total = new Date(ano, mes + 1, 0).getDate();
        dias.innerHTML = html`${SEMANA.map((d) => html`<span class="semana" aria-hidden="true">${d}</span>`)}
          ${Array.from({ length: vazios }, () => html`<span></span>`)}
          ${Array.from({ length: total }, (_, i) => {
            const d = paraIso(new Date(ano, mes, i + 1));
            return html`<button type="button" class="dia ${d === hoje() ? 'hoje' : ''}" data-dia="${d}" aria-label="${dataLonga(d)}">${i + 1}</button>`;
          })}`;
        marcar();
      };

      form.querySelector('.calendario').addEventListener('click', (ev) => {
        const { passo, dia } = ev.target.closest('button')?.dataset ?? {};
        if (passo) {
          const novo = new Date(ano, mes + Number(passo), 1);
          ano = novo.getFullYear();
          mes = novo.getMonth();
          desenhar();
        } else if (dia) {
          if (!inicio || fim) [inicio, fim] = [dia, null];
          else [inicio, fim] = dia < inicio ? [dia, inicio] : [inicio, dia];
          marcar();
        }
      });
      desenhar();
    },
    async salvar() { aoEscolher([inicio, fim ?? inicio]); },
  });
}
