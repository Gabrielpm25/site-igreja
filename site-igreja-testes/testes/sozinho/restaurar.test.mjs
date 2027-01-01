// Restaurar troca todos os dados do site, então este arquivo roda sozinho, depois dos outros.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirJanela, confirmar, criarPessoa, entrar, erros, gravou, ir, passo, quantos, salvar, servidor, texto, textos } from '../apoio.mjs';

const PASTA = mkdtempSync(path.join(tmpdir(), 'restaurar-'));
const TABELAS = ['tags', 'eventos', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes'];
const semOrdem = (b) => Object.fromEntries(TABELAS.map((t) => [t, b[t].map((l) => JSON.stringify(l)).sort()]));

let p, eu, colega, original;
before(async () => {
  [eu, colega] = [await criarPessoa('Quem Restaura', { papel: 'admin' }), await criarPessoa('Colega que Sai')];
  const [culto] = await gravou(servidor.from('eventos').select('id').eq('titulo', 'Culto divino').order('data', { ascending: false }).limit(1));
  await gravou(servidor.from('escalas').insert([eu, colega].map((q) => ({ evento_id: culto.id, funcao: 'Som', responsavel: q.nome, perfil_id: q.id }))));
  p = await entrar(eu);
});

const escolher = async (arquivo) => {
  await ir(p, 'configuracoes');
  await abrirJanela(p, '[data-restaurar]');
  await p.setInputFiles('[name=arquivo]', arquivo);
};
const salvarComo = (nome, conteudo) => {
  writeFileSync(path.join(PASTA, nome), typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
  return path.join(PASTA, nome);
};

passo('Um arquivo errado não é aceito e nada muda', async () => {
  original = await gravou(servidor.rpc('backup'));
  await escolher(salvarComo('foto.json', 'não é json'));
  await p.waitForSelector('dialog .erro:has-text("Este arquivo não é um backup do site.")');
  await confirmar(p);
  await p.waitForSelector('dialog .erro:has-text("Este arquivo não é um backup do site.")');
  // Um arquivo com um dado impossível no meio: o banco desfaz tudo.
  await p.setInputFiles('[name=arquivo]', salvarComo('estragado.json', { ...original, visitantes: [{ ...original.visitantes[0], data: '32 de janeiro' }] }));
  await Promise.all([p.waitForEvent('download'), confirmar(p)]);
  await p.waitForSelector('dialog .erro:not([hidden])');
  assert.deepEqual(semOrdem(await gravou(servidor.rpc('backup'))), semOrdem(original));
});

passo('Restaurar traz tudo de volta como estava', async () => {
  const antes = await gravou(servidor.from('historico').select('id').order('id', { ascending: false }).limit(1));
  await gravou(servidor.from('eventos').delete().eq('titulo', 'Culto divino'));
  await gravou(servidor.from('tags').update({ nome: 'Outro nome', cor: 'rosa' }).eq('nome', 'Culto'));
  await gravou(servidor.from('visitantes').insert({ nome: 'Chegou depois', data: '2027-01-02' }));
  await servidor.auth.admin.deleteUser(colega.id); // saiu depois do backup
  await gravou(servidor.from('perfis').update({ nome: 'Quem Restaurou' }).eq('id', eu.id).select()); // corrigido depois do backup

  await escolher(salvarComo('backup.json', original));
  await p.waitForSelector('[data-resumo] .numeros');
  assert.match(await texto(p, '[data-resumo]'), new RegExp(`${original.eventos.length} Eventos`));
  const [copia] = await Promise.all([p.waitForEvent('download'), salvar(p)]);
  assert.match(copia.suggestedFilename(), /^antes-de-restaurar-/);
  await copia.saveAs(path.join(PASTA, 'copia.json'));
  assert.ok(JSON.parse(readFileSync(path.join(PASTA, 'copia.json'), 'utf8')).visitantes.some((v) => v.nome === 'Chegou depois'), 'dá para voltar atrás');

  const depois = await gravou(servidor.rpc('backup'));
  const semLogin = (b) => ({ ...b, escalas: b.escalas.map((e) => (e.perfil_id === colega.id ? { ...e, perfil_id: null }
    : e.perfil_id === eu.id ? { ...e, responsavel: 'Quem Restaurou' } : e)) });
  assert.deepEqual(semOrdem(depois), semOrdem(semLogin(original)), 'só mudam o login de quem não existe mais e o nome de quem foi corrigido');
  assert.ok(depois.escalas.some((e) => e.responsavel === colega.nome), 'o nome de quem saiu continua na escala');

  const novas = await gravou(servidor.from('historico').select('item').gt('id', antes[0].id).order('id'));
  assert.equal(novas.at(-1).item, 'Backup restaurado');
  assert.ok(novas.length < 12, 'restaurar é uma linha só no histórico');
  // As tags novas continuam entrando no fim da lista.
  const [tag] = await gravou(servidor.from('tags').insert({ nome: 'Depois de restaurar' }).select('id, ordem'));
  assert.ok(tag.ordem > Math.max(...original.tags.map((t) => t.ordem)));
  await gravou(servidor.from('tags').delete().eq('id', tag.id));
});

passo('O site continua funcionando para quem está conectado', async () => {
  await ir(p, 'escalas');
  assert.ok(await quantos(p, '.voce') > 0 || (await textos(p, 'h1')).includes('Escalas'));
  await ir(p, 'configuracoes');
  assert.equal(await quantos(p, '.ajuste'), 3);
});

test('Nenhum erro no navegador', () => assert.deepEqual(erros.filter((e) => !/status of (400|502)/.test(e)), []));
