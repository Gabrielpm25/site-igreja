// Montar a escala e a liturgia de um evento: as listas, com os botões do que a pessoa pode fazer,
// e as janelas que eles abrem. Usado na página do evento e nas abas Escalas e Liturgia.
import { html, avisar, explicar, janela, opcoes, dataCurta, horaCurta, semAcento } from '../base.js';
import { icone } from '../icones.js';
import { FUNCAO_DO_MOMENTO, FUNCOES, daEscala, naOrdem, ordem, quem, vazio } from '../pecas.js';
import { consultar, gravar, pode } from '../dados.js';
import { botaoDoItem, botaoExcluir, excluirItem, exigirTexto, ligarExcluir, salvarItem } from './cadastro.js';

const MOMENTOS = [
  ['recepcao', 'Recepção'], ['hino', 'Hino'], ['musica', 'Música especial'], ['oracao', 'Oração'],
  ['anuncio', 'Anúncios'], ['aniversariante', 'Aniversariantes'], ['pregacao', 'Mensagem'], ['outro', 'Outro'],
];

let ordenando = null; // evento em que as setas de mudar a ordem estão visíveis
const daParaOrdenar = ({ liturgia }, perfil) => liturgia.length > 1 && pode(perfil, 'liturgia', 'editar');

// O nome do tipo serve de nome do momento quando a pessoa não escreve outro.
const nomeDoTipo = (tipo) => (tipo === 'outro' ? '' : MOMENTOS.find(([id]) => id === tipo)[1]);

// --------------------------------------------------------- Campo da pessoa
// A pessoa é escolhida em uma lista para o nome ficar ligado ao login dela;
// é assim que o início sabe dizer "Você está na escala".

const OUTRO = 'outro';
const equipe = () => consultar((b) => b.rpc('equipe'));

// Pessoa da equipe com este nome, se houver uma só.
function acharPessoa(pessoas, nome) {
  const iguais = pessoas.filter((p) => semAcento(p.nome) === semAcento(nome));
  return iguais.length === 1 ? iguais[0] : null;
}

// `ninguem` é o texto da opção sem nome.
function campoPessoa(pessoas, i, ninguem) {
  const pessoa = pessoas.find((p) => p.id === i.perfil_id) ?? acharPessoa(pessoas, i.responsavel);
  return html`<label>Pessoa<select name="pessoa">${opcoes(
      [['', ninguem], ...pessoas.map((p) => [p.id, p.nome]), [OUTRO, 'Outra pessoa ou grupo']],
      pessoa?.id ?? (i.responsavel && OUTRO))}</select></label>
    <label>Quem?<input name="outraPessoa" autocapitalize="words" maxlength="120" required value="${pessoa ? '' : i.responsavel}" data-falta="Escreva o nome."></label>`;
}

function lerPessoa(form, pessoas) {
  const outra = form.pessoa.value === OUTRO ? exigirTexto(form.outraPessoa) : '';
  const escolhida = outra ? acharPessoa(pessoas, outra) : pessoas.find((p) => p.id === form.pessoa.value);
  return { responsavel: escolhida?.nome ?? outra, perfil_id: escolhida?.id ?? null };
}

// O campo de escrever só aparece quando a última opção da lista está escolhida.
function ligarOutro(lista, campo) {
  const ajustar = () => {
    campo.disabled = lista.value !== OUTRO;
    campo.closest('label').hidden = campo.disabled;
  };
  lista.addEventListener('change', ajustar);
  ajustar();
}

// ------------------------------------------------------------- Liturgia

async function editarMomento(evento, item, perfil, recarregar) {
  const pessoas = await equipe();
  const i = item ?? { momento: '', tipo: 'hino', horario: '', hino: '', musica: '', responsavel: '', observacoes: '' };
  janela({
    titulo: item ? 'Editar momento' : 'Incluir momento',
    botao: item ? 'Salvar alterações' : 'Incluir momento',
    corpo: html`
      <div class="dupla">
        <label>Tipo<select name="tipo">${opcoes(MOMENTOS, i.tipo)}</select></label>
        <label>Horário<input name="horario" type="time" value="${horaCurta(i.horario)}" data-falta="Informe um horário válido."></label>
      </div>
      <label>Nome do momento<input name="momento" maxlength="120" value="${i.momento === nomeDoTipo(i.tipo) ? '' : i.momento}"></label>
      <label data-hino>Número do hino<input name="hino" inputmode="numeric" pattern="[0-9]{1,4}" value="${i.hino}" data-falta="O hino é só o número, com até 4 algarismos."></label>
      <label data-musica>Música<input name="musica" maxlength="160" value="${i.musica}"></label>
      ${campoPessoa(pessoas, i, 'Ninguém')}
      <label>Observações<textarea name="observacoes" rows="2">${i.observacoes}</textarea></label>
      ${botaoExcluir(perfil, 'liturgia', item)}`,
    aoAbrir(form) {
      const ajustar = () => {
        const tipo = form.tipo.value;
        form.querySelector('[data-hino]').hidden = tipo !== 'hino';
        form.querySelector('[data-musica]').hidden = tipo !== 'musica';
        form.hino.disabled = tipo !== 'hino';
        form.momento.placeholder = nomeDoTipo(tipo) || 'Ex.: Batismo';
        const escalados = daEscala({ tipo, momento: form.momento.value || nomeDoTipo(tipo) }, evento.escalas);
        form.pessoa.options[0].text = escalados.length ? `${escalados.map((s) => s.responsavel).join(' e ')}, da escala`
          : FUNCAO_DO_MOMENTO[tipo] ? 'Quem estiver na escala' : 'Ninguém';
      };
      form.addEventListener('input', ajustar);
      ajustar();
      ligarOutro(form.pessoa, form.outraPessoa);
      ligarExcluir(form, 'liturgia', item, recarregar);
    },
    async salvar(form) {
      const tipo = form.tipo.value;
      const dados = {
        tipo,
        momento: form.momento.value.trim() || nomeDoTipo(tipo),
        horario: form.horario.value || null,
        hino: tipo === 'hino' ? form.hino.value.trim() : '',
        musica: tipo === 'musica' ? form.musica.value.trim() : '',
        ...lerPessoa(form, pessoas),
        observacoes: form.observacoes.value.trim(),
      };
      if (!dados.momento) throw new Error('Informe o nome do momento.');
      if (!item) {
        dados.evento_id = evento.id;
        dados.ordem = Math.max(0, ...evento.liturgia.map((l) => l.ordem)) + 1;
      }
      await salvarItem('liturgia', item, dados);
      avisar(item ? 'Alterações salvas' : 'Momento incluído');
      recarregar();
    },
  });
}

async function mover(evento, id, passo) {
  const lista = [...evento.liturgia];
  const de = lista.findIndex((l) => l.id === id);
  const para = de + passo;
  if (de < 0 || para < 0 || para >= lista.length) return;
  [lista[de], lista[para]] = [lista[para], lista[de]];
  // Renumera tudo, mas grava só o que mudou de lugar.
  for (const [n, item] of lista.entries()) {
    if (item.ordem !== n + 1) await gravar((b) => b.from('liturgia').update({ ordem: n + 1 }).eq('id', item.id));
  }
}

const botoesMomento = (perfil, l, i, evento) => (ordenando === evento.id && daParaOrdenar(evento, perfil) ? html`<div class="mover">
    <button type="button" class="lapis" data-mover="-1" data-id="${l.id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir ${l.momento}">${icone('subir')}</button>
    <button type="button" class="lapis" data-mover="1" data-id="${l.id}" ${i === evento.liturgia.length - 1 ? 'disabled' : ''} aria-label="Descer ${l.momento}">${icone('descer')}</button></div>`
  : botaoDoItem(perfil, 'liturgia', l, l.momento, html`data-momento="${l.id}"`));

// --------------------------------------------------------------- Escala

async function editarEscala(evento, item, perfil, recarregar) {
  const pessoas = await equipe();
  const i = item ?? { funcao: '', responsavel: '', observacoes: '' };
  const funcao = FUNCOES.find((f) => semAcento(f) === semAcento(i.funcao)) ?? (i.funcao && OUTRO);
  janela({
    titulo: item ? 'Editar escala' : 'Escalar pessoa',
    botao: item ? 'Salvar alterações' : 'Escalar pessoa',
    corpo: html`
      <label>Função<select name="funcao" required data-falta="Escolha a função.">${opcoes(
        [['', 'Escolha'], ...FUNCOES.map((f) => [f, f]), [OUTRO, 'Outra função']], funcao)}</select></label>
      <label>Qual função?<input name="outraFuncao" maxlength="80" required value="${funcao === OUTRO ? i.funcao : ''}" data-falta="Escreva a função."></label>
      ${campoPessoa(pessoas, i, 'Em aberto')}
      <label>Observações<textarea name="observacoes" rows="2">${i.observacoes}</textarea></label>
      ${botaoExcluir(perfil, 'escalas', item)}`,
    aoAbrir(form) {
      ligarOutro(form.funcao, form.outraFuncao);
      ligarOutro(form.pessoa, form.outraPessoa);
      ligarExcluir(form, 'escalas', item, recarregar);
    },
    async salvar(form) {
      const dados = {
        funcao: form.funcao.value === OUTRO ? exigirTexto(form.outraFuncao) : form.funcao.value,
        ...lerPessoa(form, pessoas),
        observacoes: form.observacoes.value.trim(),
      };
      if (!item) dados.evento_id = evento.id;
      await salvarItem('escalas', item, dados);
      avisar(item ? 'Alterações salvas' : 'Escala salva');
      recarregar();
    },
  });
}

const itemEscala = (s, perfil) => html`<li>
  <div><span>${s.funcao}</span>${s.responsavel ? html`<strong>${quem(s, perfil)}</strong>`
    : html`<strong class="aberto">Em aberto</strong>`}
    ${s.observacoes && html`<em>${s.observacoes}</em>`}</div>
  ${botaoDoItem(perfil, 'escalas', s, s.funcao, html`data-escala="${s.id}"`)}</li>`;

// ------------------------------------------------ Copiar de outro evento

async function copiar(evento, tabela, recarregar) {
  const anteriores = await consultar((b) => b.from('eventos').select(`id, data, titulo, ${tabela}!inner(*)`)
    .neq('id', evento.id).lte('data', evento.data).order('data', { ascending: false }).limit(15));
  if (!anteriores.length) {
    avisar(tabela === 'liturgia' ? 'Ainda não há liturgia anterior para copiar' : 'Ainda não há escala anterior para copiar');
    return;
  }
  const escala = tabela === 'escalas';
  // Já sugere o último evento do mesmo tipo: um culto copia do culto, não da reunião.
  const sugerido = anteriores.find((e) => semAcento(e.titulo) === semAcento(evento.titulo)) ?? anteriores[0];
  janela({
    titulo: escala ? 'Copiar escala' : 'Copiar liturgia',
    botao: 'Copiar',
    corpo: html`<label>Copiar de<select name="origem">${opcoes(
      anteriores.map((e) => [e.id, `${dataCurta(e.data)}, ${e.titulo}`]), sugerido.id)}</select></label>
      <label class="opcao"><input type="checkbox" name="nomes"><span>Copiar também os nomes das pessoas</span></label>
      ${!escala && html`<p class="dica">Hinos e músicas ficam em branco.</p>`}`,
    async salvar(form) {
      const itens = anteriores.find((e) => e.id === form.origem.value)[tabela];
      const nomes = form.nomes.checked;
      const novos = itens.map((x) => ({
        evento_id: evento.id, responsavel: nomes ? x.responsavel : '', perfil_id: nomes ? x.perfil_id : null,
        ...(escala ? { funcao: x.funcao } : { ordem: x.ordem, horario: x.horario, momento: x.momento, tipo: x.tipo }),
      }));
      await gravar((b) => b.from(tabela).insert(novos));
      avisar(escala ? 'Escala copiada' : 'Liturgia copiada');
      recarregar();
    },
  });
}

// ------------------------------------------------- As listas e os botões

const PARTES = {
  escalas: {
    vazia: 'Ainda sem escala',
    lista: (evento, perfil) => html`<ul class="lista escalados">${naOrdem(evento.escalas).map((s) => itemEscala(s, perfil))}</ul>`,
    incluir: (tipo) => html`<button type="button" class="botao ${tipo}" data-escala="">${icone('incluir')}Escalar pessoa</button>`,
  },
  liturgia: {
    vazia: 'Ainda sem liturgia',
    lista: (evento, perfil) => ordem(evento, perfil, (l, i) => botoesMomento(perfil, l, i, evento)),
    incluir: (tipo) => html`<button type="button" class="botao ${tipo}" data-momento="">${icone('incluir')}Incluir momento</button>`,
  },
};
export const botaoIncluirNa = (parte, tipo = '') => PARTES[parte].incluir(tipo);

// `parte` é 'escalas' ou 'liturgia', e `fim`, um botão a mais, da tela que chama.
export function montagem(parte, evento, perfil, fim) {
  const itens = evento[parte];
  const cria = pode(perfil, parte, 'criar');
  const ordena = parte === 'liturgia' && daParaOrdenar(evento, perfil);
  return html`${itens.length ? PARTES[parte].lista(evento, perfil) : vazio(parte, PARTES[parte].vazia)}
    <div class="acoes">${ordena && ordenando === evento.id
      ? html`<button type="button" class="botao simples" data-ordenar>${icone('sim')}Pronto</button>`
      : html`${cria && botaoIncluirNa(parte)}
        ${ordena && html`<button type="button" class="botao simples" data-ordenar>${icone('ordenar')}Mudar a ordem</button>`}
        ${cria && !itens.length && html`<button type="button" class="botao simples" data-copiar="${parte}">${icone('copiar')}Copiar de outro evento</button>`}
        ${fim}`}</div>`;
}

// Liga os botões acima. `eventoDe` recebe o botão tocado e devolve o evento dele; `daTela` são os
// botões da própria tela, pelo nome do atributo data-.
export function ligarMontagem(el, { perfil, recarregar, eventoDe, daTela = {} }) {
  const agir = async (botao) => {
    const { dataset } = botao;
    const evento = eventoDe(botao);
    const proprio = Object.keys(daTela).find((nome) => nome in dataset);
    if (proprio) await daTela[proprio](evento);
    else if ('ordenar' in dataset) {
      ordenando = ordenando === evento.id ? null : evento.id;
      await recarregar();
    } else if ('mover' in dataset) {
      // Trava os outros botões para dois toques rápidos não embaralharem a ordem.
      for (const b of el.querySelectorAll('[data-mover]')) b.disabled = true;
      try { await mover(evento, dataset.id, Number(dataset.mover)); } finally { await recarregar(); }
    } else if ('copiar' in dataset) await copiar(evento, dataset.copiar, recarregar);
    else if ('momento' in dataset) await editarMomento(evento, evento.liturgia.find((l) => l.id === dataset.momento), perfil, recarregar);
    else if ('escala' in dataset) await editarEscala(evento, evento.escalas.find((s) => s.id === dataset.escala), perfil, recarregar);
    else if ('lixeira' in dataset) excluirItem(dataset.lixeira, evento[dataset.lixeira].find((x) => x.id === dataset.id), recarregar);
  };
  let ocupado = false; // desativar o botão tiraria o foco dele
  el.addEventListener('click', async (ev) => {
    const botao = ev.target.closest('button');
    if (!botao || ocupado) return;
    ocupado = true;
    try {
      await agir(botao);
    } catch (erro) {
      avisar(explicar(erro));
    } finally {
      ocupado = false;
    }
  });
}
