# Testes do site da igreja

Roda o site sem criar nada em contas reais, com uma igreja inventada. Precisa de Linux,
Node.js 22, PostgreSQL 16 e Google Chrome, com a pasta `site-igreja` ao lado desta.

```
./ambiente.sh subir      # abre o site em http://localhost:8787
node dados.mjs           # inclui os dados de exemplo
npm test                 # testa tudo, em cerca de um minuto
./ambiente.sh parar
```

Os mesmos testes no site local, sem PostgreSQL:

```
./ambiente.sh local      # abre um site local vazio em http://localhost:8790
LOCAL=1 node dados.mjs
LOCAL=1 npm test
```

Entre com `gabriel@exemplo.org` e a senha `senha-teste`. As outras pessoas estão em `dados.mjs`.
Depois de mudar o site, `./ambiente.sh copiar` leva a mudança para o ambiente aberto.
Se mudar o `banco.sql`, suba o ambiente de novo.

## O que é de verdade e o que é simulado

- **De verdade:** o login do Supabase (supabase/auth), a API de dados dele (PostgREST), o
  PostgreSQL com o `banco.sql` e o servidor local do Cloudflare (wrangler dev).
- **Simulado:** a porta de entrada do Supabase, em `gateway.mjs`, e os vizinhos, em
  `vizinhos.mjs`: o Google, que roda o código de verdade do backup, e o Holyrics.
- **Não testado aqui:** as contas reais, os limites do plano grátis e o Holyrics de verdade.

## Arquivos

| Arquivo | Para quê |
| --- | --- |
| `testes/` | Regras, usuários, programação, listas, início, navegação, configurações, site local e demonstração. |
| `testes/permissoes.test.mjs` | Cada permissão sozinha em todas as telas, e o que acontece quando ela sai com a tela aberta. |
| `testes/codigo.test.mjs` | Código escrito nos campos aparece como texto, sem rodar na tela de um administrador. |
| `testes/sozinho/matriz.test.mjs` | Todas as combinações de criar, editar e excluir, em cada área, direto no banco e no servidor. |
| `testes/sozinho/restaurar.test.mjs` | Restaurar backup. Troca todos os dados; por isso, o que está em `sozinho/` roda depois dos outros, um por vez. |
| `testes/guia.test.mjs` | O `Guia do site.html` está igual aos textos da pasta `documentos`. |
| `guia.mjs` | Monta o `Guia do site.html` com esses textos: `npm run guia`. |
| `fotos.mjs` | Fotografa todas as telas e janelas: `node fotos.mjs [pasta] [filtro]`. |
| `demonstracao/` | O mesmo site com um Supabase de mentira dentro da página: `npm run demonstracao`. |
