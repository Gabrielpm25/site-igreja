// Entrar, criar usuário, link para definir a senha, desativar e excluir, pelas telas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CELULAR, SENHA, SITE, abrir, abrirJanela, confirmar, criarPessoa, entrar, erros, excluirAberto, gravou, ir, passo, pedir, quantos, redesenhou, rolagemLateral, salvar, servidor, texto, textos } from './apoio.mjs';

const email = `${randomUUID().slice(0, 8)}@teste.org`;
let p, admin, link;

before(async () => { admin = await criarPessoa('Pr. Otávio Usuários', { papel: 'admin' }); });

passo('Senha errada avisa sem dizer qual dos dois está errado', async () => {
  p = await abrir({ permissions: ['clipboard-read', 'clipboard-write'] });
  await p.click('.entrada-form .botao');
  assert.equal(await texto(p, '.erro'), 'Informe o seu usuário ou e-mail.');
  await p.fill('[name=email]', admin.email);
  await p.fill('[name=senha]', 'errada');
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.erro:text("não conferem")');
  assert.equal(await texto(p, '.erro'), 'Usuário ou senha não conferem.');
  assert.equal(erros.splice(0).length, 1); // o navegador anota a resposta 400 do login
});

passo('Entra e é chamado pelo nome', async () => {
  await p.fill('[name=senha]', SENHA);
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.ola');
  assert.equal(await texto(p, '.ola'), 'Olá, Pr. Otávio');
});

passo('Cria um usuário e mostra a mensagem com o link da senha', async () => {
  await ir(p, 'usuarios');
  await abrirJanela(p, '[data-criar]');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Informe o nome.');
  await p.fill('dialog [name=nome]', 'Bento <b>Lima</b>');
  assert.equal(await p.inputValue('dialog [name=email]'), 'bento.blimab', 'sugere um usuário pelo nome');
  await p.fill('dialog [name=email]', email);
  assert.deepEqual(await textos(p, 'dialog .permissoes div'),
    ['Agenda', 'Escalas', 'Liturgia', 'Anúncios', 'Aniversariantes', 'Visitantes'].map((area) => `${area} Criar Editar Excluir`));
  assert.equal(await quantos(p, 'dialog .permissoes :checked'), 0, 'ninguém começa podendo mudar alguma coisa');
  await p.check('dialog [value=admin]');
  assert.equal(await p.isVisible('dialog .permissoes'), false, 'o administrador já pode tudo');
  await p.check('dialog [value=membro]');
  for (const area of ['Escalas', 'Visitantes']) {
    for (const acao of ['Criar', 'Editar']) await p.locator(`dialog [aria-label="${area}"]`).getByLabel(acao).check();
  }
  await confirmar(p);
  await p.waitForSelector('.convite');
  const convite = await p.textContent('.convite');
  await p.click('[data-copiar]');
  await p.waitForSelector('#aviso.visivel:text("Mensagem copiada")');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText().then((t) => t.replaceAll('\r\n', '\n'))), convite);
  link = convite.match(/https?:\S+/)[0];
  assert.ok(link.startsWith(`${SITE}#/convite/`));
  assert.match(convite, new RegExp(`Olá, Bento!.*${email}`, 's'));
  await p.click('[data-fechar]');
});

passo('A lista mostra o que cada pessoa pode fazer, com busca sem acento', async () => {
  await p.fill('[type=search]', email);
  assert.deepEqual(await textos(p, '.pessoas li'), [`B Bento <b>Lima</b> Escalas e Visitantes: criar e editar ${email} Falta criar a senha`]);
  await p.fill('[type=search]', 'OTAVIO USUARIOS');
  assert.equal(await texto(p, '.pessoas li .voce'), 'Você');
  await p.fill('[type=search]', 'ninguém com este nome');
  assert.equal(await texto(p, '.vazio'), 'Ninguém encontrado');
});

passo('Pelo link, a pessoa cria a própria senha e já entra', async () => {
  const q = await abrir({ tamanho: CELULAR });
  await q.evaluate((endereco) => { location.href = endereco; }, link); // com o site já aberto na entrada
  await q.waitForSelector('h1:text("Crie a sua senha")');
  assert.match(await texto(q, 'form p'), new RegExp(`^Olá, Bento! .*o e-mail ${email} e a senha`));
  await q.fill('[name=senha]', 'curta');
  await q.fill('[name=repetida]', 'curta');
  // O olho mostra o que foi digitado, um campo de cada vez.
  const tipos = () => q.locator('.senha input').evaluateAll((x) => x.map((i) => i.type));
  assert.deepEqual(await tipos(), ['password', 'password']);
  await q.getByRole('button', { name: 'Mostrar a senha' }).nth(1).click();
  assert.deepEqual(await tipos(), ['password', 'text']);
  assert.equal(await q.inputValue('[name=repetida]'), 'curta');
  await q.getByRole('button', { name: 'Mostrar a senha' }).nth(1).click();
  assert.deepEqual(await tipos(), ['password', 'password']);
  await q.click('form .botao');
  assert.equal(await texto(q, 'form .erro'), 'Crie uma senha com pelo menos 8 caracteres.');
  await q.fill('[name=senha]', 'minha-senha-9');
  await q.fill('[name=repetida]', 'minha-senha-8');
  await q.click('form .botao');
  await q.waitForSelector('form .erro:text("não são iguais")');
  await q.fill('[name=repetida]', 'minha-senha-9');
  await q.click('form .botao');
  await q.waitForSelector('.ola');
  assert.equal(await texto(q, '.ola'), 'Olá, Bento');
  assert.ok(!q.url().includes('convite'), 'o código sai do endereço');
  assert.equal(await rolagemLateral(q), 0);

  await ir(q, 'conta');
  assert.deepEqual(await textos(q, '.acesso h2'), ['Você pode criar e editar', 'Você pode ver']);
  assert.deepEqual(await textos(q, '.areas >> nth=0 >> li'), ['Escalas', 'Visitantes']);
  await q.click('.areas a:text("Visitantes")');
  await q.waitForSelector('h1:text("Visitantes")');
  // Usuários e Histórico não existem para quem não é administrador.
  await ir(q, 'inicio');
  assert.ok(!(await textos(q, 'nav a')).some((t) => ['Usuários', 'Histórico'].includes(t)));
  await q.goto(`${SITE}#/usuarios`);
  await q.waitForURL('**/#/inicio');
});

passo('Um link que já foi usado leva para a entrada e explica', async () => {
  const q = await abrir();
  await q.goto('about:blank');
  await q.goto(link);
  await q.waitForSelector('.erro:text("já foi usado ou venceu")');
  assert.equal(await texto(q, 'h1'), 'Entrar');
  assert.ok(erros.splice(0).every((e) => e.includes('410')));

  // Quem já está dentro do site e toca no link de novo continua dentro.
  const r = await entrar(admin);
  await r.evaluate((endereco) => { location.href = endereco; }, link);
  await r.waitForSelector('#aviso:text("já foi usado ou venceu")');
  await r.waitForSelector('.ola');
  erros.splice(0);
});

passo('Internet ruim no link: nada se perde', async () => {
  const pessoa = await criarPessoa(`Sinal ${randomUUID().slice(0, 5)}`);
  const token = await p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.includes('auth-token'))[1]).access_token);
  const { dados: { convite } } = await pedir('POST', `/api/usuarios/${pessoa.id}/senha`, token, {});
  const q = await abrir({ tamanho: CELULAR });
  await q.route('**/api/convite', (rota) => rota.abort());
  await q.evaluate((codigo) => { location.hash = `#/convite/${codigo}`; }, convite);
  await q.waitForSelector('.erro:text("Sem conexão")');
  await q.unroute('**/api/convite');
  await q.click('button:text("Tentar de novo")');
  await q.fill('[name=senha]', 'senha-do-sinal');
  await q.fill('[name=repetida]', 'senha-do-sinal');
  // A senha é salva, mas a resposta se perde.
  await q.route('**/api/convite/senha', async (rota) => { await rota.fetch(); await rota.abort(); });
  await q.click('form .botao');
  await q.waitForSelector('.erro:text("Sem conexão")');
  await q.unroute('**/api/convite/senha');
  await q.click('form .botao');
  await q.waitForSelector('.ola');

  // Redefinida com o site aberto: explica, em vez de pedir uma senha que a pessoa não tem.
  await pedir('POST', `/api/usuarios/${pessoa.id}/senha`, token, {});
  await q.reload();
  await q.waitForSelector('.erro:text("A sua senha foi redefinida")');
  erros.splice(0);
});

passo('Só exclui quem recebeu a permissão, e o site pergunta antes', async () => {
  const nome = `Visita ${randomUUID().slice(0, 6)}`;
  await gravou(servidor.from('visitantes').insert({ nome, data: '2042-01-04' }));
  const q = await entrar({ email, senha: 'minha-senha-9' }, { tamanho: CELULAR });
  const abrirVisita = async () => {
    await ir(q, 'visitantes');
    await q.fill('[type=search]', nome);
    await abrirJanela(q, `[aria-label="Editar ${nome}"]`);
  };
  await abrirVisita();
  assert.equal(await quantos(q, 'dialog [data-excluir]'), 0);

  await redesenhou(p, () => p.reload());
  await p.fill('[type=search]', email);
  await abrirJanela(p, '[data-editar]');
  assert.equal(await quantos(p, 'dialog .permissoes :checked'), 4, 'a janela abre com o que a pessoa já pode');
  await p.check('dialog [value="visitantes.excluir"]');
  await salvar(p);
  await p.fill('[type=search]', email);
  assert.deepEqual((await textos(p, '.pessoas li div span')).slice(0, 2), ['Escalas: criar e editar', 'Visitantes: criar, editar e excluir']);

  await redesenhou(q, () => q.reload());
  await abrirVisita();
  assert.equal(await excluirAberto(q), `Excluir ${nome}?`);
  assert.deepEqual(await gravou(servidor.from('visitantes').select('id').eq('nome', nome)), []);
  await ir(q, 'conta');
  assert.deepEqual(await textos(q, '.acesso h2'), ['Você pode criar e editar', 'Você pode criar, editar e excluir', 'Você pode ver']);
});

passo('Cada uma das 18 caixas guarda só a sua permissão', async () => {
  const marcadas = () => p.locator('dialog .permissoes :checked').evaluateAll((caixas) => caixas.map((c) => c.value));
  const gravadas = async () => (await gravou(servidor.from('perfis').select('permissoes').eq('email', email)))[0].permissoes;
  const abrirPessoa = async () => {
    await p.fill('[type=search]', email);
    await abrirJanela(p, '[data-editar]');
  };
  const NOMES = { agenda: 'Agenda', escalas: 'Escalas', liturgia: 'Liturgia', anuncios: 'Anúncios', aniversariantes: 'Aniversariantes', visitantes: 'Visitantes' };
  let antes = await gravadas();
  for (const [area, nome] of Object.entries(NOMES)) {
    for (const acao of ['criar', 'editar', 'excluir']) {
      await abrirPessoa();
      assert.deepEqual((await marcadas()).sort(), [...antes].sort());
      for (const valor of antes) await p.uncheck(`dialog [value="${valor}"]`);
      await p.getByRole('group', { name: nome }).getByLabel(acao).check();
      await salvar(p);
      antes = await gravadas();
      assert.deepEqual(antes, [`${area}.${acao}`]);
    }
  }

  // Outro administrador retira a permissão enquanto esta lista está aberta.
  await gravou(servidor.from('perfis').update({ permissoes: [] }).eq('email', email));
  await abrirPessoa();
  assert.deepEqual(await marcadas(), [], 'a janela mostra o que vale agora, não o da lista antiga');

  // Ou enquanto a própria janela está aberta: salvar não devolve nada sem a pessoa ver.
  for (const mudanca of [{ permissoes: ['agenda.criar'] }, { ativo: false }, { ativo: true, papel: 'admin' }]) {
    await gravou(servidor.from('perfis').update(mudanca).eq('email', email));
    await p.check('dialog [value="visitantes.criar"]');
    await confirmar(p);
    await p.waitForSelector('dialog .erro:text("Outro administrador mudou este usuário agora.")');
    await p.click('dialog [data-fechar]');
    const [agora] = await gravou(servidor.from('perfis').select('papel, ativo, permissoes').eq('email', email));
    assert.deepEqual({ ...agora, ...mudanca }, agora);
    assert.ok(!agora.permissoes.includes('visitantes.criar'));
    assert.match(erros.splice(0).join(), /^Failed to load resource: [^,]* 409 [^,]*$/);
    if (mudanca.papel) break;
    await abrirPessoa();
  }
  await gravou(servidor.from('perfis').update({ papel: 'membro', permissoes: [] }).eq('email', email));
});

passo('Senha nova, desativar e excluir', async () => {
  await redesenhou(p, () => p.reload());
  await p.fill('[type=search]', email);
  assert.equal(await quantos(p, '.pessoas .etiqueta'), 0, 'já criou a senha');
  await abrirJanela(p, '[data-editar]');
  // Redefinir: por um link ou com uma senha provisória, que o administrador pode trocar.
  const redefinir = async (como, senha) => {
    await p.click('dialog [data-senha]');
    await p.waitForSelector('dialog h2:text("Redefinir senha")');
    assert.equal(await p.isVisible('dialog [name=senha]'), false, 'o link já vem escolhido');
    await p.check(`dialog [value=${como}]`);
    if (senha) await p.fill('dialog [name=senha]', senha);
    await confirmar(p);
  };
  await redefinir('link');
  await p.waitForSelector('.convite');
  assert.match(await p.textContent('.convite'), /#\/convite\/\w{64}/);
  await p.click('[data-fechar]');
  await p.fill('[type=search]', email);
  await abrirJanela(p, '[data-editar]');
  await redefinir('senha', 'curta');
  assert.equal(await texto(p, 'dialog .erro'), 'A senha provisória precisa ter pelo menos 8 caracteres.');
  await p.fill('dialog [name=senha]', 'para-o-bento');
  await confirmar(p);
  await p.waitForSelector('.convite');
  assert.match(await p.textContent('.convite'), new RegExp(`E-mail: ${email}\nSenha provisória: para-o-bento\n`));
  await p.click('[data-fechar]');
  const q = await entrar({ email, senha: 'para-o-bento' }, { tamanho: CELULAR });
  assert.equal(await texto(q, 'h1'), 'Crie a sua senha');
  assert.deepEqual(await textos(q, 'nav a:visible, nav button:visible'), ['Sair'], 'nada que ainda não funcione');
  await q.close();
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
