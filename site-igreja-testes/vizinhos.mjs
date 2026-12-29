// Os vizinhos do site, simulados: o Google (com o código de verdade que o site entrega) e o
// Holyrics do computador da mídia, que começa fechado.
//   Google: http://localhost:54400   Holyrics: porta 54350
// Para os testes: GET /google e GET /holyrics mostram como estão; POST /holyrics {porta, ...} muda.
import http from 'node:http';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const [portaGoogle, pastaDoSite] = process.argv.slice(2);
const lerCorpo = async (pedido) => {
  const partes = [];
  for await (const parte of pedido) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
};
const responder = (resposta, status, dados, cabecalhos = {}) => {
  resposta.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...cabecalhos });
  resposta.end(typeof dados === 'string' ? dados : JSON.stringify(dados));
};

// --------------------------------------------------------------- Google
// Cada implantação tem o seu Drive: { chave, pastas: [{ nome, apagada, arquivos }] }

const implantacoes = new Map();
const vezes = new Map(); // respostas esperando o segundo pedido

const percorrer = (itens) => { let i = 0; return { hasNext: () => i < itens.length, next: () => itens[i++] }; };
const comoArquivo = (a) => ({
  getName: () => a.nome, getDateCreated: () => new Date(a.criado), setTrashed: (v) => { a.apagado = v; },
});
const comoPasta = (p) => ({
  isTrashed: () => p.apagada,
  getUrl: () => `https://drive.google.com/drive/folders/${p.id}`,
  getFiles: () => percorrer(p.arquivos.filter((a) => !a.apagado).map(comoArquivo)),
  createFile: (nome, conteudo, tipo) => p.arquivos.push({ nome, conteudo, tipo, criado: new Date().toISOString(), apagado: false }),
});

async function rodarNoGoogle(implantacao, parametros, conteudo) {
  const codigo = (await readFile(`${pastaDoSite}/public/programas/google-drive.js`, 'utf8')).replace('{{chave}}', implantacao.chave);
  const resultado = vm.runInNewContext(`${codigo}\ndoPost(pedido)`, {
    pedido: { parameter: parametros, postData: { contents: conteudo } },
    DriveApp: {
      getFoldersByName: (nome) => percorrer(implantacao.pastas.filter((p) => p.nome === nome).map(comoPasta)),
      createFolder(nome) {
        const nova = { id: randomUUID(), nome, apagada: false, arquivos: [] };
        implantacao.pastas.push(nova);
        return comoPasta(nova);
      },
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (texto) => ({ texto, setMimeType() { return this; } }),
    },
  });
  return resultado.texto;
}

http.createServer(async (pedido, resposta) => {
  const { pathname, searchParams } = new URL(pedido.url, 'http://localhost');
  const [, , , id] = pathname.split('/'); // /macros/s/<id>/exec

  if (pathname === '/google' && pedido.method === 'POST') {
    const { chave, fechado = false } = JSON.parse(await lerCorpo(pedido));
    const nova = randomUUID();
    implantacoes.set(nova, { chave, fechado, pastas: [] });
    return responder(resposta, 200, { link: `http://localhost:${portaGoogle}/macros/s/${nova}/exec`, id: nova });
  }
  if (pathname === '/google') return responder(resposta, 200, implantacoes.get(searchParams.get('id')) ?? {});
  if (pathname === '/holyrics') {
    const { porta, ...mudancas } = pedido.method === 'POST' ? JSON.parse(await lerCorpo(pedido)) : { porta: searchParams.get('porta') };
    return responder(resposta, 200, await mudarHolyrics(Number(porta), mudancas));
  }
  // O Google responde ao POST mandando buscar a resposta em outro endereço, com GET.
  if (pathname === '/resposta' && pedido.method === 'GET') return responder(resposta, 200, vezes.get(searchParams.get('vez')));
  const implantacao = implantacoes.get(id);
  if (!implantacao || !pathname.endsWith('/exec')) return responder(resposta, 404, '<html>Não encontrado</html>', { 'Content-Type': 'text/html' });
  const corpo = await lerCorpo(pedido);
  // Sem "Qualquer pessoa" no acesso, vem a página de entrar na conta Google.
  if (implantacao.fechado) return responder(resposta, 200, '<html>Fazer login</html>', { 'Content-Type': 'text/html' });
  const vez = randomUUID();
  vezes.set(vez, await rodarNoGoogle(implantacao, Object.fromEntries(searchParams), corpo));
  resposta.writeHead(302, { Location: `http://localhost:${portaGoogle}/resposta?vez=${vez}` });
  resposta.end();
}).listen(portaGoogle, 'localhost');

// ------------------------------------------------------------- Holyrics
// Um por porta, para cada teste ter o seu: { aberto, token, permissoes, letras, playlist }

const abertos = new Map();

async function mudarHolyrics(porta, mudancas) {
  if (!abertos.has(porta)) abertos.set(porta, { aberto: false, token: '', permissoes: null, letras: [], playlist: [], pedidos: [] });
  const h = abertos.get(porta);
  const { servidor, ...antes } = h;
  Object.assign(h, mudancas);
  if (h.aberto && !antes.aberto) {
    h.servidor = http.createServer((pedido, resposta) => atenderHolyrics(h, pedido, resposta));
    await new Promise((pronto) => { h.servidor.listen(porta, '127.0.0.1', pronto); });
  }
  if (!h.aberto && antes.aberto) await new Promise((pronto) => { servidor.close(pronto); servidor.closeAllConnections(); });
  const { servidor: _, ...estado } = h;
  return estado;
}

const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

async function atenderHolyrics(h, pedido, resposta) {
  const { pathname, searchParams } = new URL(pedido.url, 'http://localhost');
  const acao = pathname.replace('/api/', '');
  const corpo = JSON.parse((await lerCorpo(pedido)) || '{}');
  h.pedidos.push(acao);
  const erro = (texto) => responder(resposta, 200, { status: 'error', error: texto });
  if (searchParams.get('token') !== h.token) return erro('invalid token');
  if (h.permissoes && !h.permissoes.includes(acao)) return erro('unauthorized action');

  const daPlaylist = (id) => h.letras.find((l) => l.id === id);
  switch (acao) {
    case 'SearchLyrics': {
      const procurado = semAcento(corpo.text);
      const campos = ['title', 'artist', 'note'].filter((c) => corpo[c]);
      const achadas = h.letras.filter((l) => campos.some((c) => semAcento(l[c]).includes(procurado)));
      return responder(resposta, 200, { status: 'ok', data: achadas });
    }
    case 'GetLyricsPlaylist': return responder(resposta, 200, { status: 'ok', data: h.playlist.map(daPlaylist) });
    case 'RemoveFromLyricsPlaylist': {
      h.playlist = h.playlist.filter((_, i) => !corpo.indexes.includes(i));
      return responder(resposta, 200, { status: 'ok' });
    }
    case 'AddLyricsToPlaylist': {
      if (!daPlaylist(corpo.id)) return erro('item not found');
      h.playlist.push(corpo.id);
      return responder(resposta, 200, { status: 'ok' });
    }
    default: return erro('invalid action');
  }
}
