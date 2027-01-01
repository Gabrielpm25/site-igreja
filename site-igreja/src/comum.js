// O que os arquivos do servidor usam em comum: erros, respostas e conversa com o Supabase.

export class Erro extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

export const json = (dados, status = 200) =>
  Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } });

// ------------------------------------------------------------- Supabase

export function chamar(env, caminho, { metodo = 'GET', corpo, cru, chave, token, preferir } = {}) {
  const headers = { apikey: chave };
  // As chaves antigas (service_role) são JWT e também vão no Authorization.
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (chave.startsWith('eyJ')) headers.Authorization = `Bearer ${chave}`;
  if (corpo !== undefined || cru) headers['Content-Type'] = 'application/json';
  if (preferir) headers.Prefer = preferir;
  const buscar = env.LOCAL?.supabase ?? fetch; // no site local, o Supabase está no mesmo programa
  return buscar(env.SUPABASE_URL.replace(/\/+$/, '') + caminho, {
    method: metodo,
    headers,
    body: cru ?? (corpo === undefined ? undefined : JSON.stringify(corpo)), // `cru` já vem pronto
  });
}

// Fala com o Supabase usando a chave secreta. Devolve a resposta sem ler, ou lança o erro em português.
export async function respostaDoSupabase(env, caminho, opcoes = {}) {
  if (!env.SUPABASE_SECRET_KEY) {
    throw new Erro(500, 'Falta cadastrar a chave SUPABASE_SECRET_KEY no Cloudflare.');
  }
  const resposta = await chamar(env, caminho, { ...opcoes, chave: env.SUPABASE_SECRET_KEY });
  if (resposta.ok) return resposta;

  const dados = await resposta.json().catch(() => null);
  const codigo = dados?.error_code || dados?.code;
  if (codigo === 'email_exists') throw new Erro(409, 'Já existe alguém com este usuário ou e-mail.');
  if (codigo === 'weak_password') throw new Erro(400, 'Senha fraca. Use uma senha mais longa, com letras e números.');
  // O nome e a senha já foram conferidos antes de chegar lá: o que sobra para recusar é o e-mail.
  if (['email_address_invalid', 'validation_failed'].includes(codigo)) throw new Erro(400, 'Este e-mail não é válido.');
  if (['PT422', 'PGRST102'].includes(codigo)) throw new Erro(400, 'Este arquivo não é um backup do site.');
  if (codigo === 'user_not_found') throw new Erro(404, 'Usuário não encontrado.');
  console.error('Supabase', resposta.status, caminho.split('?')[0], codigo);
  throw new Erro(502, 'Não foi possível concluir. Tente de novo em instantes.');
}

export async function comoServidor(env, caminho, opcoes) {
  const texto = await (await respostaDoSupabase(env, caminho, opcoes)).text();
  return texto ? JSON.parse(texto) : null;
}

// O histórico das outras áreas é gravado pelo banco. O dos usuários e das configurações sai
// daqui, porque o banco não sabe qual administrador fez o pedido.
export const registrar = (env, eu, acao, area, item) =>
  comoServidor(env, '/rest/v1/historico', {
    metodo: 'POST', corpo: { perfil_id: eu.id, quem: eu.nome, area, acao, item },
  });

export async function lerCorpo(request) {
  const corpo = await request.json().catch(() => null);
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new Erro(400, 'Pedido inválido.');
  return corpo;
}
