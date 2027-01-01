// O Supabase deste computador: um banco Postgres de verdade, guardado em uma pasta, e a parte
// da API do Supabase que o site usa. As tabelas e as permissões vêm do banco.sql, sem mudanças.
import { createHmac, randomBytes, scrypt as scryptComRetorno, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { PGlite } from './pglite/index.js';

const scrypt = promisify(scryptComRetorno);
const DURACAO = 3600; // segundos de cada entrada; depois disso o navegador renova sozinho

class Falha extends Error {
  constructor(status, codigo, mensagem) {
    super(mensagem);
    this.status = status;
    this.code = codigo;
  }
}

// O que um projeto novo do Supabase já traz pronto antes do banco.sql.
const INICIO = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
    create role authenticated nologin noinherit;
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;
create schema if not exists auth;
grant usage on schema auth, public to anon, authenticated, service_role;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  senha text not null,
  raw_user_meta_data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table auth.users add column if not exists raw_app_meta_data jsonb not null default '{}';
create table if not exists auth.entradas (
  token text primary key,
  usuario uuid not null references auth.users (id) on delete cascade
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('app.usuario', true), '')::uuid
$$;`;

// ------------------------------------------------- Do endereço para o SQL
// Exemplo: eventos?select=id,tags(cor)&data=gte.2027-01-01&order=data.asc

const OPERADORES = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' };
const FORA_DOS_FILTROS = ['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'];
// As tabelas que vêm junto com um evento.
const LIGACOES = {
  tags: '"tags"."id" = "eventos"."tag_id"',
  escalas: '"escalas"."evento_id" = "eventos"."id"',
  liturgia: '"liturgia"."evento_id" = "eventos"."id"',
};
// O que as funções do banco devolvem. As que mudam registros recebem os dados do pedido.
const FUNCOES = { equipe: 'lista', backup: 'valor', situacao: 'valor', backup_atrasado: 'valor', restaurar: 'nada', alterar_proximos: 'lista' };
const MUDAM = ['restaurar', 'alterar_proximos'];

const recusar = (motivo) => { throw new Falha(400, 'PGRST100', motivo); };
const nome = (texto) => (/^\w+$/.test(texto) ? `"${texto}"` : recusar(`nome inválido: ${texto}`));
const valor = (texto) => `'${texto.replaceAll("'", "''")}'`;

function condicao(tabela, coluna, filtro) {
  const [, operador, resto] = /^(\w+)\.(.*)$/s.exec(filtro) ?? [];
  const campo = `${nome(tabela)}.${nome(coluna)}`;
  if (operador === 'is' && ['null', 'true', 'false'].includes(resto)) return `${campo} is ${resto}`;
  if (operador === 'in') return `${campo} in (${resto.slice(1, -1).split(',').map((v) => valor(v.replace(/^"|"$/g, ''))).join(', ')})`;
  if (!Object.hasOwn(OPERADORES, operador ?? '')) recusar(`filtro desconhecido: ${coluna}=${filtro}`);
  return `${campo} ${OPERADORES[operador]} ${valor(resto)}`;
}

// Filtros, ordem e limite de uma tabela. Os de uma tabela ligada vêm com o nome dela: liturgia.order
function detalhes(tabela, parametros, prefixo = '') {
  const itens = [...parametros].filter(([c]) => c.startsWith(prefixo) && !c.slice(prefixo.length).includes('.'))
    .map(([c, v]) => [c.slice(prefixo.length), v]);
  const { order, limit, offset } = Object.fromEntries(itens);
  const ordem = order?.split(',').map((item) => {
    const [coluna, ...modo] = item.split('.');
    return `${nome(tabela)}.${nome(coluna)}${modo.includes('desc') ? ' desc' : ''}`
      + `${modo.includes('nullsfirst') ? ' nulls first' : ''}${modo.includes('nullslast') ? ' nulls last' : ''}`;
  });
  return {
    onde: itens.filter(([c]) => !FORA_DOS_FILTROS.includes(c)).map(([c, v]) => condicao(tabela, c, v)),
    fim: `${ordem ? ` order by ${ordem.join(', ')}` : ''}${limit ? ` limit ${Number(limit)}` : ''}${offset ? ` offset ${Number(offset)}` : ''}`,
  };
}

// Separa pelas vírgulas que não estão dentro de parênteses.
const separar = (texto) => texto.replace(/\s/g, '').match(/[^,(]+(\([^)]*\))?/g) ?? [];

function selecionar(tabela, parametros, origem) {
  const { onde, fim } = detalhes(tabela, parametros);
  if (origem) onde.length = 0; // o resultado de uma mudança já vem filtrado
  const campos = (t, texto) => separar(texto).map((c) => `${nome(t)}.${c === '*' ? '*' : nome(c)}`);
  const colunas = separar(parametros.get('select') || '*').flatMap((item) => {
    const [, ligada, obrigatoria, dentro] = /^(\w+)(!inner)?\((.*)\)$/.exec(item) ?? [];
    if (!ligada) return campos(tabela, item);
    if (tabela !== 'eventos' || !Object.hasOwn(LIGACOES, ligada)) recusar(`${tabela} não se liga a ${ligada}`);
    const d = detalhes(ligada, parametros, `${ligada}.`);
    const daLigada = `from public.${nome(ligada)} where ${[LIGACOES[ligada], ...d.onde].join(' and ')}`;
    if (obrigatoria) onde.push(`exists (select 1 ${daLigada})`);
    const linhas = `select ${campos(ligada, dentro).join(', ')} ${daLigada}${d.fim}`;
    return ligada === 'tags' ? `(select row_to_json(l) from (${linhas}) l) as "tags"`
      : `(select coalesce(json_agg(l), '[]') from (${linhas}) l) as ${nome(ligada)}`;
  });
  return `select ${colunas.join(', ')} from ${origem ?? `public.${nome(tabela)}`} as ${nome(tabela)}`
    + `${onde.length ? ` where ${onde.join(' and ')}` : ''}${fim}`;
}

function mudar(metodo, tabela, parametros, corpo, preferir) {
  const t = nome(tabela);
  if (metodo === 'POST') {
    const linhas = [corpo].flat();
    const colunas = [...new Set(linhas.flatMap(Object.keys))].map(nome);
    const juntar = preferir.includes('merge-duplicates')
      ? ` on conflict (${tabela === 'configuracoes' ? 'nome' : 'id'}) do update set ${colunas.map((c) => `${c} = excluded.${c}`).join(', ')}` : '';
    return `insert into public.${t} as ${t} (${colunas.join(', ')})
      select ${colunas.join(', ')} from json_populate_recordset(null::public.${t}, $1::json)${juntar}`;
  }
  const { onde } = detalhes(tabela, parametros);
  if (!onde.length) recusar(`${metodo} sem filtro mudaria a tabela inteira`);
  if (metodo === 'DELETE') return `delete from public.${t} as ${t} where ${onde.join(' and ')}`;
  return `update public.${t} as ${t} set ${Object.keys(corpo).map((c) => `${nome(c)} = novo.${nome(c)}`).join(', ')}
    from json_populate_record(null::public.${t}, $1::json) as novo where ${onde.join(' and ')}`;
}

// Quando as linhas não têm todas os mesmos campos, cada grupo entra separado e o campo que
// falta fica com o valor padrão da tabela.
function agrupar(linhas) {
  const grupos = new Map();
  for (const linha of linhas) {
    const campos = Object.keys(linha).sort().join();
    grupos.set(campos, [...(grupos.get(campos) ?? []), linha]);
  }
  return [...grupos.values()];
}

// --------------------------------------------------------------- O banco

export async function abrirSupabase({ pasta, sql, chaves }) {
  const banco = await PGlite.create(pasta);
  await banco.exec(INICIO);
  await banco.exec(sql);
  let mudancas = 0; // quantas vezes algo mudou desde que o site abriu

  // Cada pedido roda com as permissões de quem pediu, como no Supabase.
  const como = (papel, usuario, fazer) => banco.transaction(async (t) => {
    await t.query("select set_config('role', $1, true), set_config('app.usuario', $2, true)", [papel, usuario ?? '']);
    return fazer(t);
  });
  const emJson = async (t, consulta, valores) =>
    (await t.query(`select coalesce(json_agg(r), '[]')::text as corpo from (${consulta}) r`, valores)).rows[0].corpo;

  async function dados({ metodo, caminho, parametros, corpo, preferir, papel, usuario }) {
    const [, funcao] = /^rpc\/(\w+)$/.exec(caminho) ?? [];
    if (funcao) {
      if (!Object.hasOwn(FUNCOES, funcao)) throw new Falha(404, 'PGRST202', `função desconhecida: ${funcao}`);
      const muda = MUDAM.includes(funcao);
      const chamada = `public.${funcao}(${muda ? '$1::jsonb' : ''})`;
      const valores = muda ? [JSON.stringify(corpo)] : [];
      const resposta = await como(papel, usuario, async (t) => {
        if (FUNCOES[funcao] === 'lista') return [200, await emJson(t, `select * from ${chamada}`, valores)];
        if (FUNCOES[funcao] === 'valor') return [200, (await t.query(`select to_json(${chamada})::text as corpo`)).rows[0].corpo];
        await t.query(`select ${chamada}`, valores);
        return [204, null];
      });
      if (muda) mudancas++;
      return resposta;
    }
    if (metodo === 'GET') return [200, await como(papel, usuario, (t) => emJson(t, selecionar(caminho, parametros)))];
    if (!['POST', 'PATCH', 'DELETE'].includes(metodo)) throw new Falha(405, 'PGRST117', 'método desconhecido');

    const mostrar = preferir.includes('return=representation');
    const grupos = metodo === 'POST' && preferir.includes('missing=default') ? agrupar([corpo].flat()) : [corpo];
    const respostas = await como(papel, usuario, async (t) => {
      const partes = [];
      for (const grupo of grupos) {
        const mudanca = mudar(metodo, caminho, parametros, grupo, preferir);
        const valores = metodo === 'DELETE' ? [] : [JSON.stringify(metodo === 'POST' ? [grupo].flat() : grupo)];
        if (!mostrar) { await t.query(mudanca, valores); continue; }
        const { rows } = await t.query(`with feito as (${mudanca} returning ${nome(caminho)}.*)
          select coalesce(json_agg(r), '[]')::text as corpo from (${selecionar(caminho, parametros, 'feito')}) r`, valores);
        partes.push(rows[0].corpo);
      }
      return partes;
    });
    if (caminho !== 'configuracoes') mudancas++;
    if (!mostrar) return [metodo === 'POST' ? 201 : 204, null];
    return [metodo === 'POST' ? 201 : 200, respostas.length === 1 ? respostas[0] : JSON.stringify(respostas.flatMap((r) => JSON.parse(r)))];
  }

  // ------------------------------------------------------------- Entradas

  const parte = (conteudo) => Buffer.from(JSON.stringify(conteudo)).toString('base64url');
  const assinar = (texto) => createHmac('sha256', chaves.segredo).update(texto).digest('base64url');
  const agora = () => Math.floor(Date.now() / 1000);

  function quemE(token) {
    const [cabecalho, corpo, assinatura] = token.split('.');
    if (!assinatura || assinatura !== assinar(`${cabecalho}.${corpo}`)) return null;
    const { sub, exp } = JSON.parse(Buffer.from(corpo, 'base64url'));
    return exp > agora() ? sub : null;
  }

  async function protegerSenha(senha) {
    const sal = randomBytes(16);
    return `${sal.toString('hex')}:${(await scrypt(senha, sal, 32)).toString('hex')}`;
  }
  async function senhaConfere(senha, protegida) {
    const [sal, resultado] = protegida.split(':').map((p) => Buffer.from(p, 'hex'));
    return timingSafeEqual(await scrypt(senha, sal, 32), resultado);
  }

  const comoUsuario = (u) => ({
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.created_at,
    created_at: u.created_at, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data, identities: [],
  });
  const acharUsuario = async (coluna, procurado) =>
    (await banco.query(`select * from auth.users where ${coluna} = $1`, [procurado])).rows[0];

  function entrada(usuario, renovar) {
    const exp = agora() + DURACAO;
    const corpo = `${parte({ alg: 'HS256', typ: 'JWT' })}.${parte({ sub: usuario.id, role: 'authenticated', aud: 'authenticated', exp })}`;
    return [200, JSON.stringify({
      access_token: `${corpo}.${assinar(corpo)}`, token_type: 'bearer', expires_in: DURACAO, expires_at: exp,
      refresh_token: renovar, user: comoUsuario(usuario),
    })];
  }

  async function entradas({ metodo, caminho, parametros, corpo, papel, usuario }) {
    const usuarios = /^admin\/users(?:\/([0-9a-f-]{36}))?$/.exec(caminho);
    if (usuarios) {
      if (papel !== 'service_role') throw new Falha(403, 'not_admin', 'só o servidor do site');
      const [, id] = usuarios;
      if (metodo === 'POST' && !id) {
        const email = corpo.email.trim().toLowerCase();
        if (await acharUsuario('email', email)) throw new Falha(422, 'email_exists', 'e-mail já cadastrado');
        const { rows: [novo] } = await banco.query(
          'insert into auth.users (email, senha, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4) returning *',
          [email, await protegerSenha(corpo.password), corpo.user_metadata ?? {}, corpo.app_metadata ?? {}]);
        return [200, JSON.stringify(comoUsuario(novo))];
      }
      if (!id || !await acharUsuario('id', id)) throw new Falha(404, 'user_not_found', 'usuário não encontrado');
      if (metodo === 'PUT') {
        // Junta ao que já havia; um valor nulo retira a chave.
        if (corpo.app_metadata) {
          await banco.query('update auth.users set raw_app_meta_data = jsonb_strip_nulls(raw_app_meta_data || $2) where id = $1', [id, corpo.app_metadata]);
        }
        if (corpo.email) await banco.query('update auth.users set email = $2 where id = $1', [id, corpo.email]);
        if (corpo.password) {
          await banco.query('update auth.users set senha = $2 where id = $1', [id, await protegerSenha(corpo.password)]);
          await banco.query('delete from auth.entradas where usuario = $1', [id]); // a senha nova encerra as entradas antigas
        }
      }
      if (metodo === 'DELETE') await banco.query('delete from auth.users where id = $1', [id]);
      return [200, JSON.stringify(metodo === 'DELETE' ? {} : comoUsuario(await acharUsuario('id', id)))];
    }
    if (caminho === 'token' && parametros.get('grant_type') === 'password') {
      const achado = await acharUsuario('email', String(corpo.email).trim().toLowerCase());
      if (!achado || !await senhaConfere(String(corpo.password), achado.senha)) {
        throw new Falha(400, 'invalid_credentials', 'e-mail ou senha não conferem');
      }
      const renovar = randomBytes(24).toString('base64url');
      await banco.query('insert into auth.entradas (token, usuario) values ($1, $2)', [renovar, achado.id]);
      return entrada(achado, renovar);
    }
    if (caminho === 'token') {
      const { rows: [achado] } = await banco.query(
        'select u.* from auth.entradas e join auth.users u on u.id = e.usuario where e.token = $1', [String(corpo.refresh_token)]);
      if (!achado) throw new Falha(400, 'refresh_token_not_found', 'entrada encerrada');
      return entrada(achado, corpo.refresh_token);
    }
    if (caminho === 'user' || caminho === 'logout') {
      const achado = usuario && await acharUsuario('id', usuario);
      if (!achado) throw new Falha(401, 'bad_jwt', 'entre de novo');
      return caminho === 'user' ? [200, JSON.stringify(comoUsuario(achado))] : [204, null];
    }
    throw new Falha(422, 'signup_disabled', 'os usuários são criados por um administrador');
  }

  // -------------------------------------------------------------- Pedidos

  async function atender(request) {
    const { pathname, searchParams } = new URL(request.url);
    const chave = request.headers.get('apikey');
    const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
    const eServidor = chave === chaves.secreta;
    const usuario = eServidor || !token || token === chave ? null : quemE(token);
    const texto = await request.text();
    const pedido = {
      metodo: request.method, caminho: pathname.replace(/^\/(auth|rest)\/v1\//, ''), parametros: searchParams, corpo: null, usuario,
      preferir: request.headers.get('Prefer') ?? '', papel: eServidor ? 'service_role' : usuario ? 'authenticated' : 'anon',
    };
    try {
      if (!eServidor && chave !== chaves.publica) throw new Falha(401, 'no_api_key', 'chave inválida');
      if (token && token !== chave && !eServidor && !usuario) throw new Falha(401, 'PGRST301', 'entre de novo');
      try { pedido.corpo = texto ? JSON.parse(texto) : null; } catch { throw new Falha(400, 'PGRST102', 'pedido inválido'); }
      const [status, corpo] = await (pathname.startsWith('/auth/') ? entradas(pedido) : dados(pedido));
      return new Response(corpo, { status, headers: corpo === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' } });
    } catch (erro) {
      if (!erro.code) console.error(erro);
      const status = erro.status ?? { 42501: usuario ? 403 : 401, 23505: 409, 23503: 409, PT422: 422 }[erro.code] ?? 400;
      return Response.json({ code: erro.code, error_code: erro.code, message: erro.message, msg: erro.message, details: null, hint: null }, { status });
    }
  }

  return { atender, banco, mudancas: () => mudancas, fechar: () => banco.close() };
}
