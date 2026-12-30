# O que falta fazer

O site está no ar em [vitoria.asdmr.workers.dev](https://vitoria.asdmr.workers.dev). Falta ligar
o backup, criar os usuários, trazer os dados e testar com o Holyrics da igreja.

Situação em 30/12/2026:

| Parte | Situação | Observação |
| --- | --- | --- |
| Site e banco na internet | Pronto | No Cloudflare e no Supabase, nos planos grátis |
| Login, usuários e permissões | Falta testar | Só o administrador entrou até agora. Falta entrar com um membro |
| Agenda, escalas e liturgia | Pronto | Testado no site publicado |
| Anúncios, aniversariantes e visitantes | Pronto | Testado no site publicado |
| Histórico | Pronto | Testado no site publicado |
| Backup da internet | Falta ligar | Sem ele, não há cópia dos dados da internet |
| Hinos no Holyrics | Falta testar | Funcionou em 30/12, do site da internet até o Holyrics deste computador. Falta no computador da mídia da igreja |
| Dados da planilha no site | Falta passar | |
| Anúncios, aniversariantes e visitantes no telão | Falta fazer | Hoje vão pela planilha |

## 1. Terminar a parte da internet

| O que fazer | Quem |
| --- | --- |
| Ligar o backup em Configurações > Backup | administrador |
| Trocar o próprio nome em Usuários. Ele veio do e-mail e aparece no Início e no Histórico | administrador |
| Criar um segundo administrador | administrador |
| Criar os usuários e marcar o que cada um pode criar, editar e excluir | administrador |
| Entrar com um membro sem permissão e conferir que ele vê tudo e não muda nada | administrador |
| Apagar os registros de demonstração, que têm "Modelo" ou "(modelo)" no nome | administrador |

## 2. Ligar o Holyrics

| O que fazer | Quem |
| --- | --- |
| Baixar o Preparar culto no computador da mídia da igreja | administrador |
| Se o Holyrics de lá tiver outro token, trocar em Configurações > Holyrics | administrador |
| Pôr um hino na liturgia de um evento próximo, abrir o Holyrics e testar | administrador |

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
- Tirar do `banco.sql` o trecho que converte as permissões antigas, depois que o site deste computador
  abrir de novo.

## Decisões em aberto

| Decisão | Sugestão |
| --- | --- |
| Conta do Supabase e do Cloudflare | Hoje são as do administrador. O melhor é a igreja ter acesso, para não depender de uma pessoa só |
| Onde guardar o backup da internet | No Google Drive da igreja, porque funciona sozinho |
| Quem serão os administradores | Duas pessoas, para uma ajudar a outra quando esquecer a senha |
| Quem vê o contato dos visitantes | Hoje, toda a equipe. Dá para limitar a quem cuida da área |

## O que só foi testado em simulação

Estes pontos passaram nos testes com programas simulados. Vale conferir cada um na primeira vez de
verdade:

- o Holyrics da igreja;
- o backup no Google Drive;
- o site em um celular de verdade. No tamanho de celular, no computador, todas as telas couberam;
- restaurar um backup e o serviço diário das 6h, no site da internet;
- no Windows, o botão "Abrir a pasta" e o `Esqueci a senha.cmd`.
