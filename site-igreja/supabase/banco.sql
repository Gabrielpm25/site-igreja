-- Site da igreja: tabelas, permissões, histórico e backup.
-- Cole tudo no Supabase em SQL Editor > New query e clique em Run.
-- Pode ser executado de novo sem apagar dados.

create schema if not exists app;

-- O que a equipe cadastra, na ordem em que um backup é gravado de volta.
create or replace function app.tabelas() returns text[]
language sql immutable as $$
  select array['tags','eventos','escalas','liturgia','anuncios','aniversariantes','visitantes']
$$;

-- ---------------------------------------------------------------- Tabelas

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  email text not null,
  papel text not null default 'membro' check (papel in ('admin', 'membro')),
  ativo boolean not null default false,
  trocar_senha boolean not null default false,
  criado_em timestamptz not null default now()
);
-- O que a pessoa pode criar, editar e excluir, área por área. Quem é admin pode tudo.
alter table public.perfis add column if not exists permissoes text[] not null default '{}' check (permissoes <@ array[
  'agenda.criar', 'agenda.editar', 'agenda.excluir',
  'escalas.criar', 'escalas.editar', 'escalas.excluir',
  'liturgia.criar', 'liturgia.editar', 'liturgia.excluir',
  'anuncios.criar', 'anuncios.editar', 'anuncios.excluir',
  'aniversariantes.criar', 'aniversariantes.editar', 'aniversariantes.excluir',
  'visitantes.criar', 'visitantes.editar', 'visitantes.excluir']);

-- Bancos mais antigos só guardavam as áreas que a pessoa edita: cada uma vira criar e editar.
do $$
begin
  if exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'perfis' and column_name = 'areas') then
    alter table public.perfis add column if not exists pode_excluir boolean not null default false;
    update public.perfis set permissoes = array(
      select area || '.' || acao from unnest(areas) as area, unnest(array['criar', 'editar', 'excluir']) as acao
      where area <> 'midia' and (acao <> 'excluir' or pode_excluir));
    alter table public.perfis drop column areas, drop column pode_excluir;
  end if;
end $$;

-- Tags do calendário. São editadas pelo site, na agenda.
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 40),
  -- Cores com contraste conferido para letra branca; os tons ficam no estilo.css.
  cor text not null default 'azul' check (cor in ('azul', 'celeste', 'turquesa', 'verde', 'oliva',
    'dourado', 'laranja', 'vermelho', 'vinho', 'rosa', 'roxo', 'cinza')),
  ordem bigint generated always as identity
);
create unique index if not exists tags_nome on public.tags (lower(trim(nome)));

insert into public.tags (nome, cor)
select nome, cor from (values (1, 'Culto', 'azul'), (2, 'Santa Ceia', 'vinho'), (3, 'Reunião', 'verde'),
  (4, 'Ensaio', 'dourado'), (5, 'Programa especial', 'roxo')) as iniciais (n, nome, cor)
where not exists (select 1 from public.tags) order by n;

create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  hora time,
  titulo text not null check (length(trim(titulo)) between 1 and 160),
  tag_id uuid references public.tags (id) on delete set null,
  local text not null default '',
  observacoes text not null default '',
  serie uuid, -- eventos criados juntos por uma repetição
  criado_em timestamptz not null default now()
);
create index if not exists eventos_data on public.eventos (data);
create index if not exists eventos_serie on public.eventos (serie);
create index if not exists eventos_tag on public.eventos (tag_id);

create table if not exists public.escalas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  funcao text not null check (length(trim(funcao)) between 1 and 80),
  responsavel text not null default '',
  perfil_id uuid references public.perfis (id) on delete set null,
  observacoes text not null default ''
);
create index if not exists escalas_evento on public.escalas (evento_id);
create index if not exists escalas_perfil on public.escalas (perfil_id);

create table if not exists public.liturgia (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  ordem integer not null default 1,
  horario time,
  momento text not null check (length(trim(momento)) between 1 and 120),
  tipo text not null default 'outro' check (tipo in
    ('recepcao','hino','musica','oracao','anuncio','aniversariante','pregacao','outro')),
  hino text not null default '',
  musica text not null default '',
  responsavel text not null default '',
  perfil_id uuid references public.perfis (id) on delete set null,
  observacoes text not null default ''
);
create index if not exists liturgia_evento on public.liturgia (evento_id, ordem);
create index if not exists liturgia_perfil on public.liturgia (perfil_id);

create table if not exists public.anuncios (
  id uuid primary key default gen_random_uuid(),
  data_inicial date not null,
  data_final date not null,
  titulo text not null check (length(trim(titulo)) between 1 and 160),
  mensagem text not null default '',
  destino text not null default 'Toda a igreja',
  ativo boolean not null default true,
  check (data_final >= data_inicial)
);

create table if not exists public.aniversariantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 120),
  dia smallint not null,
  mes smallint not null check (mes between 1 and 12),
  grupo text not null default '',
  mostrar boolean not null default true,
  check (dia between 1 and case
    when mes = 2 then 29 when mes in (4, 6, 9, 11) then 30 else 31 end)
);

create table if not exists public.visitantes (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  nome text not null check (length(trim(nome)) between 1 and 120),
  origem text not null default '',
  contato text not null default '',
  observacoes text not null default ''
);
create index if not exists visitantes_data on public.visitantes (data);

-- Quem incluiu, alterou ou excluiu cada registro.
create table if not exists public.historico (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  perfil_id uuid references public.perfis (id) on delete set null,
  quem text not null, -- nome na época, para continuar legível se a conta for excluída
  area text not null,
  acao text not null check (acao in ('incluiu', 'alterou', 'excluiu')),
  item text not null
);
create index if not exists historico_quando on public.historico (quando desc);

-- Chaves do Holyrics, do Google Drive e do programa do computador da mídia, e a situação do
-- backup. Só o servidor do site lê e grava.
create table if not exists public.configuracoes (
  nome text primary key check (nome in ('backup', 'drive', 'holyrics', 'programa')),
  valor jsonb not null
);

-- ---------------------------------------------- Quem é a pessoa conectada

create or replace function app.ativo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfis where id = auth.uid() and ativo)
$$;

create or replace function app.admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfis where id = auth.uid() and ativo and papel = 'admin')
$$;

-- `acao` é criar, editar ou excluir.
create or replace function app.pode(area text, acao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.perfis
    where id = auth.uid() and ativo and (papel = 'admin' or area || '.' || acao = any (permissoes)))
$$;

-- Nomes da equipe, para montar escalas sem expor e-mails e permissões.
create or replace function public.equipe() returns table (id uuid, nome text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome from public.perfis p
  where p.ativo and app.ativo() order by p.nome
$$;

-- Muda um evento e os próximos da mesma repetição, com as permissões de quem pede. As observações
-- são só deste evento. A mudança de dia vale para todos: se este passou de quarta para quinta, os
-- próximos também passam.
create or replace function public.alterar_proximos(jsonb) returns setof public.eventos
language sql set search_path = '' as $$
  update public.eventos e set
    titulo = $1 ->> 'titulo', tag_id = ($1 ->> 'tag_id')::uuid, hora = ($1 ->> 'hora')::time, local = $1 ->> 'local',
    observacoes = case when e.id = este.id then $1 ->> 'observacoes' else e.observacoes end,
    data = e.data + (($1 ->> 'data')::date - este.data)
  from public.eventos este
  where este.id = ($1 ->> 'id')::uuid and e.serie = este.serie and e.data >= este.data
  returning e.*
$$;

-- ------------------------------------------------ Perfil de cada usuário

-- O primeiro usuário do projeto vira administrador. Os demais nascem
-- desativados, e só o servidor do site os libera, a pedido de um administrador.
create or replace function app.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare primeiro boolean;
begin
  perform pg_advisory_xact_lock(hashtext('app.novo_usuario'));
  primeiro := not exists (select 1 from public.perfis);
  insert into public.perfis (id, nome, email, papel, ativo)
  values (
    new.id,
    coalesce(
      nullif(left(trim(new.raw_user_meta_data ->> 'nome'), 120), ''),
      nullif(left(split_part(new.email, '@', 1), 120), ''),
      'Sem nome'),
    coalesce(new.email, ''),
    case when primeiro then 'admin' else 'membro' end,
    primeiro);
  return new;
end $$;

drop trigger if exists criar_perfil on auth.users;
create trigger criar_perfil after insert on auth.users
  for each row execute function app.novo_usuario();

-- Corrigir o nome de uma pessoa corrige também onde ela está escalada.
create or replace function app.renomear() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.escalas set responsavel = new.nome where perfil_id = new.id;
  update public.liturgia set responsavel = new.nome where perfil_id = new.id;
  return null;
end $$;

drop trigger if exists renomear on public.perfis;
create trigger renomear after update of nome on public.perfis
  for each row when (old.nome <> new.nome) execute function app.renomear();

-- Usuários criados antes deste arquivo: o mais antigo vira administrador.
insert into public.perfis (id, nome, email, papel, ativo)
select u.id, coalesce(nullif(split_part(u.email, '@', 1), ''), 'Sem nome'), coalesce(u.email, ''),
  case when n.vazio and u.ordem = 1 then 'admin' else 'membro' end, n.vazio and u.ordem = 1
from (select id, email, row_number() over (order by created_at, id) ordem from auth.users) u,
     (select not exists (select 1 from public.perfis) vazio) n
on conflict (id) do nothing;

-- --------------------------------------------------- Registro de mudanças

create or replace function app.registrar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare linha jsonb; autor text;
begin
  -- Corrigir o nome de um usuário corrige a escala e a liturgia: basta registrar o usuário.
  -- Restaurar um backup regrava tudo: o servidor do site registra em uma linha só.
  if pg_trigger_depth() > 1 or current_setting('app.restaurando', true) = 'sim' then return null; end if;
  -- perfil_id só liga o nome ao login; o nome da pessoa está em responsavel.
  if tg_op = 'UPDATE' and to_jsonb(new) - 'perfil_id' = to_jsonb(old) - 'perfil_id' then
    return null;
  end if;
  linha := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  -- Excluir uma tag a retira dos eventos: basta registrar a tag.
  if tg_op = 'UPDATE' and linha - 'tag_id' = to_jsonb(old) - 'tag_id' and not exists (
    select 1 from public.tags where id = (to_jsonb(old) ->> 'tag_id')::uuid)
    and to_jsonb(old) ->> 'tag_id' is not null then
    return null;
  end if;
  -- Excluir um evento apaga a escala e a liturgia dele: basta registrar o evento.
  if tg_op = 'DELETE' and linha ? 'evento_id' and not exists (
    select 1 from public.eventos where id = (linha ->> 'evento_id')::uuid) then
    return null;
  end if;
  -- Uma repetição muda muitos eventos no mesmo pedido: vira uma linha só.
  if linha ->> 'serie' is not null then
    update public.historico h
    set item = case when h.item like '% e repetições' then h.item else h.item || ' e repetições' end
    where h.quando = now() and h.area = 'agenda' and h.perfil_id is not distinct from auth.uid();
    if found then return null; end if;
  end if;
  select nome into autor from public.perfis where id = auth.uid();
  insert into public.historico (perfil_id, quem, area, acao, item) values (
    case when autor is not null then auth.uid() end,
    coalesce(autor, 'Sistema'),
    case when tg_table_name in ('eventos', 'tags') then 'agenda' else tg_table_name end,
    case tg_op when 'INSERT' then 'incluiu' when 'UPDATE' then 'alterou' else 'excluiu' end,
    concat_ws(', ',
      case when tg_table_name = 'tags' then 'tag ' end
        || (linha ->> 'nome'),
      coalesce(linha ->> 'titulo', linha ->> 'momento', linha ->> 'funcao',
        case when tg_table_name <> 'tags' then linha ->> 'nome' end),
      nullif(linha ->> 'responsavel', ''),
      to_char(coalesce(
        (linha ->> 'data')::date,
        (linha ->> 'data_inicial')::date,
        (select e.data from public.eventos e where e.id = (linha ->> 'evento_id')::uuid)
      ), 'DD/MM/YYYY')));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array app.tabelas() loop
    execute format('drop trigger if exists registrar on public.%I', t);
    execute format('create trigger registrar after insert or update or delete on public.%I
      for each row execute function app.registrar()', t);
  end loop;
end $$;

-- ------------------------------------------------ Backup e configurações

-- Tudo o que a equipe cadastra e a lista de usuários. Senhas, chaves e histórico ficam de fora.
create or replace function public.backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text; linhas jsonb; tudo jsonb;
begin
  select jsonb_build_object('formato', 'site-igreja-1', 'quando', now(),
    'perfis', coalesce(jsonb_agg(to_jsonb(p) order by p.nome), '[]')) into tudo from public.perfis p;
  foreach t in array app.tabelas() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(l)), ''[]'') from public.%I l', t) into linhas;
    tudo := tudo || jsonb_build_object(t, linhas);
  end loop;
  return tudo;
end $$;

-- Troca tudo pelo que está em um backup, de uma vez: se algo falha, nada muda. Os usuários
-- ficam como estão. Quem mudou de login é achado pelo e-mail; quem não tem mais login fica
-- só com o nome na escala.
create or replace function public.restaurar(jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t text; linhas jsonb; colunas text; logins jsonb;
begin
  if $1 ->> 'formato' is distinct from 'site-igreja-1' or exists (
    select 1 from unnest(app.tabelas() || 'perfis'::text) as n where jsonb_typeof($1 -> n) is distinct from 'array') then
    raise exception 'não é um backup do site' using errcode = 'PT422';
  end if;
  select coalesce(jsonb_object_agg(antigo ->> 'id', coalesce(
      (select id from public.perfis where id = (antigo ->> 'id')::uuid),
      (select id from public.perfis where lower(email) = lower(antigo ->> 'email') limit 1))), '{}')
    into logins from jsonb_array_elements($1 -> 'perfis') as antigo;

  perform set_config('app.restaurando', 'sim', true);
  execute 'truncate ' || (select string_agg(format('public.%I', n), ', ') from unnest(app.tabelas()) as n);
  foreach t in array app.tabelas() loop
    linhas := $1 -> t;
    if t in ('escalas', 'liturgia') then
      select coalesce(jsonb_agg(l || jsonb_build_object('perfil_id', logins -> (l ->> 'perfil_id'))), '[]')
        into linhas from jsonb_array_elements(linhas) as l;
    end if;
    -- Um arquivo antigo pode não ter uma coluna criada depois: ela fica com o valor padrão.
    select string_agg(format('%I', c), ', ') into colunas from jsonb_object_keys(linhas -> 0) as c
      where exists (select 1 from pg_catalog.pg_attribute
        where attrelid = format('public.%I', t)::regclass and attname = c and not attisdropped);
    if colunas is not null then
      execute format('insert into public.%I (%s) overriding system value
        select %s from jsonb_populate_recordset(null::public.%I, $1)', t, colunas, colunas, t) using linhas;
    end if;
  end loop;
  perform setval(pg_get_serial_sequence('public.tags', 'ordem'), (select coalesce(max(ordem), 1) from public.tags));
  -- O nome que vale é o de hoje: pode ter sido corrigido depois do backup.
  update public.escalas e set responsavel = p.nome from public.perfis p where p.id = e.perfil_id and e.responsavel <> p.nome;
  update public.liturgia l set responsavel = p.nome from public.perfis p where p.id = l.perfil_id and l.responsavel <> p.nome;
end $$;

create or replace function public.situacao() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tamanho', pg_database_size(current_database()), 'registros', jsonb_build_object(
    'agenda', (select count(*) from public.eventos),
    'escalas', (select count(*) from public.escalas),
    'liturgia', (select count(*) from public.liturgia),
    'anuncios', (select count(*) from public.anuncios),
    'aniversariantes', (select count(*) from public.aniversariantes),
    'visitantes', (select count(*) from public.visitantes),
    'usuarios', (select count(*) from public.perfis)))
$$;

-- O menu do administrador avisa quando faz sete dias que não há backup.
create or replace function public.backup_atrasado() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.admin() and not exists (select 1 from public.configuracoes
    where nome = 'backup' and (valor ->> 'quando')::timestamptz > now() - interval '7 days')
$$;

-- ------------------------------------------------------------ Permissões

revoke all on all functions in schema app from public;
revoke all on function public.equipe(), public.backup_atrasado(), public.alterar_proximos(jsonb) from public, anon;
revoke all on function public.backup(), public.restaurar(jsonb), public.situacao() from public, anon, authenticated;
grant execute on function public.backup(), public.restaurar(jsonb), public.situacao() to service_role;
grant usage on schema app to authenticated;
grant execute on function app.ativo(), app.admin(), app.pode(text, text) to authenticated;
grant execute on function public.equipe(), public.backup_atrasado(), public.alterar_proximos(jsonb) to authenticated;

revoke all on public.perfis, public.eventos, public.escalas, public.liturgia,
  public.anuncios, public.aniversariantes, public.visitantes, public.historico, public.tags,
  public.configuracoes from anon, authenticated;

-- Perfis só mudam pelo servidor do site (service_role).
grant select on public.perfis, public.historico to authenticated;
grant select, insert, update, delete on public.eventos, public.escalas, public.liturgia,
  public.anuncios, public.aniversariantes, public.visitantes, public.tags to authenticated;
grant select, insert, update, delete on public.perfis, public.eventos, public.escalas,
  public.liturgia, public.anuncios, public.aniversariantes, public.visitantes,
  public.historico, public.tags, public.configuracoes to service_role;

alter table public.perfis enable row level security;
drop policy if exists ver on public.perfis;
create policy ver on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select app.admin()));

alter table public.historico enable row level security;
drop policy if exists ver on public.historico;
create policy ver on public.historico for select to authenticated using ((select app.admin()));

-- Sem nenhuma regra, ninguém lê as configurações além do servidor do site.
alter table public.configuracoes enable row level security;

-- Todo usuário ativo vê todas as áreas. Criar, editar e excluir são permissões separadas em cada uma.
do $$
declare t text; area text;
begin
  foreach t in array app.tabelas() loop
    area := case when t in ('eventos', 'tags') then 'agenda' else t end;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists ver on public.%I', t);
    execute format('drop policy if exists incluir on public.%I', t);
    execute format('drop policy if exists alterar on public.%I', t);
    execute format('drop policy if exists excluir on public.%I', t);
    execute format('create policy ver on public.%I for select to authenticated using ((select app.ativo()))', t);
    execute format('create policy incluir on public.%I for insert to authenticated with check ((select app.pode(%L, ''criar'')))', t, area);
    execute format('create policy alterar on public.%1$I for update to authenticated using ((select app.pode(%2$L, ''editar''))) with check ((select app.pode(%2$L, ''editar'')))', t, area);
    execute format('create policy excluir on public.%I for delete to authenticated using ((select app.pode(%L, ''excluir'')))', t, area);
  end loop;
end $$;
-- As funções das permissões antigas, que as regras acima deixaram de usar.
drop function if exists app.pode(text), app.pode_excluir(text);

notify pgrst, 'reload schema';
