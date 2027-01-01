// Menu, voltar, tamanhos de tela, leitura para quem enxerga pouco e saída.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { emailDe, sabado } from '../dados.mjs';
import { CELULAR, COMPUTADOR, SITE, abrir, abrirJanela, diferenca, entrar, erros, gravou, ir, passo, quantos, redesenhou, rolagemLateral, servidor, texto, textos } from './apoio.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const pessoa = (nome) => ({ email: emailDe(nome) }); // logins dos dados de exemplo
let culto;
before(async () => {
  [culto] = await gravou(servidor.from('eventos').select('id').eq('data', sabado(0)).eq('titulo', 'Culto divino'));
  assert.ok(culto, 'rode antes: node dados.mjs');
});

passo('Menu do computador: sempre à vista, com a tela atual marcada', async () => {
  const p = await entrar(pessoa('Gabriel'));
  assert.deepEqual(await textos(p, 'nav a, nav .sair'), ['Início', 'Agenda', 'Escalas', 'Liturgia', 'Anúncios', 'Aniversariantes', 'Visitantes', 'Usuários', 'Histórico', 'Configurações', 'Minha conta', 'Sair']);
  assert.ok(await p.evaluate(() => document.querySelector('.sair').getBoundingClientRect().bottom <= innerHeight), 'o menu inteiro cabe na tela');
  assert.equal(await p.isVisible('.menu-botao'), false);
  await redesenhou(p, () => p.click('nav a:text("Liturgia")'));
  assert.deepEqual(await textos(p, 'nav [aria-current]'), ['Liturgia']);
  await ir(p, `evento/${culto.id}`);
  assert.deepEqual(await textos(p, 'nav [aria-current]'), ['Agenda']);
  await redesenhou(p, () => p.evaluate(() => { location.hash = '#/nao-existe'; }));
  await p.waitForSelector('.ola');
});

passo('Menu do celular: abre, fecha e leva à tela', async () => {
  const p = await entrar(pessoa('Carlos'), { tamanho: CELULAR });
  const aberto = () => p.isVisible('#mais');
  assert.equal(await aberto(), false);
  await p.click('.menu-botao');
  assert.ok(await aberto());
  assert.deepEqual(await textos(p, '#mais a, #mais button'), ['Anúncios', 'Aniversariantes', 'Visitantes', 'Minha conta', 'Sair']);
  await p.keyboard.press('Escape');
  assert.equal(await aberto(), false);
  await p.click('.menu-botao');
  await p.click('h1');
  assert.equal(await aberto(), false, 'fecha ao tocar fora');
  await p.click('.menu-botao');
  await redesenhou(p, () => p.click('#mais a:text("Visitantes")'));
  assert.equal(await aberto(), false);
  assert.equal(await texto(p, 'h1'), 'Visitantes');
  // Nada fica escondido atrás da barra de baixo no fim da página.
  await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const [fim, barra] = await p.evaluate(() => [document.querySelector('.corpo').lastElementChild.getBoundingClientRect().bottom, document.querySelector('nav').getBoundingClientRect().top]);
  assert.ok(fim <= barra, `${fim} > ${barra}`);
});

passo('Voltar: da primeira tela, com a página na mesma altura e com janela aberta', async () => {
  const p = await entrar(pessoa('Gabriel'), { tamanho: CELULAR });
  await redesenhou(p, () => p.click('.programa a >> nth=0'));
  await redesenhou(p, () => p.click('.voltar'));
  assert.ok(await p.isVisible('.ola'), 'volta para o início');

  await ir(p, 'escalas');
  await p.evaluate(() => scrollTo(0, 900));
  const alvo = p.locator('.programa a').nth(4);
  await redesenhou(p, () => alvo.evaluate((a) => a.click()));
  assert.equal(await p.evaluate(() => scrollY), 0);
  await redesenhou(p, () => p.click('.voltar'));
  assert.equal(await p.evaluate(() => scrollY), 900);
  // O voltar do próprio celular faz o mesmo, e uma tela nova abre no alto.
  await redesenhou(p, () => alvo.evaluate((a) => a.click()));
  assert.equal(await p.evaluate(() => scrollY), 0);
  await redesenhou(p, () => p.goBack());
  assert.equal(await p.evaluate(() => scrollY), 900);
  await redesenhou(p, () => p.click('nav a:text("Liturgia")'));
  assert.equal(await p.evaluate(() => scrollY), 0);
  await redesenhou(p, () => p.click('nav a:text("Escalas")'));

  await redesenhou(p, () => p.click('.programa a >> nth=0'));
  await abrirJanela(p, '[data-editar]');
  await redesenhou(p, () => p.goBack());
  assert.equal(await quantos(p, 'dialog[open]'), 0, 'a janela não fica por cima da outra tela');
});

passo('Quem abre um evento pelo endereço volta para a agenda', async () => {
  const p = await entrar(pessoa('Carlos'));
  await p.goto('about:blank');
  await p.goto(`${SITE}#/evento/${culto.id}`);
  await p.waitForSelector('h1:text("Culto divino")');
  assert.equal(await quantos(p, '.ordem li'), 9, 'quem só vê também abre a liturgia');
  assert.equal(await quantos(p, '.lapis, [data-ordenar], [data-editar], [data-copiar]'), 0);
  await redesenhou(p, () => p.click('.voltar'));
  assert.equal(await texto(p, 'h1'), 'Agenda');
});

passo('Sair volta para a entrada e não deixa nada na tela', async () => {
  const p = await entrar(pessoa('Carlos'));
  await p.click('.sair');
  await p.waitForSelector('.entrada-form');
  await p.reload();
  await p.waitForSelector('.entrada-form');
  assert.equal(await quantos(p, '.casca'), 0);
});

passo('Sem internet, explica o que fazer', async () => {
  const p = await entrar(pessoa('Carlos'));
  await p.context().setOffline(true);
  await redesenhou(p, () => p.click('nav a:text("Visitantes")'));
  assert.equal(await texto(p, '.corpo .erro'), 'Sem conexão. Confira a internet e tente de novo.');
  await p.context().setOffline(false);
  await redesenhou(p, () => p.click('.corpo .botao'));
  assert.ok(await quantos(p, '.jornada') > 0);
  erros.splice(0, erros.length, ...erros.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)));
});

// ------------------------------------------- Todas as telas e janelas

const telas = () => ['inicio', 'agenda', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes', 'conta', 'tags', `evento/${culto.id}`];
const janelas = () => [
  ['inicio', '[data-calendario]'], ['agenda', '[data-criar]'], ['agenda', '.dia.cheio:not(.passado)'], ['tags', '[data-incluir]'], ['usuarios', '[data-criar]'],
  ['escalas', '[data-montar]'], ['liturgia', '[data-montar]'],
  ['usuarios', '[data-editar] >> nth=0'], ['anuncios', '[data-incluir]'], ['aniversariantes', '[data-incluir]'], ['visitantes', '[data-incluir]'],
  ['configuracoes', '[data-drive]'], ['configuracoes', '[data-pasta]'], ['configuracoes', '[data-holyrics]'], ['configuracoes', '[data-restaurar]'],
  [`evento/${culto.id}`, '[data-momento=""]'], [`evento/${culto.id}`, '[data-escala=""]'], [`evento/${culto.id}`, '[data-editar]'], [`evento/${culto.id}`, '[data-apagar]'],
];

// Palavras partidas no meio e textos maiores que o botão. E-mails, endereços, pastas e o código que
// codigo.test.mjs escreve podem partir.
const apertados = () => {
  const tela = document.querySelector('dialog[open]') ?? document.body;
  const achados = [...tela.querySelectorAll('.botao, nav > a, .menu-botao')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.innerText);
  const textos = document.createTreeWalker(tela, NodeFilter.SHOW_TEXT);
  for (let no = textos.nextNode(); no; no = textos.nextNode()) {
    if (!no.parentElement.checkVisibility()) continue;
    for (const { 0: palavra, index } of no.data.matchAll(/[^\s-]{3,}/g)) {
      if (/[@/\\_<=>]/.test(palavra)) continue;
      const trecho = document.createRange();
      trecho.setStart(no, index);
      trecho.setEnd(no, index + palavra.length);
      if (new Set([...trecho.getClientRects()].map((r) => Math.round(r.top))).size > 1) achados.push(palavra);
    }
  }
  return achados;
};

async function conferir(p, onde) {
  const sobra = await rolagemLateral(p);
  assert.ok(sobra <= 0, `${onde}: a página rola ${sobra}px para o lado`);
  assert.deepEqual(await p.evaluate(apertados), [], `${onde}: textos sem espaço`);
  const achados = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }))
    .violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`));
  assert.deepEqual(achados, [], onde);
}

// Com a letra do aparelho aumentada, a tela do celular fica com menos espaço.
const TAMANHOS = { 'celular com letra grande': { width: 320, height: 640 }, 'celular pequeno': { width: 360, height: 740 }, celular: CELULAR, tablet: { width: 820, height: 1180 }, computador: COMPUTADOR };
// Junta as falhas dos cinco tamanhos, que rodam ao mesmo tempo.
passo('Todas as telas e janelas cabem e são legíveis em cinco tamanhos', () => Promise.all(Object.entries(TAMANHOS).map(async ([nome, tamanho]) => {
  const comAxe = { tamanho, bypassCSP: true }; // o verificador entra na página, o que a proteção do site impediria
  const entrada = await abrir(comAxe);
  await entrada.evaluate(axe);
  await conferir(entrada, `${nome}: entrada`);
  const p = await entrar(pessoa('Gabriel'), comAxe);
  await p.evaluate(axe);
  for (const rota of [...telas(), 'usuarios', 'historico', 'configuracoes']) {
    await ir(p, rota);
    await conferir(p, `${nome}: ${rota}`);
  }
  for (const [rota, botao] of janelas()) {
    await ir(p, rota);
    await abrirJanela(p, botao);
    await conferir(p, `${nome}: janela ${botao} em ${rota}`);
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'detached' });
  }
  for (const rota of ['escalas', 'liturgia']) {
    await ir(p, rota);
    await p.click('[data-abrir] >> nth=0');
    await conferir(p, `${nome}: ${rota} em edição`);
  }
  if (tamanho.width > 1000) return;
  await p.click('.menu-botao');
  await conferir(p, `${nome}: menu aberto`);
})));

// O site tem um visual só, o claro: a foto de cada tela tem de ser igual nos dois modos.
async function conferirNoEscuro(p, onde, pagina = true) {
  const foto = async (modo) => {
    await p.emulateMedia({ colorScheme: modo });
    // Quem mostra o site dentro de outra página, como o Claude, muda também isto.
    await p.evaluate((m) => { document.documentElement.style.colorScheme = m; }, modo);
    return p.screenshot({ fullPage: pagina });
  };
  assert.ok(await diferenca(await foto('light'), await foto('dark')) < 10, `${onde} muda no modo escuro`);
}

passo('No modo escuro do aparelho, as telas e janelas continuam claras', () => Promise.all(Object.entries({ celular: CELULAR, computador: COMPUTADOR }).map(async ([nome, tamanho]) => {
  await conferirNoEscuro(await abrir({ tamanho }), `${nome}: entrada`);
  const p = await entrar(pessoa('Gabriel'), { tamanho });
  for (const rota of [...telas(), 'usuarios', 'historico', 'configuracoes']) {
    await ir(p, rota);
    await conferirNoEscuro(p, `${nome}: ${rota}`);
  }
  for (const [rota, botao] of janelas()) {
    await ir(p, rota);
    await abrirJanela(p, botao);
    await conferirNoEscuro(p, `${nome}: janela ${botao} em ${rota}`, false);
    await p.keyboard.press('Escape');
    await p.waitForSelector('dialog', { state: 'detached' });
  }
  if (nome === 'computador') return;
  await p.click('.menu-botao');
  await conferirNoEscuro(p, `${nome}: menu aberto`, false);
})));

passo('As mesmas telas para quem só vê', async () => {
  const p = await entrar(pessoa('Rute'), { tamanho: CELULAR, bypassCSP: true });
  await p.evaluate(axe);
  for (const rota of telas()) {
    await ir(p, rota);
    await conferir(p, `quem só vê: ${rota}`);
    assert.equal(await quantos(p, '.lapis, [data-incluir], [data-criar], [data-montar], [data-abrir]'), 0, rota);
  }
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
