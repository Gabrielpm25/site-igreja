// Conversa com o Supabase e com o servidor do site.
import { emLista } from './base.js';
import { paraEmail } from './login.js';

export const AREAS = [
  { id: 'agenda', nome: 'Agenda' },
  { id: 'escalas', nome: 'Escalas' },
  { id: 'liturgia', nome: 'Liturgia' },
  { id: 'anuncios', nome: 'Anúncios' },
  { id: 'aniversariantes', nome: 'Aniversariantes' },
  { id: 'visitantes', nome: 'Visitantes' },
];

// Em cada área, criar, editar e excluir são permissões separadas, como "agenda.criar". Quem é
// administrador pode tudo.
export const ACOES = ['criar', 'editar', 'excluir'];
export const pode = (perfil, area, acao) => perfil.papel === 'admin' || perfil.permissoes.includes(`${area}.${acao}`);
export const podeAlgo = (perfil, area) => ACOES.some((acao) => pode(perfil, area, acao));

// Junta as áreas em que a pessoa pode o mesmo: 'criar e editar' => [Escalas, Visitantes].
// As que ela só vê ficam em ''.
export function acessos(perfil) {
  const grupos = new Map();
  for (const area of AREAS) {
    const oque = emLista(ACOES.filter((acao) => pode(perfil, area.id, acao)));
    grupos.set(oque, [...(grupos.get(oque) ?? []), area]);
  }
  return grupos;
}

let banco;

// Devolve se este é o site local e, nele, se falta criar o primeiro usuário e se é preciso abrir o
// site de novo para usar os arquivos que mudaram.
export async function conectar(aoSair) {
  const { url, chave, local, primeiro, reabrir } = await servidor('GET', '/api/config');
  banco = window.supabase.createClient(url, chave, { db: { timeout: 20000 } });
  banco.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') aoSair();
  });
  return { local, primeiro, reabrir };
}

const SEM_INTERNET = 'Sem conexão. Confira a internet e tente de novo.';

// Lança o erro em português em vez de devolvê-lo junto com os dados.
export async function consultar(montar, falha = 'Não foi possível carregar os dados. Tente de novo.') {
  // Sem isto, o aviso só viria depois de o Supabase repetir o pedido algumas vezes.
  if (!navigator.onLine) throw new Error(SEM_INTERNET);
  const { data, error } = await montar(banco);
  if (!error) return data;
  if (error.code === '42501') throw new Error('Você não tem permissão para fazer isso.');
  // Só as tags não podem ter nome repetido.
  if (error.code === '23505') throw new Error('Já existe uma tag com este nome.');
  if (/fetch|network/i.test(error.message)) throw new Error(SEM_INTERNET);
  console.error(error);
  throw new Error(falha);
}

// O Supabase entrega no máximo 1000 linhas por vez; aqui busca todas.
export async function consultarTudo(montar) {
  const linhas = [];
  for (;;) {
    const parte = await consultar((b) => montar(b).range(linhas.length, linhas.length + 999));
    linhas.push(...parte);
    if (parte.length < 1000) return linhas;
  }
}

// Alterações e exclusões sem permissão, ou de um item que já não existe, voltam
// vazias do banco em vez de darem erro.
export async function gravar(montar) {
  const linhas = await consultar((b) => montar(b).select('id'), 'A mudança não foi salva. Tente de novo.');
  if (!linhas.length) throw new Error('Nada mudou. O item não existe mais ou você não tem permissão.');
  return linhas;
}

export async function servidor(metodo, caminho, corpo) {
  const headers = {};
  if (banco) {
    const { data } = await banco.auth.getSession();
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  }
  if (corpo) headers['Content-Type'] = 'application/json';
  let resposta;
  try {
    resposta = await fetch(caminho, { method: metodo, headers, body: corpo && JSON.stringify(corpo) });
  } catch {
    throw new Error(SEM_INTERNET);
  }
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw Object.assign(new Error(dados.erro || 'O servidor não respondeu. Tente de novo.'), { status: resposta.status });
  return dados;
}

// `login` é o usuário ou o e-mail.
export async function entrar(login, senha) {
  const { error } = await banco.auth.signInWithPassword({ email: paraEmail(login), password: senha });
  if (!error) return;
  if (error.code === 'invalid_credentials') throw new Error('Usuário ou senha não conferem.');
  if (error.status === 429) throw new Error('Muitas tentativas. Espere alguns minutos.');
  throw new Error('Não foi possível entrar. Confira a internet e tente de novo.');
}

export async function criarPrimeiroAcesso({ nome, email, senha }) {
  await servidor('POST', '/api/primeiro-acesso', { nome, email, senha });
  await entrar(email, senha);
}

// O link que o administrador manda: diz de quem é e, com a senha escolhida, já entra.
export const verConvite = (codigo) => servidor('POST', '/api/convite', { codigo });
export async function usarConvite(codigo, email, senha) {
  try {
    await servidor('POST', '/api/convite/senha', { codigo, senha });
  } catch (erro) {
    if (erro.status !== 410) throw erro;
    // A internet pode ter falhado depois de a senha ser salva: então ela já entra.
    return entrar(email, senha).catch(() => { throw erro; });
  }
  await entrar(email, senha);
}

export const sair = () => banco.auth.signOut({ scope: 'local' });

// Devolve null quando ninguém entrou.
export async function meuPerfil() {
  if (!navigator.onLine) throw new Error(SEM_INTERNET);
  const { data, error } = await banco.auth.getSession();
  // Sem internet a entrada não se renova, mas continua valendo: não é caso de pedir a senha.
  if (error?.name === 'AuthRetryableFetchError') throw new Error(SEM_INTERNET);
  if (!data.session) return null;
  return consultar((b) => b.from('perfis').select('*').eq('id', data.session.user.id).maybeSingle());
}

export async function trocarSenha(atual, nova) {
  const { email } = await servidor('POST', '/api/minha-senha', { atual, nova });
  // A troca encerra as sessões abertas, então entra de novo com a senha nova.
  await entrar(email, nova);
}
