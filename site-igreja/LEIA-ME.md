# Site da igreja

O mesmo site funciona de dois jeitos:

- **Neste computador:** dois cliques em `Abrir o site.cmd`. Não precisa de contas nem de internet.
- **Na internet:** telas no Cloudflare, dados e login no Supabase, tudo no plano grátis.

Prontos: login, usuários, permissões, histórico, agenda, escalas, liturgia, anúncios,
aniversariantes, visitantes, backup e os hinos do culto no Holyrics.
Anúncios, aniversariantes e visitantes ainda vão para o telão pela planilha e pelo painel atual.

A estrutura completa está no documento "Topologia do site da igreja".

## Abrir neste computador

Precisa do [Node.js](https://nodejs.org), versão 20 ou mais nova.

1. Dê dois cliques em `Abrir o site.cmd`. O navegador abre em `http://localhost:8787`.
2. No primeiro acesso, crie o seu usuário. Ele é o administrador e cria os outros.
3. Deixe a janela preta aberta enquanto usa o site. Fechar a janela fecha o site.

- Só este computador consegue abrir o site. Os celulares vão usar o da internet.
- Aqui, o site e o Preparar culto precisam estar no mesmo computador do Holyrics.
- Os dados ficam na pasta `dados`. Não mexa nela com o site aberto.
- O backup fica na pasta `backups` e é refeito quando algo muda. São 90 dias, um arquivo por dia.
- Se o `config.json` do importador da planilha está na pasta de fora, a porta e o token do
  Holyrics já vêm dele.
- Quem esquece a senha pede uma nova a um administrador, em Usuários. O administrador que
  esqueceu a sua dá dois cliques em `Esqueci a senha.cmd` e recebe uma senha provisória.

Para levar os dados daqui para o site da internet: Configurações > Baixar backup neste, e
Configurações > Restaurar no outro. Os usuários são criados de novo lá, porque as senhas não
vão no backup. Crie-os com os mesmos e-mails antes de restaurar, e as escalas continuam deles.

## Holyrics

Tudo pela API local do Holyrics, que é grátis. O computador precisa do Python.

1. No Holyrics, em Arquivo > Configurações > API Server, ligue o servidor e crie um token
   com as permissões SearchLyrics, GetLyricsPlaylist, RemoveFromLyricsPlaylist e
   AddLyricsToPlaylist. O token que o importador da planilha usa também serve.
2. No site, em Configurações > Holyrics, informe a porta e o token.
3. O programa `Preparar culto.cmd` já fica nesta pasta depois que o site abre uma vez. No site
   da internet, ele é baixado em Configurações > Holyrics.
4. Antes do culto, abra o Holyrics e dê dois cliques no programa. Ele troca a playlist de
   letras pelos hinos e músicas do próximo dia que tem algum no site, a começar por hoje.

O hino é procurado pelo número com três algarismos (013), como está na biblioteca da igreja.
A música é procurada pelo nome. O que não foi achado aparece na janela e em Configurações.
O programa tem uma chave do site. Se um que foi baixado parar em outras mãos, use "Bloquear
os programas já baixados" e baixe de novo.

## Backup

Em Configurações > Backup o administrador escolhe onde guardar:

- **Google Drive:** todo dia, às 6h. Um código colado no Google Apps Script recebe o arquivo e
  o guarda na pasta "Backups do site da igreja".
- **Computador:** no site da internet, o Preparar culto guarda uma cópia cada vez que é aberto.

O arquivo tem tudo o que a equipe cadastra. Senhas, chaves e histórico ficam de fora.
Restaurar troca os dados pelos do arquivo; antes, o site baixa uma cópia do que tem no momento.

## Publicar pela primeira vez

Você precisa do [Node.js](https://nodejs.org) no computador e de uma conta no
Supabase e outra no Cloudflare.

1. **Supabase, projeto:** crie um projeto e escolha a região São Paulo.
2. **Supabase, banco:** abra SQL Editor, cole todo o arquivo `supabase/banco.sql` e clique em Run.
3. **Supabase, cadastro:** em Authentication, nas opções de entrada (Sign In / Providers),
   desligue "Allow new users to sign up". Só administradores criam contas, pelo site.
4. **Supabase, primeiro administrador:** em Authentication > Users, use Add user com o seu
   e-mail e uma senha, e marque a confirmação automática do e-mail.
   O primeiro usuário vira administrador, então crie a sua conta antes de qualquer outra.
5. **Dados públicos:** em Settings > API Keys, copie a chave que começa com `sb_publishable_`.
   Preencha essa chave e o endereço do projeto (`https://....supabase.co`) no `wrangler.jsonc`.
6. **Cloudflare:** abra o terminal nesta pasta e execute:

   ```
   npm install
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put SUPABASE_SECRET_KEY
   ```

   No último comando, cole a chave que começa com `sb_secret_`. Ela dá acesso total aos
   dados: não a escreva em arquivos nem envie por mensagem.
7. Abra o endereço que o Cloudflare mostrou e entre com a conta do passo 4.

Para publicar uma mudança depois, basta `npx wrangler deploy`.

Se o único administrador esquecer a senha, abra SQL Editor no Supabase e execute isto, com o e-mail
dele e uma senha provisória. O site pede outra quando ele entrar.

```sql
create extension if not exists pgcrypto with schema extensions;
with pessoa as (
  update auth.users set encrypted_password = extensions.crypt('SENHA PROVISÓRIA', extensions.gen_salt('bf'))
  where email = 'nome@exemplo.org' returning id
)
update public.perfis set trocar_senha = true where id in (select id from pessoa) returning nome;
```

## Onde mexer

| Arquivo | Para quê |
| --- | --- |
| `supabase/banco.sql` | Tabelas, permissões e histórico. Pode ser executado de novo sem apagar dados. |
| `src/servidor.js` | Ações que usam a chave secreta: criar usuário e trocar senha. |
| `src/configuracoes.js` | Backup, Google Drive, Holyrics e os pedidos do Preparar culto. |
| `src/comum.js` | Erros e conversa com o Supabase, usados pelos dois acima. |
| `local/servidor.js` | Abre o site neste computador, com o mesmo `src/` e o mesmo `banco.sql`. |
| `local/supabase.js` | O banco do site local e a parte da API do Supabase que o site usa. |
| `local/pglite/` | [PGlite](https://pglite.dev) 0.6.4, o Postgres embutido. Não mexer. |
| `public/programas/` | O Preparar culto (Python) e o código do Google Drive, sem as chaves. |
| `public/js/app.js` | Menu e navegação. Uma área nova entra na lista `TELAS`. |
| `public/js/telas/` | Um arquivo por tela. |
| `public/js/dados.js` | Conversa com o Supabase e lista de áreas. |
| `public/js/base.js` | Janelas, formulários, datas e avisos. |
| `public/js/pecas.js` | Peças que se repetem: capa colorida, folhinha da data, evento, escala e ordem do culto. |
| `public/js/periodo.js` | Calendário para escolher um dia ou um período. |
| `public/js/icones.js` | Desenhos usados no site. |
| `public/estilo.css` | Cores e aparência. |
| `public/faixas.svg` | Faixas da logo que aparecem na capa de cada tela. |

As tags do calendário mudam pelo próprio site, em Agenda > Editar tags.

## Como a escala e a liturgia se ligam

- A pessoa é escolhida em uma lista, e assim o início sabe dizer "Você está na escala".
- Um momento da liturgia sem pessoa usa o nome de quem está na mesma função da escala.
  A Mensagem usa o Pregador. Assim o nome é preenchido uma vez só.
- Corrigir o nome de um usuário corrige também as escalas e liturgias dele.

## Testar sem conta nenhuma

A pasta `site-igreja-testes`, ao lado desta, simula o Supabase, o Cloudflare, o Google e o Holyrics em
um computador Linux e testa todas as telas, na nuvem simulada e no site local. Ela também monta a demonstração com dados inventados.

## Quem pode o quê

- Todo usuário ativo vê todas as áreas.
- O administrador marca quais áreas cada pessoa edita.
- O banco confere a permissão em cada gravação, mesmo fora das telas do site.
- Desativar um usuário corta o acesso aos dados na hora.
- O histórico guarda quem incluiu, alterou ou excluiu cada registro.

## Limites do plano grátis

- O Supabase pausa projetos sem uso. O site faz uma consulta por dia para evitar isso.
- O Supabase grátis não faz backup: ligue o do Google Drive em Configurações.
