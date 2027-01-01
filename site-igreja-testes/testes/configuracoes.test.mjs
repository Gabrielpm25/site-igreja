// Configurações: backup, ligação com o Holyrics e o programa "Preparar culto", que roda aqui
// de verdade, contra o Google e o Holyrics simulados por vizinhos.mjs.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LOCAL, SITE, abrirJanela, confirmar, criarPessoa, entrar, erros, gravou, ir, passo, quantos, redesenhou, salvar, servidor, texto, textos } from './apoio.mjs';

const VIZINHOS = 'http://localhost:54400';
const PORTA = 54350 + Number(LOCAL); // cada ambiente tem o seu Holyrics
const TOKEN = 'token-do-holyrics-1234';
const PASTA = mkdtempSync(path.join(tmpdir(), 'preparar-culto-'));
const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const ARQUIVO = `backup-do-site-${hoje}.json`;

const vizinho = async (caminho, corpo) => (await fetch(VIZINHOS + caminho, corpo && { method: 'POST', body: JSON.stringify(corpo) })).json();
const holyrics = (mudancas) => vizinho('/holyrics', { porta: PORTA, ...mudancas });
const doDrive = async (id) => (await vizinho(`/google?id=${id}`)).pastas.flatMap((p) => p.arquivos);
const guardado = async (nome) => (await gravou(servidor.from('configuracoes').select('valor').eq('nome', nome)))[0]?.valor;
const situacoes = (p) => textos(p, '.ajuste-topo .etiqueta'); // backup, Holyrics e banco

const numeros = Array.from({ length: 610 }, (_, i) => ({ id: `h${i + 1}`, title: String(i + 1).padStart(3, '0'), artist: '', author: '', note: '' }));
const letras = [...numeros, { id: 'm1', title: 'Ele Vem', artist: 'Arautos do Rei' }, { id: 'm2', title: 'Noite de Paz' },
  { id: 'm3', title: 'Firme nas Promessas' }, { id: 'm4', title: 'Vencendo Vem Jesus (ao vivo)' }];

let p, programa;
before(async () => {
  // No site local, a cópia automática em pasta fica desligada para não mudar o resultado dos passos.
  const chave = (await guardado('programa'))?.chave; // no site local, já está no programa da pasta
  await gravou(servidor.from('configuracoes').delete().neq('nome', ''));
  await gravou(servidor.from('configuracoes').insert({ nome: 'programa', valor: { chave, pasta: '' } }));
  await holyrics({ aberto: false, token: TOKEN, permissoes: null, letras, playlist: ['h7', 'h8', 'h9'], pedidos: [] });
  p = await entrar(await criarPessoa('Técnico da Mídia', { papel: 'admin' }));
});

// Roda o programa como o Windows faria: a primeira linha é pulada e o resto é Python.
function rodar(argumentos = ['-x', programa], entrada = '\n') {
  const processo = spawn('python3', argumentos, { cwd: PASTA, env: { ...process.env, NO_PROXY: 'localhost,127.0.0.1', PYTHONIOENCODING: 'utf-8' } });
  let tela = '';
  for (const saida of [processo.stdout, processo.stderr]) saida.on('data', (parte) => { tela += parte; });
  processo.stdin.end(entrada);
  return {
    fim: new Promise((pronto) => { processo.on('close', () => pronto(tela)); }),
    async mostrar(procurado) {
      for (let i = 0; !tela.includes(procurado); i++) {
        assert.ok(i < 100, `não apareceu "${procurado}" em:\n${tela}`);
        await new Promise((r) => { setTimeout(r, 50); });
      }
    },
  };
}

passo('Sem nenhum backup, o menu do administrador avisa', async () => {
  await p.waitForSelector('nav a[href="#/configuracoes"] .pendente');
  await ir(p, 'configuracoes');
  assert.deepEqual(await situacoes(p), ['Nenhum ainda', 'Falta configurar', 'Funcionando']);
  assert.deepEqual(await quantos(p, '.numeros li'), 7);
  assert.equal(await quantos(p, '[data-programa], [data-agora]'), 0, 'só aparece o que já dá para usar');
});

let drive;
passo('Google Drive: explica os erros e, ligado, guarda na hora', async () => {
  await abrirJanela(p, '[data-drive]');
  const codigo = await p.locator('dialog pre').textContent();
  const chave = /CHAVE = '([0-9a-f]{32})'/.exec(codigo)?.[1];
  assert.ok(chave && !codigo.includes('{{'), 'o código já vem com a chave');
  const ligar = async (link, esperado) => {
    await p.fill('dialog [name=link]', link);
    await confirmar(p);
    await p.waitForFunction((t) => document.querySelector('dialog .erro:not([hidden])')?.textContent.includes(t), esperado);
  };
  await ligar('https://drive.google.com/drive/my-drive', 'Cole o link do app da Web');
  await ligar((await vizinho('/google', { chave: 'outra' })).link, 'outra chave');
  await ligar((await vizinho('/google', { chave, fechado: true })).link, 'Quem pode acessar');
  assert.equal(await quantos(p, '.pendente'), 2, 'nada foi ligado ainda');

  drive = await vizinho('/google', { chave });
  await p.fill('dialog [name=link]', drive.link);
  await salvar(p);
  assert.equal((await situacoes(p))[0], 'Em dia');
  assert.match(await texto(p, '.ajuste-corpo'), /^Último: hoje, \d\d:\d\d, no Google Drive/);
  await p.waitForSelector('.pendente', { state: 'detached' }); // o aviso do menu sai
  const [arquivo, ...outros] = await doDrive(drive.id);
  assert.deepEqual([arquivo.nome, outros.length], [ARQUIVO, 0]);
  assert.equal(JSON.parse(arquivo.conteudo).formato, 'site-igreja-1');

  await redesenhou(p, () => p.click('[data-agora]'));
  const arquivos = await doDrive(drive.id);
  assert.deepEqual(arquivos.map((a) => a.apagado), [true, false], 'um arquivo por dia: o novo toma o lugar do antigo');
  await abrirJanela(p, '[data-drive]');
  assert.match(await p.getAttribute('dialog a.botao', 'href'), /^https:\/\/drive\.google\.com\/drive\/folders\//);
  await p.click('[data-fechar]');
});

passo('Todo dia o backup vai sozinho, e uma falha aparece na tela', { skip: LOCAL && 'o relógio diário é do Cloudflare; o do site local está em local.test.mjs' }, async () => {
  const seisDaManha = () => fetch(`${SITE}cdn-cgi/handler/scheduled?cron=0+9+*+*+*`);
  await seisDaManha();
  assert.equal((await doDrive(drive.id)).length, 3);
  const { link, ...resto } = await guardado('drive');
  const fechado = await vizinho('/google', { chave: resto.chave, fechado: true });
  await gravou(servidor.from('configuracoes').update({ valor: { ...resto, link: fechado.link } }).eq('nome', 'drive'));
  await seisDaManha();
  await ir(p, 'configuracoes');
  assert.equal((await situacoes(p))[0], 'Falhou');
  assert.match(await texto(p, '.ajuste .erro'), /O Google não respondeu como esperado/);
  await gravou(servidor.from('configuracoes').update({ valor: { ...resto, link } }).eq('nome', 'drive'));
  await seisDaManha();
  await ir(p, 'configuracoes');
  assert.equal((await situacoes(p))[0], 'Em dia');
});

async function baixarDaTela(botao) {
  const [arquivo] = await Promise.all([p.waitForEvent('download'), p.click(botao)]);
  const destino = path.join(PASTA, arquivo.suggestedFilename());
  await arquivo.saveAs(destino);
  return destino;
}

passo('Baixar backup traz tudo o que a equipe cadastra, sem senhas nem chaves', async () => {
  let arquivo;
  await redesenhou(p, async () => { arquivo = await baixarDaTela('[data-baixar]'); });
  assert.equal(path.basename(arquivo), ARQUIVO);
  const dados = JSON.parse(readFileSync(arquivo, 'utf8'));
  assert.deepEqual(Object.keys(dados).sort(), ['aniversariantes', 'anuncios', 'escalas', 'eventos', 'formato', 'liturgia', 'perfis', 'quando', 'tags', 'visitantes']);
  assert.ok(dados.eventos.length > 200 && dados.perfis.some((q) => q.nome === 'Técnico da Mídia'));
  assert.ok(!JSON.stringify(dados).includes((await guardado('drive')).chave));
});

passo('Ligação com o Holyrics: confere a porta e não mostra o token de novo', async () => {
  await ir(p, 'configuracoes');
  await abrirJanela(p, '[data-holyrics]');
  assert.equal(await p.inputValue('[name=porta]'), '3500');
  await p.fill('[name=porta]', 'abc');
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'A porta é um número, como 3500.');
  await p.fill('[name=porta]', String(PORTA));
  await confirmar(p);
  assert.equal(await texto(p, 'dialog .erro'), 'Cole o token.');
  await p.fill('[name=token]', TOKEN);
  await salvar(p);
  assert.equal((await situacoes(p))[1], 'Pronto para usar');
  assert.deepEqual([await quantos(p, '[data-mostrar]'), await quantos(p, '[data-programa]')], LOCAL ? [1, 0] : [0, 1]);
  await abrirJanela(p, '[data-holyrics]');
  assert.equal(await p.getAttribute('[name=token]', 'placeholder'), 'Salvo, termina em 1234');
  assert.ok(!(await p.content()).includes(TOKEN));
  await salvar(p); // salvar sem escrever de novo mantém o token
  assert.deepEqual(await guardado('holyrics'), { porta: PORTA, token: TOKEN });
});

// No site local, o programa já está na pasta do site.
async function pegarPrograma() {
  if (LOCAL) return '/tmp/site-igreja-testes/local/Preparar culto.cmd';
  const arquivo = await baixarDaTela('[data-programa]');
  await p.click('[data-fechar]');
  return arquivo;
}
const playlist = async () => (await holyrics({})).playlist;
passo('O programa espera o Holyrics abrir e deixa os hinos do culto na playlist', async () => {
  programa = await pegarPrograma();
  assert.equal(path.basename(programa), 'Preparar culto.cmd');
  const codigo = readFileSync(programa, 'utf8');
  assert.ok(codigo.startsWith('@python -x "%~f0" ') && !codigo.includes('{{'), codigo.slice(0, 200));
  assert.ok(!/[^\r]\n/.test(codigo), 'linhas do Windows');
  assert.ok(!codigo.includes(TOKEN), 'o token não vai no arquivo');

  const execucao = rodar();
  await execucao.mostrar('Abra o Holyrics. Este programa está esperando.');
  await holyrics({ aberto: true });
  const tela = await execucao.fim;
  const { chave } = await guardado('programa');
  const { cultos, data } = await (await fetch(`${SITE}api/programa`, { headers: { Authorization: `Bearer ${chave}` } })).json();
  const esperados = cultos.flatMap((c) => c.itens).map((i) => letras.find((l) => l.title.toLowerCase() === (i.hino ? i.hino.padStart(3, '0') : i.musica.toLowerCase())).id);
  assert.ok(esperados.length > 0 && data >= hoje);
  assert.deepEqual(await playlist(), esperados, 'só os do culto, na ordem');
  assert.match(tela, new RegExp(`${esperados.length} na playlist do Holyrics`));
  assert.ok(!/NÃO ACHEI|CONFIRA|Traceback/.test(tela), tela);

  await ir(p, 'configuracoes');
  assert.equal((await situacoes(p))[1], 'Funcionando');
  assert.match((await textos(p, '.ajuste-corpo'))[1], new RegExp(`Último uso: hoje, \\d\\d:\\d\\d, ${esperados.length} na playlist`));
});

// Chama direto a parte que prepara a playlist, com um roteiro escolhido.
const PREPARAR = `import json, sys, types
programa = types.ModuleType("programa")
exec(open(sys.argv[1], encoding="utf-8").read().split("\\n", 1)[1], programa.__dict__)
print("\\n" + json.dumps(programa.preparar_playlist(json.load(sys.stdin))))`;
async function preparar(...itens) {
  const roteiro = { data: hoje, holyrics: { porta: PORTA, token: TOKEN }, cultos: [{ titulo: 'Culto', hora: '10:30', itens: itens.map(([momento, hino, musica]) => ({ momento, hino, musica })) }] };
  const tela = await rodar(['-c', PREPARAR, programa], JSON.stringify(roteiro)).fim;
  return { tela, ...JSON.parse(tela.trim().split('\n').at(-1)) };
}

passo('Cada hino e música: certo, parecido, não achado e em branco', async () => {
  const r = await preparar(['Abertura', '13', ''], ['Louvor', '', 'Ele vem - Arautos do Rei'], ['Louvor', '', 'Vencendo vem Jesus'],
    ['Hino', '999', ''], ['Oferta', '', 'Música que não existe'], ['Hino final', '', '']);
  assert.deepEqual(await playlist(), ['h13', 'm1', 'm4']);
  assert.equal(r.prontos, 3);
  assert.deepEqual(r.conferir, ['Vencendo vem Jesus: entrou Vencendo Vem Jesus (ao vivo)']);
  assert.deepEqual(r.faltam, ['Hino 999', 'Música que não existe', 'Hino final, sem número ou nome no site']);
  assert.match(r.tela, /Hino 13 \.+ pronto/);
  assert.match(r.tela, /Hino 999 \.+ NÃO ACHEI/);
  assert.match(r.tela, /Hino final \.+ FALTA PREENCHER NO SITE/);

  const nada = await preparar(['Hino', '999', '']);
  assert.equal(nada.prontos, 0);
  assert.deepEqual(await playlist(), ['h13', 'm1', 'm4'], 'sem nenhum hino achado, a playlist fica como estava');
});

passo('Token trocado ou sem permissão: diz o que fazer, na janela e no site', async () => {
  await holyrics({ token: 'outro' });
  assert.match(await rodar().fim, /O Holyrics não aceitou o token\. Corrija no site, em Configurações > Holyrics\./);
  await ir(p, 'configuracoes');
  assert.equal((await situacoes(p))[1], 'Confira');
  assert.match((await textos(p, '.ajuste-corpo'))[1], /O Holyrics não aceitou o token/);
  await holyrics({ token: TOKEN, permissoes: ['GetLyricsPlaylist', 'SearchLyrics'] });
  assert.match(await rodar().fim, /O Holyrics não deixou usar RemoveFromLyricsPlaylist[^]*libere para o token: SearchLyrics, GetLyricsPlaylist, RemoveFromLyricsPlaylist e AddLyricsToPlaylist/);
  await holyrics({ permissoes: null });
});

passo('Backup em uma pasta do computador', async () => {
  await ir(p, 'configuracoes');
  await abrirJanela(p, '[data-pasta]');
  await p.fill('[name=pasta]', 'Backup');
  await confirmar(p);
  await p.waitForSelector('dialog .erro:has-text("Escreva o caminho completo da pasta")');
  // Na nuvem, o caminho é do Windows; aqui, fora do Windows, ele vira o nome de uma pasta comum.
  const pasta = LOCAL ? path.join(PASTA, 'copias') : 'C:\\Backup do site';
  if (LOCAL) {
    await p.fill('[name=pasta]', path.join(programa, 'dentro de um arquivo'));
    await confirmar(p);
    await p.waitForSelector('dialog .erro:has-text("Confira se a pasta existe")');
  }
  await p.fill('[name=pasta]', pasta);
  await salvar(p);
  if (!LOCAL) {
    writeFileSync(path.join(PASTA, 'outro.txt'), '');
    assert.match(await rodar().fim, /Backup guardado em C:\\Backup do site/);
  }
  const arquivos = readdirSync(path.resolve(PASTA, pasta));
  assert.deepEqual(arquivos, [ARQUIVO]);
  assert.equal(JSON.parse(readFileSync(path.resolve(PASTA, pasta, ARQUIVO), 'utf8')).formato, 'site-igreja-1');
  await ir(p, 'configuracoes');
  assert.match(await texto(p, '.ajuste-corpo'), /^Último: hoje, \d\d:\d\d, no computador/);
  assert.ok((await textos(p, '.ajuste .lista li')).some((linha) => linha.includes(pasta)));
  await abrirJanela(p, '[data-pasta]');
  await redesenhou(p, () => p.click('[data-desligar]'));
  assert.equal((await guardado('programa')).pasta, '');
});

passo('Bloquear os programas já baixados', { skip: LOCAL && 'só este computador alcança o site local' }, async () => {
  await abrirJanela(p, '[data-holyrics]');
  await redesenhou(p, () => p.click('[data-desligar]'));
  const antes = await playlist();
  assert.match(await rodar().fim, /Este programa foi bloqueado\. Baixe de novo no site, em Configurações > Holyrics\./);
  assert.deepEqual(await playlist(), antes);
  programa = await pegarPrograma();
  assert.match(await rodar().fim, /na playlist do Holyrics/);
});

passo('Desligar o Google Drive e o histórico das mudanças', async () => {
  await ir(p, 'configuracoes');
  await abrirJanela(p, '[data-drive]');
  await redesenhou(p, () => p.click('[data-desligar]'));
  assert.equal(await quantos(p, '[data-agora]'), 0);
  await ir(p, 'historico');
  const linhas = await p.locator('#tela').textContent(); // com o que fica recolhido em "Mais"
  for (const esperada of ['Backup no Google Drive ligado', 'Ligação com o Holyrics', !LOCAL && 'Programa Preparar culto bloqueado', 'Backup no Google Drive desligado'].filter(Boolean)) {
    assert.ok(linhas.includes(esperada), `faltou "${esperada}" em:\n${linhas.slice(0, 1500)}`);
  }
});

test('Nenhum erro no navegador', () => {
  // O navegador anota no console cada pedido recusado; os daqui foram de propósito.
  assert.deepEqual(erros.filter((e) => !/status of (400|502)/.test(e)), []);
});
