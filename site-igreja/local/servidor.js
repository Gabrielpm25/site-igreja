// Abre o site neste computador, sem contas e sem internet: node local/servidor.js
// Os dados ficam em dados/ e o backup, em backups/. Só este computador consegue abrir o site.
//
// O "Esqueci a senha.cmd" roda node local/servidor.js senha, com o site aberto ou fechado.
import http from 'node:http';
import path from 'node:path';
import { exec, execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import site from '../src/servidor.js';
import { comoServidor, registrar } from '../src/comum.js';
import { chaveDe, fazerBackup } from '../src/configuracoes.js';
import { abrirSupabase } from './supabase.js';
import { mostrarLogin } from '../public/js/login.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = path.join(RAIZ, 'public');
const DADOS = path.join(RAIZ, 'dados');
const PROGRAMA = path.join(RAIZ, 'Preparar culto.cmd');
const PORTA = Number(process.env.PORTA ?? 8787);
const ENDERECO = `http://localhost:${PORTA}`;
const MAIOR_PEDIDO = 50 * 2 ** 20;
const DIAS_DE_BACKUP = 90; // os arquivos mais antigos são apagados da pasta

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.cmd': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};

const lerSeHouver = (arquivo) => readFile(arquivo, 'utf8').catch(() => null);

// As telas são lidas a cada pedido, mas estes arquivos só ao abrir. Se um deles muda depois, o site
// pede para ser aberto de novo: até lá, as regras do banco e do servidor são as antigas.
const lerPrograma = async () => (await Promise.all(['src/servidor.js', 'src/configuracoes.js', 'src/comum.js',
  'public/js/login.js', 'local/servidor.js', 'local/supabase.js', 'supabase/banco.sql'].map((arquivo) => lerSeHouver(path.join(RAIZ, arquivo))))).join('');
const aoAbrir = await lerPrograma();

// As chaves nascem na primeira vez e ficam só neste computador.
async function lerChaves() {
  const arquivo = path.join(DADOS, 'chaves.json');
  const guardadas = await lerSeHouver(arquivo);
  if (guardadas) return JSON.parse(guardadas);
  const sortear = () => randomBytes(32).toString('base64url');
  const novas = { publica: `sb_publishable_${sortear()}`, secreta: `sb_secret_${sortear()}`, segredo: sortear() };
  await writeFile(arquivo, JSON.stringify(novas));
  return novas;
}

async function guardarArquivo(pasta, nome, conteudo) {
  await mkdir(pasta, { recursive: true });
  const arquivo = path.join(pasta, nome);
  await writeFile(`${arquivo}.parte`, conteudo); // se a gravação parar no meio, o arquivo bom continua lá
  await rename(`${arquivo}.parte`, arquivo);
  const limite = `backup-do-site-${new Date(Date.now() - DIAS_DE_BACKUP * 864e5).toISOString().slice(0, 10)}.json`;
  for (const antigo of await readdir(pasta)) {
    if (/^backup-do-site-\d{4}-\d\d-\d\d\.json$/.test(antigo) && antigo < limite) await rm(path.join(pasta, antigo));
  }
}

// --------------------------------------------------------------- Pedidos

// Os mesmos cabeçalhos de proteção que o Cloudflare lê do arquivo _headers.
const protecoes = Object.fromEntries((await readFile(path.join(PUBLICO, '_headers'), 'utf8')).split('\n')
  .filter((linha) => /^\s+\S/.test(linha)).map((linha) => linha.trim().split(/:\s(.*)/s).slice(0, 2)));

async function pagina(caminho) {
  const arquivo = path.join(PUBLICO, decodeURIComponent(caminho));
  const tipo = TIPOS[path.extname(arquivo)];
  const conteudo = tipo && arquivo.startsWith(PUBLICO + path.sep) ? await readFile(arquivo).catch(() => null) : null;
  // Como no Cloudflare, um endereço que não é arquivo abre a página do site.
  return new Response(conteudo ?? await readFile(path.join(PUBLICO, 'index.html')), {
    headers: { ...protecoes, 'Content-Type': conteudo ? tipo : TIPOS['.html'], 'Cache-Control': 'no-cache' },
  });
}

let pronto; // a promessa do banco aberto: os pedidos que chegam antes esperam por ela
let ambiente;

async function atender(pedido) {
  const endereco = new URL(pedido.url, ENDERECO);
  // Outro nome no lugar de localhost seria uma página de fora tentando usar o site.
  if (pedido.headers.host !== `localhost:${PORTA}`) return Response.redirect(ENDERECO, 302);
  const partes = [];
  let tamanho = 0;
  for await (const parte of pedido) {
    tamanho += parte.length;
    if (tamanho > MAIOR_PEDIDO) return Response.json({ erro: 'O arquivo é grande demais.' }, { status: 413 });
    partes.push(parte);
  }
  const request = new Request(endereco, {
    method: pedido.method, headers: pedido.headers, body: tamanho ? Buffer.concat(partes) : undefined,
  });
  if (/^\/(auth|rest)\/v1\//.test(endereco.pathname)) return (await pronto).atender(request);
  if (endereco.pathname.startsWith('/api/')) {
    await pronto;
    return site.fetch(request, ambiente);
  }
  return pagina(endereco.pathname);
}

const servidor = () => http.createServer(async (pedido, resposta) => {
  const r = await atender(pedido).catch((erro) => {
    console.error(erro);
    return Response.json({ erro: 'Erro inesperado no servidor. Tente de novo.' }, { status: 500 });
  });
  resposta.writeHead(r.status, Object.fromEntries(r.headers));
  resposta.end(Buffer.from(await r.arrayBuffer()));
});
const escutar = (onde) => new Promise((aberto, falhou) => {
  servidor().once('error', falhou).listen(PORTA, onde, aberto);
});

// ---------------------------------------------------------------- Abertura

const abrirNavegador = () => process.platform === 'win32' && !process.env.SEM_NAVEGADOR && exec(`start "" "${ENDERECO}"`);

// Se o importador da planilha está na pasta de fora, a ligação com o Holyrics já vem pronta dele.
async function aproveitarHolyrics({ banco }) {
  try {
    const { holyrics } = JSON.parse((await lerSeHouver(path.join(RAIZ, '..', 'config.json'))).replace(/^\uFEFF/, ''));
    if (!holyrics.token) return;
    const { rowCount, affectedRows = rowCount } = await banco.query(
      "insert into public.configuracoes values ('holyrics', $1) on conflict do nothing",
      [{ porta: Number(new URL(holyrics.base_url).port) || 3500, token: holyrics.token }]);
    if (affectedRows) console.log(' A porta e o token do Holyrics vieram do config.json do importador.\n');
  } catch { /* sem o importador, a ligação é feita em Configurações */ }
}

// O programa do Holyrics fica pronto na pasta, sem precisar baixar.
async function deixarPrograma() {
  const modelo = await readFile(path.join(PUBLICO, 'programas', 'preparar-culto.cmd'), 'utf8');
  const programa = modelo.replace('{{site}}', ENDERECO).replace('{{chave}}', await chaveDe(ambiente, 'programa')).replaceAll('\n', '\r\n');
  if (await lerSeHouver(PROGRAMA) === programa) return;
  await writeFile(PROGRAMA, programa).catch((erro) => console.log(` Não consegui gravar o Preparar culto.cmd nesta pasta: ${erro.message}\n`));
}

// O Windows abre a pasta com o programa já marcado. Se ele foi apagado ou levado dali, volta antes.
async function mostrarPrograma() {
  await deixarPrograma();
  // O explorer devolve erro mesmo quando abre a pasta.
  execFile('explorer.exe', [`/select,"${PROGRAMA}"`], { windowsVerbatimArguments: true }, () => {});
}

// Senha provisória para o administrador que esqueceu a sua. Os outros pedem uma a ele, no site.
async function senhaNova(env) {
  const administradores = await comoServidor(env, '/rest/v1/perfis?papel=eq.admin&ativo=is.true&select=id,nome,email&order=nome');
  if (!administradores.length) return console.log(' O site ainda não tem usuários. Crie o primeiro na página que vai abrir.\n');
  console.log(' Quem esqueceu a senha?\n');
  administradores.forEach((p, i) => console.log(`  ${i + 1}. ${p.nome}, ${mostrarLogin(p.email)}`));
  const teclado = createInterface({ input: process.stdin, output: process.stdout });
  let pessoa;
  while (!pessoa) pessoa = administradores[await teclado.question('\n Digite o número e aperte Enter: ') - 1];
  teclado.close();
  // Fácil de copiar da janela à mão: sem maiúsculas nem o que se confunde (0/o, 1/l).
  const senha = Array.from(randomBytes(8), (n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');
  await comoServidor(env, `/auth/v1/admin/users/${pessoa.id}`, { metodo: 'PUT', corpo: { password: senha } });
  await comoServidor(env, `/rest/v1/perfis?id=eq.${pessoa.id}`, { metodo: 'PATCH', corpo: { trocar_senha: true } });
  await registrar(env, { id: null, nome: 'Computador do site' }, 'alterou', 'usuarios', `${pessoa.nome}, senha nova`);
  console.log(`\n Senha provisória: ${senha}\n`);
  console.log(` Entre no site com ${mostrarLogin(pessoa.email)} e esta senha.\n Ele pede na hora uma senha só sua.\n`);
}

const esqueceu = process.argv[2] === 'senha';
console.log('\n SITE DA IGREJA\n');
// A porta também garante que só um programa por vez mexe nos dados.
try {
  await escutar('127.0.0.1');
} catch (erro) {
  const jaAberto = erro.code === 'EADDRINUSE' && await fetch(`${ENDERECO}/api/config`).then((r) => r.ok, () => false);
  console.log(jaAberto ? ` O site já está aberto em ${ENDERECO}\n` : ` A porta ${PORTA} está em uso por outro programa. Feche-o e abra o site de novo.`);
  if (jaAberto && esqueceu) await senhaNova({ SUPABASE_URL: ENDERECO, SUPABASE_SECRET_KEY: (await lerChaves()).secreta });
  if (jaAberto) abrirNavegador();
  process.exit(jaAberto ? 0 : 1);
}
await escutar('::1').catch(() => {}); // o outro jeito de o Windows entender "localhost"

await mkdir(DADOS, { recursive: true });
const chaves = await lerChaves();
ambiente = {
  SUPABASE_URL: ENDERECO,
  SUPABASE_PUBLISHABLE_KEY: chaves.publica,
  SUPABASE_SECRET_KEY: chaves.secreta,
  GOOGLE_SCRIPT: process.env.GOOGLE_SCRIPT, // só para os testes
  LOCAL: {
    supabase: async (url, opcoes) => (await pronto).atender(new Request(url, opcoes)),
    pasta: path.join(RAIZ, 'backups'), completo: path.isAbsolute, guardar: guardarArquivo, mostrarPrograma,
    mudou: async () => await lerPrograma() !== aoAbrir,
  },
};
pronto = abrirSupabase({
  pasta: path.join(DADOS, 'banco'), chaves, sql: await readFile(path.join(RAIZ, 'supabase', 'banco.sql'), 'utf8'),
});
const supabase = await pronto;

async function fechar() {
  await supabase.fechar();
  process.exit();
}
for (const sinal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sinal, fechar);

if (esqueceu) await senhaNova(ambiente);
await aproveitarHolyrics(supabase);
await deixarPrograma();
console.log(` Aberto em ${ENDERECO}`);
console.log(' Deixe esta janela aberta enquanto usa o site. Para fechar o site, feche a janela.\n');
abrirNavegador();

// Backup ao abrir e na virada do dia. Na pasta deste computador, também quando algo muda.
let dia, copiadas = 0;
async function cuidarDoBackup() {
  const [novoDia, mudancas] = [new Date().toDateString() !== dia, supabase.mudancas()];
  if (!novoDia && mudancas === copiadas) return;
  dia = new Date().toDateString();
  await fazerBackup(ambiente, { soNaPasta: !novoDia }).catch(console.error);
  copiadas = mudancas;
}
setInterval(cuidarDoBackup, 2 * 60 * 1000);
await cuidarDoBackup();
