// A demonstração: o mesmo site com o Supabase de mentira dentro da página, aberto dentro
// de uma moldura, como na visualização do Claude.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { sabado } from '../dados.mjs';
import { abrirJanela, confirmar, erros, excluirAberto, ir, novaAba, passo, quantos, redesenhou, salvar, texto, textos } from './apoio.mjs';

const PASTA = '/tmp/site-igreja-testes/demonstracao-teste';
const TIPOS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };
const arquivos = http.createServer(async (pedido, resposta) => {
  const caminho = pedido.url === '/' ? '/index.html' : pedido.url;
  if (caminho === '/moldura.html') {
    resposta.setHeader('Content-Type', 'text/html');
    resposta.end('<link rel="icon" href="logo.png"><iframe name="demo" sandbox="allow-scripts allow-same-origin allow-forms" src="/" width="1300" height="700"></iframe>');
    return;
  }
  resposta.setHeader('Content-Type', TIPOS[caminho.split('.').at(-1)]);
  resposta.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:");
  resposta.end(await readFile(PASTA + caminho));
});
let p;

before(async () => {
  execFileSync('node', [`${import.meta.dirname}/../demonstracao/montar.mjs`, PASTA]);
  await new Promise((ok) => { arquivos.listen(0, ok); });
  const aba = await novaAba();
  await aba.goto(`http://localhost:${arquivos.address().port}/moldura.html`);
  p = await (await aba.waitForSelector('iframe')).contentFrame();
  await p.waitForSelector('#tela .capa');
});
after(() => arquivos.close());

const verComo = async (nome) => {
  await p.selectOption('#demonstracao select', { label: nome });
  await p.waitForSelector(`#tela .capa:has-text("${nome.split(',')[0] === 'Maria' ? 'Crie a sua senha' : `Olá, ${nome.split(',')[0]}`}")`);
};

passo('Abre já com o administrador dentro, sem pedir senha', async () => {
  assert.equal(await texto(p, '.ola'), 'Olá, Gabriel');
  assert.match(await texto(p, '.resposta'), /^Você está na escala: /);
});

passo('Agenda e tags', async () => {
  await ir(p, `agenda/${sabado(0).slice(0, 4)}`);
  await abrirJanela(p, `[data-dia="${sabado(0)}"]`);
  await p.click('dialog [data-novo]');
  await p.fill('[name=titulo]', 'Encontro de casais');
  await p.selectOption('[name=repetir]', '7');
  await p.fill('[name=ate]', sabado(2));
  await redesenhou(p, async () => { await confirmar(p); await p.waitForSelector('dialog', { state: 'detached' }); });
  await ir(p, 'tags');
  await abrirJanela(p, '[data-incluir]');
  await p.fill('[name=nome]', 'culto');
  await confirmar(p);
  await p.waitForSelector('dialog .erro:text("Já existe uma tag com este nome.")');
  await p.fill('[name=nome]', 'Família');
  await salvar(p);
  assert.ok((await textos(p, '.tags li')).includes('Família'));
});

passo('Liturgia, escala e cópia', async () => {
  await ir(p, 'inicio');
  await p.click('[data-periodo=sabado]');
  await p.waitForSelector('.programa:has-text("Encontro de casais")');
  await redesenhou(p, () => p.click('.programa a:has-text("Encontro de casais")'));
  await abrirJanela(p, '[data-copiar=liturgia]');
  await salvar(p);
  assert.ok(await quantos(p, '.ordem li') > 0);
  await abrirJanela(p, '[data-escala=""]');
  await p.selectOption('[name=funcao]', 'Pregador');
  await p.selectOption('[name=pessoa]', { label: 'Carlos Lima' });
  await salvar(p);
  assert.deepEqual(await textos(p, '.escalados li'), ['Pregador Carlos Lima']);
  assert.ok((await textos(p, '.ordem li')).some((l) => l.includes('Carlos Lima')), 'a liturgia usa o nome da escala');
  await abrirJanela(p, '[data-apagar]');
  await p.check('[value=proximos]');
  await salvar(p);
  assert.ok(!(await texto(p, '#tela')).includes('Encontro de casais'));
});

passo('Usuários e histórico', async () => {
  await ir(p, 'usuarios');
  await abrirJanela(p, '[aria-label="Editar Carlos Lima"]');
  await p.fill('[name=nome]', 'Carlos de Lima');
  await salvar(p);
  await abrirJanela(p, '[data-criar]');
  await p.fill('[name=nome]', 'Teresa Nunes');
  await p.fill('[name=email]', 'teresa@exemplo.org');
  await redesenhou(p, () => confirmar(p));
  assert.match(await texto(p, '.convite'), /^Olá, Teresa! .*https:\/\/endereco-do-site\/#\/convite\/\w+ Depois, entre com o e-mail teresa@exemplo.org\./);
  await p.click('dialog [data-fechar]');
  await ir(p, 'escalas');
  assert.ok((await texto(p, '#tela')).includes('Carlos de Lima'), 'o nome corrigido aparece na escala');
  await ir(p, 'historico');
  assert.deepEqual((await textos(p, '.mudancas p')).slice(0, 5), ['Gabriel incluiu em Usuários', 'Gabriel alterou em Usuários', 'Gabriel excluiu de Agenda', 'Gabriel incluiu em Escalas', 'Gabriel incluiu em Liturgia']);
});

passo('Configurações: mostra tudo ligado e não baixa nem envia nada', async () => {
  await ir(p, 'configuracoes');
  assert.deepEqual(await textos(p, '.ajuste-topo .etiqueta'), ['Em dia', 'Funcionando', 'Funcionando']);
  assert.equal(await quantos(p, '.pendente'), 0);
  const aviso = (procurado) => p.waitForSelector(`#aviso.visivel:has-text("${procurado}")`);
  await p.click('[data-baixar]');
  await aviso('nenhum arquivo é baixado');
  await abrirJanela(p, '[data-programa]');
  await aviso('nenhum arquivo é baixado');
  await p.click('dialog [data-fechar]');
  await abrirJanela(p, '[data-drive]');
  assert.match(await p.textContent('dialog pre'), /doPost/);
  await redesenhou(p, () => p.click('dialog [data-desligar]'));
  await abrirJanela(p, '[data-pasta]');
  await salvar(p);
  assert.deepEqual(await textos(p, '.ajuste .lista li span:not(.simbolo)'), ['Todo dia, às 6h', 'C:\\Backup do site']);
  await ir(p, 'historico');
  assert.equal(await texto(p, '.mudancas p'), 'Gabriel alterou em Configurações');
  assert.deepEqual((await textos(p, '.mudancas li li')).slice(0, 2), ['Backup no computador da mídia, em C:\\Backup do site', 'Backup no Google Drive desligado']);
});

passo('Vê o site como outra pessoa, com o que já foi mudado', async () => {
  await verComo('Carlos, membro');
  await ir(p, 'anuncios');
  assert.equal(await quantos(p, '[data-incluir], [data-item]'), 0);
  await verComo('Helena, cuida da agenda e da liturgia');
  await ir(p, 'anuncios');
  assert.equal(await quantos(p, '[data-item], [data-lixeira]'), 0, 'só cria anúncios');
  assert.equal(await quantos(p, '[data-incluir]'), 1);
  await ir(p, 'tags');
  const tags = await quantos(p, '[data-item]');
  await abrirJanela(p, '[data-item]');
  await excluirAberto(p);
  assert.equal(await quantos(p, '[data-item]'), tags - 1);
  assert.equal(await quantos(p, 'nav a[href="#/usuarios"]'), 0);
  await verComo('Lucas, cria e edita escalas');
  await ir(p, 'escalas');
  await p.click('[data-abrir] >> nth=0');
  await abrirJanela(p, '.editando .lapis');
  assert.equal(await quantos(p, '[data-excluir], [data-apagar]'), 0);
  await p.click('dialog [data-fechar]');
  await verComo('Maria, primeiro acesso');
  await p.click('.bloco .botao');
  await p.waitForSelector('.ola:text("Olá, Maria")');
  await p.click('.sair');
  assert.equal(await p.inputValue('[name=email]'), 'maria@exemplo.org');
  await p.click('.entrada-form .botao');
  await p.waitForSelector('.ola:text("Olá, Maria")');
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
