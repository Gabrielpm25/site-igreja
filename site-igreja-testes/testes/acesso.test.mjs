// Quem pode ver e mudar o quê, conferido direto no banco e no servidor do site.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { entrarComo, poder, publico } from '../dados.mjs';
import { LOCAL, SENHA, SITE, criarPessoa, gravou, limparAno, pedir, servidor } from './apoio.mjs';

const ANO = 2041; // só este arquivo usa este ano
const tokenDe = async (cliente) => (await cliente.auth.getSession()).data.session.access_token;

let admin, membro, eu, ela;
before(async () => {
  await limparAno(ANO);
  eu = await criarPessoa('Admin do Acesso', { papel: 'admin' });
  ela = await criarPessoa('Membro do Acesso');
  admin = await entrarComo(eu.email);
  membro = await entrarComo(ela.email);
  admin.token = await tokenDe(admin);
  membro.token = await tokenDe(membro);
});

test.after(async () => {
  await gravou(servidor.from('aniversariantes').delete().eq('nome', 'Aniversário do acesso'));
  await gravou(servidor.from('anuncios').delete().eq('titulo', 'Aviso do acesso'));
  await gravou(servidor.from('tags').delete().like('nome', 'Tag do acesso%'));
  const deFora = await gravou(servidor.from('perfis').select('id').eq('nome', 'De fora'));
  for (const { id } of deFora) await servidor.auth.admin.deleteUser(id);
});

test('O primeiro usuário vira administrador e os seguintes nascem sem acesso', { skip: LOCAL && 'usa o psql' }, () => {
  // Dentro de uma transação que é desfeita, para não mexer nos dados.
  const saida = execFileSync('psql', ['-h', '127.0.0.1', '-p', '5544', '-U', 'postgres', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', `
    begin; delete from auth.users;
    insert into auth.users (id, email) values (gen_random_uuid(), 'um@teste.org');
    insert into auth.users (id, email) values (gen_random_uuid(), 'dois@teste.org');
    select nome, papel, ativo from perfis order by papel; rollback;`], { encoding: 'utf8' });
  assert.equal(saida.trim(), 'um|admin|t\ndois|membro|f');
});

test('Só administradores cuidam dos usuários', async () => {
  const novo = { nome: 'Intruso', email: `${randomUUID()}@teste.org`, senha: 'provisoria1', papel: 'membro', permissoes: [] };
  assert.equal((await pedir('POST', '/api/usuarios', null, novo)).status, 401);
  assert.equal((await pedir('POST', '/api/usuarios', membro.token, novo)).status, 403);
  assert.equal((await pedir('PATCH', `/api/usuarios/${ela.id}`, membro.token, { ...novo, papel: 'admin', ativo: true })).status, 403);
  assert.equal((await pedir('DELETE', `/api/usuarios/${eu.id}`, membro.token)).status, 403);
  assert.ok((await membro.from('perfis').update({ papel: 'admin' }).eq('id', ela.id).select()).error, 'membro mudou o próprio perfil');
});

test('O membro vê só o próprio perfil, e da equipe só os nomes', async () => {
  assert.deepEqual((await gravou(membro.from('perfis').select('id'))).map((p) => p.id), [ela.id]);
  const equipe = await gravou(membro.rpc('equipe'));
  assert.ok(equipe.some((p) => p.id === eu.id));
  assert.deepEqual(Object.keys(equipe[0]), ['id', 'nome']);
  assert.equal((await gravou(membro.from('historico').select())).length, 0);
  assert.ok((await membro.from('historico').insert({ quem: 'x', area: 'x', acao: 'incluiu', item: 'x' })).error);
});

test('Criar usuário confere os dados', async () => {
  const base = { nome: 'Pessoa Nova', email: `${randomUUID()}@Teste.org`, senha: 'provisoria1', papel: 'membro', permissoes: ['escalas.criar', 'escalas.criar'] };
  const { status, dados } = await pedir('POST', '/api/usuarios', admin.token, base);
  assert.equal(status, 201);
  assert.deepEqual([dados.ativo, dados.trocar_senha, dados.permissoes, dados.email], [true, true, ['escalas.criar'], base.email.toLowerCase()]);
  // O administrador já pode tudo: se um dia voltar a ser membro, começa sem nenhuma permissão.
  const promovido = await pedir('PATCH', `/api/usuarios/${dados.id}`, admin.token, { ...base, senha: '', ativo: true, papel: 'admin' });
  assert.deepEqual([promovido.dados.papel, promovido.dados.permissoes], ['admin', []]);
  assert.equal((await pedir('POST', '/api/usuarios', admin.token, base)).dados.erro, 'Já existe um usuário com este e-mail.');
  for (const errado of [{ senha: '123' }, { permissoes: ['cofre.criar'] }, { permissoes: ['escalas'] }, { permissoes: undefined }, { papel: 'dono' }, { email: 'sem-arroba' }, { nome: ' ' }]) {
    const r = await pedir('POST', '/api/usuarios', admin.token, { ...base, email: `${randomUUID()}@teste.org`, ...errado });
    assert.equal(r.status, 400, JSON.stringify(errado));
  }
  assert.equal((await pedir('DELETE', `/api/usuarios/${dados.id}`, admin.token)).status, 200);
});

test('Todos veem todas as áreas, mas cada área só muda por quem pode', async (t) => {
  const linhas = {
    tags: { nome: `Tag do acesso ${randomUUID().slice(0, 6)}` },
    eventos: { data: `${ANO}-01-05`, titulo: 'Culto do acesso' },
    anuncios: { data_inicial: `${ANO}-01-01`, data_final: `${ANO}-01-08`, titulo: 'Aviso do acesso' },
    aniversariantes: { nome: 'Aniversário do acesso', dia: 29, mes: 2 },
    visitantes: { data: `${ANO}-01-05`, nome: 'Visita do acesso', contato: '99' },
  };
  const ids = {};
  for (const [tabela, linha] of Object.entries(linhas)) {
    await t.test(tabela, async () => {
      const [{ id }] = await gravou(admin.from(tabela).insert(linha).select('id'));
      ids[tabela] = id;
      assert.equal((await gravou(membro.from(tabela).select('id').eq('id', id))).length, 1, 'membro não vê');
      assert.equal((await membro.from(tabela).insert(linha)).error?.code, '42501', 'membro incluiu');
      assert.equal((await gravou(membro.from(tabela).update(linha).eq('id', id).select('id'))).length, 0, 'membro alterou');
      assert.equal((await gravou(membro.from(tabela).delete().eq('id', id).select('id'))).length, 0, 'membro excluiu');
    });
  }
  await t.test('quem tem Escalas edita escalas, e não a liturgia', async () => {
    const pessoa = await criarPessoa('Escalador do Acesso', { permissoes: poder(['escalas'], 'criar', 'editar') });
    const cliente = await entrarComo(pessoa.email);
    await gravou(cliente.from('escalas').insert({ evento_id: ids.eventos, funcao: 'Som', responsavel: pessoa.nome, perfil_id: pessoa.id }));
    await gravou(admin.from('liturgia').insert({ evento_id: ids.eventos, momento: 'Abertura', tipo: 'hino', hino: '501', responsavel: pessoa.nome, perfil_id: pessoa.id }));
    assert.equal((await gravou(cliente.from('liturgia').delete().eq('evento_id', ids.eventos).select('id'))).length, 0);
    assert.equal((await cliente.from('eventos').insert(linhas.eventos)).error?.code, '42501');

    // Corrigir o nome da pessoa corrige a escala e a liturgia.
    const nome = 'Escaladora do Acesso';
    const nomes = async (tabela) => (await gravou(admin.from(tabela).select('responsavel, perfil_id').eq('evento_id', ids.eventos)));
    assert.equal((await pedir('PATCH', `/api/usuarios/${pessoa.id}`, admin.token, { nome, papel: 'membro', permissoes: ['escalas.criar'], ativo: true })).status, 200);
    assert.deepEqual([...await nomes('escalas'), ...await nomes('liturgia')], Array(2).fill({ responsavel: nome, perfil_id: pessoa.id }));

    // Excluir a pessoa não apaga o nome dela.
    assert.equal((await pedir('DELETE', `/api/usuarios/${pessoa.id}`, admin.token)).status, 200);
    assert.deepEqual([...await nomes('escalas'), ...await nomes('liturgia')], Array(2).fill({ responsavel: nome, perfil_id: null }));
  });
  await t.test('criar, editar e excluir valem separados, área por área', async () => {
    const pessoa = await criarPessoa('Uma de cada vez');
    const cliente = await entrarComo(pessoa.email);
    const deixar = (mudanca) => gravou(servidor.from('perfis').update(mudanca).eq('id', pessoa.id));
    const doEvento = { escalas: { evento_id: ids.eventos, funcao: 'Porta' }, liturgia: { evento_id: ids.eventos, momento: 'Avisos' } };
    for (const [tabela, linha] of Object.entries({ ...linhas, ...doEvento })) {
      const area = ['tags', 'eventos'].includes(tabela) ? 'agenda' : tabela;
      const nova = () => (tabela === 'tags' ? { nome: `Tag do acesso ${randomUUID().slice(0, 6)}` } : linha);
      // Cria, edita e exclui um registro e devolve o que o banco deixou.
      const tentar = async () => {
        const [{ id }] = await gravou(servidor.from(tabela).insert(nova()).select('id'));
        return {
          criar: !(await cliente.from(tabela).insert(nova()).select('id')).error,
          editar: (await gravou(cliente.from(tabela).update(nova()).eq('id', id).select('id'))).length === 1,
          excluir: (await gravou(cliente.from(tabela).delete().eq('id', id).select('id'))).length === 1,
        };
      };
      for (const acao of ['criar', 'editar', 'excluir']) {
        await deixar({ permissoes: [`${area}.${acao}`] });
        assert.deepEqual(await tentar(), { criar: acao === 'criar', editar: acao === 'editar', excluir: acao === 'excluir' }, `${tabela}: só ${acao}`);
      }
      await deixar({ permissoes: poder([area], 'criar', 'editar', 'excluir'), ativo: false });
      assert.deepEqual(await tentar(), { criar: false, editar: false, excluir: false }, `${tabela}: desativado`);
      await deixar({ ativo: true });
    }
  });
  await t.test('mudar este evento e os próximos só pede a permissão de editar', async () => {
    const pessoa = await criarPessoa('Repetição do Acesso', { permissoes: poder(['agenda'], 'criar', 'excluir') });
    const cliente = await entrarComo(pessoa.email);
    const serie = randomUUID();
    const [{ id }] = await gravou(servidor.from('eventos').insert(['03', '10', '17'].map((d) => ({ data: `${ANO}-02-${d}`, titulo: 'Repetição do acesso', serie }))).select('id'));
    const mudar = (quem) => quem.rpc('alterar_proximos', { id, titulo: 'Repetição mudada', tag_id: null, data: `${ANO}-02-03`, hora: null, local: '', observacoes: '' }).select('id');
    assert.equal((await gravou(mudar(cliente))).length, 0);
    await gravou(servidor.from('perfis').update({ permissoes: ['agenda.editar'] }).eq('id', pessoa.id));
    assert.equal((await gravou(mudar(cliente))).length, 3);
    assert.ok((await mudar(publico())).error, 'sem entrar no site');
  });
  await t.test('o banco recusa dados impossíveis', async () => {
    assert.ok((await admin.from('aniversariantes').insert({ nome: 'X', dia: 31, mes: 4 })).error);
    assert.ok((await admin.from('tags').insert({ nome: 'Neon', cor: 'neon' })).error);
    assert.ok((await admin.from('anuncios').insert({ titulo: 'X', data_inicial: `${ANO}-02-02`, data_final: `${ANO}-02-01` })).error);
  });
  await t.test('o histórico guarda quem mudou o quê', async () => {
    for (const tabela of ['tags', 'eventos', 'visitantes']) await gravou(admin.from(tabela).delete().eq('id', ids[tabela]).select('id'));
    const linhas = (await gravou(admin.from('historico').select('quem, acao, area, item').eq('perfil_id', eu.id).order('id')))
      .map((h) => `${h.acao} ${h.area}: ${h.item}`);
    for (const esperada of [
      `incluiu agenda: Culto do acesso, 05/01/${ANO}`, `excluiu agenda: Culto do acesso, 05/01/${ANO}`,
      `incluiu liturgia: Abertura, Escalador do Acesso, 05/01/${ANO}`, `incluiu visitantes: Visita do acesso, 05/01/${ANO}`,
      'incluiu usuarios: Pessoa Nova', 'excluiu usuarios: Pessoa Nova', 'alterou usuarios: Escaladora do Acesso', 'excluiu usuarios: Escaladora do Acesso',
    ]) assert.ok(linhas.includes(esperada), `faltou "${esperada}" em:\n${linhas.join('\n')}`);
    // Excluir o evento apaga a liturgia junto, sem repetir no histórico.
    assert.ok(!linhas.some((l) => l.startsWith('excluiu liturgia')));
    const doSistema = await gravou(admin.from('historico').select('item').eq('quem', 'Sistema').like('item', '%Escaladora do Acesso%'));
    assert.deepEqual(doSistema, [], 'corrigir o nome não enche o histórico');
  });
});

test('Cadastro feito por fora do site não dá acesso a nada', { skip: LOCAL && 'o site local não aceita cadastro por fora' }, async () => {
  const fora = publico();
  const { data } = await fora.auth.signUp({ email: `${randomUUID()}@teste.org`, password: SENHA, options: { data: { nome: 'De fora', papel: 'admin' } } });
  assert.ok(data.session);
  assert.deepEqual(await gravou(fora.from('eventos').select()), []);
  assert.deepEqual(await gravou(fora.rpc('equipe')), []);
  assert.equal((await pedir('POST', '/api/usuarios', data.session.access_token, {})).status, 403);
});

test('Quem não entrou não lê nada', async () => {
  const anonimo = publico();
  for (const tabela of ['perfis', 'tags', 'eventos', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes', 'historico', 'configuracoes']) {
    assert.ok((await anonimo.from(tabela).select()).error, `anônimo leu ${tabela}`);
  }
  for (const funcao of ['equipe', 'backup_atrasado', 'backup', 'situacao']) assert.ok((await anonimo.rpc(funcao)).error, funcao);
});

test('Senhas: troca pela pessoa e senha nova pelo administrador', async () => {
  const pessoa = await criarPessoa('Senha do Acesso', { trocar_senha: true });
  const token = await tokenDe(await entrarComo(pessoa.email));
  const trocar = (atual, nova) => pedir('POST', '/api/minha-senha', token, { atual, nova });
  assert.equal((await trocar('errada', 'nova-senha-1')).dados.erro, 'A senha atual não confere.');
  assert.equal((await trocar(SENHA, SENHA)).status, 400);
  assert.equal((await trocar(SENHA, 'curta')).status, 400);
  assert.equal((await trocar(SENHA, 'nova-senha-1')).status, 200);
  const cliente = await entrarComo(pessoa.email, 'nova-senha-1');
  assert.equal((await gravou(cliente.from('perfis').select('trocar_senha')))[0].trocar_senha, false);

  const mudar = (corpo) => pedir('PATCH', `/api/usuarios/${pessoa.id}`, admin.token, { nome: pessoa.nome, papel: 'membro', permissoes: [], ativo: true, ...corpo });
  assert.equal((await mudar({ senha: 'provisoria2' })).dados.trocar_senha, true);
  const comNova = await entrarComo(pessoa.email, 'provisoria2');
  assert.ok((await gravou(comNova.from('eventos').select('id').limit(1))).length);
  // Desativar corta o acesso na hora, mesmo com a sessão aberta.
  assert.equal((await mudar({ ativo: false })).status, 200);
  assert.deepEqual(await gravou(comNova.from('eventos').select('id').limit(1)), []);
  assert.equal((await pedir('POST', '/api/minha-senha', await tokenDe(comNova), { atual: 'provisoria2', nova: 'outra-senha' })).status, 403);
});

test('O administrador não perde o próprio acesso sem querer', async () => {
  const p = { nome: eu.nome, papel: 'admin', permissoes: [], ativo: true };
  assert.equal((await pedir('PATCH', `/api/usuarios/${eu.id}`, admin.token, { ...p, papel: 'membro' })).status, 400);
  assert.equal((await pedir('PATCH', `/api/usuarios/${eu.id}`, admin.token, { ...p, ativo: false })).status, 400);
  assert.equal((await pedir('DELETE', `/api/usuarios/${eu.id}`, admin.token)).status, 400);
  assert.equal((await pedir('DELETE', `/api/usuarios/${randomUUID()}`, admin.token)).status, 404);
});

test('As configurações e o backup são só do servidor e dos administradores', async () => {
  for (const cliente of [membro, admin]) {
    assert.ok((await cliente.from('configuracoes').select()).error, 'as chaves ficam só no servidor');
    for (const [funcao, dados] of [['backup'], ['situacao'], ['restaurar', { formato: 'site-igreja-1' }]]) {
      assert.ok((await cliente.rpc(funcao, dados)).error, funcao);
    }
  }
  assert.equal(await gravou(membro.rpc('backup_atrasado')), false, 'o aviso é só para administradores');
  for (const [metodo, parte] of [['GET', ''], ['GET', 'drive'], ['PUT', 'drive'], ['DELETE', 'drive'], ['PUT', 'pasta'], ['PUT', 'holyrics'],
    ['GET', 'programa'], ['DELETE', 'programa'], ['GET', 'backup'], ['POST', 'backup'], ['PUT', 'backup']]) {
    const corpo = metodo === 'PUT' ? {} : undefined;
    assert.equal((await pedir(metodo, `/api/configuracoes/${parte}`, null, corpo)).status, 401, `${metodo} ${parte}`);
    assert.equal((await pedir(metodo, `/api/configuracoes/${parte}`, membro.token, corpo)).status, 403, `${metodo} ${parte}`);
  }
  for (const caminho of ['/api/programa', '/api/programa/backup']) assert.equal((await pedir('GET', caminho, admin.token)).status, 401, 'o programa tem chave própria');
});

test('Os endereços desconhecidos respondem', async () => {
  assert.equal((await pedir('GET', '/api/nada')).status, 404);
});
