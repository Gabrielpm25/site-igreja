// Em cada área, criar, editar e excluir são permissões separadas, e as telas mostram só os botões
// do que foi marcado. Primeiro, cada uma das 18 sozinha, em todas as telas. Depois, uma pessoa
// recebe uma ação por vez, em todas as áreas, e usa o que apareceu. O banco é conferido em
// sozinho/matriz.test.mjs.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { poder } from '../dados.mjs';
import { CELULAR, abrirJanela, confirmar, criarPessoa, entrar, erros, excluirAberto, gravou, ir, limparAno, passo, quantos, redesenhou, rolagemLateral, salvar, servidor, texto, textos } from './apoio.mjs';

const ANO = 2044; // só este arquivo usa este ano
const ABA = { tamanho: CELULAR, agora: `${ANO}-03-15T12:00:00Z` };
const marca = randomUUID().slice(0, 5);
const nome = (coisa) => `${coisa} ${marca}`;
let p, pessoa, culto, vazio;

const um = async (tabela, linha) => (await gravou(servidor.from(tabela).insert(linha).select()))[0];
before(async () => {
  await limparAno(ANO);
  pessoa = await criarPessoa(nome('Uma'));
  const serie = randomUUID();
  culto = await um('eventos', { titulo: nome('Culto'), data: `${ANO}-03-19`, serie });
  await um('eventos', { titulo: nome('Culto'), data: `${ANO}-03-26`, serie });
  vazio = await um('eventos', { titulo: nome('Vazio'), data: `${ANO}-03-20` });
  await um('escalas', { evento_id: culto.id, funcao: 'Som', responsavel: 'Rute' });
  for (const [i, momento] of ['Abertura', 'Oração'].entries()) await um('liturgia', { evento_id: culto.id, momento, ordem: i + 1 });
  await um('anuncios', { titulo: nome('Aviso'), data_inicial: `${ANO}-03-10`, data_final: `${ANO}-03-20` });
  await um('anuncios', { titulo: nome('Antigo'), data_inicial: `${ANO}-01-10`, data_final: `${ANO}-01-20` });
  await um('aniversariantes', { nome: nome('Lia'), dia: 16, mes: 3 });
  await um('visitantes', { nome: nome('Pedro'), data: `${ANO}-03-12` });
  await um('tags', { nome: nome('Vigília') });
  p = await entrar(pessoa, ABA);
});
test.after(async () => {
  await limparAno(ANO);
  for (const [tabela, coluna] of [['tags', 'nome'], ['aniversariantes', 'nome']]) await gravou(servidor.from(tabela).delete().like(coluna, `%${marca}%`));
});

// Vale já na próxima tela que a pessoa abrir.
const deixar = (quem, permissoes) => gravou(servidor.from('perfis').update({ permissoes }).eq('id', quem.id));
// O nome de cada botão que muda alguma coisa, na ordem da tela, com os grupos e sem o que é de outros testes.
async function botoes(p, rota) {
  await ir(p, rota);
  if (['aniversariantes', 'visitantes'].includes(rota)) await p.fill('[type=search]', marca);
  assert.equal(await rolagemLateral(p), 0, rota);
  const nomes = await p.locator('#tela :is(.capa .acoes button, .corpo button:not(.dia), .legenda a, .recolhido summary)')
    .evaluateAll((todos) => todos.filter((b) => b.checkVisibility()).map((b) => [b.ariaLabel ?? b.innerText.split('\n')[0].trim(), b.closest('li, article, details')?.innerText ?? '']));
  return nomes.filter(([botao, linha]) => !/^(Editar|Excluir) ./.test(botao) || /^Editar (evento|tags)$/.test(botao) || (botao + linha).includes(marca)
    || rota.startsWith('evento/')).map(([botao]) => botao.replace(` ${marca}`, ''));
}
const DO_CULTO = 'Culto, Sábado, 19/03';
const SO_VER = {
  agenda: [], tags: [], culto: [], vazio: [], escalas: [], liturgia: [],
  anuncios: [], aniversariantes: ['Março'], visitantes: [String(ANO)],
};
// O que cada permissão põe em cada tela, com as áreas na ordem da página do evento.
const BOTOES = {
  agenda: {
    criar: { agenda: ['Criar evento', 'Ver as tags'], tags: ['Incluir tag'] },
    editar: { agenda: ['Editar tags'], tags: ['Editar Vigília'], culto: ['Editar evento'], vazio: ['Editar evento'] },
    excluir: { agenda: ['Ver as tags'], tags: ['Excluir Vigília'], culto: ['Excluir'], vazio: ['Excluir'] },
  },
  liturgia: {
    criar: { liturgia: ['Montar liturgia', 'Incluir momento'], culto: ['Incluir momento'], vazio: ['Incluir momento', 'Copiar de outro evento'] },
    editar: { liturgia: [`Editar ${DO_CULTO}`], culto: ['Editar Abertura', 'Editar Oração', 'Mudar a ordem'] },
    excluir: { liturgia: [`Excluir ${DO_CULTO}`], culto: ['Excluir Abertura', 'Excluir Oração'] },
  },
  escalas: {
    criar: { escalas: ['Montar escala', 'Escalar pessoa'], culto: ['Escalar pessoa'], vazio: ['Escalar pessoa', 'Copiar de outro evento'] },
    editar: { escalas: [`Editar ${DO_CULTO}`], culto: ['Editar Som'] },
    excluir: { escalas: [`Excluir ${DO_CULTO}`], culto: ['Excluir Som'] },
  },
  anuncios: {
    criar: { anuncios: ['Incluir anúncio', 'Encerrados'] },
    editar: { anuncios: ['Editar Aviso', 'Encerrados'] },
    excluir: { anuncios: ['Excluir Aviso', 'Encerrados'] },
  },
  aniversariantes: {
    criar: { aniversariantes: ['Incluir aniversariante', 'Março'] },
    editar: { aniversariantes: ['Março', 'Editar Lia'] },
    excluir: { aniversariantes: ['Março', 'Excluir Lia'] },
  },
  visitantes: {
    criar: { visitantes: ['Incluir visitante', String(ANO)] },
    editar: { visitantes: [String(ANO), 'Editar Pedro'] },
    excluir: { visitantes: [String(ANO), 'Excluir Pedro'] },
  },
};
const AREAS = Object.keys(BOTOES);
const ACOES = ['criar', 'editar', 'excluir'];
function esperado(areas, acao) {
  const telas = { ...SO_VER };
  for (const area of areas) {
    for (const [tela, lista] of Object.entries(BOTOES[area][acao])) telas[tela] = tela in { culto, vazio } ? [...telas[tela], ...lista] : lista;
  }
  return telas;
}
// Dá a ação nas áreas, percorre todas as telas e confere os botões de cada uma.
async function conferir(p, quem, areas, acao) {
  await deixar(quem, poder(areas, acao));
  const visto = {};
  for (const tela of Object.keys(SO_VER)) {
    visto[tela] = await botoes(p, { culto: `evento/${culto.id}`, vazio: `evento/${vazio.id}` }[tela] ?? tela);
    if (tela === 'agenda') assert.equal(await quantos(p, '.dia.livre') > 0, areas.includes('agenda') && acao === 'criar', 'só quem cria na agenda toca em um dia livre');
  }
  assert.deepEqual(visto, esperado(areas, acao), `${areas.join(', ')}: ${acao}`);
  await ir(p, 'conta');
  assert.deepEqual(await textos(p, '.acesso h2'), [...(areas.length ? [`Você pode ${acao}`] : []), ...(areas.length < AREAS.length ? ['Você pode ver'] : [])]);
  if (areas.length === 1) assert.equal(await p.locator('.areas a').first().getAttribute('href'), `#/${areas[0]}`);
}
// Os botões de um evento na aba, depois de tocar em Editar ou em Excluir.
async function naAba(rota) {
  await ir(p, rota);
  await p.click('[data-abrir]');
  const nomes = await p.locator('.editando button').evaluateAll((todos) => todos.map((b) => b.ariaLabel ?? b.innerText.trim()));
  await p.click('[data-pronto]');
  assert.equal(await quantos(p, '.editando'), 0);
  return nomes;
}

passo('Sem nenhuma permissão, a pessoa só vê', () => conferir(p, pessoa, []));

passo('Cada uma das 18 permissões, sozinha, só põe os botões dela na área dela', async () => {
  // Três pessoas ao mesmo tempo, uma para cada ação.
  await Promise.all(ACOES.map(async (acao) => {
    const uma = await criarPessoa(nome(`Só ${acao}`));
    const q = await entrar(uma, ABA);
    for (const area of AREAS) await conferir(q, uma, [area], acao);
  }));
});

passo('Só criar: inclui, mas não edita nem exclui', async () => {
  await conferir(p, pessoa, AREAS, 'criar');
  await ir(p, 'visitantes');
  await abrirJanela(p, '[data-incluir]');
  await p.fill('[name=nome]', nome('Nova'));
  await salvar(p);
  await p.fill('[type=search]', marca);
  assert.equal(await quantos(p, '.lista li'), 2);
  assert.equal(await quantos(p, '.lista button'), 0);
  await gravou(servidor.from('visitantes').delete().eq('nome', nome('Nova')));

  await ir(p, 'escalas');
  await abrirJanela(p, '.dentro [data-escala=""]');
  await p.selectOption('[name=funcao]', 'Louvor');
  await salvar(p);
  assert.deepEqual(await textos(p, '.equipe > div'), ['Louvor Em aberto', 'Som Rute']);
  await ir(p, 'liturgia');
  await abrirJanela(p, '[data-montar]');
  await redesenhou(p, () => p.click(`.escolher button:has-text("${nome('Vazio')}")`));
  assert.deepEqual(await textos(p, '.editando button'), ['Incluir momento', 'Copiar de outro evento', 'Pronto']);
  await gravou(servidor.from('escalas').delete().eq('evento_id', culto.id).eq('funcao', 'Louvor'));
});

passo('Só editar: a janela não oferece excluir, e muda também os próximos eventos', async () => {
  await conferir(p, pessoa, AREAS, 'editar');
  assert.deepEqual(await naAba('escalas'), ['Editar Som', 'Pronto']);
  assert.deepEqual(await naAba('liturgia'), ['Editar Abertura', 'Editar Oração', 'Mudar a ordem', 'Pronto']);
  await ir(p, 'visitantes');
  await p.fill('[type=search]', marca);
  await abrirJanela(p, `[aria-label="Editar ${nome('Pedro')}"]`);
  assert.equal(await quantos(p, 'dialog [data-excluir]'), 0);
  await p.fill('[name=origem]', 'Centro');
  await salvar(p);
  await ir(p, `evento/${culto.id}`);
  await abrirJanela(p, '[data-editar]');
  await p.fill('[name=local]', 'Salão');
  await p.check('[value=proximos]');
  await salvar(p);
  assert.deepEqual((await gravou(servidor.from('eventos').select('local').eq('serie', culto.serie))).map((e) => e.local), ['Salão', 'Salão']);
});

passo('Só excluir: a lixeira pergunta antes, e o item some', async () => {
  await conferir(p, pessoa, AREAS, 'excluir');
  assert.deepEqual(await naAba('escalas'), ['Excluir Som', 'Pronto']);
  assert.deepEqual(await naAba('liturgia'), ['Excluir Abertura', 'Excluir Oração', 'Pronto']);
  const lixeira = async (rota, item, tabela, id) => {
    await ir(p, rota);
    if (await quantos(p, '[type=search]')) await p.fill('[type=search]', marca);
    await abrirJanela(p, `[aria-label="Excluir ${item}"]`);
    assert.equal(await texto(p, 'dialog h2'), `Excluir ${item}?`);
    await salvar(p);
    assert.equal(await quantos(p, `[aria-label="Excluir ${item}"]`), 0);
  };
  for (const [rota, item] of [['tags', nome('Vigília')], ['anuncios', nome('Aviso')], ['aniversariantes', nome('Lia')], ['visitantes', nome('Pedro')],
    [`evento/${culto.id}`, 'Abertura'], [`evento/${culto.id}`, 'Som']]) await lixeira(rota, item);
  await abrirJanela(p, '[data-apagar]');
  await salvar(p);
  assert.equal(await texto(p, 'h1'), `Agenda de ${ANO}`);
  assert.deepEqual((await gravou(servidor.from('eventos').select('titulo, data').gte('data', `${ANO}-01-01`).lte('data', `${ANO}-12-31`).order('data'))).map((e) => e.data),
    [`${ANO}-03-20`, `${ANO}-03-26`]);
});

passo('Editar e excluir: o lápis, com o excluir dentro da janela', async () => {
  await um('visitantes', { nome: nome('Nova'), data: `${ANO}-03-13` });
  await deixar(pessoa, poder(['visitantes'], 'editar', 'excluir'));
  assert.deepEqual(await botoes(p, 'anuncios'), []);
  assert.deepEqual(await botoes(p, 'visitantes'), [String(ANO), 'Editar Nova']);
  await abrirJanela(p, `[aria-label="Editar ${nome('Nova')}"]`);
  assert.equal(await excluirAberto(p), `Excluir ${nome('Nova')}?`);
});

passo('Uma janela aberta antes de a permissão sair não salva mais nada', async () => {
  const { id } = await um('visitantes', { nome: nome('Fica'), data: `${ANO}-03-14`, origem: 'Centro' });
  const recusado = async (abrir) => {
    await deixar(pessoa, poder(AREAS, ...ACOES));
    await ir(p, 'visitantes');
    await p.fill('[type=search]', marca);
    await abrir();
    await deixar(pessoa, []);
    await confirmar(p);
    await p.waitForSelector('dialog .erro:not([hidden])');
    return texto(p, 'dialog .erro');
  };
  const editarFica = () => abrirJanela(p, `[aria-label="Editar ${nome('Fica')}"]`);
  assert.equal(await recusado(async () => {
    await abrirJanela(p, '[data-incluir]');
    await p.fill('[name=nome]', nome('Escondida'));
  }), 'Você não tem permissão para fazer isso.');
  assert.match(erros.splice(0).join(), /^Failed to load resource: .* 403 [^,]*$/); // a recusa do banco, anotada pelo navegador
  const NADA_MUDOU = 'Nada mudou. O item não existe mais ou você não tem permissão.';
  assert.equal(await recusado(async () => { await editarFica(); await p.fill('[name=origem]', 'Outra'); }), NADA_MUDOU);
  assert.equal(await recusado(async () => {
    await editarFica();
    await p.click('dialog [data-excluir]');
    await p.waitForSelector('dialog .botao.perigo');
  }), NADA_MUDOU);
  assert.deepEqual(await gravou(servidor.from('visitantes').select('id, nome, origem').gte('data', `${ANO}-01-01`).lte('data', `${ANO}-12-31`)), [{ id, nome: nome('Fica'), origem: 'Centro' }]);
  assert.deepEqual(await botoes(p, 'visitantes'), [String(ANO)], 'na próxima tela, os botões já saíram');
});

passo('Quem deixa de ser administrador perde Usuários e Configurações na hora', async () => {
  const ex = await criarPessoa(nome('Ex'), { papel: 'admin' });
  const q = await entrar(ex);
  await ir(q, 'usuarios');
  await abrirJanela(q, '[data-criar]');
  await q.fill('dialog [name=nome]', nome('Intruso'));
  await q.fill('dialog [name=email]', `${marca}@teste.org`);
  await q.check('dialog [value=admin]');
  await gravou(servidor.from('perfis').update({ papel: 'membro' }).eq('id', ex.id));
  await confirmar(q);
  await q.waitForSelector('dialog .erro:text("Só administradores gerenciam usuários.")');
  await q.click('dialog [data-fechar]');
  assert.deepEqual(await gravou(servidor.from('perfis').select('id').eq('email', `${marca}@teste.org`)), []);
  await ir(q, 'configuracoes');
  await q.waitForSelector('.ola');
  assert.deepEqual((await textos(q, 'nav a')).filter((t) => ['Usuários', 'Histórico', 'Configurações'].includes(t)), []);
  assert.match(erros.splice(0).join(), /^(Failed to load resource: [^,]* 403 [^,]*,?){2}$/);
});

passo('Quem é desativado com o site aberto volta para a entrada e sabe por quê', async () => {
  await gravou(servidor.from('perfis').update({ ativo: false }).eq('id', pessoa.id));
  await p.evaluate(() => { location.hash = '#/agenda'; });
  await p.waitForSelector('.entrada-form .erro:text("Seu acesso está desativado. Fale com um administrador da igreja.")');
  await p.reload();
  await p.waitForSelector('.entrada-form');
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
