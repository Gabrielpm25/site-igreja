// Contas de datas, nomes e escalas, sem abrir o site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const js = (arquivo) => import(resolve(process.env.SITE ?? `${import.meta.dirname}/../../site-igreja`, 'public/js', arquivo));
const { html, primeiroNome, somarDias, diasEntre, porData } = await js('base.js');
const { datasDaRepeticao, vezNoMes } = await js('telas/agenda.js');
const { noPeriodo } = await js('telas/aniversariantes.js');
const { daEscala, equipe, naOrdem, participo, souEu } = await js('pecas.js');

test('Repetição semanal e quinzenal vai até a data final', () => {
  const semanas = datasDaRepeticao('2027-01-02', '7', '2027-12-31');
  assert.equal(semanas.length, 52);
  assert.equal(semanas.at(-1), '2027-12-25');
  assert.deepEqual(datasDaRepeticao('2027-01-06', '14', '2027-02-05'), ['2027-01-06', '2027-01-20', '2027-02-03']);
  assert.deepEqual(datasDaRepeticao('2027-01-06', '', '2027-02-05'), ['2027-01-06']);
});

test('Repetição mensal cai na mesma semana e no mesmo dia', () => {
  assert.deepEqual(datasDaRepeticao('2027-01-02', 'mes', '2027-04-30'), ['2027-01-02', '2027-02-06', '2027-03-06', '2027-04-03']);
  // Mês sem o quinto sábado fica de fora.
  assert.deepEqual(datasDaRepeticao('2027-01-30', 'mes', '2027-07-31'), ['2027-01-30', '2027-05-29', '2027-07-31']);
  // Passa pela virada do ano.
  assert.deepEqual(datasDaRepeticao('2026-12-13', 'mes', '2027-02-28'), ['2026-12-13', '2027-01-10', '2027-02-14']);
});

test('"Todo mês" explica a data escolhida', () => {
  assert.equal(vezNoMes('2027-01-02'), 'no 1º sábado');
  assert.equal(vezNoMes('2027-01-13'), 'na 2ª quarta');
  assert.equal(vezNoMes('2027-01-31'), 'no 5º domingo');
});

test('Aniversários: virada do ano, 29 de fevereiro e quem não quer anúncio', () => {
  const pessoas = [
    { nome: 'Dezembro', dia: 30, mes: 12, mostrar: true }, { nome: 'Janeiro', dia: 2, mes: 1, mostrar: true },
    { nome: 'Bissexto', dia: 29, mes: 2, mostrar: true }, { nome: 'Discreto', dia: 1, mes: 1, mostrar: false },
  ];
  const nomes = (de, ate) => noPeriodo(pessoas, de, ate).map((p) => `${p.nome} ${p.data}`);
  assert.deepEqual(nomes('2026-12-28', '2027-01-03'), ['Dezembro 2026-12-30', 'Janeiro 2027-01-02']);
  assert.deepEqual(nomes('2027-02-25', '2027-03-02'), ['Bissexto 2027-02-28']);
  assert.deepEqual(nomes('2028-02-25', '2028-03-02'), ['Bissexto 2028-02-29']);
});

test('Datas e nomes', () => {
  assert.equal(somarDias('2026-12-28', 6), '2027-01-03');
  assert.equal(somarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(diasEntre('2026-12-30', '2027-01-02'), 3);
  assert.equal(diasEntre('2027-01-02', '2026-12-30'), -3);
  assert.deepEqual(porData([{ data: 'a', n: 1 }, { data: 'b', n: 2 }, { data: 'a', n: 3 }]).map(([d, i]) => [d, i.length]), [['a', 2], ['b', 1]]);
  assert.equal(primeiroNome('Pr. Marcos Almeida'), 'Pr. Marcos');
  assert.equal(primeiroNome('  Ana Souza '), 'Ana');
  assert.equal(primeiroNome('Irmã Lourdes Campos'), 'Irmã Lourdes');
});

test('Escala: ordem do culto e quem sou eu', () => {
  const s = (funcao, responsavel, perfil_id = null) => ({ funcao, responsavel, perfil_id });
  const lista = [s('Som', 'B'), s('Diácono', 'C'), s('pregador', 'D'), s('Dirigente', 'E'), s('Som', 'A')];
  assert.deepEqual(naOrdem(lista).map((x) => x.responsavel), ['E', 'D', 'A', 'B', 'C']);
  const eu = { id: '1', nome: 'Rute Carvalho' };
  assert.equal(souEu(s('Som', 'Outro nome', '1'), eu), true);
  assert.equal(souEu(s('Som', 'rute carvalho '), eu), true);
  assert.equal(souEu(s('Som', 'Rute Carvalho', '2'), eu), false); // outra pessoa com o mesmo nome
  assert.equal(souEu(s('Som', ''), eu), false);
});

test('Liturgia sem nome usa o da escala, e quem tem um momento também participa', () => {
  const s = (funcao, responsavel) => ({ funcao, responsavel, perfil_id: null });
  const l = (momento, tipo, responsavel = '') => ({ momento, tipo, responsavel, perfil_id: null });
  const escalas = [s('Pregador', 'Pr. Marcos'), s('Recepção', 'Ana'), s('Recepção', 'Rute Carvalho'), s('Louvor', 'Coral'), s('Som', '')];
  const nomes = (momento) => daEscala(momento, escalas).map((x) => x.responsavel);
  assert.deepEqual(nomes(l('Estudo da Bíblia', 'pregacao')), ['Pr. Marcos']);
  assert.deepEqual(nomes(l('Boas-vindas', 'recepcao')), ['Ana', 'Rute Carvalho']);
  assert.deepEqual(nomes(l('louvor', 'musica')), ['Coral']);
  assert.deepEqual(nomes(l('Som', 'outro')), [], 'função ainda em aberto');
  assert.deepEqual(nomes(l('Oração', 'oracao')), []);

  const rute = { id: '1', nome: 'Rute Carvalho' };
  const minha = l('Oração', 'oracao', 'Rute Carvalho');
  assert.equal(participo({ escalas: [], liturgia: [minha] }, rute), true);
  assert.equal(participo({ escalas: [s('Som', 'Ana')], liturgia: [l('Oração', 'oracao', 'Ana')] }, rute), false);
  const lido = (evento) => String(equipe(evento, rute) || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(lido({ escalas, liturgia: [minha, minha, l('Boas-vindas', 'recepcao', 'Rute Carvalho'), l('Hino', 'hino', 'Ana')] }),
    'Pregador Pr. Marcos Recepção Ana Você Louvor Coral Som Em aberto Oração Você');
  assert.equal(lido({ escalas: [], liturgia: [l('Hino', 'hino', 'Ana')] }), '');
});

test('O que a pessoa digita nunca vira código na página', () => {
  assert.equal(String(html`<p>${'<img src=x onerror=alert(1)>"\''}</p>`), '<p>&#60;img src=x onerror=alert(1)&#62;&#34;&#39;</p>');
  assert.equal(String(html`${['a', html`<b>${'&'}</b>`, null, false, 0]}`), 'a<b>&#38;</b>0');
});
