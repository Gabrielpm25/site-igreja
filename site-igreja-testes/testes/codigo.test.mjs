// Um texto com código dentro, escrito por quem só pode criar, tem de aparecer como texto. Se ele
// rodasse na tela de um administrador, a pessoa usaria o acesso dele.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { entrarComo, poder } from '../dados.mjs';
import { CELULAR, COMPUTADOR, abrirJanela, criarPessoa, entrar, erros, gravou, ir, limparAno, passo, servidor } from './apoio.mjs';

const ANO = 2046; // só este arquivo usa este ano
const CODIGO = `"'><img src=x onerror=invadiu=1>`;
const AREAS = ['agenda', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes'];
const limpar = async () => {
  await limparAno(ANO);
  for (const tabela of ['tags', 'aniversariantes']) await gravou(servidor.from(tabela).delete().eq('nome', CODIGO));
};
let admin, culto;

before(async () => {
  await limpar();
  admin = await criarPessoa('Otávio Código', { papel: 'admin' });
  // O nome também pode vir de fora: quem se cadastra direto no Supabase escolhe o seu.
  const autor = await criarPessoa(CODIGO, { permissoes: poder(AREAS, 'criar') });
  const cliente = await entrarComo(autor.email);
  const incluir = async (tabela, linha) => (await gravou(cliente.from(tabela).insert(linha).select()))[0];
  const tag = await incluir('tags', { nome: CODIGO });
  culto = await incluir('eventos', { data: `${ANO}-03-17`, titulo: CODIGO, local: CODIGO, observacoes: CODIGO, tag_id: tag.id });
  const doCulto = { evento_id: culto.id, responsavel: CODIGO, observacoes: CODIGO };
  await incluir('escalas', { ...doCulto, funcao: CODIGO });
  await incluir('escalas', { ...doCulto, funcao: 'Pregador', perfil_id: autor.id });
  await incluir('liturgia', { ...doCulto, momento: CODIGO, tipo: 'hino', hino: CODIGO, musica: CODIGO, ordem: 1 });
  await incluir('liturgia', { ...doCulto, momento: CODIGO, tipo: 'musica', musica: CODIGO, ordem: 2 });
  await incluir('anuncios', { data_inicial: `${ANO}-03-10`, data_final: `${ANO}-03-20`, titulo: CODIGO, mensagem: CODIGO, destino: CODIGO });
  await incluir('aniversariantes', { nome: CODIGO, dia: 17, mes: 3, grupo: CODIGO });
  await incluir('visitantes', { data: `${ANO}-03-12`, nome: CODIGO, origem: CODIGO, contato: CODIGO, observacoes: CODIGO });
});
test.after(limpar);

for (const [onde, tamanho] of Object.entries({ celular: CELULAR, computador: COMPUTADOR })) {
  passo(`Código escrito em todos os campos aparece como texto, no ${onde}`, async () => {
    const p = await entrar(admin, { tamanho, agora: `${ANO}-03-15T12:00:00Z` });
    const conferir = async (tela, lugar = '#tela', mostra = true) => {
      const visto = await p.evaluate((seletor) => {
        const el = document.querySelector(seletor);
        return { texto: el.textContent + [...el.querySelectorAll('input, textarea')].map((c) => c.value), virou: document.querySelectorAll('[onerror], img[src=x]').length + (window.invadiu ?? 0) };
      }, lugar);
      assert.equal(visto.virou, 0, `virou código em ${tela}`);
      if (mostra) assert.ok(visto.texto.includes(CODIGO), `não apareceu em ${tela}`);
    };
    // Abre as janelas de editar de cada tela e as de excluir que elas chamam.
    const janelas = async (tela, seletor) => {
      const botoes = p.locator(seletor);
      const total = await botoes.count();
      assert.ok(total > 0, `nenhum botão em ${tela}`);
      for (let i = 0; i < total; i++) {
        const nome = await botoes.nth(i).getAttribute('aria-label');
        await botoes.nth(i).evaluate((b) => b.click());
        await p.waitForSelector('dialog[open]');
        await conferir(`${tela}, janela ${i + 1}`, 'dialog[open]');
        const excluir = p.locator('dialog [data-excluir]');
        if (await excluir.count()) {
          await excluir.click();
          await p.waitForSelector('dialog .botao.perigo');
          await conferir(`${tela}, excluir ${i + 1}`, 'dialog[open]', !nome || nome.includes(CODIGO));
        }
        await p.click('dialog[open] [data-fechar]');
      }
    };
    const lapis = `[aria-label*="onerror"]:is([aria-label^="Editar"])`;
    for (const tela of ['inicio', `agenda/${ANO}`, 'historico', 'usuarios']) { await ir(p, tela); await conferir(tela); }
    await janelas('usuarios', lapis);
    for (const tela of ['tags', 'anuncios', 'aniversariantes', 'visitantes']) {
      await ir(p, tela);
      await conferir(tela);
      await janelas(tela, lapis);
    }
    await ir(p, `agenda/${ANO}`);
    await abrirJanela(p, `[data-dia="${ANO}-03-17"]`);
    await conferir('dia da agenda', 'dialog[open]');
    await p.click('dialog[open] [data-fechar]');
    for (const tela of ['escalas', 'liturgia']) {
      await ir(p, tela);
      await conferir(tela);
      await p.click('[data-abrir]');
      await janelas(tela, `.editando :is([data-escala], [data-momento]):not([data-escala=""], [data-momento=""])`);
      await p.click('[data-pronto]');
    }
    await ir(p, `evento/${culto.id}`);
    await conferir('evento');
    await janelas('evento', '[data-editar], [data-apagar], [data-escala=""], [data-momento=""]');
  });
}

test('Nenhum erro no navegador', () => assert.deepEqual(erros, []));
