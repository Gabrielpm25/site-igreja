// Junta os documentos do site em uma página só, para ler com dois cliques: node guia.mjs
// O texto fica em site-igreja/documentos/. Mudou um deles, rode de novo.
// A logo e as letras vão dentro da página, então ela pode ser enviada a outra pessoa.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const SITE = new URL('../site-igreja/', import.meta.url);
export const GUIA = new URL('Guia do site.html', SITE);
const ESTADOS = [[/^Pronto$/, 'certo'], [/^Falta \S+$/, 'alerta']]; // a coluna Situação ganha cor

// O mesmo endereço que o GitHub dá a cada título: minúsculas, com acento e sem pontuação.
const endereco = (titulo) => titulo.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-');

function converter({ arquivo, texto }) {
  const numero = arquivo.split('-')[0]; // dois documentos podem ter um título igual
  const secoes = [];
  let titulo;
  const pagina = new Marked({
    renderer: {
      heading({ tokens, depth, text }) {
        const conteudo = this.parser.parseInline(tokens);
        if (depth === 1) { titulo = conteudo; return ''; }
        const id = `${numero}-${endereco(text)}`;
        if (depth === 2) secoes.push({ id, nome: conteudo });
        return `<h${depth} id="${id}">${conteudo}</h${depth}>\n`;
      },
      link({ href, tokens }) {
        const conteudo = this.parser.parseInline(tokens);
        if (/^https?:/.test(href)) return `<a href="${href}" target="_blank" rel="noopener">${conteudo}</a>`;
        const [, documento, secao] = /^(?:(\d-[^#]+\.md))?(?:#(.+))?$/.exec(decodeURI(href)) ?? [];
        if (secao) return `<a href="#${(documento ?? arquivo).split('-')[0]}-${secao}">${conteudo}</a>`;
        return `<a href="${documento ? `#${documento.replace('.md', '')}` : encodeURI(decodeURI(href).replace('../', ''))}">${conteudo}</a>`;
      },
      tablecell({ tokens, header, text }) {
        const estado = ESTADOS.find(([padrao]) => !header && padrao.test(text))?.[1];
        const conteudo = this.parser.parseInline(tokens);
        const marca = header ? 'th' : 'td';
        return `<${marca}>${estado ? `<span class="estado ${estado}">${conteudo}</span>` : conteudo}</${marca}>\n`;
      },
    },
  });
  const corpo = pagina.parse(texto).replaceAll('<table>', '<div class="tabela"><table>').replaceAll('</table>', '</table></div>');
  return { id: arquivo.replace('.md', ''), titulo, secoes, corpo };
}

const embutir = async (arquivo, tipo) =>
  `url(data:${tipo};base64,${(await readFile(new URL(`public/${arquivo}`, SITE))).toString('base64')})`;
const letra = (nome) => embutir(`fontes/${nome}-latin-wght-normal.woff2`, 'font/woff2');

const ESTILO = `
@font-face{font-family:Oswald;src:${await letra('oswald')} format("woff2");font-weight:200 700}
@font-face{font-family:Montserrat;src:${await letra('montserrat')} format("woff2");font-weight:100 900}
:root{--logo:${await embutir('logo.png', 'image/png')};
  --azul:#0f3999;--noite:#0a2566;--nevoa:#eef2fb;--linha:#d3dcef;--ouro:#d9a441;--tinta:#17212b;--cinza:#55617a;
  --titulo:Oswald,"Arial Narrow",Arial,sans-serif;--texto:Montserrat,Arial,sans-serif;--margem:clamp(20px,5vw,64px)}
html{color-scheme:only light}
*{box-sizing:border-box}
body{margin:0;display:grid;grid-template-columns:300px minmax(0,1fr);font:400 17px/1.6 var(--texto);color:var(--tinta);background:#fff}
a{color:var(--azul)}
:focus-visible{outline:3px solid var(--ouro);outline-offset:2px}
h1,h2{font-family:var(--titulo);font-weight:600;line-height:1.2;margin:0;text-wrap:balance}

nav{position:sticky;top:0;height:100vh;overflow-y:auto;padding:28px 16px;background:var(--noite);color:#fff}
.marca{display:flex;align-items:center;gap:14px;margin:0 12px 24px;font:600 26px/1 var(--titulo)}
.marca::before{content:"";width:50px;aspect-ratio:801/671;background:var(--logo) center/contain no-repeat;filter:brightness(0) invert(1)}
nav ol,nav ul{list-style:none;margin:0;padding:0}
nav a{display:block;padding:9px 12px;border-radius:8px;color:#dfe7fa;text-decoration:none}
nav a:hover{background:rgb(255 255 255/.12)}
nav ol>li>a{font-weight:600}
nav ol>li.aberto>a{background:#fff;color:var(--azul)}
nav ul{margin:4px 0 14px 12px;border-left:2px solid rgb(255 255 255/.25);font-size:15px;line-height:1.35}
nav ul a{padding:7px 12px;border-radius:0 8px 8px 0}
.com-script nav li:not(.aberto) ul{display:none}

.capa{position:relative;overflow:hidden;isolation:isolate;padding:44px var(--margem) 38px;background:var(--azul);color:#fff}
.capa::before{content:"";position:absolute;z-index:-1;top:-70px;right:-90px;width:min(820px,150%);aspect-ratio:801/580;background:var(--logo) top/100% auto no-repeat;filter:brightness(0) invert(1);opacity:.1}
h1{font-size:clamp(32px,5vw,44px)}
.corpo{padding:30px var(--margem) 72px;max-width:calc(52rem + 2*var(--margem))}
h2{margin:46px 0 12px;font-size:28px;color:var(--noite);scroll-margin-top:24px}
p,ul,ol{margin:0 0 16px}
.corpo ul,.corpo ol{padding-left:26px}
.corpo li{margin:6px 0}
li>ul{margin:6px 0 10px}
.corpo ol>li::marker{font-weight:700;color:var(--azul)}
.corpo ul:has(>li>input){list-style:none;padding-left:0}
input{width:20px;height:20px;margin:0 10px 0 0;vertical-align:-4px}
code{padding:2px 6px;border-radius:5px;background:var(--nevoa);font:500 .9em/1.4 Consolas,Menlo,monospace;overflow-wrap:anywhere}
pre{margin:0 0 18px;padding:16px 18px;border-radius:10px;background:var(--nevoa);overflow-x:auto}
pre code{padding:0;background:none;font-size:15px;line-height:1.6;overflow-wrap:normal}
.tabela{margin:0 0 20px;overflow-x:auto}
table{width:100%;border-collapse:collapse;line-height:1.45}
th,td{padding:11px 18px 11px 0;border-bottom:1px solid var(--linha);text-align:left;vertical-align:top}
th{border-bottom:2px solid var(--azul);color:var(--noite)}
td:first-child{font-weight:600}
th:last-child,td:last-child{padding-right:0}
.estado{display:inline-block;padding:2px 11px;border-radius:7px;font-weight:700;white-space:nowrap}
.certo{background:#dff0e4;color:#1e5a38}
.alerta{background:#fbeccb;color:#6d4a05}

@media (max-width:900px){
  body{display:block}
  nav{position:static;height:auto;padding:20px 14px}
  .marca{margin-bottom:12px}
  nav ul,.com-script nav li.aberto ul{display:none}
  nav ol>li.aberto>a{background:none;color:#dfe7fa}
  .corpo{padding-bottom:52px}
}
@media (max-width:600px){
  th,td{padding-right:12px}
  table{line-height:1.4;font-size:16px}
  /* A observação desce para baixo da situação */
  table:has(.estado) thead,td:empty{display:none}
  table:has(.estado) tr{display:grid;grid-template-columns:1fr auto;align-items:center;border-bottom:1px solid var(--linha)}
  table:has(.estado) td{padding:11px 0;border:0}
  table:has(.estado) td:nth-child(3){grid-column:1/-1;padding-top:0}
}
@media print{
  body{display:block;font-size:11pt}
  nav{display:none}
  .capa{padding:0 0 8px;background:none;color:var(--noite)}
  .capa::before{display:none}
  .corpo{padding:0;max-width:none}
  section+section{break-before:page}
  h2{break-after:avoid;margin-top:26px}
  tr,li,pre{break-inside:avoid}
  pre code{white-space:pre-wrap}
}`;

// Marca no menu o documento que está na tela e mostra as partes dele.
const PROGRAMA = `
document.documentElement.classList.add('com-script');
const partes = [...document.querySelectorAll('main section')];
const marcar = () => {
  const atual = partes.filter((p) => p.getBoundingClientRect().top < innerHeight / 3).at(-1) ?? partes[0];
  for (const item of document.querySelectorAll('nav ol>li')) item.classList.toggle('aberto', item.dataset.parte === atual.id);
};
addEventListener('scroll', marcar, { passive: true });
marcar();`;

export async function montarGuia() {
  const pasta = new URL('documentos/', SITE);
  const arquivos = (await readdir(pasta)).filter((nome) => /^\d-.*\.md$/.test(nome)).sort();
  const documentos = await Promise.all(arquivos.map(async (arquivo) =>
    converter({ arquivo, texto: await readFile(new URL(arquivo, pasta), 'utf8') })));
  const pagina = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guia do site da igreja</title>
<!-- Feito a partir dos textos de documentos/. Para mudar, edite lá e rode site-igreja-testes/guia.mjs. -->
<style>${ESTILO}
</style>
</head>
<body>
<nav aria-label="Documentos">
<p class="marca">Guia do site</p>
<ol>
${documentos.map((d) => `<li data-parte="${d.id}"><a href="#${d.id}">${d.titulo}</a>
<ul>${d.secoes.map((s) => `<li><a href="#${s.id}">${s.nome}</a></li>`).join('')}</ul></li>`).join('\n')}
</ol>
</nav>
<main>
${documentos.map((d) => `<section id="${d.id}">
<div class="capa"><h1>${d.titulo}</h1></div>
<div class="corpo">
${d.corpo}</div>
</section>`).join('\n')}
</main>
<script>${PROGRAMA}
</script>
</body>
</html>
`;
  // Um atalho para uma parte que mudou de nome levaria a lugar nenhum.
  const ids = new Set([...pagina.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
  const perdidos = [...pagina.matchAll(/ href="#([^"]+)"/g)].map(([, id]) => id).filter((id) => !ids.has(id));
  if (perdidos.length) throw new Error(`Atalhos para partes que não existem: ${perdidos.join(', ')}`);
  return pagina;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(GUIA, await montarGuia());
  console.log(`Pronto: ${fileURLToPath(GUIA)}`);
}
