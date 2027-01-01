// Parte técnica, só para administradores: banco de dados, backup e Holyrics.
import { html, avisar, copiar, dataLonga, diaMes, explicar, hoje, janela, paraIso, somarDias } from '../base.js';
import { icone } from '../icones.js';
import { servidor } from '../dados.js';
import { capa, lapis } from '../pecas.js';

const API = '/api/configuracoes/';
const ESPACO = 500; // MB no plano grátis do Supabase; no site local não há limite
const PROGRAMA = 'Preparar culto';

const horario = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function quando(iso) {
  const dia = paraIso(new Date(iso));
  const nome = dia === hoje() ? 'hoje' : dia === somarDias(hoje(), -1) ? 'ontem' : diaMes(dia);
  return `${nome}, ${horario(iso)}`;
}

const bloco = (desenho, titulo, situacao, conteudo) => html`<section class="ajuste">
  <div class="ajuste-topo"><span class="simbolo">${icone(desenho)}</span><h2>${titulo}</h2>${situacao}</div>
  <div class="ajuste-corpo">${conteudo}</div></section>`;
const certo = (texto) => html`<span class="etiqueta certo">${icone('sim')}${texto}</span>`;
const alerta = (texto) => html`<span class="etiqueta alerta">${texto}</span>`;
const botao = (acao, desenho, texto, tipo = 'simples') =>
  html`<button type="button" class="botao ${tipo}" data-${acao}>${icone(desenho)}${texto}</button>`;

// ------------------------------------------------------- Banco de dados

const REGISTROS = [['agenda', 'Eventos'], ['escalas', 'Escalas'], ['liturgia', 'Liturgia'], ['anuncios', 'Anúncios'],
  ['aniversariantes', 'Aniversariantes'], ['visitantes', 'Visitantes'], ['usuarios', 'Usuários']];
const numeros = (registros) => html`<ul class="numeros">${REGISTROS.filter(([id]) => id in registros).map(([id, nome]) =>
  html`<li>${icone(id)}<b>${registros[id].toLocaleString('pt-BR')}</b>${nome}</li>`)}</ul>`;

function banco({ tamanho, registros }, local) {
  const mb = Math.ceil(tamanho / 2 ** 20);
  return bloco('banco', 'Banco de dados', local || mb < ESPACO * 0.8 ? certo('Funcionando') : alerta('Quase cheio'), html`
    ${numeros(registros)}
    ${local ? html`<p>${mb} MB guardados neste computador</p>`
      : html`<label class="espaco">${mb} MB usados de ${ESPACO} MB<progress max="${ESPACO}" value="${mb}"></progress></label>`}`);
}

// --------------------------------------------------------------- Backup

const ONDE = { drive: 'no Google Drive', computador: 'no computador', baixado: 'baixado do site' };

const lugar = (desenho, nome, detalhe, ligado, acao) => html`<li class="${ligado ? '' : 'desligado'}">
  <span class="simbolo">${icone(desenho)}</span><div><strong>${nome}</strong><span>${detalhe}</span></div>
  ${ligado ? lapis(html`data-${acao}`, nome) : html`<button type="button" class="botao simples" data-${acao}>Ligar</button>`}</li>`;

function situacaoDoBackup(b) {
  if (b.falhas.length) return alerta('Falhou');
  if (!b.quando) return alerta('Nenhum ainda');
  // A mesma conta do banco, que põe o ponto vermelho no menu.
  return Date.now() - new Date(b.quando) > 7 * 864e5 ? alerta('Atrasado') : certo('Em dia');
}
const backup = (b, local) => bloco('backup', 'Backup', situacaoDoBackup(b), html`
  ${b.quando && html`<p>Último: <b>${quando(b.quando)}</b>, ${ONDE[b.onde]}</p>`}
  ${b.falhas.map((falha) => html`<p class="erro">${falha}</p>`)}
  <h3>Onde guardar</h3>
  <ul class="lista">
    ${local && lugar('computador', 'Neste computador', b.computador || 'Sempre que algo muda', b.computador, 'pasta')}
    ${lugar('nuvem', 'Google Drive', local ? 'Todo dia, quando o site é aberto' : 'Todo dia, às 6h', b.drive, 'drive')}
    ${!local && lugar('computador', 'Computador da mídia', b.computador || `Quando o ${PROGRAMA} é aberto`, b.computador, 'pasta')}
  </ul>
  <div class="acoes">
    ${b.drive && botao('agora', 'nuvem', 'Fazer backup agora')}
    ${botao('baixar', 'baixar', 'Baixar backup')}
    ${botao('restaurar', 'restaurar', 'Restaurar')}
  </div>`);

function baixar(nome, conteudo) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([conteudo]));
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
const baixarBackup = async (nome) => baixar(`${nome}-${hoje()}.json`, JSON.stringify(await servidor('GET', `${API}backup`)));

// Busca um dos arquivos de programas/ e coloca a chave da igreja nele.
async function preencher(arquivo, nome) {
  const [{ chave }, resposta] = await Promise.all([servidor('GET', API + nome), fetch(`/programas/${arquivo}`)]);
  return (await resposta.text()).replace('{{chave}}', chave).replace('{{site}}', location.origin);
}

async function ligarDrive(b, recarregar) {
  const codigo = await preencher('google-drive.js', 'drive');
  janela({
    titulo: 'Backup no Google Drive',
    botao: 'Ligar e testar',
    corpo: html`
      ${b.drive && html`<a class="botao simples" href="${b.drive}" target="_blank" rel="noopener">${icone('pasta')}Abrir a pasta dos backups</a>`}
      <ol class="passos">
        <li>Com a conta Google da igreja, abra <a href="https://script.google.com/create" target="_blank" rel="noopener">script.google.com/create</a></li>
        <li>Apague o que aparecer lá e cole este código:
          <button type="button" class="botao simples" data-copiar>${icone('copiar')}Copiar código</button>
          <details class="dobra"><summary><span class="fechada">Ver o código</span><span class="aberta">Fechar o código</span>${icone('proximo')}</summary><pre class="convite">${codigo}</pre></details></li>
        <li>Toque em <b>Implantar</b>, depois em <b>Nova implantação</b>, e escolha o tipo <b>App da Web</b></li>
        <li>Em <b>Quem pode acessar</b>, escolha <b>Qualquer pessoa</b>. Toque em <b>Implantar</b> e autorize.
          O Google avisa que não conhece o app, porque o código é seu: siga em <b>Avançado</b></li>
        <li><label>Copie o link do app da Web e cole aqui
          <input name="link" type="url" required placeholder="https://script.google.com/..." data-falta="Cole o link do app da Web."></label></li>
      </ol>
      ${b.drive && html`<button type="button" class="link-perigo" data-desligar>Parar de guardar no Google Drive</button>`}`,
    aoAbrir(form) {
      form.querySelector('[data-copiar]').addEventListener('click', () => {
        form.querySelector('details').open = true;
        copiar(codigo, form.querySelector('pre'), 'Código copiado');
      });
      aoDesligar(form, 'Backup no Google Drive desligado', () => servidor('DELETE', `${API}drive`), recarregar);
    },
    async salvar(form) {
      await servidor('PUT', `${API}drive`, { link: form.link.value.trim() });
      avisar('Backup guardado no Google Drive');
      recarregar();
    },
  });
}

function aoDesligar(form, mensagem, acao, recarregar) {
  form.querySelector('[data-desligar]')?.addEventListener('click', async () => {
    form.closest('dialog').close();
    try {
      await acao();
      avisar(mensagem);
      await recarregar();
    } catch (erro) {
      avisar(explicar(erro));
    }
  });
}

function escolherPasta(b, local, recarregar) {
  const gravar = (pasta) => servidor('PUT', `${API}pasta`, { pasta });
  janela({
    titulo: local ? 'Backup neste computador' : 'Backup no computador da mídia',
    botao: 'Salvar',
    corpo: html`<label>Pasta<input name="pasta" maxlength="200" required value="${b.computador || 'C:\\Backup do site'}" data-falta="Escreva o caminho da pasta."></label>
      <p class="dica">${local ? 'Pode ser um pendrive ou uma pasta do OneDrive.'
        : `O programa ${PROGRAMA} guarda um backup nela cada vez que é aberto. Quem usa esse computador consegue abrir o arquivo.`}</p>
      ${b.computador && html`<button type="button" class="link-perigo" data-desligar>Parar de guardar no computador</button>`}`,
    aoAbrir: (form) => aoDesligar(form, 'Backup no computador desligado', () => gravar(''), recarregar),
    async salvar(form) {
      await gravar(form.pasta.value.trim());
      avisar('Pasta salva');
      recarregar();
    },
  });
}

async function lerBackup(arquivo) {
  const dados = await arquivo?.text().then(JSON.parse).catch(() => null);
  if (dados?.formato !== 'site-igreja-1') throw new Error('Este arquivo não é um backup do site.');
  return dados;
}

function restaurar(recarregar) {
  janela({
    titulo: 'Restaurar backup',
    botao: 'Restaurar',
    perigo: true,
    corpo: html`<label>Arquivo<input name="arquivo" type="file" accept=".json" required data-falta="Escolha o arquivo do backup."></label>
      <div data-resumo aria-live="polite"></div>
      <p>O site volta a ser como neste arquivo, e o que foi cadastrado depois se perde. Os usuários não mudam.
        Antes, o site baixa um backup do que tem agora.</p>`,
    aoAbrir(form) {
      const [resumo, falha] = [form.querySelector('[data-resumo]'), form.querySelector('[role=alert]')];
      form.arquivo.addEventListener('change', async () => {
        resumo.textContent = '';
        falha.hidden = true;
        try {
          const b = await lerBackup(form.arquivo.files[0]);
          resumo.innerHTML = html`<h3>${dataLonga(paraIso(new Date(b.quando)))}, ${horario(b.quando)}</h3>
            ${numeros({ agenda: b.eventos.length, ...Object.fromEntries(REGISTROS.filter(([id]) => id in b).map(([id]) => [id, b[id].length])) })}`;
        } catch (erro) {
          falha.textContent = explicar(erro);
          falha.hidden = false;
        }
      });
    },
    async salvar(form) {
      const dados = await lerBackup(form.arquivo.files[0]);
      await baixarBackup('antes-de-restaurar'); // permite voltar atrás
      await servidor('PUT', `${API}backup`, dados);
      avisar('Backup restaurado');
      recarregar();
    },
  });
}

// ------------------------------------------------------------- Holyrics

function situacaoDoHolyrics({ token, ultimo }) {
  if (!token) return alerta('Falta configurar');
  if (!ultimo) return html`<span class="etiqueta">Pronto para usar</span>`;
  return ultimo.erro || ultimo.faltam.length || ultimo.conferir.length ? alerta('Confira') : certo('Funcionando');
}
const itens = (titulo, lista) => lista.length > 0 && html`<div><h3>${titulo}</h3><ul class="pontos">${lista.map((i) => html`<li>${i}</li>`)}</ul></div>`;

const holyrics = (h, local) => bloco('telao', 'Holyrics', situacaoDoHolyrics(h), html`
  <ol class="como">
    <li>${icone('telao')}<span>Abra o Holyrics</span></li>
    <li>${icone('computador')}<span>Abra o ${PROGRAMA}</span></li>
    <li>${icone('hino')}<span>Hinos e músicas prontos na playlist</span></li>
  </ol>
  ${h.ultimo && html`<p>Último uso: <b>${quando(h.ultimo.quando)}</b>${!h.ultimo.erro && `, ${h.ultimo.prontos} na playlist`}</p>
    ${h.ultimo.erro && html`<p class="erro">${h.ultimo.erro}</p>`}
    ${itens('Não achei no Holyrics', h.ultimo.faltam)}${itens('Confira se é a música certa', h.ultimo.conferir)}`}
  ${local && h.token && html`<p>O ${PROGRAMA} já está neste computador, na pasta do site.</p>`}
  <div class="acoes">
    ${h.token && botao(...(local ? ['mostrar', 'pasta', 'Abrir a pasta'] : ['programa', 'baixar', 'Baixar o programa']), h.ultimo ? 'simples' : '')}
    ${botao('holyrics', h.token ? 'editar' : 'telao', h.token ? 'Mudar a ligação' : 'Configurar', h.token ? 'simples' : '')}
  </div>`);

function configurarHolyrics(h, local, recarregar) {
  janela({
    titulo: 'Ligação com o Holyrics',
    botao: 'Salvar',
    corpo: html`<p>Os dois estão no Holyrics, em <b>Arquivo</b>, <b>Configurações</b>, <b>API Server</b>.</p>
      <label>Porta<input name="porta" inputmode="numeric" pattern="[0-9]{1,5}" required value="${h.porta}" data-falta="A porta é um número, como 3500."></label>
      <label>Token<input name="token" autocomplete="off" spellcheck="false" ${h.token ? '' : 'required'}
        placeholder="${h.token && `Salvo, termina em ${h.token}`}" data-falta="Cole o token."></label>
      <p class="dica">O token pode ser o mesmo que o importador da planilha usa.</p>
      ${!local && h.token && html`<button type="button" class="link-perigo" data-desligar>Bloquear os programas já baixados</button>`}`,
    aoAbrir: (form) => aoDesligar(form, 'Bloqueados. Baixe o programa de novo', () => servidor('DELETE', `${API}programa`), recarregar),
    async salvar(form) {
      await servidor('PUT', `${API}holyrics`, { porta: form.porta.value, token: form.token.value.trim() });
      avisar('Ligação salva');
      recarregar();
    },
  });
}

async function baixarPrograma() {
  const codigo = await preencher('preparar-culto.cmd', 'programa');
  baixar(`${PROGRAMA}.cmd`, codigo.replaceAll('\n', '\r\n'));
  janela({
    titulo: `Programa ${PROGRAMA}`,
    corpo: html`<ol class="passos">
        <li>Coloque o arquivo baixado na área de trabalho do computador da mídia</li>
        <li>Antes do culto, abra o Holyrics e dê dois cliques no ${PROGRAMA}</li>
        <li>Quando ele mostrar <b>pronto</b>, os hinos e as músicas estão na playlist</li>
      </ol>
      <p class="dica">Na primeira vez, o navegador pode pedir para <b>Manter</b> o arquivo e o Windows, para <b>Executar</b>.
        O computador precisa ter o Python, que o painel atual também usa.</p>`,
  });
}

// ---------------------------------------------------------------- Tela

export async function montar(el, { recarregar, avisarBackup }) {
  const c = await servidor('GET', API);
  avisarBackup();
  el.innerHTML = html`${capa({ titulo: 'Configurações', desenho: 'configuracoes' })}<div class="corpo">
    ${backup(c.backup, c.local)}${holyrics(c.holyrics, c.local)}${banco(c.banco, c.local)}</div>`;

  const ACOES = {
    drive: () => ligarDrive(c.backup, recarregar),
    pasta: () => escolherPasta(c.backup, c.local, recarregar),
    async agora() {
      await servidor('POST', `${API}backup`);
      avisar('Backup guardado no Google Drive');
      await recarregar();
    },
    async baixar() {
      await baixarBackup('backup-do-site');
      avisar('Backup baixado');
      await recarregar();
    },
    restaurar: () => restaurar(recarregar),
    holyrics: () => configurarHolyrics(c.holyrics, c.local, recarregar),
    programa: baixarPrograma,
    async mostrar() {
      await servidor('POST', `${API}programa`);
      avisar('A pasta abriu em outra janela');
    },
  };
  for (const [nome, acao] of Object.entries(ACOES)) {
    el.querySelector(`[data-${nome}]`)?.addEventListener('click', async (ev) => {
      const b = ev.currentTarget;
      b.disabled = true;
      try {
        await acao();
      } catch (erro) {
        avisar(explicar(erro));
      } finally {
        b.disabled = false;
      }
    });
  }
}
