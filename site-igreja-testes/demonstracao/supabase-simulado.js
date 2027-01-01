// Um Supabase de mentira, dentro da página: guarda tudo na memória e responde às
// consultas que o site faz com as mesmas regras do banco.sql. Só para a demonstração;
// os testes usam o Supabase de verdade.
const copia = (x) => structuredClone(x);
const uuid = () => crypto.randomUUID();
let numero = 0;

export const banco = {
  perfis: [], eventos: [], escalas: [], liturgia: [], anuncios: [], aniversariantes: [], visitantes: [], historico: [],
  tags: [['Culto', 'azul'], ['Santa Ceia', 'vinho'], ['Reunião', 'verde'], ['Ensaio', 'dourado'], ['Programa especial', 'roxo']]
    .map(([nome, cor]) => ({ id: uuid(), nome, cor, ordem: ++numero })),
};
const ACAO = { incluir: 'criar', alterar: 'editar', excluir: 'excluir' };
const PADRAO = {
  tags: () => ({ cor: 'azul', ordem: ++numero }),
  eventos: () => ({ hora: null, tag_id: null, local: '', observacoes: '', serie: null }),
  escalas: () => ({ responsavel: '', perfil_id: null, observacoes: '' }),
  liturgia: () => ({ ordem: 1, horario: null, tipo: 'outro', hino: '', musica: '', responsavel: '', perfil_id: null, observacoes: '' }),
  anuncios: () => ({ mensagem: '', destino: 'Toda a igreja', ativo: true }),
  aniversariantes: () => ({ grupo: '', mostrar: true }),
  visitantes: () => ({ origem: '', contato: '', observacoes: '' }),
};

// ------------------------------------------------------------- Histórico

function registrar(eu, acao, area, item) {
  banco.historico.push({ id: ++numero, quando: new Date().toISOString(), perfil_id: eu?.id ?? null, quem: eu?.nome ?? 'Sistema', area, acao, item });
}
function descrever(tabela, l) {
  const data = l.data ?? l.data_inicial ?? banco.eventos.find((e) => e.id === l.evento_id)?.data;
  return [tabela === 'tags' ? `tag ${l.nome}` : l.titulo ?? l.momento ?? l.funcao ?? l.nome,
    l.responsavel, data?.split('-').reverse().join('/')].filter(Boolean).join(', ');
}
// Uma repetição muda muitos eventos no mesmo pedido: vira uma linha só.
function registrarLinhas(eu, acao, tabela, linhas) {
  const area = tabela === 'tags' || tabela === 'eventos' ? 'agenda' : tabela;
  const serie = linhas.filter((l) => l.serie);
  for (const l of linhas) if (!l.serie) registrar(eu, acao, area, descrever(tabela, l));
  if (serie.length) registrar(eu, acao, area, descrever(tabela, serie[0]) + (serie.length > 1 ? ' e repetições' : ''));
}

// ------------------------------------------------------------- Consultas

// Como no Postgres, o vazio vem depois de tudo na ordem crescente.
const comparar = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : typeof a === 'string' ? a.localeCompare(b, 'pt-BR') : a - b);
const ordenar = (linhas, ordens) => linhas.sort((a, b) => {
  for (const { coluna, ascending } of ordens) {
    const c = comparar(a[coluna], b[coluna]);
    if (c) return ascending ? c : -c;
  }
  return 0;
});

class Consulta {
  constructor(eu, servico, tabela) {
    Object.assign(this, { eu, servico, tabela, acao: 'ver', colunas: '*', filtros: [], ordens: [], de: 0, ate: Infinity });
  }
  select(colunas = '*') { this.colunas = colunas; return this; }
  insert(linhas) { return Object.assign(this, { acao: 'incluir', linhas: [linhas].flat() }); }
  update(mudanca) { return Object.assign(this, { acao: 'alterar', mudanca }); }
  delete() { this.acao = 'excluir'; return this; }
  order(coluna, { ascending = true, referencedTable } = {}) { this.ordens.push({ coluna, ascending, referencedTable }); return this; }
  range(de, ate) { return Object.assign(this, { de, ate: ate + 1 }); }
  limit(n) { this.ate = n; return this; }
  maybeSingle() { this.um = true; return this; }
  then(certo, errado) { return new Promise((ok) => { ok(this.executar()); }).then(certo, errado); }

  pode() {
    if (this.servico) return true;
    if (!this.eu?.ativo || this.tabela === 'perfis' || this.tabela === 'historico') return false;
    const area = this.tabela === 'tags' || this.tabela === 'eventos' ? 'agenda' : this.tabela;
    return this.eu.papel === 'admin' || this.eu.permissoes.includes(`${area}.${ACAO[this.acao]}`);
  }
  ve(l) {
    if (this.servico || this.eu?.papel === 'admin') return true;
    if (this.tabela === 'perfis') return l.id === this.eu?.id;
    return Boolean(this.eu?.ativo) && this.tabela !== 'historico';
  }

  executar() {
    const { tabela, acao, eu } = this;
    const linhas = banco[tabela].filter((l) => this.ve(l) && this.filtros.every((passa) => passa(l)));
    if (acao === 'ver') return { data: this.montar(linhas), error: null };
    if (!this.pode()) return this.linhas ? { data: null, error: { code: '42501', message: 'sem permissão' } } : { data: [], error: null };

    const nomeRepetido = (l) => tabela === 'tags' && banco.tags.some((t) => t.id !== l.id && t.nome.trim().toLowerCase() === l.nome.trim().toLowerCase());
    let feitas = [];
    if (acao === 'incluir') {
      feitas = this.linhas.map((l) => ({ id: uuid(), ...PADRAO[tabela](), ...copia(l) }));
      if (feitas.some(nomeRepetido)) return { data: null, error: { code: '23505', message: 'nome repetido' } };
      banco[tabela].push(...feitas);
      registrarLinhas(eu, 'incluiu', tabela, feitas);
    } else if (acao === 'excluir') {
      feitas = linhas;
      banco[tabela] = banco[tabela].filter((l) => !linhas.includes(l));
      registrarLinhas(eu, 'excluiu', tabela, linhas);
      const ids = new Set(linhas.map((l) => l.id));
      if (tabela === 'eventos') for (const filha of ['escalas', 'liturgia']) banco[filha] = banco[filha].filter((l) => !ids.has(l.evento_id));
      if (tabela === 'tags') for (const e of banco.eventos) if (ids.has(e.tag_id)) e.tag_id = null;
    } else {
      const mudancas = linhas.map((l) => ({ ...(typeof this.mudanca === 'function' ? this.mudanca(l) : this.mudanca), id: l.id }));
      if (mudancas.some((m) => nomeRepetido({ ...banco[tabela].find((l) => l.id === m.id), ...m }))) return { data: null, error: { code: '23505', message: 'nome repetido' } };
      const mudou = [];
      for (const m of mudancas) {
        const linha = banco[tabela].find((l) => l.id === m.id);
        const antes = JSON.stringify(linha);
        Object.assign(linha, copia(m));
        if (JSON.stringify(linha) !== antes) mudou.push(linha);
        feitas.push(linha);
      }
      if (tabela in PADRAO) registrarLinhas(eu, 'alterou', tabela, mudou);
    }
    return { data: copia(feitas), error: null };
  }

  // Ordena, corta e junta as tabelas ligadas, como em select('*, tags(nome), escalas(*)').
  montar(linhas) {
    const filhas = ['escalas', 'liturgia'].filter((t) => new RegExp(`\\b${t}(!inner)?\\(`).test(this.colunas));
    let prontas = ordenar([...linhas], this.ordens.filter((o) => !o.referencedTable)).map(copia);
    for (const l of prontas) {
      if (this.colunas.includes('tags(')) l.tags = copia(banco.tags.find((t) => t.id === l.tag_id) ?? null);
      for (const t of filhas) {
        l[t] = ordenar(banco[t].filter((f) => f.evento_id === l.id), this.ordens.filter((o) => o.referencedTable === t)).map(copia);
      }
    }
    if (this.colunas.includes('!inner')) prontas = prontas.filter((l) => filhas.every((t) => l[t].length));
    prontas = prontas.slice(this.de, this.ate);
    return this.um ? prontas[0] ?? null : prontas;
  }
}
const TESTES = { eq: (c) => c === 0, neq: (c) => c !== 0, gt: (c) => c > 0, gte: (c) => c >= 0, lt: (c) => c < 0, lte: (c) => c <= 0 };
for (const [nome, passa] of Object.entries(TESTES)) {
  Consulta.prototype[nome] = function filtrar(coluna, valor) {
    this.filtros.push((l) => l[coluna] !== null && passa(l[coluna] === valor ? 0 : l[coluna] < valor ? -1 : 1));
    return this;
  };
}

// Muda um evento e os próximos da mesma repetição, como a função do banco.sql.
function alterarProximos(eu, { id, observacoes, data, ...dados }) {
  const este = copia(banco.eventos.find((e) => e.id === id));
  const dias = (Date.parse(data) - Date.parse(este.data)) / 864e5;
  return new Consulta(eu, false, 'eventos').eq('serie', este.serie).gte('data', este.data).update((e) => ({
    ...dados, observacoes: e.id === id ? observacoes : e.observacoes,
    data: new Date(Date.parse(e.data) + dias * 864e5).toISOString().slice(0, 10),
  }));
}

// --------------------------------------------------------------- Cliente

export function createClient(_url, chave = '') {
  const servico = chave.startsWith('sb_secret');
  const ouvintes = [];
  let sessao = null;
  const eu = () => banco.perfis.find((p) => p.id === sessao?.user.id) ?? null;
  return {
    from: (tabela) => new Consulta(eu(), servico, tabela),
    // As funções do banco que o site chama.
    rpc(funcao, dados) {
      if (funcao === 'alterar_proximos') return alterarProximos(eu(), dados);
      const equipe = () => banco.perfis.filter((p) => p.ativo && eu()?.ativo).map(({ id, nome }) => ({ id, nome })).sort((a, b) => comparar(a.nome, b.nome));
      return Promise.resolve({ data: funcao === 'backup_atrasado' ? false : equipe(), error: null });
    },
    auth: {
      onAuthStateChange: (ouvinte) => { ouvintes.push(ouvinte); },
      getSession: async () => ({ data: { session: sessao } }),
      async signInWithPassword({ email }) {
        const perfil = banco.perfis.find((p) => p.email === email.trim().toLowerCase());
        if (!perfil) return { data: {}, error: { code: 'invalid_credentials' } };
        sessao = { user: { id: perfil.id }, access_token: perfil.id };
        return { data: {}, error: null };
      },
      async signOut() {
        sessao = null;
        for (const ouvinte of ouvintes) ouvinte('SIGNED_OUT');
        return { error: null };
      },
      admin: { async createUser({ email, user_metadata: { nome } }) {
        const perfil = { id: uuid(), nome, email, papel: 'membro', permissoes: [], ativo: true, trocar_senha: false };
        banco.perfis.push(perfil);
        return { data: { user: { id: perfil.id } }, error: null };
      } },
    },
  };
}

// ---------------------------------------------------- Servidor do site

const as = (dia, hora) => new Date(`${dia}T${hora}:00`).toISOString();
const hoje = new Date();
const sabadoPassado = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - hoje.getDay() - 1).toLocaleDateString('sv-SE');
const backup = { quando: new Date(Date.now() - 6e5).toISOString(), onde: 'drive', drive: 'https://drive.google.com/', computador: '', falhas: [] };
const holyrics = {
  porta: 3500, token: 'x7Qa',
  ultimo: { quando: as(sabadoPassado, '08:40'), erro: '', data: sabadoPassado, prontos: 5, conferir: [], faltam: [] },
};

// Faz o papel do src/configuracoes.js. Nada sai da página: nem para o Google, nem para o Holyrics.
function configurar(eu, pedido, corpo) {
  const mudou = (item) => { registrar(eu, 'alterou', 'configuracoes', item); return { ok: true }; };
  const guardar = () => Object.assign(backup, { quando: new Date().toISOString(), onde: 'drive' });
  switch (pedido) {
    case 'GET ': {
      const { perfis, eventos, historico, tags, ...areas } = banco;
      const contar = (listas) => Object.fromEntries(Object.entries(listas).map(([nome, linhas]) => [nome, linhas.length]));
      return { local: false, banco: { tamanho: 11e6, registros: contar({ agenda: eventos, ...areas, usuarios: perfis }) }, backup, holyrics };
    }
    case 'PUT drive':
      guardar().drive = 'https://drive.google.com/';
      return mudou('Backup no Google Drive ligado');
    case 'DELETE drive':
      backup.drive = '';
      return mudou('Backup no Google Drive desligado');
    case 'POST backup':
      guardar();
      return { ok: true };
    case 'PUT pasta':
      backup.computador = corpo.pasta;
      return mudou(corpo.pasta ? `Backup no computador da mídia, em ${corpo.pasta}` : 'Backup no computador da mídia desligado');
    case 'PUT holyrics':
      Object.assign(holyrics, { porta: Number(corpo.porta), token: corpo.token.slice(-4) || holyrics.token });
      return mudou('Ligação com o Holyrics');
    case 'DELETE programa': return mudou('Programa Preparar culto bloqueado');
    default: return { chave: 'demonstracao' };
  }
}

// Faz o papel do src/servidor.js.
export function responder(caminho, { method = 'GET', headers = {}, body } = {}) {
  const json = (dados, status = 200) => Response.json(dados, { status });
  if (caminho === '/api/config') return json({ url: 'demonstracao', chave: 'demonstracao' });
  const eu = banco.perfis.find((p) => `Bearer ${p.id}` === headers.Authorization);
  const corpo = body ? JSON.parse(body) : {};
  if (caminho === '/api/minha-senha') {
    eu.trocar_senha = false;
    return json({ email: eu.email });
  }
  if (caminho.startsWith('/api/configuracoes/')) return json(copia(configurar(eu, `${method} ${caminho.split('/')[3]}`, corpo)));
  const perfil = banco.perfis.find((p) => p.id === caminho.split('/')[3]);
  if (caminho.endsWith('/senha')) {
    perfil.trocar_senha = true;
    registrar(eu, 'alterou', 'usuarios', `${perfil.nome}, senha nova`);
    return json({ ...perfil, convite: corpo.senha ? undefined : 'demonstracao' });
  }
  const { email = '', ...resto } = corpo;
  if (method === 'POST') {
    if (banco.perfis.some((p) => p.email === email.toLowerCase())) return json({ erro: 'Já existe alguém com este usuário ou e-mail.' }, 409);
    const novo = { id: uuid(), ...resto, email: email.toLowerCase(), ativo: true, trocar_senha: true };
    banco.perfis.push(novo);
    registrar(eu, 'incluiu', 'usuarios', novo.nome);
    return json({ ...novo, convite: 'demonstracao' }, 201);
  }
  if (method === 'PATCH') {
    if (email && banco.perfis.some((p) => p !== perfil && p.email === email)) return json({ erro: 'Já existe alguém com este usuário ou e-mail.' }, 409);
    Object.assign(perfil, resto, email ? { email } : {});
    for (const l of [...banco.escalas, ...banco.liturgia]) if (l.perfil_id === perfil.id) l.responsavel = perfil.nome;
    registrar(eu, 'alterou', 'usuarios', perfil.nome);
    return json(perfil);
  }
  banco.perfis = banco.perfis.filter((p) => p !== perfil);
  for (const l of [...banco.escalas, ...banco.liturgia]) if (l.perfil_id === perfil.id) l.perfil_id = null;
  registrar(eu, 'excluiu', 'usuarios', perfil.nome);
  return json({ ok: true });
}
