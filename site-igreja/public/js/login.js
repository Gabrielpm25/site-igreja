// A pessoa entra com um usuário, como "ana.souza", ou com um e-mail. O Supabase só conhece e-mails,
// então o usuário é guardado como um endereço que não existe na internet: .invalid é um final
// reservado, que ninguém pode registrar. Usado pelas telas e pelo servidor do site.
const FINAL = '@usuario.invalid';

// O que a pessoa digitou, do jeito que o Supabase guarda. "João.Silva" e "joao.silva" são o mesmo usuário.
export function paraEmail(digitado) {
  const login = String(digitado ?? '').trim().toLowerCase();
  return !login || login.includes('@') ? login : login.normalize('NFD').replace(/\p{Diacritic}/gu, '') + FINAL;
}

export const ehUsuario = (email) => email.endsWith(FINAL);
export const mostrarLogin = (email) => (ehUsuario(email) ? email.slice(0, -FINAL.length) : email);

// Devolve o que está errado, ou nada.
export function erroNoLogin(email) {
  if (!ehUsuario(email)) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Informe um usuário ou um e-mail válido.';
  const usuario = mostrarLogin(email);
  return /^[a-z0-9]+([._-][a-z0-9]+)*$/.test(usuario) && usuario.length >= 3 && usuario.length <= 40 ? ''
    : 'O usuário tem de 3 a 40 letras ou números, sem espaço. Pode ter ponto ou hífen no meio.';
}

// Sugestão a partir do nome: "Pr. João da Silva" vira "joao.silva".
export function sugerirUsuario(nome) {
  const partes = mostrarLogin(paraEmail(nome.replaceAll('@', ''))).split(/\s+/)
    .filter((p) => !p.endsWith('.')).map((p) => p.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  return (partes.length > 1 ? [partes[0], partes.at(-1)] : partes).join('.');
}
