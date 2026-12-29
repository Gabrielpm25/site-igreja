// Monta a demonstração: o mesmo site, com um Supabase de mentira dentro da página, os
// dados de exemplo e sem servidor. Abre em qualquer hospedagem de arquivos.
//   node demonstracao/montar.mjs [pasta de saída]
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const AQUI = import.meta.dirname;
const SITE = process.env.SITE ?? `${AQUI}/../../site-igreja`;
const saida = process.argv[2] ?? '/tmp/site-igreja-testes/demonstracao';

const mudar = (origem, destino, trocas) => {
  let texto = readFileSync(origem, 'utf8');
  for (const [de, para] of trocas) {
    if (!texto.includes(de)) throw new Error(`${origem} não tem mais: ${de}`);
    texto = texto.replaceAll(de, para);
  }
  writeFileSync(`${saida}/${destino}`, texto);
};

rmSync(saida, { recursive: true, force: true });
cpSync(`${SITE}/public`, saida, { recursive: true, filter: (f) => !/\/(_headers|vendor|preparar-culto\.cmd)$/.test(f) });
for (const arquivo of ['supabase-simulado.js', 'demonstracao.js', 'demonstracao.css']) cpSync(`${AQUI}/${arquivo}`, `${saida}/${arquivo}`);

mudar(`${SITE}/public/estilo.css`, 'estilo.css', [['url(/', 'url(']]);
mudar(`${SITE}/public/js/app.js`, 'js/app.js', [['src="/logo.png"', 'src="logo.png"']]);
mudar(`${SITE}/public/js/telas/usuarios.js`, 'js/telas/usuarios.js', [['${location.origin}', 'https://endereco-do-site']]);
mudar(`${SITE}/public/js/telas/configuracoes.js`, 'js/telas/configuracoes.js', [
  ['fetch(`/programas/', 'fetch(`programas/'],
  // Na visualização do Claude, uma página não entrega arquivos ao computador.
  [`function baixar(nome, conteudo) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([conteudo]));
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}`, "const baixar = () => avisar('Na demonstração, nenhum arquivo é baixado');"],
  [`  const codigo = await preencher('preparar-culto.cmd', 'programa');
  baixar(\`\${PROGRAMA}.cmd\`, codigo.replaceAll('\\n', '\\r\\n'));
`, '  baixar();\n'],
  ["      avisar('Backup baixado');\n", ''],
  ["      await servidor('PUT', `${API}backup`, dados);\n      avisar('Backup restaurado');", "      avisar('Na demonstração, nada é restaurado');"],
]);
mudar(`${AQUI}/../dados.mjs`, 'dados.js', [
  ["import { createClient } from '@supabase/supabase-js';\nimport { randomUUID } from 'node:crypto';\nimport { readFileSync } from 'node:fs';", "import { createClient } from './supabase-simulado.js';\nconst randomUUID = () => crypto.randomUUID();"],
  ["if (import.meta.url === `file://${process.argv[1]}`)", 'if (false)'],
  ['process.env.LOCAL', 'false'],
]);
mudar(`${SITE}/public/index.html`, 'index.html', [
  ['="/', '="'],
  ['<title>ASDMR</title>', `<title>Site da igreja, demonstração</title>
<meta name="claude:search" content="Demonstração do site da programação de uma igreja: início com a programação do período, agenda do ano em calendário, escalas, liturgia, anúncios, aniversariantes, visitantes, usuários, histórico e configurações de backup e do Holyrics. Tem um seletor para ver o site como administrador, editor ou membro. Todos os dados são inventados e nada é salvo.">`],
  ['<script src="vendor/supabase.js" defer></script>', '<link rel="stylesheet" href="demonstracao.css">\n<script src="demonstracao.js" type="module"></script>'],
  ['<div id="app">', `<div id="demonstracao" role="region" aria-label="Demonstração">
<p>Demonstração com dados inventados. O que você mudar some ao recarregar.</p>
<label>Ver como<select></select></label>
</div>
<div id="app">`],
]);
console.log(`Demonstração pronta em ${saida}`);
