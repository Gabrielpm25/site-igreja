// Entrar, criar usuário, senha provisória, desativar e excluir, pelas telas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CELULAR, SENHA, SITE, abrir, abrirJanela, confirmar, criarPessoa, entrar, erros, gravou, ir, passo, quantos, redesenhou, rolagemLateral, salvar, servidor, texto, textos } from './apoio.mjs';

const email = `${randomUUID().slice(0, 8)}@teste.org`;
let p, admin, provisoria;

before(async () => { admin = await criarPessoa('Pr. Otávio Usuários', { papel: 'admin' }); });

passo('Senha errada avisa sem dizer qual dos dois está errado', async () => {
  p = await abrir({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.click('.entrada-form .botao');
  assert.equal(await texto(p, '.erro'), 'Informe o seu e-mail.');
  await p.fill('[name=email]', admin.email);
  await p.fill('[name=senha]', 'errada');
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.erro:text("não conferem")');
  assert.equal(await texto(p, '.erro'), 'E-mail ou senha não conferem.');
  assert.equal(erros.splice(0).length, 1); // o navegador anota a resposta 400 do login
});

passo('Entra e é chamado pelo nome', async () => {
  await p.fill('[name=senha]', SENHA);
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.ola');
  assert.equal(await texto(p, '.ola'), 'Olá, Pr. Otávio');
});

passo('Cria um usuário e mostra a mensagem com a senha provisória', async () => {
  await ir(p, 'usuarios');
  await abrirJanela(p, '[data-criar]');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe o nome.');
  await p.fill('dialog [name=nome]', 'Bento <b>Lima</b>');
  await p.fill('dialog [name=email]', email);
  assert.deepEqual(await textos(p, 'dialog [data-areas] .opcao'), ['Agenda', 'Escalas', 'Liturgia', 'Anúncios', 'Aniversariantes', 'Visitantes']);
  await p.check('dialog [value=admin]');
  assert.equal(await p.isVisible('dialog [data-areas]'), false, 'administrador não precisa de lista de áreas');
  await p.check('dialog [value=membro]');
  await p.check('dialog [value=escalas]');
  await p.check('dialog [value=visitantes]');
  await confirmar(p);
  await p.waitForSelector('.convite');
  const convite = await p.textContent('.convite');
  await p.click('[data-copiar]');
  await p.waitForSelector('#aviso.visivel:text("Mensagem copiada")');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), convite);
  provisoria = convite.match(/provisória: (\S+)/)[1];
  assert.match(convite, new RegExp(`Olá, Bento!.*${email}`, 's'));
  await p.click('[data-fechar]');
});

passo('A lista mostra o que cada pessoa edita, com busca sem acento', async () => {
  await p.fill('[type=search]', email);
  assert.deepEqual(await textos(p, '.pessoas li'), [`B Bento <b>Lima</b> Edita Escalas e Visitantes ${email} Falta criar a senha`]);
  await p.fill('[type=search]', 'OTAVIO USUARIOS');
  assert.equal(await texto(p, '.pessoas li .voce'), 'Você');
  await p.fill('[type=search]', 'ninguém com este nome');
  assert.equal(await texto(p, '.vazio'), 'Ninguém encontrado');
});

passo('No primeiro acesso, a pessoa só sai da tela depois de criar a própria senha', async () => {
  const q = await entrar({ email, senha: provisoria }, { tamanho: CELULAR });
  assert.equal(await texto(q, 'h1'), 'Crie a sua senha');
  assert.equal(await q.isVisible('.menu-botao'), false);
  await ir(q, 'agenda');
  assert.equal(await texto(q, 'h1'), 'Crie a sua senha');
  await q.fill('[name=atual]', provisoria);
  await q.fill('[name=nova]', 'curta');
  await q.fill('[name=repetida]', 'curta');
  await q.click('form .botao');
  assert.equal(await texto(q, 'form .erro'), 'A senha nova precisa ter pelo menos 8 caracteres.');
  await q.fill('[name=nova]', 'minha-senha-9');
  await q.fill('[name=repetida]', 'minha-senha-8');
  await q.click('form .botao');
  await q.waitForSelector('form .erro:text("não são iguais")');
  await q.fill('[name=repetida]', 'minha-senha-9');
  await q.click('form .botao');
  await q.waitForSelector('.ola');
  assert.equal(await texto(q, '.ola'), 'Olá, Bento');
  assert.equal(await rolagemLateral(q), 0);

  await ir(q, 'conta');
  assert.deepEqual(await textos(q, '.acesso h2'), ['Você pode editar', 'Você pode ver']);
  assert.deepEqual(await textos(q, '.areas >> nth=0 >> li'), ['Escalas', 'Visitantes']);
  await q.click('.areas a:text("Visitantes")');
  await q.waitForSelector('h1:text("Visitantes")');
  // Usuários e Histórico não existem para quem não é administrador.
  await ir(q, 'inicio');
  assert.ok(!(await textos(q, 'nav a')).some((t) => ['Usuários', 'Histórico'].includes(t)));
  await q.goto(`${SITE}#/usuarios`);
  await q.waitForURL('**/#/inicio');
});

passo('Senha nova, desativar e excluir', async () => {
  await redesenhou(p, () => p.reload());
  await p.fill('[type=search]', email);
  assert.equal(await quantos(p, '.pessoas .etiqueta'), 0, 'já criou a senha');
  await abrirJanela(p, '[data-editar]');
  await p.check('dialog [name=novaSenha]');
  await confirmar(p);
  await p.waitForSelector('.convite');
  await p.click('[data-fechar]');
  await p.fill('[type=search]', email);
  assert.equal(await texto(p, '.pessoas .etiqueta'), 'Falta criar a senha');

  await abrirJanela(p, '[data-editar]');
  await p.uncheck('dialog [name=ativo]');
  await salvar(p);
  await p.fill('[type=search]', email);
  assert.equal(await texto(p, '.pessoas .etiqueta'), 'Desativado');

  await abrirJanela(p, '[data-editar]');
  await p.click('dialog [data-excluir]');
  await p.waitForSelector('dialog h2:text("Excluir Bento")');
  await redesenhou(p, () => p.click('dialog .botao.perigo'));
  await p.fill('[type=search]', email);
  assert.equal(await texto(p, '.vazio'), 'Ninguém encontrado');
  assert.deepEqual(await gravou(servidor.from('perfis').select('id').eq('email', email)), []);
});

passo('Quem está desativado não entra e sabe por quê', async () => {
  const parada = await criarPessoa('Desativada Usuários', { ativo: false });
  const q = await abrir();
  await q.fill('[name=email]', parada.email);
  await q.fill('[name=senha]', SENHA);
  await q.click('.entrada-form .botao');
  await q.waitForSelector('.erro:text("desativado")');
  assert.equal(await texto(q, '.erro'), 'Seu acesso está desativado. Fale com um administrador da igreja.');
});

passo('O administrador muda o próprio nome e o site já usa o novo', async () => {
  await p.fill('[type=search]', admin.email);
  await abrirJanela(p, '[data-editar]');
  assert.equal(await quantos(p, 'dialog [name=papel], dialog [name=ativo], dialog [data-excluir]'), 0);
  await p.fill('dialog [name=nome]', 'Irmão Otávio Usuários');
  await salvar(p);
  await ir(p, 'inicio');
  await p.waitForSelector('.ola');
  assert.equal(await texto(p, '.ola'), 'Olá, Irmão Otávio');
});

passo('O histórico mostra as mudanças de usuários, juntas por área', async () => {
  await ir(p, 'historico');
  const minhas = (await textos(p, '.mudancas > li')).filter((t) => t.includes('Otávio'));
  assert.ok(minhas.some((t) => t.includes('incluiu em Usuários Bento <b>Lima</b>')), minhas.join('\n'));
  assert.ok(minhas.some((t) => t.includes('excluiu de Usuários Bento <b>Lima</b>')), minhas.join('\n'));
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
