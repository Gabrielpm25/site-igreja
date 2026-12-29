// Liga o site ao Supabase simulado, já com alguém dentro, e deixa trocar de pessoa.
import { createClient, responder } from './supabase-simulado.js';
import { criarDados, criarPessoas, emailDe } from './dados.js';

const PESSOAS = [
  ['Gabriel', 'Gabriel, administrador'], ['Helena', 'Helena, cuida da agenda e da liturgia'],
  ['Lucas', 'Lucas, cria e edita escalas'], ['Carlos', 'Carlos, membro'], ['Maria', 'Maria, primeiro acesso'],
];
const cliente = createClient();
const lista = document.querySelector('#demonstracao select');
lista.append(...PESSOAS.map(([nome, texto]) => new Option(texto, emailDe(nome))));

const pronto = criarPessoas().then(criarDados).then(() => cliente.auth.signInWithPassword({ email: lista.value }));
const buscar = window.fetch;
window.supabase = { createClient: () => cliente };
window.fetch = async (caminho, opcoes) => {
  if (!String(caminho).startsWith('/api/')) return buscar(caminho, opcoes);
  await pronto;
  return responder(caminho, opcoes);
};

// Ninguém precisa digitar uma senha de verdade aqui: os campos já vêm preenchidos.
function preencher() {
  for (const campo of document.querySelectorAll('#app input[type=password], .entrada-form [name=email]')) {
    if (campo.readOnly) continue;
    campo.value = campo.type === 'password' ? 'demonstracao' : lista.value;
    campo.readOnly = true;
  }
}
new MutationObserver(preencher).observe(document.getElementById('app'), { childList: true, subtree: true });

lista.addEventListener('change', async () => {
  await cliente.auth.signOut();
  location.hash = '#/inicio';
  const email = document.querySelector('.entrada-form [name=email]');
  preencher();
  email.value = lista.value;
  document.querySelector('.entrada-form .botao').click();
});
