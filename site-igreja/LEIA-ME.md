# Site da igreja

Agenda, escalas, liturgia, anúncios, aniversariantes e visitantes em um só lugar, com login e
permissões para cada pessoa e os hinos do culto prontos no Holyrics.

O site está no ar em [vitoria.asdmr.workers.dev](https://vitoria.asdmr.workers.dev).
Para abrir a versão deste computador, dê dois cliques em `Abrir o site.cmd`.

## Documentos

| Documento | O que responde |
| --- | --- |
| [Como o site funciona](documentos/1-como-funciona.md) | Uso no dia a dia, permissões, Holyrics e backup |
| [Como o banco é criado](documentos/2-criar-o-banco.md) | Passos no Supabase, tabelas e proteção dos dados |
| [Como o site é publicado](documentos/3-publicar.md) | Passos no Cloudflare e como publicar mudanças |
| [O que falta fazer](documentos/4-o-que-falta.md) | Situação de cada parte, próximos passos e decisões |

O `Guia do site.html` junta os quatro em uma página e abre com dois cliques.

O desenho da estrutura está no documento
[Topologia do site da igreja](https://claude.ai/artifact/HC5QCWN5VVRLL7M9xRFmJL).

## Para quem programa

| Arquivo | Para quê |
| --- | --- |
| `supabase/banco.sql` | Tabelas, permissões e histórico. Pode ser executado de novo sem apagar dados. |
| `src/servidor.js` | Ações que usam a chave secreta: criar usuário e trocar senha. |
| `src/configuracoes.js` | Backup, Google Drive, Holyrics e os pedidos do Preparar culto. |
| `src/comum.js` | Erros e conversa com o Supabase, usados pelos dois acima. |
| `wrangler.jsonc` | Configuração do Cloudflare e os dados públicos do Supabase. |
| `local/servidor.js` | Abre o site neste computador, com o mesmo `src/` e o mesmo `banco.sql`. |
| `local/supabase.js` | O banco do site local e a parte da API do Supabase que o site usa. |
| `local/pglite/` | [PGlite](https://pglite.dev) 0.6.4, o Postgres embutido. Não mexer. |
| `public/programas/` | O Preparar culto (Python) e o código do Google Drive, sem as chaves. |
| `public/js/app.js` | Menu e navegação. Uma área nova entra na lista `TELAS`. |
| `public/js/telas/` | Um arquivo por tela. |
| `public/js/telas/escalas.js` | As abas Escalas e Liturgia, que são a mesma tela. |
| `public/js/telas/montagem.js` | Montar e editar a escala e a liturgia, nessas abas e na página do evento. |
| `public/js/dados.js` | Conversa com o Supabase e lista de áreas. |
| `public/js/login.js` | Entrar com usuário ou e-mail: as regras, usadas pelas telas e pelo servidor. |
| `public/js/base.js` | Janelas, formulários, datas e avisos. |
| `public/js/pecas.js` | Peças que se repetem: capa colorida, folhinha da data, evento, escala e ordem do culto. |
| `public/js/periodo.js` | Calendário para escolher um dia ou um período. |
| `public/js/icones.js` | Desenhos usados no site. |
| `public/estilo.css` | Cores e aparência. |
| `public/faixas.svg` | Faixas da logo que aparecem na capa de cada tela. |

A pasta `site-igreja-testes`, ao lado desta, simula o Supabase, o Cloudflare, o Google e o Holyrics em
um computador Linux e testa todas as telas. Ela também monta a demonstração com dados inventados e o
`Guia do site.html`: mudou um documento, monte o guia de novo.
