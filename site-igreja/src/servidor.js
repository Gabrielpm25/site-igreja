// Servidor do site. As telas são arquivos estáticos em public/; aqui ficam só as ações que
// exigem a chave secreta do Supabase: usuários e, em configuracoes.js, a parte técnica.
// Roda no Cloudflare e também no site local (local/servidor.js), que avisa com env.LOCAL.
import { Erro, chamar, comoServidor, json, lerCorpo, registrar } from './comum.js';
import { fazerBackup, configurar, atenderPrograma } from './configuracoes.js';
import { erroNoLogin, paraEmail } from '../public/js/login.js';

// "agenda.criar", "agenda.editar", "agenda.excluir" e assim por diante, como no banco.
const PERMISSOES = ['agenda', 'escalas', 'liturgia', 'anuncios', 'aniversariantes', 'visitantes']
  .flatMap((area) => ['criar', 'editar', 'excluir'].map((acao) => `${area}.${acao}`));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SENHA_MINIMA = 8;
const DIAS_DO_CONVITE = 7;

async function quemChama(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) throw new Erro(401, 'Entre no site para continuar.');
  const resposta = await chamar(env, '/auth/v1/user', { chave: env.SUPABASE_PUBLISHABLE_KEY, token });
  if (!resposta.ok) throw new Erro(401, 'Sua sessão expirou. Entre de novo.');
  const { id } = await resposta.json();
  const [perfil] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}&select=id,nome,email,papel,ativo`);
  if (!perfil?.ativo) throw new Erro(403, 'Seu acesso está desativado.');
  return perfil;
}

const salvarPerfil = async (env, id, corpo) => {
  const [perfil] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}`, {
    metodo: 'PATCH', corpo, preferir: 'return=representation',
  });
  if (!perfil) throw new Erro(404, 'Usuário não encontrado.');
  return perfil;
};

// ------------------------------------------------------------ Validação

function validarSenha(senha) {
  if (typeof senha !== 'string' || senha.length < SENHA_MINIMA) {
    throw new Erro(400, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  }
  // Limite do bcrypt usado pelo Supabase.
  if (new TextEncoder().encode(senha).length > 72) throw new Erro(400, 'A senha é longa demais.');
  return senha;
}

function validarPerfil(corpo) {
  const nome = typeof corpo.nome === 'string' ? corpo.nome.trim() : '';
  if (!nome || nome.length > 120) throw new Erro(400, 'Informe o nome.');
  if (!['admin', 'membro'].includes(corpo.papel)) throw new Erro(400, 'Escolha o perfil de acesso.');
  if (!Array.isArray(corpo.permissoes) || corpo.permissoes.some((p) => !PERMISSOES.includes(p))) {
    throw new Erro(400, 'Há uma permissão desconhecida na lista.');
  }
  // Quem é administrador já pode tudo.
  return { nome, papel: corpo.papel, permissoes: corpo.papel === 'admin' ? [] : [...new Set(corpo.permissoes)] };
}

// `email` traz o que foi digitado: um e-mail ou um usuário.
function validarLogin(digitado) {
  const email = paraEmail(digitado);
  const erro = erroNoLogin(email);
  if (erro) throw new Erro(400, erro);
  return email;
}

// ---------------------------------------------------------------- Ações

const criarLogin = (env, nome, email, password, app_metadata) => comoServidor(env, '/auth/v1/admin/users', {
  metodo: 'POST', corpo: { email, password, email_confirm: true, user_metadata: { nome }, app_metadata },
});

// ------------------------------------------------------------- Convite
// O link em que a pessoa define a própria senha: vale uma vez e por poucos dias. O segredo só existe
// no link. No login dela, em app_metadata, que só o servidor muda, fica o resumo dele. Até a pessoa
// abrir o link, a senha é um sorteio que ninguém conhece.

const sortear = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
async function resumir(segredo) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(segredo));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
}
async function novoConvite() {
  const segredo = sortear();
  const ate = new Date(Date.now() + DIAS_DO_CONVITE * 864e5).toISOString();
  return {
    password: `${sortear()}Aa!`, // serve também se o Supabase exigir maiúscula e símbolo
    app_metadata: { convite: { resumo: await resumir(segredo), ate } },
    codigoDe: (id) => id.replaceAll('-', '') + segredo,
  };
}

// De quem é o convite, se ele ainda vale.
async function lerConvite(env, codigo) {
  const recusar = () => { throw new Erro(410, 'Este link já foi usado ou venceu. Se você já criou a senha, entre com ela. Se não, peça outro link a um administrador.'); };
  const [, a, b, c, d, e, segredo] = /^(\w{8})(\w{4})(\w{4})(\w{4})(\w{12})([0-9a-f]{32})$/.exec(String(codigo)) ?? [];
  const id = [a, b, c, d, e].join('-');
  if (!segredo || !UUID.test(id)) recusar();
  const [perfil] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}&select=id,nome,email,ativo`);
  if (!perfil) recusar();
  const { app_metadata: { convite } = {} } = await comoServidor(env, `/auth/v1/admin/users/${id}`);
  if (!convite || convite.resumo !== await resumir(segredo) || !(Date.parse(convite.ate) > Date.now())) recusar();
  if (!perfil.ativo) throw new Erro(403, 'Seu acesso está desativado. Fale com um administrador da igreja.');
  return perfil;
}

async function verConvite(request, env) {
  const { nome, email } = await lerConvite(env, (await lerCorpo(request)).codigo);
  return json({ nome, email });
}

async function usarConvite(request, env) {
  const { codigo, senha } = await lerCorpo(request);
  const { id, email } = await lerConvite(env, codigo);
  await salvarSenha(env, id, validarSenha(senha));
  return json({ email });
}

// A senha que a própria pessoa escolheu. Um convite que ela não usou deixa de valer.
async function salvarSenha(env, id, password) {
  await comoServidor(env, `/auth/v1/admin/users/${id}`, { metodo: 'PUT', corpo: { password, app_metadata: { convite: null } } });
  await salvarPerfil(env, id, { trocar_senha: false });
}

// ------------------------------------------------------------ Usuários

async function criarUsuario(request, env, eu) {
  const corpo = await lerCorpo(request);
  const perfil = validarPerfil(corpo);
  const { password, app_metadata, codigoDe } = await novoConvite();
  const usuario = await criarLogin(env, perfil.nome, validarLogin(corpo.email), password, app_metadata);
  let criado;
  try {
    criado = await salvarPerfil(env, usuario.id, { ...perfil, ativo: true, trocar_senha: true });
  } catch (erro) {
    // Sem perfil completo a conta ficaria pela metade.
    await comoServidor(env, `/auth/v1/admin/users/${usuario.id}`, { metodo: 'DELETE' }).catch(() => {});
    throw erro;
  }
  await registrar(env, eu, 'incluiu', 'usuarios', perfil.nome);
  return json({ ...criado, convite: codigoDe(usuario.id) }, 201);
}

async function alterarUsuario(request, env, id, eu) {
  const corpo = await lerCorpo(request);
  const perfil = validarPerfil(corpo);
  if (typeof corpo.ativo !== 'boolean') throw new Erro(400, 'Informe se o acesso está ativo.');
  // Garante que sempre reste um administrador: o que está usando o site.
  if (id === eu.id && (perfil.papel !== 'admin' || !corpo.ativo)) {
    throw new Erro(400, 'Você não pode retirar o seu próprio acesso de administrador.');
  }
  // `antes` é o que a janela mostrava: quem salva não devolve, sem ver, o que outro administrador acabou de retirar.
  const [atual] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}&select=papel,ativo,permissoes,email`);
  if (!atual) throw new Erro(404, 'Usuário não encontrado.');
  const acesso = (p) => JSON.stringify([p.papel, p.ativo, p.permissoes]);
  if (corpo.antes && acesso(corpo.antes) !== acesso(atual)) {
    throw new Erro(409, 'Outro administrador mudou este usuário agora. Feche a janela e abra de novo.');
  }
  const mudancas = { ...perfil, ativo: corpo.ativo };
  const email = corpo.email === undefined ? atual.email : validarLogin(corpo.email);
  if (email !== atual.email) {
    const outros = await comoServidor(env, `/rest/v1/perfis?email=eq.${encodeURIComponent(email)}&select=id`);
    if (outros.length) throw new Erro(409, 'Já existe alguém com este usuário ou e-mail.');
    await comoServidor(env, `/auth/v1/admin/users/${id}`, { metodo: 'PUT', corpo: { email, email_confirm: true } });
    mudancas.email = email;
  }
  const salvo = await salvarPerfil(env, id, mudancas);
  await registrar(env, eu, 'alterou', 'usuarios', perfil.nome);
  return json(salvo);
}

// Com `senha`, ela é a provisória que o administrador vai informar. Sem ela, a resposta traz um convite.
async function redefinirSenha(request, env, id, eu) {
  if (id === eu.id) throw new Erro(400, 'Troque a sua senha em Minha conta.');
  const { senha } = await lerCorpo(request);
  const { codigoDe, ...login } = senha === undefined ? await novoConvite()
    : { password: validarSenha(senha), app_metadata: { convite: null } };
  const [perfil] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}&select=id`);
  if (!perfil) throw new Erro(404, 'Usuário não encontrado.');
  await comoServidor(env, `/auth/v1/admin/users/${id}`, { metodo: 'PUT', corpo: login });
  const salvo = await salvarPerfil(env, id, { trocar_senha: true });
  await registrar(env, eu, 'alterou', 'usuarios', `${salvo.nome}, senha nova`);
  return json({ ...salvo, convite: codigoDe?.(id) });
}

async function excluirUsuario(env, id, eu) {
  if (id === eu.id) throw new Erro(400, 'Você não pode excluir a sua própria conta.');
  const [perfil] = await comoServidor(env, `/rest/v1/perfis?id=eq.${id}&select=nome`);
  if (!perfil) throw new Erro(404, 'Usuário não encontrado.');
  await comoServidor(env, `/auth/v1/admin/users/${id}`, { metodo: 'DELETE' });
  await registrar(env, eu, 'excluiu', 'usuarios', perfil.nome);
  return json({ ok: true });
}

async function trocarMinhaSenha(request, env, eu) {
  const { atual, nova } = await lerCorpo(request);
  validarSenha(nova);
  if (atual === nova) throw new Erro(400, 'A senha nova precisa ser diferente da atual.');
  const confere = await chamar(env, '/auth/v1/token?grant_type=password', {
    metodo: 'POST', chave: env.SUPABASE_PUBLISHABLE_KEY, corpo: { email: eu.email, password: String(atual ?? '') },
  });
  if (confere.status === 429) throw new Erro(429, 'Muitas tentativas. Espere alguns minutos.');
  if (!confere.ok) throw new Erro(400, 'A senha atual não confere.');
  await salvarSenha(env, eu.id, nova);
  return json({ email: eu.email }); // um administrador pode ter mudado o login com a tela aberta
}

// No site local não há o painel do Supabase para criar o primeiro usuário. O banco faz dele um administrador.
const semUsuarios = async (env) => !(await comoServidor(env, '/rest/v1/perfis?select=id&limit=1')).length;
async function primeiroAcesso(request, env) {
  if (!await semUsuarios(env)) throw new Erro(403, 'O site já tem usuários. Entre com o seu.');
  const corpo = await lerCorpo(request);
  const { nome } = validarPerfil({ ...corpo, papel: 'admin', permissoes: [] });
  await criarLogin(env, nome, validarLogin(corpo.email), validarSenha(corpo.senha));
  return json({ ok: true }, 201);
}

async function rotear(request, env) {
  const { pathname } = new URL(request.url);
  const metodo = request.method;

  if (pathname === '/api/config' && metodo === 'GET') {
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
      throw new Erro(500, 'Falta preencher os dados do Supabase no arquivo wrangler.jsonc.');
    }
    const local = Boolean(env.LOCAL);
    return json({
      url: env.SUPABASE_URL, chave: env.SUPABASE_PUBLISHABLE_KEY, local,
      primeiro: local && await semUsuarios(env), reabrir: local && await env.LOCAL.mudou(),
    });
  }
  if (env.LOCAL && pathname === '/api/primeiro-acesso' && metodo === 'POST') return primeiroAcesso(request, env);
  // Quem abre o link ainda não tem como entrar: o código do convite é a prova de quem é.
  if (pathname === '/api/convite' && metodo === 'POST') return verConvite(request, env);
  if (pathname === '/api/convite/senha' && metodo === 'POST') return usarConvite(request, env);
  if (pathname === '/api/minha-senha' && metodo === 'POST') {
    return trocarMinhaSenha(request, env, await quemChama(request, env));
  }
  if (pathname === '/api/usuarios' || pathname.startsWith('/api/usuarios/')) {
    const eu = await quemChama(request, env);
    if (eu.papel !== 'admin') throw new Erro(403, 'Só administradores gerenciam usuários.');
    const [id, acao] = pathname.slice('/api/usuarios/'.length).toLowerCase().split('/');
    if (UUID.test(id) && acao === 'senha' && metodo === 'POST') return redefinirSenha(request, env, id, eu);
    if (acao !== undefined) throw new Erro(404, 'Endereço não encontrado.');
    if (!id && metodo === 'POST') return criarUsuario(request, env, eu);
    if (UUID.test(id) && metodo === 'PATCH') return alterarUsuario(request, env, id, eu);
    if (UUID.test(id) && metodo === 'DELETE') return excluirUsuario(env, id, eu);
  }
  if (pathname.startsWith('/api/configuracoes')) {
    const eu = await quemChama(request, env);
    if (eu.papel !== 'admin') throw new Erro(403, 'Só administradores mudam as configurações.');
    const resposta = await configurar(request, env, eu, pathname.slice('/api/configuracoes/'.length));
    if (resposta) return resposta;
  }
  // O programa do computador da mídia usa uma chave própria, não o login de uma pessoa.
  if (pathname.startsWith('/api/programa')) {
    const resposta = await atenderPrograma(request, env, pathname.slice('/api/programa/'.length));
    if (resposta) return resposta;
  }
  throw new Erro(404, 'Endereço não encontrado.');
}

export default {
  async fetch(request, env) {
    try {
      return await rotear(request, env);
    } catch (erro) {
      if (erro instanceof Erro) return json({ erro: erro.message }, erro.status);
      console.error(erro);
      return json({ erro: 'Erro inesperado no servidor. Tente de novo.' }, 500);
    }
  },

  // Todo dia, no horário marcado no wrangler.jsonc.
  async scheduled(_evento, env) {
    await fazerBackup(env);
  },
};
