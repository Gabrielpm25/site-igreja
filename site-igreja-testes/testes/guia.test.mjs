// Quem muda um documento e esquece de montar o guia deixaria os dois dizendo coisas diferentes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GUIA, montarGuia } from '../guia.mjs';

test('O guia do site está igual aos documentos', async () => {
  assert.ok(await readFile(GUIA, 'utf8') === await montarGuia(), 'Rode npm run guia.');
});
