# O que falta fazer

O site está no ar em [vitoria.asdmr.workers.dev](https://vitoria.asdmr.workers.dev). Falta criar os
usuários, trazer os dados, ligar o backup e testar com o Holyrics da igreja.

Situação em 29/12/2026:

| Parte | Situação | Observação |
| --- | --- | --- |
| Login, usuários e permissões | Pronto | |
| Agenda, escalas e liturgia | Pronto | |
| Anúncios, aniversariantes e visitantes | Pronto | |
| Histórico, backup e restauração | Pronto | |
| Hinos no Holyrics | Falta testar | O programa está pronto. Falta usar com o Holyrics da igreja |
| Banco na internet | Pronto | No Supabase, no plano grátis |
| Site na internet | Pronto | No Cloudflare, no plano grátis |
| Backup da internet | Falta ligar | Sem ele, não há cópia dos dados da internet |
| Dados da planilha no site | Falta passar | |
| Anúncios, aniversariantes e visitantes no telão | Falta fazer | Hoje vão pela planilha |

## 1. Agora, neste computador

| O que fazer | Quem |
| --- | --- |
| Fechar a janela preta e abrir o site de novo, para valerem as permissões separadas | administrador |
| Em Usuários, conferir o que cada pessoa pode criar, editar e excluir | administrador |
| Pôr um hino na liturgia de um evento próximo, abrir o Holyrics e testar o Preparar culto | administrador |
| Anotar o que ainda precisa mudar nas telas | administrador |
| Fazer os ajustes e enviar a versão ao GitHub | quem programa |

## 2. Terminar a parte da internet

| O que fazer | Quem |
| --- | --- |
| Criar os usuários e restaurar o backup deste computador | administrador |
| Ligar o backup no Google Drive | administrador |
| Baixar o Preparar culto no computador do Holyrics e testar | administrador |

## 3. Começar a usar com a equipe

| O que fazer | Quem |
| --- | --- |
| Passar para o site a agenda do ano e os dados da planilha | quem programa, com o administrador conferindo |
| Fazer o treinamento | administrador |
| Usar em um culto, com o painel atual pronto como reserva | equipe |

## 4. Depois

- Levar anúncios, aniversariantes e visitantes do site para o Holyrics. Até lá, eles continuam
  precisando estar na planilha.
- Deixar de usar a planilha e o painel atual.
- Pôr o ícone do site na tela inicial do celular.
- Tirar do `banco.sql` o trecho que converte as permissões antigas, depois que este computador abrir com
  a versão nova.

## Decisões em aberto

| Decisão | Sugestão |
| --- | --- |
| Conta do Supabase e do Cloudflare | Hoje são as do administrador. O melhor é a igreja ter acesso, para não depender de uma pessoa só |
| Onde guardar o backup da internet | No Google Drive da igreja, porque funciona sozinho |
| Quem serão os administradores | Duas pessoas, para uma ajudar a outra quando esquecer a senha |
| Quem vê o contato dos visitantes | Hoje, toda a equipe. Dá para limitar antes de publicar |

## O que só foi testado em simulação

Estes pontos passaram nos testes com programas simulados. Vale conferir cada um na primeira vez de
verdade:

- o Holyrics da igreja;
- o backup no Google Drive;
- o site em um celular;
- no Windows, o botão "Abrir a pasta" e o `Esqueci a senha.cmd`.
