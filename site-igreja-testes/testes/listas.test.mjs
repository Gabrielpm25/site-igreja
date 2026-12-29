// Anúncios, aniversariantes e visitantes, pelas telas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dia } from '../dados.mjs';
import { CELULAR, abrirJanela, confirmar, criarPessoa, entrar, erros, gravou, ir, passo, quantos, redesenhou, salvar, servidor, texto, textos } from './apoio.mjs';

const marca = randomUUID().slice(0, 5);
let p, admin, helio;
before(async () => {
  [admin, helio] = await Promise.all([criarPessoa(`Gestor ${marca}`, { papel: 'admin' }), criarPessoa(`Hélio ${marca}`, { areas: ['visitantes'] })]);
  p = await entrar(admin);
});
test.after(async () => {
  for (const [tabela, coluna] of [['anuncios', 'titulo'], ['aniversariantes', 'nome'], ['visitantes', 'nome']]) {
    await gravou(servidor.from(tabela).delete().like(coluna, `%${marca}%`));
  }
});

async function incluir(campos, desmarcar) {
  await abrirJanela(p, '[data-incluir]');
  for (const [campo, valor] of Object.entries(campos)) {
    if (campo === 'mes') await p.selectOption('dialog [name=mes]', valor);
    else await p.fill(`dialog [name=${campo}]`, valor);
  }
  if (desmarcar) await p.uncheck(`dialog [name=${desmarcar}]`);
  await salvar(p);
}
const diaMes = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const meus = async (q, seletor) => (await textos(q, seletor)).filter((t) => t.includes(marca));

passo('Anúncios: cada um no grupo certo', async () => {
  await ir(p, 'anuncios');
  await incluir({ titulo: `Reunião ${marca}`, mensagem: 'Sábado às 16h' });
  await incluir({ titulo: `Campanha ${marca}`, inicio: dia(20), fim: dia(30) });
  await incluir({ titulo: `Rascunho ${marca}`, destino: 'Jovens' }, 'ativo');
  await gravou(servidor.from('anuncios').insert({ titulo: `Antigo ${marca}`, data_inicial: dia(-20), data_final: dia(-10), destino: 'Toda igreja' }));
  await ir(p, 'anuncios');
  assert.deepEqual(await meus(p, '.corpo > .mural .bilhete'), [`Reunião ${marca} Sábado às 16h Aparece de ${diaMes(dia(0))} a ${diaMes(dia(6))}`]);
  const grupos = {};
  for (const grupo of await p.locator('.recolhido').all()) {
    await grupo.locator('summary').click();
    const nome = (await grupo.locator('summary').innerText()).split('\n')[0];
    grupos[nome] = (await grupo.locator('h2').allInnerTexts()).filter((t) => t.includes(marca));
  }
  assert.deepEqual(grupos, { 'Aparecem depois': [`Campanha ${marca}`], Escondidos: [`Rascunho ${marca}`], Encerrados: [`Antigo ${marca}`] });
  // "Toda a igreja" não vira etiqueta em todos os anúncios; um grupo, sim.
  assert.deepEqual((await meus(p, '.bilhete:has(.etiqueta)')).map((t) => t.split(' Aparece')[0]), [`Rascunho ${marca} Jovens`]);
});

passo('Anúncios: data invertida, edição e exclusão', async () => {
  await abrirJanela(p, '[data-incluir]');
  await p.fill('[name=titulo]', 'x');
  await p.fill('[name=fim]', dia(-3));
  await confirmar(p);
  await p.waitForSelector('dialog .erro:text("não pode vir antes")');
  await p.click('[data-fechar]');
  await abrirJanela(p, `[aria-label="Editar Reunião ${marca}"]`);
  await p.fill('[name=mensagem]', 'Domingo às 9h');
  await salvar(p);
  assert.match((await meus(p, '.corpo > .mural .bilhete'))[0], /Domingo às 9h/);
  await p.click('.recolhido summary:has-text("Escondidos")');
  await abrirJanela(p, `[aria-label="Editar Rascunho ${marca}"]`);
  await redesenhou(p, () => p.click('dialog [data-excluir]'));
  assert.deepEqual(await gravou(servidor.from('anuncios').select('id').eq('titulo', `Rascunho ${marca}`)), []);
});

passo('Aniversariantes: a semana, o ano e as datas que não existem', async () => {
  await ir(p, 'aniversariantes');
  const [, mes, d] = dia(2).split('-').map(Number);
  await incluir({ nome: `Ana ${marca}`, dia: String(d), mes: String(mes), grupo: 'Jovens' });
  await incluir({ nome: `Rui ${marca}`, dia: '18', mes: '7' });
  await incluir({ nome: `Lia ${marca}`, dia: String(d), mes: String(mes) }, 'mostrar');
  assert.deepEqual(await meus(p, '.festa .aniversario'), [`Ana ${marca} Jovens`]);
  await p.fill('[type=search]', marca);
  assert.deepEqual(await textos(p, '.meses li'), [
    `${d} Ana ${marca} Jovens`, `${d} Lia ${marca} Não anunciar`, `18 Rui ${marca}`]);
  await p.fill('[type=search]', `${marca} zzz`);
  assert.equal(await texto(p, '[data-meses]'), 'Ninguém encontrado');

  await abrirJanela(p, '[data-incluir]');
  await p.fill('[name=nome]', 'X');
  await p.fill('[name=dia]', '31');
  await p.selectOption('[name=mes]', '4');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Abril não tem dia 31.');
  await p.fill('[name=dia]', '');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe um dia de 1 a 31.');
  await p.click('[data-fechar]');
});

passo('Visitantes: juntos por dia, com busca sem acento', async () => {
  await ir(p, 'visitantes');
  await incluir({ nome: `Família Oliveira ${marca}`, origem: 'São João', data: dia(-7) });
  await incluir({ nome: `Pedro ${marca}`, origem: 'Bairro Centro', observacoes: 'Primeira visita' });
  await abrirJanela(p, `[aria-label="Editar Pedro ${marca}"]`);
  await p.fill('[name=contato]', '(27) 90000-1234');
  await salvar(p);
  assert.deepEqual(await meus(p, '.jornada .lista li'), [
    `Pedro ${marca} Bairro Centro (27) 90000-1234 Primeira visita`, `Família Oliveira ${marca} São João`]);
  await p.fill('[type=search]', `familia oliveira ${marca}`);
  assert.equal(await quantos(p, '.lista li'), 1);
  await p.fill('[type=search]', 'SAO JOAO');
  assert.equal((await meus(p, '.lista li')).length, 1);
});

passo('O início mostra os anúncios e aniversários do período', async () => {
  await ir(p, 'inicio');
  assert.deepEqual(await meus(p, '.aniversario'), [`Ana ${marca} Aniversário`]);
  assert.deepEqual(await meus(p, '.avisos .bilhete'), [`Reunião ${marca} Domingo às 9h`], 'sem as datas em que o anúncio aparece');
});

passo('Quem edita só visitantes vê o resto sem botões', async () => {
  const q = await entrar(helio, { tamanho: CELULAR });
  await ir(q, 'anuncios');
  assert.equal(await quantos(q, '[data-incluir], [data-item], .recolhido'), 0);
  assert.equal((await meus(q, '.bilhete')).length, 1);
  await ir(q, 'aniversariantes');
  assert.equal(await quantos(q, '[data-incluir], [data-item]'), 0);
  await ir(q, 'visitantes');
  assert.equal(await quantos(q, '[data-incluir]'), 1);
  assert.equal((await meus(q, 'li:has([data-item])')).length, 2);
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
