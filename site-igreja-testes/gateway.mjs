// Porta de entrada do Supabase simulado: recebe as chaves sb_* no cabeçalho
// apikey e encaminha para o login (Auth) ou para os dados (PostgREST).
import http from 'node:http';
import { createHmac } from 'node:crypto';

const [porta, portaAuth, portaDados, segredo] = process.argv.slice(2);
const PAPEIS = { sb_publishable_teste: 'anon', sb_secret_teste: 'service_role' };

const parte = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
function token(role) {
  const corpo = `${parte({ alg: 'HS256', typ: 'JWT' })}.${parte({ role, iss: 'supabase', exp: 4e9 })}`;
  return `${corpo}.${createHmac('sha256', segredo).update(corpo).digest('base64url')}`;
}
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, accept-profile, content-profile, prefer, x-supabase-api-version, range',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};

http.createServer((pedido, resposta) => {
  const responder = (status, corpo) => { resposta.writeHead(status, CORS); resposta.end(corpo); };
  if (pedido.method === 'OPTIONS') return responder(204);
  const papel = PAPEIS[pedido.headers.apikey];
  if (!papel) return responder(401, '{"message":"Invalid API key"}');

  const headers = { ...pedido.headers };
  delete headers.host;
  const enviado = (headers.authorization ?? '').replace('Bearer ', '');
  if (!enviado || PAPEIS[enviado]) headers.authorization = `Bearer ${token(papel)}`;

  const destino = http.request({
    host: '127.0.0.1',
    port: pedido.url.startsWith('/auth/v1') ? portaAuth : portaDados,
    path: pedido.url.replace(/^\/(auth|rest)\/v1/, '') || '/',
    method: pedido.method,
    headers,
  }, (r) => { resposta.writeHead(r.statusCode, { ...r.headers, ...CORS }); r.pipe(resposta); });
  destino.on('error', (erro) => responder(502, String(erro)));
  pedido.pipe(destino);
}).listen(porta, '127.0.0.1');
