// Guarda no Google Drive os backups enviados pelo site da igreja.
const CHAVE = '{{chave}}';
const PASTA = 'Backups do site da igreja';
const DIAS = 90; // os arquivos mais antigos vão para a lixeira do Drive

function doPost(e) {
  if (e.parameter.chave !== CHAVE) return responder({ erro: 'chave' });
  const pasta = abrirPasta();
  const nome = e.parameter.nome;
  const limite = Date.now() - DIAS * 24 * 60 * 60 * 1000;
  const antigos = [];
  const arquivos = pasta.getFiles();
  while (arquivos.hasNext()) {
    const arquivo = arquivos.next();
    const doSite = /^backup-do-site-.*\.json$/.test(arquivo.getName());
    if (doSite && (arquivo.getName() === nome || arquivo.getDateCreated().getTime() < limite)) antigos.push(arquivo);
  }
  pasta.createFile(nome, e.postData.contents, 'application/json');
  antigos.forEach((arquivo) => arquivo.setTrashed(true));
  return responder({ pasta: pasta.getUrl() });
}

function abrirPasta() {
  const pastas = DriveApp.getFoldersByName(PASTA);
  while (pastas.hasNext()) {
    const pasta = pastas.next();
    if (!pasta.isTrashed()) return pasta;
  }
  return DriveApp.createFolder(PASTA);
}

function responder(dados) {
  return ContentService.createTextOutput(JSON.stringify(dados)).setMimeType(ContentService.MimeType.JSON);
}
