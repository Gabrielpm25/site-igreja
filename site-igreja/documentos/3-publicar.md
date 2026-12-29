# Como o site vai ser publicado

O site vai para o Cloudflare, a partir do repositório privado `site-igreja`, no GitHub. Depois da
primeira vez, cada versão enviada ao GitHub entra no ar sozinha. O site está no ar desde
29/12/2026, em [vitoria.asdmr.workers.dev](https://vitoria.asdmr.workers.dev).

Para publicar do zero, o banco precisa existir: veja [como o banco vai ser criado](2-criar-o-banco.md).

## Pela primeira vez

1. **Dados públicos:** no arquivo `wrangler.jsonc` desta pasta, preencha `SUPABASE_URL` com o endereço
   do projeto e `SUPABASE_PUBLISHABLE_KEY` com a chave pública. Envie o arquivo ao GitHub. Esses dois
   dados podem ficar no arquivo; a chave secreta, não.
2. **Cloudflare:** entre em [dash.cloudflare.com](https://dash.cloudflare.com) com a conta escolhida para
   a igreja. Abra Workers & Pages > Create application > GitHub.
3. **Permissão:** o GitHub pergunta o que o Cloudflare pode ver. Escolha "Only select repositories" e
   marque só o `site-igreja`.
4. **Configuração:** preencha como na tabela e clique em Save and Deploy.

   | Campo | Valor |
   | --- | --- |
   | Nome do projeto | `vitoria` |
   | Branch | `main` |
   | Root directory | `site-igreja` |
   | Build command | em branco |
   | Deploy command | `npx wrangler deploy` |

5. **Chave secreta:** no projeto criado, abra Settings > Variables and Secrets > Add. O tipo é Secret, o
   nome é `SUPABASE_SECRET_KEY` e o valor é a chave que começa com `sb_secret_`. No Supabase, mostre a chave inteira e use o botão
   de copiar. Clique em Deploy.
6. **Primeira entrada:** abra `vitoria.asdmr.workers.dev` e entre com o administrador criado
   no banco.

## Depois de entrar

1. Crie os usuários e
   [traga os dados deste computador](2-criar-o-banco.md#levar-os-dados-deste-computador-para-a-internet).
2. Em Configurações > Backup, ligue o Google Drive. A janela mostra o passo a passo e já faz o primeiro
   backup.
3. No computador do Holyrics, abra o site, informe a porta e o token em Configurações > Holyrics e baixe
   o Preparar culto. O que fica na pasta do site conversa com o site do computador, não com o da
   internet.

## Conferir antes de avisar a equipe

- [ ] O site abre no celular e no computador.
- [ ] Um membro sem permissão vê tudo e não consegue mudar nada.
- [ ] Um evento criado no celular aparece no computador.
- [ ] Em Configurações, o backup está "Em dia".
- [ ] O Preparar culto coloca os hinos no Holyrics.

## Publicar uma mudança

1. Se o `banco.sql` mudou, cole-o primeiro no Supabase.
2. Envie a versão nova ao GitHub. O Cloudflare publica sozinho. Neste computador, o `Enviar ao
   GitHub.cmd` abre a página de envio e a pasta com os arquivos para arrastar.
3. Se algo der errado, volte à versão anterior: no Cloudflare, em Workers & Pages > `vitoria` >
   Deployments, abra o menu da versão antiga e escolha Rollback. Os dados não mudam, porque ficam no
   Supabase.

## Publicar sem o GitHub

Serve de reserva. Em um computador com o Node.js, abra o terminal na pasta do site e execute:

```
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put SUPABASE_SECRET_KEY
```

O último comando pede a chave secreta e só é preciso na primeira vez.

## Limites do plano grátis

| Limite | O que muda para nós |
| --- | --- |
| 100 mil pedidos por dia ao servidor | Abrir o site usa um, e as telas não contam |
| 3.000 minutos por mês para publicar versões | Cada envio ao GitHub usa um pouco |
| Endereço terminado em `workers.dev` | Um domínio próprio é opcional, e é a única parte paga |

Conferido em 29/12/2026, nas páginas de [limites](https://developers.cloudflare.com/workers/platform/limits/),
[arquivos](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) e
[publicação](https://developers.cloudflare.com/workers/ci-cd/builds/) do Cloudflare.
