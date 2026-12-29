// Fotografa todas as telas: node fotos.mjs [pasta] [filtro,filtro...]
// Com outra pessoa: PESSOA=Carlos node fotos.mjs /tmp/fotos-membro inicio,agenda,conta
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { SENHA, SITE, emailDe, sabado, servidor } from './dados.mjs';

const [pasta = '/tmp/site-igreja-testes/fotos', escolhidas = ''] = process.argv.slice(2);
const filtros = escolhidas.split(',');
mkdirSync(pasta, { recursive: true });
// Outros tamanhos: TAMANHOS=tablet:820x1180,mini:360x740 node fotos.mjs
const TAMANHOS = Object.fromEntries((process.env.TAMANHOS ?? 'pc:1366x768,cel:390x844').split(',').map((t) => {
  const [nome, medida] = t.split(':');
  const [width, height] = medida.split('x').map(Number);
  return [nome, { width, height }];
}));
const { data: [culto] } = await servidor.from('eventos').select('id').eq('data', sabado(0)).eq('titulo', 'Culto divino');
const { data: [vazio] } = await servidor.from('eventos').select('id').eq('data', sabado(8)).eq('titulo', 'Culto divino');

const abrirDialogo = (seletor) => async (p) => { await p.click(seletor); await p.waitForSelector('dialog[open]'); };
const TELAS = [
  ['inicio', 'inicio'], ['inicio-dia', 'inicio', (p) => p.click('[data-periodo=sabado]')],
  ['inicio-calendario', 'inicio', abrirDialogo('[data-calendario]')],
  ['agenda', `agenda/${sabado(0).slice(0, 4)}`], ['agenda-dia', `agenda/${sabado(0).slice(0, 4)}`, abrirDialogo(`[data-dia="${sabado(0)}"]`)],
  ['agenda-criar', 'agenda', abrirDialogo('[data-criar]')], ['tags', 'tags'], ['tags-criar', 'tags', abrirDialogo('[data-incluir]')],
  ['evento', `evento/${culto.id}`], ['evento-vazio', `evento/${vazio.id}`],
  ['evento-momento', `evento/${culto.id}`, abrirDialogo('[data-momento]:not([data-momento=""])')],
  ['evento-escalar', `evento/${culto.id}`, abrirDialogo('[data-escala=""]')],
  ['evento-excluir', `evento/${culto.id}`, abrirDialogo('[data-apagar]')],
  ['agenda-meses', 'agenda'], ['escalas', 'escalas'], ['escalas-mes', `escalas/${sabado(0).slice(0, 7)}`], ['liturgia', 'liturgia'], ['anuncios', 'anuncios'],
  ['escalas-editar', 'escalas', (p) => p.click('[data-abrir] >> nth=0')], ['liturgia-editar', 'liturgia', (p) => p.click('[data-abrir] >> nth=0')],
  ['escalas-montar', 'escalas', abrirDialogo('[data-montar]')], ['liturgia-montar', 'liturgia', abrirDialogo('[data-montar]')],
  ['anuncios-editar', 'anuncios', abrirDialogo('[data-item]')], ['aniversariantes', 'aniversariantes'],
  ['aniversariantes-incluir', 'aniversariantes', abrirDialogo('[data-incluir]')],
  ['visitantes', 'visitantes'], ['visitantes-incluir', 'visitantes', abrirDialogo('[data-incluir]')],
  ['usuarios', 'usuarios'], ['usuarios-criar', 'usuarios', abrirDialogo('[data-criar]')],
  ['usuarios-editar', 'usuarios', abrirDialogo('[aria-label="Editar Helena Prado"]')], ['historico', 'historico'], ['configuracoes', 'configuracoes'], ['conta', 'conta'],
];

const navegador = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--lang=pt-BR'], env: { ...process.env, LANGUAGE: 'pt_BR' } });
const erros = [];
await Promise.all(Object.entries(TAMANHOS).map(async ([nome, viewport]) => {
  const contexto = await navegador.newContext({ viewport, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', reducedMotion: 'reduce', deviceScaleFactor: 1 });
  const abrirAba = async () => {
    const aba = await contexto.newPage();
    aba.setDefaultTimeout(8000);
    aba.on('console', (m) => m.type() === 'error' && erros.push(`${nome} ${m.text()}`));
    aba.on('pageerror', (e) => erros.push(`${nome} ${e}`));
    return aba;
  };
  const p = await abrirAba();
  const foto = async (tela, aba = p) => {
    const p = aba;
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: `${pasta}/${nome}-${tela}.png`, fullPage: !(await p.$('dialog[open]')) });
    const sobra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (sobra > 0) erros.push(`${nome} ${tela}: rolagem lateral de ${sobra}px`);
  };
  await p.goto(SITE);
  await p.waitForSelector('.entrada-form');
  if (filtros.some((f) => 'login'.startsWith(f))) await foto('login');
  await p.fill('[name=email]', emailDe(process.env.PESSOA ?? 'Gabriel'));
  await p.fill('[name=senha]', SENHA);
  await p.click('.entrada-form .botao');
  await p.waitForSelector('#tela .capa');
  if (viewport.width < 1000 && filtros.some((f) => 'menu'.startsWith(f))) { await p.click('.menu-botao'); await foto('menu'); }
  const fila = TELAS.filter(([tela]) => filtros.some((f) => tela.startsWith(f)));
  await Promise.all([p, await abrirAba(), await abrirAba()].map(async (aba) => {
    for (let item = fila.shift(); item; item = fila.shift()) {
      const [tela, rota, acao] = item;
      await aba.goto('about:blank');
      await aba.goto(`${SITE}#/${rota}`);
      await aba.waitForSelector('#tela .conteudo');
      try { await acao?.(aba); } catch (e) { erros.push(`${nome} ${tela}: ${e.message.slice(0, 200)}`); }
      await aba.waitForTimeout(150);
      await foto(tela, aba);
    }
  }));
}));
await navegador.close();
console.log(erros.length ? erros.join('\n') : 'Sem erros na tela');
