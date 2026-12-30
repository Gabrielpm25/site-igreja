@python -x "%~f0" || (if errorlevel 9009 (echo. & echo Instale o Python em python.org e abra de novo. & pause)) & exit /b
"""Preparar culto: deixa os hinos e as músicas do site prontos na playlist do Holyrics.

Com o Holyrics aberto, dê dois cliques neste arquivo. Ele faz tudo uma vez e termina.
O site preenche o endereço e a chave: Configurações > Holyrics.

A primeira linha é do Windows: abre o Python, que a pula e roda o resto. O erro 9009 é o de
quando o Windows não acha o Python.
"""
import json
import os
import re
import time
import unicodedata
from datetime import date, timedelta
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

SITE = "{{site}}"
CHAVE = "{{chave}}"

PERMISSOES = "SearchLyrics, GetLyricsPlaylist, RemoveFromLyricsPlaylist e AddLyricsToPlaylist"
DIAS_DE_BACKUP = 90  # os arquivos mais antigos são apagados da pasta
SEMANA = ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado", "Domingo"]


class Aviso(Exception):
    """Algo que a pessoa consegue resolver. O texto aparece na tela."""


def pedir(endereco, corpo=None, **cabecalhos):
    dados = None if corpo is None else json.dumps(corpo).encode("utf-8")
    cabecalhos = {"User-Agent": "PrepararCulto/1.0", "Content-Type": "application/json", **cabecalhos}
    with urlopen(Request(endereco, data=dados, headers=cabecalhos), timeout=60) as resposta:
        return resposta.read()


def motivo(erro):
    """O que veio escrito em uma resposta de erro."""
    try:
        return json.loads(erro.read().decode("utf-8"))
    except ValueError:
        return {}


def no_site(caminho, corpo=None):
    try:
        return pedir(SITE + caminho, corpo, Authorization="Bearer " + CHAVE)
    except HTTPError as erro:
        raise Aviso(motivo(erro).get("erro") or "O site não respondeu. Tente de novo em instantes.")
    except OSError:
        if "//localhost" in SITE:
            raise Aviso("O site não está aberto neste computador. Abra o site e tente de novo.")
        raise Aviso("Sem conexão com o site. Confira a internet deste computador.")


# ------------------------------------------------------------- Holyrics

class Holyrics:
    """O programa aberto neste computador, pela API local, que é grátis."""

    def __init__(self, porta, token):
        self.porta = porta
        self.token = token

    def pedir(self, acao, **dados):
        endereco = "http://127.0.0.1:{}/api/{}?token={}".format(self.porta, acao, quote(self.token))
        try:
            resposta = json.loads(pedir(endereco, dados).decode("utf-8"))
        except HTTPError as erro:
            resposta = motivo(erro)
        if resposta.get("status") == "ok":
            return resposta.get("data") or []
        if "invalid token" in str(resposta.get("error")):
            raise Aviso("O Holyrics não aceitou o token. Corrija no site, em Configurações > Holyrics.")
        raise Aviso(
            "O Holyrics não deixou usar {}.\n Nele, abra Arquivo > Configurações > API Server > gerenciar permissões\n"
            " e libere para o token: {}.".format(acao, PERMISSOES))

    def playlist(self):
        """A lista de letras. Se o Holyrics estiver fechado, espera ele abrir."""
        avisou = False
        while True:
            try:
                return self.pedir("GetLyricsPlaylist")
            except OSError:
                if not avisou:
                    print(" Abra o Holyrics. Este programa está esperando.")
                    print(" Se ele já está aberto, ligue o API Server na porta {}:".format(self.porta))
                    print(" Arquivo > Configurações > API Server.\n")
                    avisou = True
                time.sleep(3)


def simples(texto):
    """Sem acento, sem pontuação e em minúsculas, para comparar títulos."""
    sem_acento = (c for c in unicodedata.normalize("NFD", str(texto or "")) if not unicodedata.combining(c))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(sem_acento).lower()))


def procurar(holyrics, item):
    """Devolve a letra achada e se é com certeza a que foi pedida."""
    def buscar(texto):
        return holyrics.pedir("SearchLyrics", text=texto, title=True, artist=True, note=True,
                              lyrics=False, fields="id,title,artist,author,note")

    if item["hino"]:
        # Na biblioteca da igreja, o título do hino é o número com três algarismos: 001, 013, 500.
        numero = item["hino"].zfill(3)
        for letra in buscar(numero):
            iguais = any(simples(letra.get(campo)) == numero for campo in ("title", "artist", "author", "note"))
            if iguais or simples(letra.get("title")).startswith(numero + " "):
                return letra, True
        return None, False

    # "Ele Vem - Arautos do Rei" e "Ele Vem (Arautos do Rei)" também acham "Ele Vem".
    for titulo in dict.fromkeys([item["musica"], re.split(r"\s+[-–(]", item["musica"])[0]]):
        letras = buscar(titulo)
        for letra in letras:
            if simples(letra.get("title")) == simples(titulo):
                return letra, True
        if letras:
            return letras[0], False
    return None, False


def preparar_playlist(roteiro):
    """Procura tudo antes de mexer na playlist. Devolve o que o site guarda como resultado."""
    holyrics = Holyrics(roteiro["holyrics"]["porta"], roteiro["holyrics"]["token"])
    antes = holyrics.playlist()
    ids, conferir, faltam = [], [], []
    for culto in roteiro["cultos"]:
        print(" {:5}  {}".format(culto["hora"], culto["titulo"]))
        for item in culto["itens"]:
            pedido = "Hino " + item["hino"] if item["hino"] else item["musica"]
            if not pedido:
                faltam.append("{}, sem número ou nome no site".format(item["momento"]))
                situacao = "FALTA PREENCHER NO SITE"
                pedido = item["momento"]
            else:
                letra, certeza = procurar(holyrics, item)
                if letra is None:
                    faltam.append(pedido)
                    situacao = "NÃO ACHEI"
                else:
                    ids.append(str(letra["id"]))
                    situacao = "pronto"
                    if not certeza:
                        conferir.append("{}: entrou {}".format(pedido, letra["title"]))
                        situacao = "CONFIRA: entrou " + letra["title"]
            print("        {} {}".format((pedido + " ").ljust(34, "."), situacao))
        print()

    if ids:
        if antes:
            holyrics.pedir("RemoveFromLyricsPlaylist", indexes=list(range(len(antes) - 1, -1, -1)))
        for id_da_letra in ids:
            holyrics.pedir("AddLyricsToPlaylist", id=id_da_letra)
        # O Holyrics leva um instante para mostrar na lista o que acabou de entrar.
        for _ in range(20):
            if [str(letra.get("id")) for letra in holyrics.playlist()] == ids:
                break
            time.sleep(0.25)
        else:
            raise Aviso("A playlist do Holyrics não ficou igual ao site. Abra este programa de novo.")
    return {"data": roteiro["data"], "prontos": len(ids), "conferir": conferir, "faltam": faltam}


# --------------------------------------------------------------- Backup

def guardar_backup(pasta):
    os.makedirs(pasta, exist_ok=True)
    arquivo = os.path.join(pasta, "backup-do-site-{}.json".format(date.today()))
    conteudo = no_site("/api/programa/backup")
    with open(arquivo + ".parte", "wb") as saida:
        saida.write(conteudo)
    os.replace(arquivo + ".parte", arquivo)
    limite = "backup-do-site-{}.json".format(date.today() - timedelta(days=DIAS_DE_BACKUP))
    for nome in os.listdir(pasta):
        if re.fullmatch(r"backup-do-site-\d{4}-\d\d-\d\d\.json", nome) and nome < limite:
            os.remove(os.path.join(pasta, nome))


# ------------------------------------------------------------- Programa

def executar():
    os.environ.pop("SSLKEYLOGFILE", None)  # neste computador, esta configuração impede a conexão segura
    resultado = {}
    roteiro = json.loads(no_site("/api/programa").decode("utf-8"))
    try:
        if not roteiro["holyrics"]["token"]:
            raise Aviso("Falta o token do Holyrics. Cadastre no site, em Configurações > Holyrics.")
        if roteiro["cultos"]:
            dia = date.fromisoformat(roteiro["data"])
            print(" {}, {}\n".format(SEMANA[dia.weekday()], dia.strftime("%d/%m/%Y")))
            resultado = preparar_playlist(roteiro)
            print(" {} na playlist do Holyrics.".format(resultado["prontos"]))
            if resultado["faltam"]:
                print(" O que faltou: corrija no site ou cadastre no Holyrics, e abra este programa de novo.")
        else:
            print(" O site não tem hinos nem músicas para os próximos cultos. A playlist não mudou.")
    except Aviso as aviso:
        print(" " + str(aviso))
        resultado = {"erro": str(aviso)}

    if roteiro["pasta"]:
        try:
            guardar_backup(roteiro["pasta"])
            resultado["backup"] = True
            print("\n Backup guardado em {}".format(roteiro["pasta"]))
        except (Aviso, OSError) as erro:
            resultado["erro_no_backup"] = str(erro)
            print("\n O backup não foi guardado em {}: {}".format(roteiro["pasta"], erro))
    no_site("/api/programa", resultado)


if __name__ == "__main__":
    if os.name == "nt":
        os.system("title Preparar culto & color 1F & cls")
    print("\n PREPARAR CULTO")
    try:
        executar()
    except Aviso as aviso:
        print(" " + str(aviso))
    except Exception as erro:  # sem isto, a janela fecharia sem explicar
        print(" Algo deu errado. Mostre esta tela a quem cuida do site: {!r}".format(erro))
    input("\n Aperte Enter para fechar.")
