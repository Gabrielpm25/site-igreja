// Peças comuns dos testes: pessoas, navegador e pedidos ao servidor do site.
// Cada arquivo de teste roda sozinho, com logins e datas só dele, então todos
// podem rodar ao mesmo tempo sobre os dados de exemplo.
import test, { after } from 'node:test';
import { chromium } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { LOCAL, SENHA, SITE, servidor } from '../dados.mjs';

export { LOCAL, SENHA, SITE, servidor };
export const CELULAR = { width: 390, height: 844 };
export const COMPUTADOR = { width: 1366, height: 768 };
const FALHAS = '/tmp/site-igreja-testes/falhas';

// --------------------------------------------------------------- Dados

const criadas = [];
export async function criarPessoa(nome, acesso = {}) {
  const email = `${randomUUID().slice(0, 8)}@teste.org`;
  const { data, error } = await servidor.auth.admin.createUser({
    email, password: SENHA, email_confirm: true, user_metadata: { nome },
  });
  if (error) throw error;
  criadas.push(data.user.id);
  await gravou(servidor.from('perfis').update({ ativo: true, ...acesso }).eq('id', data.user.id).select());
  return { id: data.user.id, nome, email };
}

// Devolve as linhas ou para o teste com o erro do banco.
export async function gravou(pedido) {
  const { data, error } = await pedido;
  if (error) throw new Error(error.message);
  return data;
}

// Apaga o que sobrou no ano reservado para o teste.
export const limparAno = async (ano) => {
  const no = (tabela, coluna) => gravou(servidor.from(tabela).delete().gte(coluna, `${ano}-01-01`).lte(coluna, `${ano}-12-31`));
  await Promise.all([no('eventos', 'data'), no('visitantes', 'data'), no('anuncios', 'data_inicial')]);
};

export async function pedir(metodo, caminho, token, corpo) {
  const r = await fetch(new URL(caminho, SITE), {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: corpo && JSON.stringify(corpo),
  });
  return { status: r.status, dados: await r.json() };
}

// ----------------------------------------------------------- Navegador

let navegador; // a promessa, porque duas abas podem ser pedidas ao mesmo tempo
const abas = [];
export const erros = []; // o que o navegador reclamou no console

after(async () => {
  await (await navegador)?.close();
  await Promise.all(criadas.map((id) => servidor.auth.admin.deleteUser(id)));
});

// Passos que dependem um do outro: se um falha, fotografa as telas e pula o resto.
let parou = false;
export const passo = (nome, opcoes, fazer = opcoes) => test(nome, fazer === opcoes ? {} : opcoes, async (t) => {
  if (parou) return t.skip('um passo anterior falhou');
  try {
    await fazer(t);
  } catch (erro) {
    parou = true;
    mkdirSync(FALHAS, { recursive: true });
    const arquivo = process.argv[1].split('/').at(-1).split('.')[0];
    for (const [i, p] of abas.entries()) await p.screenshot({ path: `${FALHAS}/${arquivo}-${i + 1}.png` }).catch(() => {});
    throw erro;
  }
});

// `agora` fixa o relógio do navegador em uma data.
export async function novaAba({ tamanho = COMPUTADOR, agora, ...opcoes } = {}) {
  navegador ??= chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const contexto = await (await navegador).newContext({ viewport: tamanho, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', reducedMotion: 'reduce', ...opcoes });
  const p = await contexto.newPage();
  p.setDefaultTimeout(5000);
  if (agora) await p.clock.setFixedTime(new Date(agora));
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  p.on('pageerror', (e) => erros.push(`Erro na página: ${e}`));
  abas.push(p);
  return p;
}
// Abre a tela de entrada.
export async function abrir(opcoes) {
  const p = await novaAba(opcoes);
  await p.goto(SITE);
  await p.waitForSelector('.entrada-form');
  return p;
}
export async function entrar(pessoa, opcoes) {
  const p = await abrir(opcoes);
  await p.fill('[name=email]', pessoa.email);
  await p.fill('[name=senha]', pessoa.senha ?? SENHA);
  await p.click('.entrada-form .botao');
  await p.waitForSelector('#tela .capa');
  return p;
}

// A maior diferença de cor entre duas fotos, de 0 a 255. A mesma tela fotografada duas vezes
// pode variar uns 3 na borda arredondada de um campo.
export async function diferenca(a, b) {
  if (a.equals(b)) return 0;
  const p = await novaAba();
  return p.evaluate(async (fotos) => {
    const [x, y] = await Promise.all(fotos.map(async (foto) => {
      const imagem = await createImageBitmap(await (await fetch(`data:image/png;base64,${foto}`)).blob());
      const tela = new OffscreenCanvas(imagem.width, imagem.height).getContext('2d');
      tela.drawImage(imagem, 0, 0);
      return tela.getImageData(0, 0, imagem.width, imagem.height).data;
    }));
    if (x.length !== y.length) return 255;
    return x.reduce((maior, valor, i) => Math.max(maior, Math.abs(valor - y[i])), 0);
  }, [a.toString('base64'), b.toString('base64')]).finally(() => p.close());
}

// Faz a ação e só segue quando a tela for desenhada de novo.
export async function redesenhou(p, acao) {
  await p.evaluate(() => { document.querySelector('#tela .conteudo').dataset.antiga = ''; });
  await acao();
  await p.waitForSelector('#tela .conteudo:not([data-antiga])');
}
// Abre uma tela pelo endereço e espera ela aparecer.
export const ir = (p, rota) => redesenhou(p, () => p.evaluate((novo) => {
  if (location.hash === novo) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = novo;
}, `#/${rota}`));

export async function abrirJanela(p, botao) {
  await p.click(botao);
  await p.waitForSelector('dialog[open]');
}
const CONFIRMAR = 'dialog .acoes .botao:not(.simples)';
export const confirmar = (p) => p.click(CONFIRMAR);
// Confirma a janela e espera ela fechar com a tela já atualizada.
export const salvar = (p) => redesenhou(p, async () => {
  await confirmar(p);
  await p.waitForSelector('dialog', { state: 'detached' });
});
// Exclui o item da janela aberta e devolve a pergunta que o site faz antes.
export async function excluirAberto(p) {
  await p.click('dialog [data-excluir]');
  await p.waitForSelector('dialog .botao.perigo');
  const pergunta = await texto(p, 'dialog[open] h2');
  await salvar(p);
  return pergunta;
}

// O texto como a pessoa lê: sem o que está escondido e com as quebras de linha viradas em espaço.
const limpar = (t) => t.replace(/\s+/g, ' ').trim();
export const textos = async (p, seletor) => (await p.locator(seletor).allInnerTexts()).map(limpar);
export const texto = async (p, seletor) => limpar(await p.locator(seletor).first().innerText());
export const quantos = (p, seletor) => p.locator(seletor).count();
export const rolagemLateral = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
