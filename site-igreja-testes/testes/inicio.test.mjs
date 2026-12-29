// A tela de início: o que acontece no dia ou no período e se a pessoa está na escala.
// O relógio do navegador fica parado em uma data só deste teste.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { CELULAR, abrirJanela, criarPessoa, entrar, erros, gravou, ir, limparAno, passo, quantos, redesenhou, rolagemLateral, servidor, texto, textos } from './apoio.mjs';

const ANO = 2033;
const SEGUNDA = '2033-11-28T16:00:00Z'; // 28/11/2033, segunda-feira
let p, eu;

before(async () => {
  await limparAno(ANO);
  eu = await criarPessoa('Dona Início');
  const tags = await gravou(servidor.from('tags').select('id, nome'));
  const tag = (nome) => tags.find((t) => t.nome === nome)?.id ?? null;
  const ev = (data, hora, titulo, nomeTag) => ({ data: `${ANO}-${data}`, hora, titulo, tag_id: tag(nomeTag) });
  const e = await gravou(servidor.from('eventos').insert([
    ev('11-28', '19:30', 'Reunião de oração', 'Reunião'), ev('12-03', '16:00', 'Culto jovem', 'Culto'), ev('12-03', '10:30', 'Culto divino', 'Culto'),
    ev('12-10', '10:30', 'Culto divino', 'Culto'), ev('12-17', '10:30', 'Culto divino', 'Culto'), ev('12-20', null, 'Mutirão', null),
    ev('12-24', '10:30', 'Culto divino', 'Culto'),
  ]).select());
  const s = (i, funcao, responsavel, perfil_id = null) => ({ evento_id: e[i].id, funcao, responsavel, perfil_id });
  const l = (i, ordem, horario, momento, tipo, resto = {}) => ({ evento_id: e[i].id, ordem, horario, momento, tipo, hino: '', responsavel: '', perfil_id: null, ...resto });
  await gravou(servidor.from('escalas').insert([
    s(2, 'Som', 'Lucas'), s(2, 'Mídia', eu.nome, eu.id), s(2, 'Pregador', 'Pr. Marcos'), s(2, 'Recepção', ''),
    s(3, 'Som', 'Ana'), s(6, 'Som', 'Ana'), s(4, 'Som', 'dona início'), // sem ligação com o login, só o nome
  ]));
  await gravou(servidor.from('liturgia').insert([
    l(2, 3, '11:00', 'Mensagem', 'pregacao'), l(2, 1, '10:30', 'Abertura', 'hino', { hino: '501' }), l(2, 2, '10:40', 'Oração', 'oracao', { responsavel: eu.nome, perfil_id: eu.id }),
    l(3, 1, '10:40', 'Oração', 'oracao', { responsavel: eu.nome, perfil_id: eu.id }), // está só na liturgia
  ]));
  await gravou(servidor.from('anuncios').insert({ titulo: 'Aviso do início', mensagem: 'Sábado às 16h', data_inicial: `${ANO}-12-01`, data_final: `${ANO}-12-03` }));
  p = await entrar(eu, { agora: SEGUNDA });
});

const pronto = () => p.waitForSelector('[data-resultado]:not([aria-busy])');
const escolher = async (periodo) => { await p.click(`[data-periodo="${periodo}"]`); await pronto(); };
const tocar = (dia) => p.click(`.calendario [data-dia="${ANO}-${dia}"]`);
const titulo = () => texto(p, 'h1');
const resposta = async () => (await quantos(p, '.resposta') ? texto(p, '.resposta') : null);

passo('Abre nos próximos 7 dias', async () => {
  assert.equal(await texto(p, '.ola'), 'Olá, Dona Início');
  assert.equal(await titulo(), 'Programação de 28 de novembro a 4 de dezembro');
  assert.equal(await resposta(), 'Você está na escala: 03/12');
  assert.deepEqual(await textos(p, '.escolha .botao'), ['Hoje', 'Sábado, 03/12', '7 dias', '15 dias', '30 dias', 'Escolher datas']);
  assert.equal(await p.getAttribute('[data-periodo="7"]', 'aria-pressed'), 'true');
  assert.deepEqual(await textos(p, '.folhinha'), ['hoje 28 nov', 'sáb 3 dez']);
  assert.deepEqual(await textos(p, '.programa h3'), ['Reunião de oração', 'Culto divino', 'Culto jovem'], 'na ordem do horário');
  assert.equal(await quantos(p, '.ordem'), 0, 'a ordem do culto só aparece ao escolher um dia');
  assert.deepEqual(await textos(p, '.avisos h3'), ['Aviso do início']);
});

passo('Hoje: sem escala montada, não diz que a pessoa está livre', async () => {
  await escolher('hoje');
  assert.equal(await titulo(), 'Programação de hoje, 28 de novembro');
  assert.equal(await resposta(), 'A escala ainda não saiu');
  assert.deepEqual(await textos(p, '.programa'), ['19:30 Reunião de oração']);
  assert.equal(await quantos(p, '.avisos'), 0);
});

passo('Sábado: mostra a ordem do culto e a equipe', async () => {
  await escolher('sabado');
  assert.equal(await titulo(), 'Programação de sábado, 3 de dezembro');
  assert.equal(await resposta(), 'Você está na escala');
  assert.deepEqual(await textos(p, '.ordem li'), ['10:30 Abertura Hino 501', '10:40 Oração Você', '11:00 Mensagem Pr. Marcos'], 'a mensagem usa o pregador da escala');
  assert.deepEqual(await textos(p, '.equipe > div'), ['Pregador Pr. Marcos', 'Recepção Em aberto', 'Mídia Você', 'Som Lucas']);
});

passo('30 dias: soma todos os dias em que a pessoa está na escala', async () => {
  await escolher('30');
  assert.equal(await titulo(), 'Programação de 28 de novembro a 27 de dezembro');
  assert.equal(await resposta(), 'Você está na escala: 03/12, 10/12 e 17/12');
  assert.deepEqual(await textos(p, '.jornada:has([aria-label*="10 de dezembro"]) .equipe > div'), ['Som Ana', 'Oração Você'], 'na escala entra o momento da liturgia');
  assert.ok((await textos(p, '.programa')).includes('Mutirão'), 'evento sem horário');
});

passo('Escolhe um dia no calendário', async () => {
  await abrirJanela(p, '[data-calendario]');
  assert.equal(await texto(p, '.calendario-topo'), 'Novembro de 2033');
  assert.ok(await p.isDisabled('dialog .acoes .botao:not(.simples)'));
  await p.click('[data-passo="1"]');
  await tocar('12-06');
  await p.click('dialog .botao:text-is("Ver 06/12")');
  await pronto();
  assert.equal(await titulo(), 'Programação de terça-feira, 6 de dezembro');
  assert.equal(await texto(p, '.vazio'), 'Sem programação');
  assert.equal(await resposta(), null);
  assert.equal(await texto(p, '[data-calendario]'), '06/12');
});

passo('Escolhe um período, mesmo tocando no último dia primeiro', async () => {
  await abrirJanela(p, '[data-calendario]');
  await tocar('12-17');
  await tocar('12-10');
  await p.click('dialog .botao:text-is("Ver 10/12 a 17/12")');
  await pronto();
  assert.equal(await titulo(), 'Programação de 10 a 17 de dezembro');
  assert.equal(await resposta(), 'Você está na escala: 10/12 e 17/12');
  assert.deepEqual(await textos(p, '.folhinha'), ['sáb 10 dez', 'sáb 17 dez']);
  assert.equal(await texto(p, '[data-calendario]'), '10/12 a 17/12');
});

passo('Abre um culto e volta para o mesmo período', async () => {
  await redesenhou(p, () => p.click('.programa a >> nth=1'));
  assert.equal(await texto(p, '.capa-dados'), 'Sábado, 17 de dezembro de 2033, às 10:30');
  assert.deepEqual(await textos(p, '.escalados li'), ['Som Você']);
  await redesenhou(p, () => p.click('.voltar'));
  assert.equal(await titulo(), 'Programação de 10 a 17 de dezembro');
});

passo('Datas de outro ano mostram o ano', async () => {
  await abrirJanela(p, '[data-calendario]');
  await tocar('12-28');
  await p.click('[data-passo="1"]');
  await p.click(`.calendario [data-dia="${ANO + 1}-01-03"]`);
  await p.click('dialog .acoes .botao:not(.simples)');
  await pronto();
  assert.equal(await titulo(), `Programação de 28 de dezembro a 3 de janeiro de ${ANO + 1}`);
});

passo('No próprio sábado, o botão de sábado leva ao seguinte', async () => {
  const q = await entrar(eu, { agora: '2033-12-17T12:00:00Z', tamanho: CELULAR });
  // No celular, os seis botões cabem em duas linhas iguais e deixam mais espaço para a programação.
  assert.deepEqual(await textos(q, '.escolha .botao'), ['Hoje', 'Sáb, 24/12', '7 dias', '15 dias', '30 dias', 'Datas']);
  const lados = await q.locator('.escolha .botao').evaluateAll((b) => b.map((x) => x.getBoundingClientRect()).map((r) => [r.top, Math.round(r.width)]));
  assert.deepEqual([0, 1].map((i) => new Set(lados.map((l) => l[i])).size), [2, 1], 'duas linhas, uma largura só');
  assert.equal(await rolagemLateral(q), 0);
  await q.click('[data-periodo=sabado]');
  await q.waitForSelector('.resposta:text("Você não está na escala")');
});

passo('Na virada do ano o período junta os dois anos', async () => {
  const q = await entrar(eu, { agora: '2033-12-29T15:00:00Z' });
  assert.equal(await texto(q, 'h1'), 'Programação de 29 de dezembro a 4 de janeiro');
  await ir(q, 'agenda');
  assert.deepEqual([(await textos(q, '.mes h2'))[0], (await textos(q, '.mes h2'))[11]], ['Dezembro de 2033', 'Novembro de 2034']);
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
