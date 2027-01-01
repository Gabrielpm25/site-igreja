# Como o banco é criado

O banco da internet foi criado em 29/12/2026. Ele nasceu de um arquivo só, o
[`supabase/banco.sql`](../supabase/banco.sql), colado uma vez no Supabase. Os passos ficam aqui para
consulta. O banco deste computador
saiu do mesmo arquivo, então os dois são iguais.

## Passo a passo

1. **Conta:** entre em [supabase.com](https://supabase.com) com a conta escolhida para a igreja.
2. **Projeto:** crie um projeto com o nome `site-igreja`.
   - Na região, escolha South America (São Paulo). Ela não pode ser trocada depois.
   - Deixe a Data API ligada. É por ela que as telas leem os dados.
   - "Automatically expose new tables" pode ficar desligado. O arquivo já libera o que o site usa.
   - Guarde em lugar seguro a senha do banco que o Supabase pede. O site não usa essa senha.
3. **Tabelas e regras:** abra o `banco.sql` no Bloco de Notas e copie tudo. No Supabase, abra SQL
   Editor, cole e clique em Run. Se aparecer um pedido de confirmação, pode confirmar: o arquivo troca
   regras antigas por novas, sem apagar dados.
4. **Cadastro fechado:** em Authentication > Sign In / Providers, desligue "Allow new users to sign
   up". Só administradores criam contas, pelo site.
5. **Primeiro administrador:** em Authentication > Users, clique em Add user, informe o seu e-mail e
   uma senha e marque a confirmação automática do e-mail. O primeiro usuário vira administrador, então
   crie o seu antes de qualquer outro. O nome dele vem do e-mail; corrija depois no site, em Usuários.
6. **Chaves:** copie os três dados que a publicação pede. O endereço aparece no botão Connect, e as
   chaves, em Settings > API Keys.

| O que copiar | Como é | Onde vai |
| --- | --- | --- |
| Endereço do projeto | `https://` até `.supabase.co` | arquivo `wrangler.jsonc` |
| Chave pública | começa com `sb_publishable_` | arquivo `wrangler.jsonc` |
| Chave secreta | começa com `sb_secret_` | só no Cloudflare |

A chave secreta dá acesso a todos os dados. Não a escreva em arquivos nem envie por mensagem.

O próximo passo é [publicar o site](3-publicar.md).

## Conferir se deu certo

No Supabase, abra Table Editor:

- são dez tabelas, as da lista abaixo;
- `tags` tem cinco linhas: Culto, Santa Ceia, Reunião, Ensaio e Programa especial;
- `perfis` tem uma linha, a sua, com `papel` igual a `admin` e `ativo` igual a `true`.

## O que cada tabela guarda

| Tabela | Guarda |
| --- | --- |
| `perfis` | nome, e-mail, se é administrador, o que pode fazer em cada área e se está ativo |
| `eventos` | data, hora, título, tag, local, observações e a repetição |
| `tags` | nome e cor de cada tipo de evento |
| `escalas` | função, responsável e observações, dentro de um evento |
| `liturgia` | ordem, horário, momento, hino, música e responsável, dentro de um evento |
| `anuncios` | título, mensagem, destino e o período em que aparece |
| `aniversariantes` | nome, dia, mês, grupo e se deve ser anunciado |
| `visitantes` | data, nome, origem, contato e observações |
| `historico` | quem mudou o quê, e quando |
| `configuracoes` | as ligações com o Google Drive e com o Holyrics |

## Como o banco protege os dados

- Quem não entrou no site não lê nem grava nada.
- O banco confere a permissão em cada leitura e em cada gravação. Esconder um botão na tela é só
  aparência; quem decide é o banco.
- As senhas ficam no login do Supabase, embaralhadas. Nem o administrador consegue vê-las.
- `configuracoes` só é lida pelo servidor do site, e `historico`, só por administradores.

## Mudar o banco depois

Toda mudança é feita no `banco.sql`, e o arquivo inteiro é colado de novo no SQL Editor. Ele pode ser
executado quantas vezes for preciso, sem apagar dados. Atualize primeiro o banco e depois o site.

Neste computador não é preciso colar nada: o site aplica o arquivo sozinho cada vez que abre.

## Levar os dados deste computador para a internet

Faça isto antes de a equipe começar a usar. Restaurar troca tudo o que está no site da internet pelo
que está no arquivo; só os usuários ficam.

1. No site da internet, crie as pessoas com os mesmos usuários ou e-mails. As senhas não vão no
   backup, e o login igual mantém cada pessoa nas suas escalas.
2. No site deste computador, em Configurações, clique em Baixar backup.
3. No site da internet, em Configurações, clique em Restaurar e escolha o arquivo.

## Limites do plano grátis

| Limite | O que muda para nós |
| --- | --- |
| 500 MB de banco | Configurações mostra quanto já foi usado |
| Pausa depois de uma semana com pouco uso | O site faz uma consulta por dia para evitar isso. O Supabase avisa por e-mail antes, e o botão Resume project traz tudo de volta |
| Sem backup | O do Google Drive precisa ser ligado no site |

Conferido em 29/12/2026, nas páginas de [preços](https://supabase.com/pricing) e de
[pausa](https://supabase.com/docs/guides/platform/free-project-pausing) do Supabase.

## Se o único administrador esquecer a senha

No Supabase, abra SQL Editor e execute isto, com o e-mail dele e uma senha provisória. O site pede
outra quando ele entrar. Se ele entra com um usuário, como `ana.souza`, use `ana.souza@usuario.invalid`:
é assim que o banco guarda.

```sql
create extension if not exists pgcrypto with schema extensions;
with pessoa as (
  update auth.users set encrypted_password = extensions.crypt('SENHA PROVISÓRIA', extensions.gen_salt('bf'))
  where email = 'nome@exemplo.org' returning id
)
update public.perfis set trocar_senha = true where id in (select id from pessoa) returning nome;
```
