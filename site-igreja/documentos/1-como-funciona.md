# Como o site funciona

O site junta em um só lugar a programação da igreja: agenda, escalas, liturgia, anúncios,
aniversariantes e visitantes. Cada pessoa entra com o próprio login, vê todas as áreas e muda só o
que o administrador liberou.

## Onde cada parte fica

O site da equipe está em [vitoria.asdmr.workers.dev](https://vitoria.asdmr.workers.dev). O mesmo site
também abre neste computador, para testar mudanças. Os dados dos dois são separados: o que é
cadastrado em um não aparece no outro.

| | Neste computador, para testar | Na internet, para a equipe |
| --- | --- | --- |
| Como abre | dois cliques em `Abrir o site.cmd` | pelo endereço do site |
| Quem usa | só quem está neste computador | toda a equipe, no celular ou no computador |
| Telas e servidor | Node.js | Cloudflare |
| Login e banco de dados | pasta `dados` | Supabase |
| Backup | pasta `backups` | Google Drive |
| Custo | nenhum | nenhum, nos planos grátis |

## Usar neste computador

Precisa do [Node.js](https://nodejs.org), versão 20 ou mais nova.

1. Dê dois cliques em `Abrir o site.cmd`. O navegador abre em `http://localhost:8787`.
2. Na primeira vez, crie o seu usuário. Ele é o administrador e cria os outros.
3. Deixe a janela preta aberta enquanto usa o site. Fechar a janela fecha o site.

Depois de uma atualização, uma faixa vermelha pode pedir para fechar a janela preta e abrir o site de
novo. Até lá, valem as regras antigas.

Não mexa na pasta `dados` com o site aberto.

## O caminho de uma informação

1. A pessoa entra com o usuário ou o e-mail dela e a senha.
2. A tela pede os dados ao banco, que confere quem é a pessoa e só responde se o acesso dela está ativo.
3. Para criar, editar ou excluir, o banco confere a permissão de novo, a cada gravação.
4. A mudança entra no histórico, com o nome de quem fez e o horário.
5. Antes do culto, o programa Preparar culto lê os hinos da liturgia e monta a playlist do Holyrics.

Criar usuários, fazer backup e ligar o Holyrics passam pelo servidor do site, porque usam a chave
secreta do banco. Essa chave nunca chega às telas.

## As áreas

| Área | O que tem |
| --- | --- |
| Início | O que vai acontecer na data ou no período escolhido, e se a pessoa está na escala |
| Agenda | Cultos, reuniões e programas do ano, com repetição e tags coloridas |
| Escalas | Quem serve em cada evento |
| Liturgia | A ordem de cada culto, com hinos, músicas e responsáveis |
| Anúncios | Avisos com data para começar e para terminar |
| Aniversariantes | Dia e mês de cada pessoa, que voltam a aparecer todo ano |
| Visitantes | Quem visitou a igreja, separado por ano |
| Minha conta | O que a pessoa pode fazer e a troca de senha |
| Usuários, Histórico e Configurações | Só para administradores |

- A escala e a liturgia são sempre de um evento da Agenda, então a data é cadastrada uma vez só. As
  duas podem ser montadas na página do evento ou nas abas Escalas e Liturgia.
- Escalas e Liturgia abrem nas próximas. Em Passadas ficam as que já aconteceram, da mais recente para a
  mais antiga. Em Escolher datas, dá para ver um dia, um período ou um mês inteiro.
- Quando a pessoa é escolhida na lista de nomes, o Início dela mostra "Você está na escala".
- Um momento da liturgia sem pessoa usa o nome de quem está na mesma função da escala. A Mensagem usa
  o Pregador.
- Corrigir o nome de um usuário corrige também as escalas e as liturgias dele.
- As tags do calendário mudam pelo próprio site, em Agenda > Editar tags.

## Quem pode o quê

Em cada área, o administrador marca se a pessoa pode criar, editar e excluir. As três opções são
separadas e começam desligadas.

- Quem não tem nada marcado vê todas as áreas, sem mudar nada.
- A permissão da Agenda vale também para as tags. O botão Editar tags só aparece para quem pode editar
  na Agenda, e criar uma tag pede a permissão de criar.
- Quem pode criar em Escalas ou em Liturgia monta a de um evento que já existe. Criar o evento pede a
  permissão de criar na Agenda.
- Quem pode excluir na Agenda apaga junto a escala e a liturgia do evento. O site avisa antes.
- Uma permissão retirada deixa de valer na hora, mesmo com a pessoa dentro do site. Os botões somem
  na próxima tela que ela abrir. Desativar um usuário corta o acesso dele do mesmo jeito.
- Só administradores cuidam de usuários, histórico, backup e Holyrics.

## Usuário ou e-mail

O site não envia e-mails, então ninguém precisa ter um. Ao criar a pessoa em Usuários, o site sugere um
usuário pelo nome, como `ana.souza`, e o administrador pode trocar por outro ou por um e-mail. A pessoa
entra só com o que está cadastrado. Para mudar depois, o administrador edita o usuário.

Ao criar a pessoa, o site mostra uma mensagem pronta para enviar a ela, com um link. Nele, a pessoa define
a própria senha e já entra. O link vale por 7 dias e uma vez só. Se vencer, crie outro em Usuários.

## Senha esquecida

| Quem esqueceu | O que fazer |
| --- | --- |
| Qualquer pessoa, quando há outro administrador | Em Usuários, ele toca no lápis da pessoa e em Redefinir senha. Pode mandar um link, em que ela escolhe outra senha, ou informar uma senha provisória, que o site pede para trocar na entrada |
| O único administrador, neste computador | Dois cliques em `Esqueci a senha.cmd` |
| O único administrador, na internet | [Um comando no Supabase](2-criar-o-banco.md#se-o-único-administrador-esquecer-a-senha) |

## Hinos no Holyrics

O Preparar culto usa a API local do Holyrics, que é grátis. A API pela internet é paga.

**Uma vez só, no computador do Holyrics:**

1. Confira se ele tem o Python, que o painel atual também usa.
2. No Holyrics, em Arquivo > Configurações > API Server, ligue o servidor e crie um token com as
   permissões SearchLyrics, GetLyricsPlaylist, RemoveFromLyricsPlaylist e AddLyricsToPlaylist. O
   token que o importador da planilha usa também serve.
3. No site, em Configurações > Holyrics, informe a porta e o token. No site deste computador, os dois
   já vêm do `config.json` do importador, se esse arquivo está na pasta de fora.
4. Confira se os hinos estão na biblioteca do Holyrics com três algarismos no título, como 013. As
   músicas são procuradas pelo nome.

**Antes de cada culto:**

1. Abra o Holyrics. Se usa o site deste computador, abra também o site.
2. Dê dois cliques em `Preparar culto.cmd`. Ele troca a playlist de letras pelos hinos e músicas do
   próximo dia que tem algum no site, a começar por hoje.
3. Veja na janela se faltou algum. O que faltou aparece também em Configurações.

O programa fica nesta pasta depois que o site abre uma vez. No site da internet, ele é baixado em
Configurações > Holyrics e leva uma chave do site. Se o arquivo parar em outras mãos, abra "Mudar a
ligação", use "Bloquear os programas já baixados" e baixe de novo.

Anúncios, aniversariantes e visitantes ainda vão para o telão pela planilha e pelo painel atual.

## Backup

- **Neste computador:** a pasta `backups` recebe um arquivo por dia, refeito quando algo muda. Em
  Configurações dá para trocar a pasta por outra, como a de um pendrive.
- **Na internet:** o Google Drive recebe um arquivo todo dia, às 6h, na pasta "Backups do site da
  igreja". O Preparar culto também pode guardar uma cópia no computador da mídia.
- **Restaurar:** em Configurações, o site volta a ser como no arquivo. Os usuários não mudam. Antes, o
  site baixa uma cópia do que tem no momento.

Cada lugar guarda os últimos 90 dias. O arquivo tem tudo o que a equipe cadastra; senhas, chaves e
histórico ficam de fora. Depois de sete dias sem backup, o menu do administrador mostra um ponto
vermelho.
