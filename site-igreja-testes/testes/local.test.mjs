// O site local por inteiro: primeiro acesso, dados que ficam, backup sozinho e senha nova.
// Abre os seus próprios servidores, em pastas e portas só dele.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { erros, novaAba, passo, quantos, texto, textos } from './apoio.mjs';

const ORIGEM = process.env.SITE_IGREJA ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../../site-igreja');
const NODE = process.env.NODE_DO_SITE ?? process.execPath; // para testar com outra versão do Node
const PORTA = 8795 + Number(process.env.LOCAL ?? 0);
const ENDERECO = `http://localhost:${PORTA}/`;
// Uma cópia dentro de uma pasta com espaço no nome, ao lado do config.json do importador.
const FORA = path.join(mkdtempSync(path.join(tmpdir(), 'site-local-')), 'holyrics igreja');
const SITE = path.join(FORA, 'site-igreja');
mkdirSync(SITE, { recursive: true });
for (const parte of ['public', 'src', 'supabase', 'local', 'package.json']) cpSync(path.join(ORIGEM, parte), path.join(SITE, parte), { recursive: true });
writeFileSync(path.join(FORA, 'config.json'), '\ufeff' + JSON.stringify({ planilha: 'x', holyrics: { base_url: 'http://127.0.0.1:3501', token: 'token-da-planilha' } }));

// No lugar do Windows Explorer, um programa que só anota o que pediram para ele abrir.
const PEDIDO = path.join(FORA, 'explorer.txt');
writeFileSync(path.join(FORA, 'explorer.exe'), `#!/bin/sh\nprintf %s "$1" > "${PEDIDO}"\nexit 1\n`, { mode: 0o755 });

// Abre o programa como em uma janela: dá para digitar nela e esperar um texto aparecer.
function abrirJanela(...argumentos) {
  const janela = spawn(NODE, ['local/servidor.js', ...argumentos], {
    cwd: SITE, env: { ...process.env, PORTA, SEM_NAVEGADOR: '1', PATH: `${FORA}:${process.env.PATH}` },
  });
  let tela = '';
  for (const saida of [janela.stdout, janela.stderr]) saida.on('data', (parte) => { tela += parte; });
  janela.fim = new Promise((pronto) => { janela.on('close', () => pronto(tela)); });
  janela.ate = async (esperado, vezes = 1) => {
    for (let i = 0; tela.split(esperado).length <= vezes; i++) {
      assert.ok(i < 200 && janela.exitCode === null, `não apareceu "${esperado}":\n${tela}`);
      await new Promise((r) => { setTimeout(r, 100); });
    }
    return tela;
  };
  return janela;
}
let processo;
const abrirSite = () => { processo = abrirJanela(); return processo.ate('Aberto em'); };
const fechar = (sinal) => { processo.kill(sinal); return processo.fim; };
after(() => processo?.kill('SIGKILL'));

const [ADMIN, SENHA] = ['Pastor.Local@exemplo.org', 'senha-do-pastor'];
let p;
async function entrarNoSite(senha) {
  await p.goto('about:blank');
  await p.goto(ENDERECO);
  await p.waitForSelector('.entrada-form');
  await p.fill('[name=email]', ADMIN);
  await p.fill('[name=senha]', senha);
  await p.click('.entrada-form .botao');
}

passo('No primeiro acesso, a pessoa cria o administrador', async () => {
  const tela = await abrirSite();
  assert.match(tela, /A porta e o token do Holyrics vieram do config\.json do importador/);
  p = await novaAba();
  await p.goto(ENDERECO);
  await p.waitForSelector('h1:text("Primeiro acesso")');
  await p.fill('[name=nome]', 'Pastor Local');
  await p.fill('[name=email]', ADMIN);
  await p.fill('[name=senha]', 'curta');
  await p.click('.entrada-form .botao');
  assert.equal(await texto(p, '.erro'), 'Crie uma senha com pelo menos 8 caracteres.');
  await p.fill('[name=senha]', SENHA);
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.ola');
  assert.match(await texto(p, '.ola'), /Pastor/);
  assert.equal(await quantos(p, 'nav a[href="#/usuarios"]'), 1, 'é administrador');

  // Depois do primeiro, ninguém mais cria administrador por esse caminho.
  const r = await fetch(`${ENDERECO}api/primeiro-acesso`, { method: 'POST', body: JSON.stringify({ nome: 'Outro', email: 'outro@exemplo.org', senha: 'senha-qualquer' }) });
  assert.equal(r.status, 403);
  assert.equal((await (await fetch(`${ENDERECO}api/config`)).json()).primeiro, false);
});

passo('O Holyrics já vem configurado e o backup é guardado sozinho', async () => {
  await p.click('nav a[href="#/configuracoes"]');
  await p.waitForSelector('.ajuste');
  assert.deepEqual(await textos(p, '.ajuste-topo .etiqueta'), ['Em dia', 'Pronto para usar', 'Funcionando']);
  assert.match((await textos(p, '.ajuste .lista li'))[0], /^Neste computador .*site-igreja\/backups$/);
  assert.equal(await quantos(p, 'progress'), 0, 'não há limite de espaço');
  await p.click('[data-holyrics]');
  assert.equal(await p.inputValue('dialog [name=porta]'), '3501');
  assert.equal(await p.getAttribute('dialog [name=token]', 'placeholder'), 'Salvo, termina em ilha');
  await p.click('dialog [data-fechar]');
  assert.deepEqual(readdirSync(path.join(SITE, 'backups')).length, 1);
  assert.equal(await quantos(p, '[data-programa]'), 0, 'não precisa baixar');
  const arquivo = path.join(SITE, 'Preparar culto.cmd');
  const programa = readFileSync(arquivo, 'utf8');
  assert.ok(programa.startsWith('@python -x "%~f0" ') && !programa.includes('{{') && !/[^\r]\n/.test(programa));
  assert.ok(programa.includes(`SITE = "http://localhost:${PORTA}"`));

  rmSync(arquivo); // alguém levou o programa para outra pasta
  await p.click('[data-mostrar]');
  await p.waitForSelector('text=A pasta abriu em outra janela');
  assert.equal(readFileSync(PEDIDO, 'utf8'), `/select,"${arquivo}"`);
  assert.equal(readFileSync(arquivo, 'utf8'), programa);
});

passo('Um segundo clique não abre outro site por cima', async () => {
  const outro = abrirJanela();
  assert.match(await outro.fim, /O site já está aberto/);
  assert.equal(outro.exitCode, 0);
  assert.equal(processo.exitCode, null);
});

passo('Se o programa muda com o site aberto, uma faixa pede para abrir de novo', async () => {
  const faixa = async () => {
    await p.goto('about:blank');
    await p.goto(ENDERECO);
    await p.waitForSelector('#tela .capa');
    return textos(p, '.reabrir');
  };
  const AVISO = ['O site foi atualizado. Para terminar, feche a janela preta e abra o site de novo.'];
  assert.deepEqual(await faixa(), []);
  // As telas valem sem reabrir; as regras do banco e o servidor, não.
  writeFileSync(path.join(SITE, 'public', 'estilo.css'), `${readFileSync(path.join(SITE, 'public', 'estilo.css'), 'utf8')}\n`);
  assert.deepEqual(await faixa(), []);
  for (const arquivo of ['supabase/banco.sql', 'src/servidor.js', 'local/supabase.js']) {
    const [onde, antes] = [path.join(SITE, arquivo), readFileSync(path.join(SITE, arquivo), 'utf8')];
    writeFileSync(onde, `${antes}\n`);
    assert.deepEqual(await faixa(), AVISO, arquivo);
    writeFileSync(onde, antes);
  }
  writeFileSync(path.join(SITE, 'supabase', 'banco.sql'), `${readFileSync(path.join(SITE, 'supabase', 'banco.sql'), 'utf8')}\n-- mudou\n`);
  assert.deepEqual(await faixa(), AVISO);
  await fechar('SIGTERM');
  await abrirSite();
  assert.deepEqual(await faixa(), []);

  // Um site aberto antes de esta faixa existir nem diz se mudou.
  await p.route('**/api/config', async (pedido) => {
    const { reabrir, ...antigo } = await (await pedido.fetch()).json();
    await pedido.fulfill({ json: antigo });
  });
  assert.deepEqual(await faixa(), AVISO);
  await p.unroute('**/api/config');
});

passo('Os dados continuam lá, mesmo se o computador desligar de repente', async () => {
  const incluir = async (nome) => {
    await p.evaluate(() => { location.hash = '#/visitantes'; });
    await p.click('[data-incluir]');
    await p.fill('dialog [name=nome]', nome);
    await p.click('dialog .acoes .botao:not(.simples)');
    await p.waitForSelector(`.lista strong:text("${nome}")`);
  };
  await incluir('Visita antes de fechar');
  await fechar('SIGTERM');
  await abrirSite();
  await incluir('Visita antes da queda');
  await fechar('SIGKILL'); // como puxar o fio da tomada
  await abrirSite();
  await entrarNoSite(SENHA).catch(() => {}); // a entrada anterior ainda vale: pode abrir direto
  await p.goto('about:blank');
  await p.goto(`${ENDERECO}#/visitantes`);
  await p.waitForSelector('.lista strong');
  const nomes = await textos(p, '.lista strong');
  assert.ok(nomes.includes('Visita antes de fechar') && nomes.includes('Visita antes da queda'), nomes.join());
  const [backup] = readdirSync(path.join(SITE, 'backups'));
  assert.ok(readFileSync(path.join(SITE, 'backups', backup), 'utf8').includes('Visita antes da queda'), 'ao abrir, o backup do dia é refeito');
});

passo('O administrador que esqueceu a senha cria outra, com o site aberto ou fechado', async () => {
  const sairDoSite = () => p.evaluate(() => localStorage.clear());
  const senhaDa = (tela) => /Senha provisória: (\S+)/.exec(tela)[1];
  await sairDoSite();
  await p.reload();
  await p.waitForSelector('.entrada-form');
  assert.match(await texto(p, '.entrada-form .dica'), /Fale com um administrador\. Se o administrador é você, abra o “Esqueci a senha” na pasta do site\./);

  // Aberto: outra janela cria a senha e o site continua no ar.
  const janela = abrirJanela('senha');
  assert.match(await janela.ate('aperte Enter:'), /1\. Pastor Local, pastor\.local@exemplo\.org/);
  janela.stdin.write('7\n'); // um número que não está na lista: pergunta de novo
  await janela.ate('aperte Enter:', 2);
  janela.stdin.write('1\n');
  const primeira = senhaDa(await janela.fim);
  assert.equal(janela.exitCode, 0);
  assert.equal(processo.exitCode, null);
  await entrarNoSite(primeira);
  await p.waitForSelector('.so-senha');
  await p.fill('[name=atual]', primeira);
  await p.fill('[name=nova]', 'senha-lembrada');
  await p.fill('[name=repetida]', 'senha-lembrada');
  await p.click('.conteudo form .botao');
  await p.waitForSelector('.casca:not(.so-senha)');
  await p.evaluate(() => { location.hash = '#/historico'; });
  await p.waitForSelector('text=/Computador do site/');
  assert.match(await texto(p, '#tela'), /Pastor Local, senha nova/);

  // Fechado: a mesma janela cria a senha e já abre o site.
  await sairDoSite();
  await fechar('SIGTERM');
  processo = abrirJanela('senha');
  await processo.ate('aperte Enter:');
  processo.stdin.write('1\n');
  const segunda = senhaDa(await processo.ate('Aberto em'));
  assert.notEqual(segunda, primeira);
  await entrarNoSite(segunda);
  await p.waitForSelector('.so-senha');
});

passo('Só responde por localhost, e não entrega os arquivos de fora do site', async () => {
  assert.equal((await fetch(`http://127.0.0.1:${PORTA}/api/config`, { redirect: 'manual' })).status, 302);
  for (const fora of ['dados/chaves.json', '..%2fdados%2fchaves.json', '%2e%2e/dados/chaves.json', '_headers', 'src/servidor.js']) {
    assert.match(await (await fetch(ENDERECO + fora)).text(), /^<!doctype html>/i, fora);
  }
  assert.ok(existsSync(path.join(SITE, 'dados', 'chaves.json')));
});

test('Nenhum erro no navegador', () => {
  // Enquanto o site estava fechado, o navegador anota que não conseguiu falar com ele.
  assert.deepEqual(erros.filter((e) => !/ERR_CONNECTION_REFUSED|Failed to fetch/.test(e)), []);
});
