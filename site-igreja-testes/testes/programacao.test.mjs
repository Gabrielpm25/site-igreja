// Agenda, tags, evento, liturgia e escala, pelas telas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { poder } from '../dados.mjs';
import { CELULAR, abrirJanela, confirmar, criarPessoa, entrar, erros, excluirAberto, gravou, ir, limparAno, passo, quantos, redesenhou, salvar, servidor, texto, textos } from './apoio.mjs';

const ANO = 2031; // só este arquivo usa este ano
const marca = randomUUID().slice(0, 5);
const CULTO = `Culto ${marca}`;
let p, admin, tania;

before(async () => {
  await limparAno(ANO);
  [admin, tania] = await Promise.all([criarPessoa(`Gerente ${marca}`, { papel: 'admin' }), criarPessoa(`Tânia ${marca}`, { permissoes: poder(['escalas'], 'criar', 'editar') })]);
  p = await entrar(admin);
});
const eventos = (titulo) => gravou(servidor.from('eventos').select('*').eq('titulo', titulo).gte('data', `${ANO}-01-01`).lte('data', `${ANO}-12-31`).order('data'));

async function criarEvento(dia, titulo, tag, hora, repetir) {
  await abrirJanela(p, `[data-dia="${dia}"]`);
  await p.fill('[name=titulo]', titulo);
  await p.selectOption('[name=tag]', { label: tag });
  await p.fill('[name=hora]', hora);
  if (repetir) await p.selectOption('[name=repetir]', repetir);
  const conta = repetir && await texto(p, '[data-conta]');
  await salvar(p);
  return conta;
}

passo('Cria eventos, com repetição semanal e mensal', async () => {
  await ir(p, `agenda/${ANO}`);
  assert.equal(await texto(p, 'h1'), `Agenda de ${ANO}`);
  assert.deepEqual(await textos(p, '.escolha a'), ['Próximos 12 meses', String(ANO - 1), String(ANO), String(ANO + 1)]);
  assert.equal(await criarEvento(`${ANO}-01-04`, CULTO, 'Culto', '10:30', '7'), 'Serão criados 52 eventos.');
  assert.equal((await eventos(CULTO)).length, 52);

  await abrirJanela(p, `[data-dia="${ANO}-01-12"]`);
  assert.equal(await texto(p, '[name=repetir] >> option >> nth=3'), 'Todo mês, no 2º domingo');
  await p.click('[data-fechar]');
  assert.equal(await criarEvento(`${ANO}-01-12`, `Ensaio ${marca}`, 'Ensaio', '08:30', 'mes'), 'Serão criados 12 eventos.');
  assert.equal((await eventos(`Ensaio ${marca}`))[11].data, `${ANO}-12-14`);
  await criarEvento(`${ANO}-07-15`, `Semana ${marca}`, 'Programa especial', '19:30');
});

passo('A janela avisa o que falta', async () => {
  await abrirJanela(p, '[data-criar]');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe o título.');
  await p.fill('[name=titulo]', 'x');
  await p.fill('[name=data]', '');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe uma data válida.');
  await p.fill('[name=data]', `${ANO}-05-05`);
  await p.selectOption('[name=repetir]', '7');
  await p.fill('[name=ate]', `${ANO}-05-01`);
  await confirmar(p);
  await p.waitForSelector('dialog .erro:text("precisa vir depois")');
  await p.fill('[name=ate]', '2050-05-01');
  await confirmar(p);
  await p.waitForSelector('dialog .erro:text("no máximo 200")');
  await p.click('[data-fechar]');
});

passo('Dois tipos no mesmo dia aparecem nas duas cores', async () => {
  await abrirJanela(p, `[data-dia="${ANO}-03-29"]`);
  assert.deepEqual(await textos(p, 'dialog .programa'), [`10:30 ${CULTO}`]);
  await p.click('dialog [data-novo]');
  await p.fill('[name=titulo]', `Ceia ${marca}`);
  await p.selectOption('[name=tag]', { label: 'Santa Ceia' });
  await p.fill('[name=hora]', '17:00');
  await salvar(p);
  const cores = await p.locator(`[data-dia="${ANO}-03-29"] i`).evaluateAll((els) => els.map((e) => e.className));
  assert.deepEqual(cores, ['cor-azul', 'cor-vinho']);
  await abrirJanela(p, `[data-dia="${ANO}-03-29"]`);
  assert.deepEqual(await textos(p, 'dialog .programa'), [`10:30 ${CULTO}`, `17:00 Ceia ${marca}`]);
  await p.click('[data-fechar]');
});

passo('As tags mudam pelo site, e o calendário acompanha', async () => {
  await redesenhou(p, () => p.click('a:text("Editar tags")'));
  await abrirJanela(p, '[data-incluir]');
  await p.fill('dialog [name=nome]', `Vigília ${marca}`);
  await p.click('dialog label:has([value=laranja])');
  await salvar(p);
  await abrirJanela(p, '[data-incluir]');
  await p.fill('dialog [name=nome]', `vigília ${marca} `);
  await confirmar(p);
  await p.waitForSelector('dialog .erro:text("Já existe uma tag com este nome.")');
  await p.click('[data-fechar]');

  await ir(p, `agenda/${ANO}`);
  await abrirJanela(p, `[data-dia="${ANO}-07-15"]`);
  await redesenhou(p, () => p.click('dialog a'));
  await abrirJanela(p, '[data-editar]');
  await p.selectOption('[name=tag]', { label: `Vigília ${marca}` });
  await salvar(p);
  assert.ok((await p.getAttribute('.capa', 'class')).includes('cor-laranja'), 'a capa do evento usa a cor da tag');

  await ir(p, 'tags');
  await abrirJanela(p, `[aria-label="Editar Vigília ${marca}"]`);
  await p.click('dialog label:has([value=rosa])');
  await salvar(p);
  await ir(p, `agenda/${ANO}`);
  assert.equal(await quantos(p, `[data-dia="${ANO}-07-15"] i.cor-rosa`), 1);
  await ir(p, 'tags');
  await abrirJanela(p, `[aria-label="Editar Vigília ${marca}"]`);
  await excluirAberto(p);
  await ir(p, `agenda/${ANO}`);
  assert.equal(await quantos(p, `[data-dia="${ANO}-07-15"] i.cor-nenhuma`), 1, 'excluir a tag não apaga o evento');
  assert.ok((await textos(p, '.legenda li')).includes('Sem tag'));
});

const incluirMomento = async (tipo, horario, campos = {}) => {
  await abrirJanela(p, '.botao[data-momento=""]');
  await p.selectOption('[name=tipo]', tipo);
  await p.fill('[name=horario]', horario);
  if (campos.outraPessoa) await p.selectOption('[name=pessoa]', { label: 'Outra pessoa ou grupo' });
  for (const [campo, valor] of Object.entries(campos)) await p.fill(`dialog [name=${campo}]`, valor);
  await salvar(p);
};
const ordemNaTela = () => textos(p, '.ordem strong');

passo('Monta a liturgia e muda a ordem', async () => {
  const [{ id }] = await eventos(CULTO);
  await ir(p, `evento/${id}`);
  assert.equal(await texto(p, '.capa-dados'), `Sábado, 4 de janeiro de ${ANO}, às 10:30`);
  assert.deepEqual(await textos(p, '.vazio'), ['Ainda sem liturgia', 'Ainda sem escala']);
  await incluirMomento('recepcao', '10:30', { outraPessoa: 'Equipe da recepção' }); // sem nome: usa o do tipo
  await incluirMomento('hino', '10:35', { momento: 'Abertura', hino: '501' });
  await incluirMomento('oracao', '10:40', { outraPessoa: 'Ancião' });
  await incluirMomento('musica', '10:45', { momento: 'Louvor', musica: 'Ele vem', outraPessoa: 'Coral' });
  await incluirMomento('pregacao', '11:00', { outraPessoa: 'Pr. Marcos' });
  assert.deepEqual(await ordemNaTela(), ['Recepção', 'Abertura', 'Oração', 'Louvor', 'Mensagem']);
  assert.deepEqual((await textos(p, '.ordem li')).slice(1, 4), ['10:35 Abertura Hino 501', '10:40 Oração Ancião', '10:45 Louvor Ele vem Coral']);

  await abrirJanela(p, '.botao[data-momento=""]');
  await p.selectOption('[name=tipo]', 'outro');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe o nome do momento.');
  await p.selectOption('[name=tipo]', 'hino');
  await p.fill('[name=hino]', 'x12');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'O hino é só o número, com até 4 algarismos.');
  await p.click('[data-fechar]');

  assert.equal(await quantos(p, '[data-mover]'), 0, 'as setas só aparecem quando pedidas');
  await redesenhou(p, () => p.click('[data-ordenar]'));
  assert.ok(await p.isDisabled('[aria-label="Subir Recepção"]') && await p.isDisabled('[aria-label="Descer Mensagem"]'));
  await redesenhou(p, () => p.click('[aria-label="Subir Oração"]'));
  assert.deepEqual(await ordemNaTela(), ['Recepção', 'Oração', 'Abertura', 'Louvor', 'Mensagem']);
  await redesenhou(p, () => p.click('[data-ordenar]'));
  assert.equal(await quantos(p, '[data-mover]'), 0);
  const gravada = await gravou(servidor.from('liturgia').select('momento').eq('evento_id', id).order('ordem'));
  assert.deepEqual(gravada.map((l) => l.momento), ['Recepção', 'Oração', 'Abertura', 'Louvor', 'Mensagem']);

  await abrirJanela(p, '[aria-label="Editar Louvor"]');
  assert.equal(await excluirAberto(p), 'Excluir Louvor?');
  assert.deepEqual(await ordemNaTela(), ['Recepção', 'Oração', 'Abertura', 'Mensagem']);
});

const escalar = async (funcao, pessoa, outros = {}) => {
  await abrirJanela(p, '.botao[data-escala=""]');
  await p.selectOption('[name=funcao]', { label: funcao });
  await p.selectOption('[name=pessoa]', { label: pessoa });
  for (const [campo, valor] of Object.entries(outros)) await p.fill(`dialog [name=${campo}]`, valor);
  await salvar(p);
};

passo('Monta a escala escolhendo a pessoa em uma lista', async () => {
  await abrirJanela(p, '.botao[data-escala=""]');
  assert.equal(await quantos(p, '[name=outraFuncao]:visible, [name=outraPessoa]:visible'), 0);
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Escolha a função.');
  await p.selectOption('[name=funcao]', { label: 'Som' });
  await p.selectOption('[name=pessoa]', { label: 'Outra pessoa ou grupo' });
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Escreva o nome.');
  await p.click('[data-fechar]');

  await escalar('Som', tania.nome);
  await escalar('Outra função', 'Outra pessoa ou grupo', { outraFuncao: 'Diácono', outraPessoa: 'Ana e Carlos' });
  await escalar('Mídia', admin.nome);
  await escalar('Pregador', 'Em aberto');
  // Quem escreve o nome certinho em vez de escolher também fica com a escala ligada ao login.
  await escalar('Recepção', 'Outra pessoa ou grupo', { outraPessoa: `tania ${marca}` });
  assert.deepEqual(await textos(p, '.escalados li'), ['Pregador Em aberto', `Recepção ${tania.nome}`, 'Mídia Você', `Som ${tania.nome}`, 'Diácono Ana e Carlos']);
  const [{ id }] = await eventos(CULTO);
  const linhas = await gravou(servidor.from('escalas').select('funcao, responsavel, perfil_id').eq('evento_id', id));
  const de = (funcao) => linhas.find((s) => s.funcao === funcao);
  assert.equal(de('Som').perfil_id, tania.id);
  assert.deepEqual([de('Recepção').perfil_id, de('Recepção').responsavel], [tania.id, tania.nome]);
  assert.equal(de('Diácono').perfil_id, null);

  await abrirJanela(p, '[aria-label="Editar Diácono"]');
  assert.deepEqual([await p.inputValue('[name=outraFuncao]'), await p.inputValue('[name=outraPessoa]')], ['Diácono', 'Ana e Carlos']);
  await p.selectOption('[name=pessoa]', { label: 'Em aberto' });
  await salvar(p);
  assert.ok((await textos(p, '.escalados li')).includes('Diácono Em aberto'));
});

passo('A liturgia usa os nomes da escala, para não digitar duas vezes', async () => {
  const trocarPessoa = async (momento, opcao) => {
    await abrirJanela(p, `.ordem [aria-label="Editar ${momento}"]`);
    const primeira = await texto(p, '[name=pessoa] option >> nth=0');
    await p.selectOption('[name=pessoa]', opcao);
    await salvar(p);
    return primeira;
  };
  const linha = async (momento) => (await textos(p, '.ordem li')).find((l) => l.includes(momento));
  assert.equal(await linha('Recepção'), '10:30 Recepção Equipe da recepção', 'o nome escrito vale mais que o da escala');
  assert.equal(await trocarPessoa('Recepção', ''), `${tania.nome}, da escala`);
  assert.equal(await linha('Recepção'), `10:30 Recepção ${tania.nome}`);
  assert.equal(await trocarPessoa('Mensagem', ''), 'Quem estiver na escala');
  assert.equal(await linha('Mensagem'), '11:00 Mensagem', 'ainda não há pregador');
  await abrirJanela(p, '.escalados [aria-label="Editar Pregador"]');
  await p.selectOption('[name=pessoa]', { label: admin.nome });
  await salvar(p);
  assert.equal(await linha('Mensagem'), '11:00 Mensagem Você');
  assert.equal(await trocarPessoa('Abertura', { label: tania.nome }), 'Ninguém');
  assert.equal(await linha('Abertura'), `10:35 Abertura Hino 501 ${tania.nome}`);
  const [{ id }] = await eventos(CULTO);
  const nomes = await gravou(servidor.from('liturgia').select('momento, responsavel, perfil_id').eq('evento_id', id).order('ordem'));
  assert.deepEqual(nomes.map((l) => [l.momento, l.responsavel, l.perfil_id]), [
    ['Recepção', '', null], ['Oração', 'Ancião', null], ['Abertura', tania.nome, tania.id], ['Mensagem', '', null]]);
});

passo('Copia a liturgia e a escala de outro evento', async () => {
  const lista = await eventos(CULTO);
  await ir(p, `evento/${lista[1].id}`);
  await abrirJanela(p, '[data-copiar=liturgia]');
  assert.equal((await textos(p, 'dialog option:checked'))[0], `Sábado, 04/01, ${CULTO}`);
  await salvar(p);
  assert.deepEqual(await ordemNaTela(), ['Recepção', 'Oração', 'Abertura', 'Mensagem']);
  const tela = await texto(p, '.ordem');
  assert.ok(!tela.includes('501') && !tela.includes('Ancião') && !tela.includes(tania.nome), 'hinos e nomes não vêm sem pedir');
  await abrirJanela(p, '[data-copiar=escalas]');
  await p.check('[name=nomes]');
  await salvar(p);
  assert.deepEqual(await textos(p, '.escalados li'), ['Pregador Você', `Recepção ${tania.nome}`, 'Mídia Você', `Som ${tania.nome}`, 'Diácono Em aberto']);
  assert.ok((await texto(p, '.ordem')).endsWith('Mensagem Você'), 'a liturgia já mostra quem veio na escala');
});

const nomesDosBotoes = (seletor) => p.locator(seletor).evaluateAll((todos) => todos.map((b) => b.ariaLabel ?? b.innerText.trim()));
const dataNoPrograma = () => p.locator('.programa:has(.editando) .folhinha').getAttribute('aria-label');

passo('A aba Liturgia monta, edita e muda a ordem sem abrir o evento', async () => {
  await ir(p, `liturgia/${ANO}-01`);
  assert.equal(await texto(p, 'h1'), `Liturgia de janeiro de ${ANO}`);
  assert.deepEqual(await textos(p, '.programa h3'), [CULTO, CULTO]);
  assert.deepEqual(await textos(p, '.dobra summary'), ['Ver a liturgia'], 'só o dia mais próximo já vem aberto');

  await abrirJanela(p, '[data-montar]');
  assert.deepEqual((await textos(p, '.escolher button:visible')).slice(0, 2), [`Ensaio ${marca} Domingo, 12/01, às 08:30`, `${CULTO} Sábado, 18/01, às 10:30`], 'só os eventos sem liturgia');
  assert.equal(await quantos(p, '.escolher button:visible'), 8);
  await p.click('[data-mais]');
  assert.equal(await quantos(p, '.escolher button:visible'), 32);
  await redesenhou(p, () => p.click('.escolher button >> nth=1'));
  assert.equal(await dataNoPrograma(), `Sábado, 18 de janeiro de ${ANO}`);
  assert.equal(await texto(p, '.editando .vazio'), 'Ainda sem liturgia');
  assert.deepEqual(await nomesDosBotoes('.editando button'), ['Incluir momento', 'Copiar de outro evento', 'Pronto']);

  await abrirJanela(p, '.editando [data-copiar]');
  await salvar(p);
  assert.deepEqual(await textos(p, '.editando .ordem strong'), ['Recepção', 'Oração', 'Abertura', 'Mensagem']);
  await redesenhou(p, () => p.click('.editando [data-ordenar]'));
  await redesenhou(p, () => p.click('.editando [aria-label="Subir Abertura"]'));
  assert.equal(await quantos(p, '[data-pronto]'), 0, 'um Pronto de cada vez');
  await redesenhou(p, () => p.click('.editando [data-ordenar]'));
  await incluirMomento('hino', '11:30', { momento: 'Final', hino: '12' });
  await p.click('[data-pronto]');
  assert.equal(await quantos(p, '.editando'), 0);
  assert.deepEqual(await textos(p, '.dobra[open] .ordem strong'), ['Recepção', 'Abertura', 'Oração', 'Mensagem', 'Final'], 'continua aberto depois do Pronto');
  assert.equal(await quantos(p, '.dobra:not([open])'), 1);
});

passo('A aba Escalas monta em outro mês, exclui e cria o evento que falta', async () => {
  await ir(p, `escalas/${ANO}-01`);
  await abrirJanela(p, '[data-montar]');
  while (await p.isVisible('[data-mais]')) await p.click('[data-mais]');
  await redesenhou(p, () => p.click(`.escolher button:has-text("Semana ${marca}")`));
  assert.equal(await texto(p, 'h1'), `Escalas de julho de ${ANO}`, 'vai para o mês do evento');
  assert.deepEqual(await nomesDosBotoes('.editando button'), ['Escalar pessoa', 'Copiar de outro evento', 'Pronto']);
  await escalar('Som', tania.nome);
  assert.deepEqual(await textos(p, '.editando li'), [`Som ${tania.nome}`]);
  await abrirJanela(p, '.editando [aria-label="Editar Som"]');
  assert.equal(await excluirAberto(p), 'Excluir Som?');
  assert.equal(await texto(p, '.editando .vazio'), 'Ainda sem escala');
  await p.click('[data-pronto]');
  assert.equal(await texto(p, '.vazio'), 'Nenhuma escala ainda');

  await abrirJanela(p, '[data-montar]');
  await p.click('dialog [data-novo]');
  await p.waitForSelector('dialog [name=titulo]');
  assert.equal(await p.inputValue('[name=data]'), `${ANO}-07-01`);
  await p.fill('[name=titulo]', `Retiro ${marca}`);
  await p.fill('[name=data]', `${ANO}-08-05`);
  await p.selectOption('[name=repetir]', '7');
  await p.fill('[name=ate]', `${ANO}-08-31`);
  await salvar(p);
  assert.equal(await texto(p, 'h1'), `Escalas de agosto de ${ANO}`);
  assert.equal(await dataNoPrograma(), `Terça-feira, 5 de agosto de ${ANO}`, 'de uma repetição, abre o primeiro');
  await gravou(servidor.from('eventos').delete().eq('titulo', `Retiro ${marca}`));

  await ir(p, `escalas/${ANO}-01`);
  assert.equal(await quantos(p, '.editando'), 0);
  await p.click('[data-abrir] >> nth=0');
  assert.equal(await quantos(p, '.editando'), 1);
  await ir(p, 'inicio');
  await ir(p, `escalas/${ANO}-01`);
  assert.equal(await quantos(p, '.editando'), 0, 'sair da aba encerra a edição');
});

passo('Muda e exclui "este e os próximos"', async () => {
  const lista = await eventos(CULTO);
  await ir(p, `evento/${lista[1].id}`);
  await abrirJanela(p, '[data-editar]');
  await p.fill('[name=titulo]', `${CULTO} novo`);
  await p.check('[value=proximos]');
  await salvar(p);
  assert.equal(await texto(p, 'h1'), `${CULTO} novo`);
  assert.equal((await eventos(CULTO)).length, 1);
  const novos = await eventos(`${CULTO} novo`);
  assert.equal(novos.length, 51);
  await ir(p, `evento/${novos[40].id}`);
  await abrirJanela(p, '[data-apagar]');
  assert.equal(await texto(p, 'dialog p'), `Sábado, 18 de outubro de ${ANO}. A liturgia e a escala também são apagadas.`);
  await p.check('[value=proximos]');
  await redesenhou(p, () => p.click('dialog .botao.perigo'));
  assert.equal(await texto(p, 'h1'), `Agenda de ${ANO}`);
  assert.equal((await eventos(`${CULTO} novo`)).length, 40);
  const mudancas = await gravou(servidor.from('historico').select('acao, item').eq('perfil_id', admin.id).eq('area', 'agenda').like('item', '%repetições'));
  assert.deepEqual(mudancas.map((h) => h.acao).sort(), ['alterou', 'excluiu', 'incluiu', 'incluiu', 'incluiu'], 'uma linha por repetição, não uma por evento');
});

passo('Mudar o dia de uma repetição leva os próximos junto', async () => {
  const TITULO = `Reunião ${marca}`;
  const serie = randomUUID();
  await gravou(servidor.from('eventos').insert(['01-08', '01-15', '01-22', '01-29', '02-05'] // quartas-feiras
    .map((dia) => ({ titulo: TITULO, data: `${ANO}-${dia}`, hora: '19:30', serie }))));
  const antes = await eventos(TITULO);
  await ir(p, `evento/${antes[2].id}`);
  await abrirJanela(p, '[data-editar]');
  await p.fill('[name=data]', `${ANO}-01-23`); // de quarta para quinta
  await p.fill('[name=hora]', '20:00');
  await p.fill('[name=observacoes]', 'Com jantar');
  await p.check('[value=proximos]');
  await salvar(p);
  const depois = await eventos(TITULO);
  assert.deepEqual(depois.map((e) => `${e.data} ${e.hora} ${e.observacoes}`), [
    `${ANO}-01-08 19:30:00 `, `${ANO}-01-15 19:30:00 `, `${ANO}-01-23 20:00:00 Com jantar`, `${ANO}-01-30 20:00:00 `, `${ANO}-02-06 20:00:00 `]);
  await gravou(servidor.from('eventos').delete().eq('titulo', TITULO));
});

passo('Quem edita só as escalas vê o resto sem botões de editar', async () => {
  const q = await entrar(tania, { tamanho: CELULAR });
  await ir(q, `agenda/${ANO}`);
  assert.equal(await quantos(q, '[data-criar], .dia.livre, a:text("Editar tags")'), 0);
  await ir(q, 'tags');
  assert.equal(await quantos(q, '[data-item], [data-incluir]'), 0);
  const [{ id }] = await eventos(CULTO);
  await ir(q, `evento/${id}`);
  assert.equal(await quantos(q, '[data-momento], [data-ordenar], [data-editar], [data-apagar]'), 0);
  assert.equal(await quantos(q, '.lapis[data-escala]'), 5);
  await abrirJanela(q, '.lapis[data-escala]');
  assert.equal(await quantos(q, 'dialog [data-excluir]'), 0, 'editar não dá o direito de excluir');
  await q.click('[data-fechar]');

  await ir(q, `escalas/${ANO}-01`);
  assert.equal(await texto(q, 'h1'), `Escalas de janeiro de ${ANO}`);
  assert.deepEqual(await textos(q, '.escolha a'), ['Próximas', 'Passadas', 'Dezembro', 'Fevereiro'], 'o mês escolhido fica no botão do calendário');
  assert.equal(await texto(q, '[data-calendario]'), 'Janeiro');
  assert.equal(await quantos(q, '.programa'), 2);
  assert.equal(await quantos(q, '.voce'), 5, 'duas funções em cada culto e um momento da liturgia');
  await abrirJanela(q, '[data-montar]');
  assert.equal(await quantos(q, 'dialog [data-novo]'), 0);
  assert.equal(await texto(q, 'dialog .dica'), 'O evento não está aqui? Peça a quem cuida da Agenda para criar.');
  await q.click('[data-fechar]');
  await q.click('[data-minhas]');
  assert.equal(await quantos(q, '.programa'), 2);
  await redesenhou(q, () => q.click(`.escolha a:text("Fevereiro")`));
  assert.equal(await texto(q, '.vazio'), 'Nenhuma escala com o seu nome');
  await q.click('[data-minhas]');
  assert.equal(await texto(q, '.vazio'), 'Nenhuma escala ainda');

  await ir(q, `liturgia/${ANO}-01`);
  assert.equal(await quantos(q, '.programa'), 3);
  assert.equal(await quantos(q, '[data-montar], [data-abrir], [data-momento]'), 0, 'na Liturgia, só lê');
  await q.click('[data-minhas]');
  assert.equal(await quantos(q, '.programa'), 2);
});

passo('Escalas e Liturgia mostram as que já passaram e as datas escolhidas', async () => {
  const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const antigos = await gravou(servidor.from('eventos').insert(Array.from({ length: 13 }, (_, i) => ({
    data: dia(-7 * (i + 1)), hora: '10:30', titulo: `Antigo ${marca}`, tag_id: null }))).select('id, data').order('data', { ascending: false }));
  await gravou(servidor.from('escalas').insert(antigos.map((e) => ({ evento_id: e.id, funcao: 'Som', responsavel: 'Fulano' }))));
  await ir(p, 'escalas');
  assert.equal(await quantos(p, `.programa:has-text("Antigo ${marca}")`), 0, 'as próximas não têm as que já passaram');
  await redesenhou(p, () => p.click('.escolha a:text("Passadas")'));
  assert.equal(await texto(p, 'h1'), 'Escalas passadas');
  assert.equal(await quantos(p, '.programa'), 10);
  const meus = () => p.locator(`.programa:has-text("Antigo ${marca}")`).evaluateAll((x) => x.map((y) => y.dataset.evento));
  // Entre elas estão as dos dados de exemplo; pede mais até chegar na última destas.
  for (let n = 10; (await meus()).length < 13; n = await quantos(p, '.programa')) {
    await p.click('[data-antigas]');
    await p.waitForFunction((antes) => document.querySelectorAll('.programa').length > antes, n);
  }
  assert.deepEqual(await meus(), antigos.map((e) => e.id), 'da mais recente para a mais antiga');

  await ir(p, `escalas/${antigos[2].data}_${antigos[1].data}`);
  assert.equal(await quantos(p, `.programa:has-text("Antigo ${marca}")`), 2);
  await abrirJanela(p, '[data-calendario]');
  await redesenhou(p, () => p.click('dialog [data-mes]'));
  assert.match(await texto(p, 'h1'), /^Escalas de [a-zç]+ de 20\d\d$/, 'o mês inteiro vira o título');
  await ir(p, 'escalas/2027-02-31');
  assert.equal(await texto(p, 'h1'), 'Escalas', 'uma data que não existe abre as próximas');
  await ir(p, 'liturgia/passadas');
  assert.equal(await texto(p, 'h1'), 'Liturgias passadas');
  await gravou(servidor.from('eventos').delete().eq('titulo', `Antigo ${marca}`));
});

passo('Evento que não existe mais', async () => {
  await ir(p, `evento/${randomUUID()}`);
  assert.equal(await texto(p, 'h1'), 'Evento não encontrado');
  await ir(p, 'evento/123');
  assert.equal(await texto(p, '.vazio'), 'Ele pode ter sido excluído');
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros.filter((e) => !e.includes('409')), []));
