// Liberação indevida: tenta fazer o que não foi marcado, em todas as combinações de permissões, e
// passar por fora das telas. Tudo direto no banco e no servidor, que são quem decide. Fica em
// sozinho/ porque são milhares de mudanças, e a tela do histórico só mostra as 500 últimas.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { entrarComo, poder } from '../../dados.mjs';
import { LOCAL, SENHA, criarPessoa, gravou, limparAno, pedir, servidor } from '../apoio.mjs';

const ANO = 2045; // só este arquivo usa este ano
const AREAS = ['agenda', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes'];
const ACOES = ['criar', 'editar', 'excluir'];
const TODAS = poder(AREAS, ...ACOES);
const marca = randomUUID().slice(0, 5);
let culto;

// Uma linha nova de cada tabela e a área que manda nela.
const TABELAS = {
  tags: ['agenda', () => ({ nome: `Matriz ${marca} ${randomUUID().slice(0, 8)}` })],
  eventos: ['agenda', () => ({ data: `${ANO}-02-01`, titulo: `Matriz ${marca}` })],
  escalas: ['escalas', () => ({ evento_id: culto, funcao: `Matriz ${marca}` })],
  liturgia: ['liturgia', () => ({ evento_id: culto, momento: `Matriz ${marca}` })],
  anuncios: ['anuncios', () => ({ data_inicial: `${ANO}-02-01`, data_final: `${ANO}-02-02`, titulo: `Matriz ${marca}` })],
  aniversariantes: ['aniversariantes', () => ({ nome: `Matriz ${marca}`, dia: 3, mes: 2 })],
  visitantes: ['visitantes', () => ({ data: `${ANO}-02-01`, nome: `Matriz ${marca}` })],
};
const criarLinha = async (tabela) => (await gravou(servidor.from(tabela).insert(TABELAS[tabela][1]()).select('id')))[0].id;
const deixar = (id, mudanca) => gravou(servidor.from('perfis').update(mudanca).eq('id', id));

async function limpar() {
  await limparAno(ANO);
  for (const [tabela, coluna] of [['tags', 'nome'], ['aniversariantes', 'nome']]) await gravou(servidor.from(tabela).delete().like(coluna, `Matriz ${marca}%`));
}
before(async () => {
  await limpar();
  culto = (await gravou(servidor.from('eventos').insert({ data: `${ANO}-01-01`, titulo: `Matriz ${marca} culto` }).select('id')))[0].id;
});
test.after(limpar);

// Tenta tudo em uma tabela e devolve o que o banco deixou passar.
async function tentar(cliente, tabela, alvos) {
  const nova = TABELAS[tabela][1];
  const mudou = async (pedido) => { const { data } = await pedido.select('id'); return (data ?? []).length > 0; };
  const feito = {
    criar: await mudou(cliente.from(tabela).insert(nova())),
    editar: await mudou(cliente.from(tabela).update(nova()).eq('id', alvos[tabela])),
    // Incluir por cima de um registro que já existe é editar também.
    'criar e editar': await mudou(cliente.from(tabela).upsert({ id: alvos[tabela], ...nova() })),
    excluir: await mudou(cliente.from(tabela).delete().eq('id', alvos[tabela])),
  };
  if (feito.excluir) alvos[tabela] = await criarLinha(tabela);
  return feito;
}

// As 8 combinações de criar, editar e excluir em cada área, com as outras áreas fechadas e abertas.
let tentativas = 0;
test('Cada combinação de permissões deixa só o que foi marcado', async () => {
  await Promise.all(AREAS.map(async (area) => {
    const pessoa = await criarPessoa(`Matriz ${area}`);
    const cliente = await entrarComo(pessoa.email);
    const alvos = {};
    for (const tabela of Object.keys(TABELAS)) alvos[tabela] = await criarLinha(tabela);
    for (let n = 0; n < 16; n++) {
      const aqui = ACOES.filter((_, i) => n & (1 << i)).map((acao) => `${area}.${acao}`);
      const permissoes = [...aqui, ...(n & 8 ? TODAS.filter((p) => !p.startsWith(`${area}.`)) : [])];
      await deixar(pessoa.id, { permissoes });
      await Promise.all(Object.entries(TABELAS).map(async ([tabela, [dona]]) => {
        const pode = (acao) => permissoes.includes(`${dona}.${acao}`);
        const feito = await tentar(cliente, tabela, alvos);
        tentativas += Object.keys(feito).length;
        assert.deepEqual(feito, { criar: pode('criar'), editar: pode('editar'), 'criar e editar': pode('criar') && pode('editar'), excluir: pode('excluir') },
          `${tabela}, com ${permissoes.join(', ') || 'nada'}`);
      }));
    }
  }));
  assert.equal(tentativas, 6 * 16 * 7 * 4);
});

test('Quem tem todas as permissões ainda não é administrador', async (t) => {
  const pessoa = await criarPessoa('Matriz Tudo', { permissoes: TODAS });
  const outra = await criarPessoa('Matriz Alvo');
  const cliente = await entrarComo(pessoa.email);
  const token = (await cliente.auth.getSession()).data.session.access_token;
  const como = async () => (await gravou(servidor.from('perfis').select('papel, ativo, permissoes').eq('id', pessoa.id)))[0];
  const antes = await como();

  await t.test('não muda perfis, nem o próprio', async () => {
    for (const id of [pessoa.id, outra.id]) {
      for (const mudanca of [{ papel: 'admin' }, { permissoes: TODAS }, { ativo: true }, { nome: 'Trocado' }]) {
        assert.ok((await cliente.from('perfis').update(mudanca).eq('id', id).select()).error, JSON.stringify(mudanca));
      }
      assert.ok((await cliente.from('perfis').delete().eq('id', id).select()).error);
      assert.ok((await cliente.from('perfis').upsert({ id, nome: 'X', email: 'x@x.org', papel: 'admin', ativo: true }).select()).error);
    }
    // Os dados que a própria pessoa pode mudar no login não valem como permissão.
    await cliente.auth.updateUser({ data: { papel: 'admin', permissoes: TODAS, nome: 'Trocado' } });
    assert.deepEqual(await como(), antes);
    assert.deepEqual((await gravou(cliente.from('perfis').select('id'))).map((p) => p.id), [pessoa.id], 'vê só o próprio perfil');
  });
  await t.test('não cuida de usuários nem das configurações', async () => {
    const novo = { nome: 'Intruso', email: `${randomUUID()}@teste.org`, senha: 'provisoria1', papel: 'admin', permissoes: [], ativo: true };
    for (const [metodo, caminho, corpo] of [['POST', 'usuarios', novo], ['PATCH', `usuarios/${pessoa.id}`, novo], ['PATCH', `usuarios/${outra.id}`, novo], ['DELETE', `usuarios/${outra.id}`],
      ['GET', 'configuracoes/'], ['GET', 'configuracoes/programa'], ['POST', 'configuracoes/programa'], ['PUT', 'configuracoes/holyrics', { porta: 1, token: 'x' }], ['GET', 'configuracoes/backup'], ['PUT', 'configuracoes/backup', {}]]) {
      assert.equal((await pedir(metodo, `/api/${caminho}`, token, corpo)).status, 403, `${metodo} ${caminho}`);
    }
    assert.deepEqual(await como(), antes);
  });
  await t.test('não lê nem mexe no histórico, nas chaves e no backup', async () => {
    assert.deepEqual(await gravou(cliente.from('historico').select()), []);
    for (const pedido of [cliente.from('historico').insert({ quem: 'x', area: 'x', acao: 'incluiu', item: 'x' }), cliente.from('historico').delete().gt('id', 0), cliente.from('historico').update({ quem: 'x' }).gt('id', 0),
      cliente.from('configuracoes').select(), cliente.from('configuracoes').insert({ nome: 'holyrics', valor: {} }), cliente.from('configuracoes').delete().eq('nome', 'holyrics'),
      cliente.rpc('backup'), cliente.rpc('situacao'), cliente.rpc('restaurar', { formato: 'site-igreja-1' }),
      cliente.schema('app').rpc('pode', { area: 'agenda', acao: 'criar' }), cliente.schema('auth').from('users').select()]) assert.ok((await pedido).error);
  });
});

test('O que é retirado para de valer na hora, com a pessoa ainda conectada', async () => {
  const pessoa = await criarPessoa('Matriz Retirada', { papel: 'admin' });
  const cliente = await entrarComo(pessoa.email);
  const token = (await cliente.auth.getSession()).data.session.access_token;
  const alvos = Object.fromEntries(await Promise.all(Object.keys(TABELAS).map(async (t) => [t, await criarLinha(t)])));
  const tudo = async (esperado, quando) => {
    for (const tabela of Object.keys(TABELAS)) {
      const feito = await tentar(cliente, tabela, alvos);
      for (const [acao, deixou] of Object.entries(feito)) assert.equal(deixou, esperado, `${quando}: ${acao} em ${tabela}`);
    }
  };
  const servidorDoSite = async () => (await pedir('GET', '/api/configuracoes/', token)).status;
  const le = async () => (await gravou(cliente.from('eventos').select('id').limit(1))).length > 0;

  await tudo(true, 'administrador');
  assert.deepEqual([await servidorDoSite(), await le()], [200, true]);
  await deixar(pessoa.id, { papel: 'membro' });
  await tudo(false, 'deixou de ser administrador');
  assert.deepEqual([await servidorDoSite(), await le()], [403, true]);
  await deixar(pessoa.id, { permissoes: TODAS });
  await tudo(true, 'membro com tudo');
  await deixar(pessoa.id, { permissoes: [] });
  await tudo(false, 'sem as permissões');
  await deixar(pessoa.id, { permissoes: TODAS, papel: 'admin', ativo: false });
  await tudo(false, 'desativado');
  assert.deepEqual([await servidorDoSite(), await le()], [403, false]);
  await deixar(pessoa.id, { ativo: true });
  await tudo(true, 'ativo de novo');
  await servidor.auth.admin.deleteUser(pessoa.id);
  await tudo(false, 'conta excluída');
  assert.deepEqual([await servidorDoSite(), await le()], [401, false]);
});

test('Uma senha provisória nova encerra a entrada que estava aberta em outro aparelho', async () => {
  const admin = await criarPessoa('Matriz Admin', { papel: 'admin' });
  const pessoa = await criarPessoa('Matriz Aparelho');
  const perdido = await entrarComo(pessoa.email);
  const token = (await (await entrarComo(admin.email)).auth.getSession()).data.session.access_token;
  assert.ok(!(await perdido.auth.refreshSession()).error, 'antes, a entrada se renova');
  const r = await pedir('PATCH', `/api/usuarios/${pessoa.id}`, token, { nome: pessoa.nome, papel: 'membro', permissoes: [], ativo: true, senha: 'provisoria9' });
  assert.equal(r.status, 200);
  assert.ok((await perdido.auth.refreshSession()).error, 'depois, não se renova mais');
  await assert.rejects(entrarComo(pessoa.email, SENHA), 'a senha antiga não entra');
});

test('Uma permissão que não existe não é gravada', async () => {
  const pessoa = await criarPessoa('Matriz Inventada');
  for (const permissoes of [['tudo'], ['usuarios.criar'], ['agenda'], ['agenda.'], ['configuracoes.editar'], ['agenda.criar', 'AGENDA.EXCLUIR']]) {
    assert.ok((await servidor.from('perfis').update({ permissoes }).eq('id', pessoa.id).select()).error, permissoes.join());
  }
});

// O Supabase do teste libera sozinho tudo o que nasce em public; o banco.sql tem de fechar cada coisa.
test('Nada do banco ficou aberto por esquecimento', { skip: LOCAL && 'usa o psql' }, () => {
  const sql = (consulta) => execFileSync('psql', ['-h', '127.0.0.1', '-p', '5544', '-U', 'postgres', 'postgres', '-qAt', '-c', consulta], { encoding: 'utf8' }).trim();
  const tabelas = "from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f')";
  assert.equal(sql(`select count(*) ${tabelas}`), '10');
  assert.equal(sql(`select relname ${tabelas} and not relrowsecurity`), '', 'tabela sem regras');
  const liberado = (papel) => sql(`select relname || ': ' || string_agg(p, ', ' order by p) from (select relname, p ${tabelas.replace('from pg_class', "from pg_class, unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) as p")}
    and has_table_privilege('${papel}', oid, p)) as l group by relname order by relname`).split('\n');
  assert.deepEqual(liberado('anon'), ['']);
  const mudam = ['aniversariantes', 'anuncios', 'escalas', 'eventos', 'liturgia', 'tags', 'visitantes'].map((t) => `${t}: delete, insert, select, update`);
  assert.deepEqual(liberado('authenticated').sort(), [...mudam, 'historico: select', 'perfis: select'].sort());
  const funcoes = (papel, esquema) => sql(`select proname from pg_proc where pronamespace = '${esquema}'::regnamespace and has_function_privilege('${papel}', oid, 'execute') order by proname`).split('\n');
  assert.deepEqual([funcoes('anon', 'public'), funcoes('anon', 'app')], [[''], ['']]);
  assert.deepEqual([funcoes('authenticated', 'public'), funcoes('authenticated', 'app')], [['alterar_proximos', 'backup_atrasado', 'equipe'], ['admin', 'ativo', 'pode']]);
});
