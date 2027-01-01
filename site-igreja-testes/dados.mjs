// Dados de exemplo para o ambiente de teste: uma igreja inventada, com a
// programação do ano, equipe, avisos, aniversários e visitantes.
// As datas acompanham o dia em que o arquivo é executado.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Com LOCAL=1, os testes usam o site local no lugar do Supabase e do Cloudflare simulados.
export const LOCAL = Boolean(process.env.LOCAL);
export const SITE = LOCAL ? 'http://localhost:8790/' : 'http://localhost:8787/';
const { publica, secreta } = LOCAL ? JSON.parse(readFileSync('/tmp/site-igreja-testes/local/dados/chaves.json', 'utf8'))
  : { publica: 'sb_publishable_teste', secreta: 'sb_secret_teste' };
const conectar = (chave) => createClient(LOCAL ? SITE : 'http://localhost:54321', chave, { auth: { persistSession: false } });
export const SENHA = 'senha-teste';
export const servidor = conectar(secreta);
export const publico = () => conectar(publica);

export async function entrarComo(email, senha = SENHA) {
  const cliente = publico();
  const { error } = await cliente.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
  return cliente;
}
// Campo que falta em uma linha usa o valor padrão do banco, não nulo.
const semNulos = { defaultToNull: false };
const certo = ({ data, error }, onde) => {
  if (error) throw new Error(`${onde}: ${error.message}`);
  return data;
};

// ---------------------------------------------------------------- Datas
const dois = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const hoje = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
export const dia = (n) => iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));
export const sabado = (n) => dia(((6 - hoje.getDay() + 7) % 7) + 7 * n);
// O ano em que a programação começa, em outubro: até setembro, é o que passou.
const ano = hoje.getFullYear() - (hoje.getMonth() < 9 ? 1 : 0);
const todos = (diaSemana, passo = 7, de = `${ano}-10-01`, ate = `${ano + 1}-12-31`) => {
  const datas = [];
  const d = new Date(`${de}T12:00`);
  while (d.getDay() !== diaSemana) d.setDate(d.getDate() + 1);
  for (; iso(d) <= ate; d.setDate(d.getDate() + passo)) datas.push(iso(d));
  return datas;
};
const noMes = (diaSemana, semana) => Array.from({ length: 15 }, (_, i) => {
  const primeiro = new Date(ano, 9 + i, 1);
  return iso(new Date(ano, 9 + i, 1 + ((diaSemana - primeiro.getDay() + 7) % 7) + (semana - 1) * 7));
});

// --------------------------------------------------------------- Pessoas
// poder(['escalas'], 'criar', 'editar') => ['escalas.criar', 'escalas.editar']
export const poder = (areas, ...acoes) => areas.flatMap((area) => acoes.map((acao) => `${area}.${acao}`));
const PESSOAS = [
  { nome: 'Gabriel', papel: 'admin' },
  { nome: 'Marcos Almeida', papel: 'admin' },
  { nome: 'Ana Souza', permissoes: poder(['aniversariantes', 'visitantes'], 'criar', 'editar') },
  { nome: 'Helena Prado', permissoes: [...poder(['agenda', 'liturgia'], 'criar', 'editar', 'excluir'), 'anuncios.criar'] },
  { nome: 'Lucas Ferreira', permissoes: poder(['escalas'], 'criar', 'editar') },
  { nome: 'Carlos Lima' },
  { nome: 'Rute Carvalho' },
  { nome: 'Maria Santos', trocar_senha: true },
  { nome: 'João Pereira', ativo: false },
];
export const emailDe = (nome) => `${nome.split(' ')[0].normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()}@exemplo.org`;

export async function criarPessoas(pessoas = PESSOAS) {
  const ids = {};
  for (const p of pessoas) {
    const { user } = certo(await servidor.auth.admin.createUser({
      email: emailDe(p.nome), password: SENHA, email_confirm: true, user_metadata: { nome: p.nome },
    }), p.nome);
    certo(await servidor.from('perfis').update({
      papel: p.papel ?? 'membro', permissoes: p.permissoes ?? [], ativo: p.ativo ?? true, trocar_senha: p.trocar_senha ?? false,
    }).eq('id', user.id), p.nome);
    ids[p.nome] = user.id;
  }
  return ids;
}

// ----------------------------------------------------------- Programação
export async function criarDados(ids) {
  const [gabriel, ana, helena, lucas] = await Promise.all(
    ['Gabriel', 'Ana Souza', 'Helena Prado', 'Lucas Ferreira'].map((n) => entrarComo(emailDe(n))));
  const tags = certo(await gabriel.from('tags').select('*'), 'tags');
  const tag = (nome) => tags.find((t) => t.nome === nome).id;

  const criarEventos = async (datas, titulo, hora, nomeTag, resto = {}) => {
    const serie = datas.length > 1 ? randomUUID() : null;
    return certo(await helena.from('eventos').insert(datas.map((data) => ({
      data, hora, titulo, tag_id: tag(nomeTag), serie, ...resto,
    }))).select('id, data').order('data'), titulo);
  };
  await criarEventos(todos(6), 'Escola Sabatina', '09:00', 'Culto');
  const cultos = await criarEventos(todos(6), 'Culto divino', '10:30', 'Culto');
  await criarEventos(todos(6, 14, sabado(0)), 'Culto jovem', '16:00', 'Culto');
  const reunioes = await criarEventos(todos(3), 'Reunião de oração', '19:30', 'Reunião');
  await criarEventos(noMes(0, 2), 'Ensaio do coral', '08:30', 'Ensaio');
  for (const mes of [3, 6, 9, 12]) {
    await criarEventos([todos(6, 7, `${ano + 1}-${dois(mes)}-01`, `${ano + 1}-${dois(mes)}-31`).at(-1)], 'Santa Ceia', '17:00', 'Santa Ceia');
  }
  await criarEventos([`${ano}-12-31`], 'Vigília de ano novo', '22:00', 'Programa especial');
  await criarEventos([12, 13, 14, 15, 16].map((d) => `${ano + 1}-07-${d}`), 'Semana de oração', '19:30', 'Programa especial');
  await criarEventos([5, 6, 7, 8, 9].map((d) => `${ano + 1}-02-0${d}`), 'Acampamento de jovens', null, 'Programa especial', { local: 'Sítio Betel' });

  const culto = (n) => cultos.find((e) => e.data === sabado(n));
  const escalar = (evento, lista) => lista.map(([funcao, responsavel, observacoes = '']) => ({
    evento_id: evento.id, funcao, responsavel, observacoes, perfil_id: ids[responsavel] ?? null,
  }));
  const equipes = [
    [['Dirigente', 'Carlos Lima'], ['Pregador', 'Pr. Marcos'], ['Recepção', 'Ana Souza'], ['Louvor', 'Coral'], ['Mídia', 'Gabriel'], ['Som', 'Lucas Ferreira']],
    [['Dirigente', 'Helena Prado'], ['Pregador', 'Marcos Almeida'], ['Recepção', 'Rute Carvalho'], ['Louvor', 'Débora e Samuel'], ['Mídia', 'Lucas Ferreira'], ['Som', '']],
    [['Dirigente', 'Carlos Lima'], ['Pregador', ''], ['Recepção', 'Ana Souza'], ['Louvor', 'Coral'], ['Mídia', 'Gabriel'], ['Som', 'Lucas Ferreira']],
  ];
  const proximas = reunioes.filter((e) => e.data >= dia(0));
  certo(await lucas.from('escalas').insert([
    ...escalar(culto(-1), equipes[1]),
    ...[0, 1, 2, 3, 4, 5].flatMap((n) => escalar(culto(n), equipes[n % 3])),
    ...proximas.slice(0, 6).flatMap((e, n) => escalar(e, [['Dirigente', n % 2 ? 'Rute Carvalho' : 'Carlos Lima'], ['Mídia', n % 3 ? 'Lucas Ferreira' : 'Gabriel']])),
  ]), 'escalas');

  const ordem = (evento, lista) => lista.map(([horario, momento, tipo, resto], i) => ({
    evento_id: evento.id, ordem: i + 1, horario, momento, tipo, hino: '', musica: '', responsavel: '', observacoes: '',
    perfil_id: ids[resto?.responsavel] ?? null, ...resto,
  }));
  // Recepção, louvor e mensagem ficam sem nome: usam o de quem está na escala.
  const liturgia = (hinos, musica, pregador, tema) => [
    ['10:30', 'Recepção', 'recepcao', { observacoes: 'Sejam todos bem-vindos' }],
    ['10:35', 'Abertura', 'hino', { hino: hinos[0] }],
    ['10:40', 'Oração', 'oracao', { responsavel: 'Carlos Lima' }],
    ['10:45', 'Louvor', 'musica', { musica }],
    ['10:55', 'Anúncios', 'anuncio', { responsavel: 'Helena Prado' }],
    ['11:00', 'Aniversariantes', 'aniversariante', { responsavel: 'Ana Souza' }],
    ['11:05', 'Mensagem', 'pregacao', { observacoes: tema }],
    ['11:50', 'Hino final', 'hino', { hino: hinos[1] }],
    ['11:55', 'Oração final', 'oracao', { responsavel: pregador }],
  ];
  certo(await helena.from('liturgia').insert([
    ...ordem(culto(-1), liturgia(['12', '340'], 'Noite de paz', 'Marcos Almeida', 'O nascimento de Jesus')),
    ...ordem(culto(0), liturgia(['501', '287'], 'Ele vem', 'Pr. Marcos', 'A esperança que não falha')),
    ...ordem(culto(1), liturgia(['33', '412'], 'Firme nas promessas', 'Marcos Almeida', 'O cuidado de Deus')),
    ...ordem(proximas[0], [['19:30', 'Abertura', 'hino', { hino: '88' }], ['19:35', 'Pedidos de oração', 'oracao', { responsavel: 'Carlos Lima' }], ['19:50', 'Estudo da Bíblia', 'pregacao', { responsavel: 'Rute Carvalho' }]]),
  ]), 'liturgia');

  certo(await helena.from('anuncios').insert([
    { titulo: 'Vigília de ano novo', mensagem: 'Traga um prato para a ceia, depois da meia-noite', destino: 'Toda a igreja', data_inicial: dia(-5), data_final: `${ano}-12-31` },
    { titulo: 'Campanha solidária', mensagem: 'Traga alimentos não perecíveis para as famílias atendidas pela igreja', destino: 'Toda a igreja', data_inicial: dia(-7), data_final: dia(24) },
    { titulo: 'Ensaio do coral', mensagem: 'Domingo, 10 de janeiro, às 8h30', destino: 'Coral', data_inicial: dia(4), data_final: dia(13) },
    { titulo: 'Inscrições para o acampamento de jovens', mensagem: 'Fale com a Helena até o fim do mês', destino: 'Jovens', data_inicial: dia(14), data_final: dia(34) },
    { titulo: 'Mutirão de limpeza', mensagem: 'Data a confirmar', destino: 'Toda a igreja', data_inicial: dia(0), data_final: dia(20), ativo: false },
    { titulo: 'Cantata de Natal', mensagem: 'Sexta às 19h30', destino: 'Toda a igreja', data_inicial: dia(-20), data_final: dia(-3) },
    { titulo: 'Arrecadação de brinquedos', mensagem: 'Entregue na recepção', destino: 'Toda a igreja', data_inicial: dia(-30), data_final: dia(-8) },
  ], semNulos), 'anuncios');

  const daqui = (n) => { const [, mes, d] = dia(n).split('-').map(Number); return [d, mes]; };
  const nascidos = [
    ['Débora Martins', daqui(1), 'Coral'], ['Samuel Nogueira', daqui(5), 'Jovens'],
    ['Pedro Henrique', [9, 1], 'Infantil'], ['Noemi Barbosa', [17, 1], 'Igreja'], ['Tiago Ribeiro', [28, 1], 'Jovens'],
    ['Lourdes Campos', [3, 2], 'Igreja'], ['Isabel Rocha', [29, 2], 'Coral'], ['Ana Souza', [15, 7], 'Jovens'],
    ['Carlos Lima', [18, 7], 'Igreja'], ['Maria Santos', [22, 7], 'Infantil'], ['João Pereira', [30, 7], 'Igreja', false],
    ['Rute Carvalho', [11, 3], 'Igreja'], ['Davi Moreira', [25, 3], 'Infantil'], ['Sara Mendes', [6, 4], 'Jovens'],
    ['Elias Duarte', [19, 4], 'Igreja'], ['Marta Vieira', [2, 5], 'Coral'], ['José Teixeira', [14, 5], 'Igreja'],
    ['Raquel Farias', [30, 5], 'Jovens'], ['Paulo Cardoso', [8, 6], 'Igreja'], ['Ester Lopes', [21, 6], 'Infantil'],
    ['Lucas Ferreira', [4, 8], 'Jovens'], ['Neusa Pinto', [16, 8], 'Igreja'], ['Mateus Gomes', [1, 9], 'Infantil'],
    ['Helena Prado', [12, 9], 'Coral'], ['Antônio Ramos', [23, 9], 'Igreja'], ['Priscila Nunes', [7, 10], 'Jovens'],
    ['Marcos Almeida', [20, 10], 'Igreja'], ['Joana Freitas', [5, 11], 'Igreja'], ['Daniel Araújo', [18, 11], 'Jovens'],
    ['Alice Moura', [10, 12], 'Infantil'],
  ];
  certo(await ana.from('aniversariantes').insert(nascidos.map(([nome, [d, mes], grupo, mostrar = true]) => ({ nome, dia: d, mes, grupo, mostrar }))), 'aniversariantes');

  certo(await ana.from('visitantes').insert([
    { data: sabado(-1), nome: 'Pedro Almeida', origem: 'Bairro Centro', observacoes: 'Primeira visita' },
    { data: sabado(-1), nome: 'Família Oliveira', origem: 'Cidade vizinha', observacoes: 'Convidados da Ana' },
    { data: sabado(-1), nome: 'Cláudia Reis', origem: 'Bairro Jardim', contato: '(27) 90000-0001', observacoes: 'Quer receber estudos bíblicos' },
    { data: sabado(-2), nome: 'Roberto Silva', origem: 'Igreja de Vitória' },
    { data: sabado(-2), nome: 'Cecília e Miguel', origem: 'Bairro Boa Vista', observacoes: 'Amigos do Lucas' },
    { data: sabado(-4), nome: 'Fernanda Costa', origem: 'Bairro Centro', contato: '(27) 90000-0002' },
    { data: sabado(-5), nome: 'Família Batista', origem: 'Igreja de Colatina' },
    // De anos anteriores, para a lista ter mais de um grupo.
    { data: sabado(-55), nome: 'Sebastião Moreira', origem: 'Bairro Centro', observacoes: 'Pediu visita em casa' },
    { data: sabado(-55), nome: 'Lourdes Peixoto', origem: 'Igreja de Vitória' },
    { data: sabado(-61), nome: 'Família Duarte', origem: 'Bairro Boa Vista' },
  ], semNulos), 'visitantes');

  // Um pouco de uso do dia a dia, para o histórico não ter só inclusões.
  const doCulto = certo(await lucas.from('escalas').select('id, funcao').eq('evento_id', culto(1).id), 'escalas');
  certo(await lucas.from('escalas').update({ observacoes: 'Chegar às 10h' }).eq('id', doCulto.find((s) => s.funcao === 'Recepção').id), 'escalas');
  certo(await gabriel.from('anuncios').update({ mensagem: 'A data ainda vai ser marcada' }).eq('titulo', 'Mutirão de limpeza'), 'anuncios');

  // Espalha os horários do histórico pelos últimos dias.
  const linhas = certo(await servidor.from('historico').select('id').order('id', { ascending: false }), 'historico');
  for (const [i, { id }] of linhas.entries()) {
    certo(await servidor.from('historico').update({ quando: new Date(Date.now() - (i * 47 + 12) * 60000).toISOString() }).eq('id', id), 'historico');
  }
}

// Só o administrador e um registro de cada: as telas também precisam ficar boas quase vazias.
async function criarPoucos() {
  const { Gabriel } = await criarPessoas(PESSOAS.slice(0, 1));
  const gabriel = await entrarComo(emailDe('Gabriel'));
  const incluir = async (tabela, linhas) => certo(await gabriel.from(tabela).insert(linhas).select('*'), tabela);
  const [{ id: tag_id }] = certo(await gabriel.from('tags').select('id').eq('nome', 'Culto'), 'tags');
  const [{ id: evento_id }] = await incluir('eventos', [0, 8].map((n) => ({ data: sabado(n), hora: '10:30', titulo: 'Culto divino', tag_id })));
  await incluir('escalas', { evento_id, funcao: 'Dirigente', responsavel: 'Gabriel', perfil_id: Gabriel });
  await incluir('liturgia', { evento_id, ordem: 1, horario: '10:30', momento: 'Abertura', tipo: 'hino', hino: '12' });
  await incluir('anuncios', { titulo: 'Campanha solidária', mensagem: 'Traga alimentos', destino: 'Toda a igreja', data_inicial: dia(0), data_final: dia(20) });
  const [, mes, d] = dia(2).split('-').map(Number);
  await incluir('aniversariantes', { nome: 'Davi', dia: d, mes });
  await incluir('visitantes', { data: dia(0), nome: 'Pedro' });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.POUCOS) await criarPoucos();
  else await criarDados(await criarPessoas());
  console.log(`Dados de exemplo prontos. Entre com ${emailDe('Gabriel')} e a senha ${SENHA}`);
}
