// Anúncios, aniversariantes e visitantes, pelas telas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dia, poder } from '../dados.mjs';
import { CELULAR, abrirJanela, confirmar, criarPessoa, entrar, erros, excluirAberto, gravou, ir, passo, quantos, redesenhou, salvar, servidor, texto, textos } from './apoio.mjs';

const marca = randomUUID().slice(0, 5);
let p, admin, helio;
before(async () => {
  [admin, helio] = await Promise.all([criarPessoa(`Gestor ${marca}`, { papel: 'admin' }), criarPessoa(`Hélio ${marca}`, { permissoes: poder(['visitantes'], 'criar', 'editar') })]);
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
    else if (campo === 'dia') await p.check(`dialog [name=dia][value="${valor}"]`);
    else await p.fill(`dialog [name=${campo}]`, valor);
  }
  if (desmarcar) await p.uncheck(`dialog [name=${desmarcar}]`);
  await salvar(p);
}
// O ano só aparece quando não é o atual.
const diaMes = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}${iso.slice(0, 4) === dia(0).slice(0, 4) ? '' : `/${iso.slice(0, 4)}`}`;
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
  await p.click('dialog [data-excluir]');
  await p.click('dialog:has(.perigo) [data-fechar]'); // desistiu
  const rascunhos = () => gravou(servidor.from('anuncios').select('id').eq('titulo', `Rascunho ${marca}`));
  assert.equal((await rascunhos()).length, 1);
  await abrirJanela(p, `[aria-label="Editar Rascunho ${marca}"]`);
  assert.equal(await excluirAberto(p), `Excluir Rascunho ${marca}?`);
  assert.deepEqual(await rascunhos(), []);
});

passo('Aniversariantes: a semana, o ano e as datas que não existem', async () => {
  await ir(p, 'aniversariantes');
  const [, mes, d] = dia(2).split('-').map(Number);
  await incluir({ nome: `Ana ${marca}`, mes: String(mes), dia: String(d), grupo: 'Jovens' });
  await incluir({ nome: `Rui ${marca}`, mes: '7', dia: '18' });
  await incluir({ nome: `Lia ${marca}`, mes: String(mes), dia: String(d) }, 'mostrar');
  assert.deepEqual(await meus(p, '.festa .aniversario'), [`Ana ${marca} Jovens`]);
  await p.fill('[type=search]', marca);
  assert.deepEqual(await textos(p, '.meses li'), [
    `${d} Ana ${marca} Jovens`, `${d} Lia ${marca} Não anunciar`, `18 Rui ${marca}`]);
  await p.fill('[type=search]', `${marca} zzz`);
  assert.equal(await texto(p, '[data-meses]'), 'Ninguém encontrado');

  const campo = () => texto(p, 'dialog summary');
  const fechado = () => p.waitForSelector('dialog details:not([open])');
  await abrirJanela(p, '[data-incluir]');
  assert.equal(await campo(), 'Toque no dia');
  await p.fill('[name=nome]', 'X');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Escolha o dia do aniversário.');
  await p.selectOption('[name=mes]', '3');
  await p.click('dialog .dia:has-text("31")');
  await fechado();
  assert.equal(await campo(), '31 de março');
  await p.click('dialog summary');
  await p.click('[data-passo="1"]');
  assert.equal(await campo(), 'Toque no dia', 'abril não tem dia 31');
  assert.equal(await p.locator('dialog .dia:visible').count(), 30);
  await p.click('dialog summary');
  await confirmar(p);
  await p.waitForSelector('dialog details[open]'); // reabre para a pessoa ver o que falta
  for (let i = 0; i < 4; i++) await p.click('[data-passo="-1"]');
  assert.equal(await p.inputValue('[name=mes]'), '12', 'antes de janeiro vem dezembro');
  await p.focus('[name=dia]');
  await p.keyboard.press('Space');
  await p.keyboard.press('ArrowRight');
  assert.equal(await campo(), '2 de dezembro');
  assert.equal(await quantos(p, 'dialog details[open]'), 1, 'as setas do teclado marcam sem fechar');
  await p.click('[data-fechar]');

  await p.fill('[type=search]', marca);
  await abrirJanela(p, `[aria-label="Editar Rui ${marca}"]`);
  assert.equal(await quantos(p, 'dialog details[open]'), 0);
  assert.equal(await campo(), '18 de julho');
  await p.click('dialog summary');
  await p.click('dialog .dia:has-text("19")');
  await fechado();
  await salvar(p);
  await p.fill('[type=search]', `rui ${marca}`);
  assert.deepEqual(await textos(p, '.meses li'), [`19 Rui ${marca}`]);
});

passo('Aniversariantes: o ano inteiro no computador e um grupo por mês no celular', async () => {
  await ir(p, 'aniversariantes');
  assert.equal(await quantos(p, '.meses section'), 12, 'o quadro fica cheio mesmo com poucos nomes');
  // Um mês só ocupa a largura toda, sem deixar um lado da tela vazio.
  await p.fill('[type=search]', `rui ${marca}`);
  const largura = (seletor) => p.locator(seletor).evaluateAll((x) => x.map((y) => Math.round(y.getBoundingClientRect().width)));
  assert.deepEqual(await largura('.meses section'), await largura('.capa-titulo'));

  const q = await entrar(admin, { tamanho: CELULAR, hasTouch: true, isMobile: true, agora: '2033-03-15T12:00:00Z' });
  await ir(q, 'aniversariantes');
  const abertos = () => q.locator('.recolhido[open]').evaluateAll((g) => g.map((x) => x.dataset.grupo));
  assert.deepEqual(await abertos(), [await q.getAttribute('.recolhido', 'data-grupo')], 'só o primeiro mês começa aberto');
  await q.tap('[data-grupo="Julho"] summary');
  await q.tap(`[aria-label="Editar Rui ${marca}"]`);
  await q.waitForSelector('dialog[open]');
  await q.fill('[name=grupo]', 'Coral');
  await salvar(q);
  assert.deepEqual(await meus(q, '[data-grupo="Julho"][open] li'), [`19 Rui ${marca} Coral`], 'o mês continua aberto depois de salvar');
  // Na busca, quem foi achado vem logo abaixo do campo, com o mês já aberto.
  await q.fill('[type=search]', `ana ${marca}`);
  assert.equal(await quantos(q, '[data-semana]:visible'), 0);
  assert.equal((await meus(q, '.recolhido[open] li')).length, 1);
  await q.fill('[type=search]', '');
  assert.equal(await quantos(q, '[data-semana]:visible'), 1);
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

passo('Visitantes: um grupo por ano, com o ano à vista', async () => {
  const ano = Number(dia(0).slice(0, 4));
  const velho = ano - 4; // longe do atual: em janeiro, a visita da semana passada já é do ano anterior
  await gravou(servidor.from('visitantes').insert({ nome: `Antiga ${marca}`, data: `${velho}-03-08` }));
  await ir(p, 'visitantes');
  const grupo = (a) => `.recolhido[data-grupo="${a}"]`;
  const abertos = async () => (await p.locator('.recolhido[open]').evaluateAll((g) => g.map((x) => x.dataset.grupo)));
  assert.ok(!(await abertos()).includes(String(velho)), 'o ano que passou começa fechado');
  assert.ok((await abertos()).includes(String(ano)));

  // Quem salva em outro ano encontra o registro na lista, já com o ano.
  await incluir({ nome: `Futura ${marca}`, data: `${ano + 2}-01-15` });
  assert.match(await texto(p, `${grupo(ano + 2)} .jornada:has-text("${marca}")`), new RegExp(`15 jan ${ano + 2} Futura ${marca}$`));

  // O que a pessoa abre continua aberto depois de editar.
  await p.click(`${grupo(velho)} summary`);
  await abrirJanela(p, `[aria-label="Editar Antiga ${marca}"]`);
  await p.fill('[name=origem]', 'Bairro Novo');
  await salvar(p);
  assert.match(await texto(p, `${grupo(velho)} .jornada:has-text("${marca}")`), new RegExp(`8 mar ${velho} Antiga ${marca} Bairro Novo$`));
  await p.click(`${grupo(velho)} summary`);

  // A busca abre os anos que têm alguém com esse nome e, sem ela, tudo volta a ser como estava.
  await p.fill('[type=search]', `antiga ${marca}`);
  assert.deepEqual(await abertos(), [String(velho)]);
  await p.fill('[type=search]', '');
  assert.ok(!(await abertos()).includes(String(velho)));
});

passo('O início mostra os anúncios e aniversários do período', async () => {
  await ir(p, 'inicio');
  assert.deepEqual(await meus(p, '.aniversario'), [`Ana ${marca} Aniversário`]);
  assert.deepEqual(await meus(p, '.avisos .bilhete'), [`Reunião ${marca} Domingo às 9h`], 'sem as datas em que o anúncio aparece');
});

passo('Muitos aniversários no mesmo dia ficam juntos', async () => {
  const [, mes, d] = dia(4).split('-').map(Number);
  await gravou(servidor.from('aniversariantes').insert(Array.from({ length: 9 }, (_, i) => ({ nome: `P${i} ${marca}`, dia: d, mes }))));
  await ir(p, 'aniversariantes');
  const festa = p.locator(`.festa .jornada:has-text("P0 ${marca}")`);
  assert.equal(await festa.locator('svg').count(), 1, 'um bolo só para o dia');
  assert.equal(await festa.locator('.aniversario:visible').count(), 9);
  assert.equal(await p.locator(`.meses .mesmo:has-text("P"):has-text("${marca}")`).count(), 8, 'o número do dia aparece uma vez só');

  await ir(p, 'inicio');
  const jornada = p.locator(`.jornada:has-text("P0 ${marca}")`);
  assert.equal(await jornada.locator('.aniversario:visible').count(), 6);
  await jornada.locator('[data-aniversarios]').click();
  assert.equal(await jornada.locator('.aniversario:visible').count(), 9);
  assert.equal(await jornada.locator('[data-aniversarios]').count(), 0);
  await gravou(servidor.from('aniversariantes').delete().like('nome', `P_ ${marca}`));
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
  await q.fill('[type=search]', marca);
  assert.equal((await meus(q, 'li:has([data-item])')).length, 4);
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
