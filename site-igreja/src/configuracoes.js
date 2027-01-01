// Parte técnica do site: backup, Google Drive, Holyrics e o programa "Preparar culto", do
// computador da mídia. As chaves ficam na tabela configuracoes, que só este servidor lê.
// No site local, env.LOCAL dá acesso às pastas do computador: pasta, completo(), guardar() e
// mostrarPrograma().
import { Erro, comoServidor, json, lerCorpo, registrar, respostaDoSupabase } from './comum.js';

const PORTA_PADRAO = 3500;
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // 2027-01-02
const texto = (valor, tamanho = 200) => (typeof valor === 'string' ? valor.trim().slice(0, tamanho) : '');

// ------------------------------------------------------- O que está guardado

const ler = async (env) => Object.fromEntries(
  (await comoServidor(env, '/rest/v1/configuracoes?select=nome,valor')).map((c) => [c.nome, c.valor]));

// Junta as mudanças ao que já estava guardado com o mesmo nome.
async function guardar(env, nome, mudancas) {
  const valor = { ...(await ler(env))[nome], ...mudancas };
  await comoServidor(env, '/rest/v1/configuracoes', {
    metodo: 'POST', corpo: { nome, valor }, preferir: 'resolution=merge-duplicates',
  });
  return valor;
}

// A chave que o código do Google Drive ou o programa usa para falar com o site.
export async function chaveDe(env, nome) {
  const guardado = (await ler(env))[nome];
  if (guardado?.chave) return guardado.chave;
  return (await guardar(env, nome, { chave: crypto.randomUUID().replaceAll('-', '') })).chave;
}

// ------------------------------------------------------------------- Backup

// O arquivo passa por aqui sem ser lido: o plano grátis dá pouco processamento por pedido.
const gerarBackup = (env) => respostaDoSupabase(env, '/rest/v1/rpc/backup', { metodo: 'POST', corpo: {} });

const arquivo = async (env) => new Response((await gerarBackup(env)).body, {
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

const nomeDoBackup = () => `backup-do-site-${hoje()}.json`;

// Anota como foi em cada lugar: um backup que deu certo em um não esconde a falha do outro.
async function anotar(env, onde, falha = null) {
  const { falhas } = (await ler(env)).backup ?? {};
  await guardar(env, 'backup', {
    ...(!falha && { quando: new Date().toISOString(), onde }), falhas: { ...falhas, [onde]: falha },
  });
}

async function enviarAoDrive(env, { link, chave }) {
  const endereco = new URL(link);
  endereco.searchParams.set('chave', chave);
  endereco.searchParams.set('nome', nomeDoBackup());
  const corpo = await (await gerarBackup(env)).arrayBuffer();
  let resposta;
  try {
    const r = await fetch(endereco, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: corpo });
    resposta = await r.json();
  } catch {
    throw new Erro(502, 'O Google não respondeu como esperado. Na implantação, confira se "Quem pode acessar" está em "Qualquer pessoa".');
  }
  if (!resposta.pasta) throw new Erro(502, 'O código no Google tem outra chave. Copie o código de novo e refaça a implantação.');
  await guardar(env, 'drive', { link, pasta: resposta.pasta });
  await anotar(env, 'drive');
}

// Na nuvem, quem guarda no computador da mídia é o programa Preparar culto.
const pastaDoBackup = (env, programa) => programa?.pasta ?? env.LOCAL?.pasta ?? '';
async function guardarNaPasta(env, pasta) {
  const conteudo = await (await gerarBackup(env)).text();
  try {
    await env.LOCAL.guardar(pasta, nomeDoBackup(), conteudo);
  } catch {
    throw new Erro(400, `O backup não foi guardado em ${pasta}. Confira se a pasta existe e aceita arquivos novos.`);
  }
  await anotar(env, 'computador');
}

// Todo dia, em todos os lugares ligados. `soNaPasta` é do site local, quando algo muda.
export async function fazerBackup(env, { soNaPasta = false } = {}) {
  // Esta consulta diária também evita que o Supabase grátis pause o projeto por falta de uso.
  const { drive, programa } = await ler(env);
  const pasta = env.LOCAL && pastaDoBackup(env, programa);
  const lugares = {
    ...(pasta && { computador: () => guardarNaPasta(env, pasta) }),
    ...(drive?.link && !soNaPasta && { drive: () => enviarAoDrive(env, drive) }),
  };
  for (const [onde, guardarNele] of Object.entries(lugares)) {
    try {
      await guardarNele();
    } catch (erro) {
      console.error('Backup', onde, erro);
      await anotar(env, onde, erro instanceof Erro ? erro.message : 'Erro inesperado no servidor.');
    }
  }
}

// --------------------------------------------------- Pedidos do administrador

async function situacao(env) {
  const [{ backup, drive, holyrics, programa }, banco] = await Promise.all([
    ler(env), comoServidor(env, '/rest/v1/rpc/situacao', { metodo: 'POST', corpo: {} }),
  ]);
  const pasta = pastaDoBackup(env, programa);
  return json({
    local: Boolean(env.LOCAL),
    banco,
    backup: {
      quando: backup?.quando ?? null, onde: backup?.onde, drive: drive?.link ? drive.pasta : '', computador: pasta,
      falhas: [drive?.link && backup?.falhas?.drive, pasta && backup?.falhas?.computador].filter(Boolean),
    },
    // O token não volta para a tela: só o final, para a pessoa reconhecer.
    holyrics: { porta: holyrics?.porta ?? PORTA_PADRAO, token: holyrics?.token?.slice(-4) ?? '', ultimo: programa?.ultimo ?? null },
  });
}

async function ligarDrive(request, env, eu) {
  const link = texto((await lerCorpo(request)).link, 500);
  const google = env.GOOGLE_SCRIPT ?? 'https://script.google.com'; // os testes usam outro endereço
  if (!URL.canParse(link) || new URL(link).origin !== google || !/^\/(a\/)?macros\/.*\/exec$/.test(new URL(link).pathname)) {
    throw new Erro(400, 'Cole o link do app da Web. Ele começa com https://script.google.com e termina com /exec.');
  }
  await enviarAoDrive(env, { link, chave: await chaveDe(env, 'drive') });
  await registrar(env, eu, 'alterou', 'configuracoes', 'Backup no Google Drive ligado');
  return json({ ok: true });
}

async function salvarPasta(request, env, eu) {
  const pasta = texto((await lerCorpo(request)).pasta);
  const completo = env.LOCAL ? env.LOCAL.completo(pasta) : /^([a-z]:\\|\\\\)[^<>:"/|?*]*$/i.test(pasta);
  if (pasta && !completo) throw new Erro(400, 'Escreva o caminho completo da pasta, como C:\\Backup do site.');
  if (pasta && env.LOCAL) await guardarNaPasta(env, pasta);
  await guardar(env, 'programa', { pasta });
  // O erro era da pasta antiga. A nova só é conferida quando o Preparar culto rodar.
  if (!env.LOCAL) await guardar(env, 'backup', { falhas: { ...(await ler(env)).backup?.falhas, computador: null } });
  await registrar(env, eu, 'alterou', 'configuracoes', pasta ? `Backup no computador da mídia, em ${pasta}` : 'Backup no computador da mídia desligado');
  return json({ ok: true });
}

async function salvarHolyrics(request, env, eu) {
  const corpo = await lerCorpo(request);
  const porta = Number(corpo.porta);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Erro(400, 'A porta é um número, como 3500.');
  const token = texto(corpo.token);
  if (!token && !(await ler(env)).holyrics?.token) throw new Erro(400, 'Informe o token do Holyrics.');
  await guardar(env, 'holyrics', token ? { porta, token } : { porta });
  await registrar(env, eu, 'alterou', 'configuracoes', 'Ligação com o Holyrics');
  return json({ ok: true });
}

async function restaurar(request, env, eu) {
  await respostaDoSupabase(env, '/rest/v1/rpc/restaurar', { metodo: 'POST', cru: await request.arrayBuffer() });
  await registrar(env, eu, 'alterou', 'configuracoes', 'Backup restaurado');
  return json({ ok: true });
}

export async function configurar(request, env, eu, parte) {
  switch (`${request.method} ${parte}`) {
    case 'GET ': return situacao(env);
    case 'GET drive': return json({ chave: await chaveDe(env, 'drive') });
    case 'PUT drive': return ligarDrive(request, env, eu);
    case 'DELETE drive':
      await guardar(env, 'drive', { link: '' });
      await registrar(env, eu, 'alterou', 'configuracoes', 'Backup no Google Drive desligado');
      return json({ ok: true });
    case 'PUT pasta': return salvarPasta(request, env, eu);
    case 'PUT holyrics': return salvarHolyrics(request, env, eu);
    case 'GET programa': return json({ chave: await chaveDe(env, 'programa') });
    // No site local não é preciso baixar: o programa já está em uma pasta deste computador.
    case 'POST programa':
      if (!env.LOCAL) return null;
      await env.LOCAL.mostrarPrograma();
      return json({ ok: true });
    // Uma chave nova faz os programas já baixados pararem de funcionar.
    case 'DELETE programa':
      await guardar(env, 'programa', { chave: '' });
      await registrar(env, eu, 'alterou', 'configuracoes', 'Programa Preparar culto bloqueado');
      return json({ ok: true });
    case 'GET backup': {
      const resposta = await arquivo(env);
      await anotar(env, 'baixado');
      return resposta;
    }
    case 'POST backup': {
      const { drive } = await ler(env);
      if (!drive?.link) throw new Erro(400, 'Ligue o Google Drive primeiro.');
      await enviarAoDrive(env, drive);
      return json({ ok: true });
    }
    case 'PUT backup': return restaurar(request, env, eu);
    default: return null;
  }
}

// --------------------------------- Programa "Preparar culto", do computador da mídia

// Os hinos e as músicas do próximo dia que tem algum, a começar por hoje.
async function proximosCultos(env) {
  const eventos = await comoServidor(env, `/rest/v1/eventos?data=gte.${hoje()}&select=data,hora,titulo,liturgia!inner(momento,tipo,hino,musica)`
    + '&liturgia.tipo=in.(hino,musica)&order=data,hora&liturgia.order=ordem&limit=20');
  return eventos.filter((e) => e.data === eventos[0].data).map((e) => ({
    titulo: e.titulo, hora: e.hora?.slice(0, 5) ?? '', data: e.data,
    itens: e.liturgia.map(({ momento, hino, musica }) => ({ momento, hino, musica })),
  }));
}

const lista = (valor) => (Array.isArray(valor) ? valor : []).slice(0, 50).map((v) => texto(v)).filter(Boolean);

export async function atenderPrograma(request, env, parte) {
  const { holyrics, programa } = await ler(env);
  const chave = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!programa?.chave || chave !== programa.chave) {
    throw new Erro(401, 'Este programa foi bloqueado. Baixe de novo no site, em Configurações > Holyrics.');
  }
  switch (`${request.method} ${parte}`) {
    case 'GET ': {
      const cultos = await proximosCultos(env);
      return json({
        data: cultos[0]?.data ?? null, cultos, pasta: env.LOCAL ? '' : programa.pasta ?? '',
        holyrics: { porta: holyrics?.porta ?? PORTA_PADRAO, token: holyrics?.token ?? '' },
      });
    }
    case 'GET backup':
      if (!programa.pasta) throw new Erro(403, 'O backup neste computador está desligado.');
      return arquivo(env);
    case 'POST ': {
      const r = await lerCorpo(request);
      if (r.backup === true) await anotar(env, 'computador');
      if (r.erro_no_backup) await anotar(env, 'computador', `No computador da mídia: ${texto(r.erro_no_backup)}`);
      await guardar(env, 'programa', { ultimo: {
        quando: new Date().toISOString(), erro: texto(r.erro, 500), data: texto(r.data, 10),
        prontos: Number(r.prontos) || 0, conferir: lista(r.conferir), faltam: lista(r.faltam),
      } });
      return json({ ok: true });
    }
    default: return null;
  }
}
