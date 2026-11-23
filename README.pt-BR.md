# NestTrack

[English](README.md) | **Português**

NestTrack é um projeto de Senior Design (CIS4914) orientado pelo Dr. Ethan White.

É uma ferramenta para revisar séries temporais de imagens de drone das colônias de aves dos Everglades. O anotador abre um ponto, percorre todas as datas de voo da temporada, vê as caixas previstas pelo modelo e marca o que realmente é uma ave ou um ninho. O objetivo é gerar dados rotulados mais limpos para as análises e modelos futuros do laboratório.

## Equipe

- Jolina Jasperson
- Noel Mendez
- Alvaro Flores
- Yi Su

## Como as partes se conectam

```
Navegador  ──>  App React (localhost:5173)  ──>  API Flask (localhost:5000)  ──>  Dropbox (pasta "Nest Track")
```

- **App React** (`react/`): a interface do anotador. Feita com React Router, Vite e Tailwind.
- **API Flask** (`api/`): lista as sequências, entrega os dados de cada sequência, gera os links das imagens e salva as anotações.
- **Dropbox**: guarda as sequências e as imagens numa pasta compartilhada da conta de Dropbox do NestTrack. A API passa a acessá-la depois que alguém clica em **Connect Dropbox** no app.

Você roda dois servidores na sua máquina, a API e o app React, cada um no seu próprio terminal.

---

## Primeiros passos

Na primeira vez, siga os passos em ordem. Todos os comandos rodam na **raiz do repositório** (a pasta `NestTrack` que contém `api/` e `react/`), a não ser que o passo diga o contrário.

Os comandos aparecem para **Windows PowerShell** e para **macOS / Linux**. Quando são iguais, aparece um só.

### Passo 1. Instale as ferramentas

Você precisa de três coisas. Primeiro confira se já as tem.

| Ferramenta | Versão | Como conferir |
|---|---|---|
| Git | qualquer uma recente | `git --version` |
| Python | **3.12** (veja `.python-version`) | `python --version` |
| Node.js | **22.22 ou mais nova** | `node --version` |

Se faltar alguma, ou se for antiga demais:

- **Git**: https://git-scm.com/downloads
- **Python 3.12**: https://www.python.org/downloads/. No Windows, marque **"Add python.exe to PATH"** no instalador.
- **Node.js**: use um gerenciador de versões, assim você pode trocar de versão depois.
  - Windows: instale o [nvm-windows](https://github.com/coreybutler/nvm-windows/releases) e depois rode `nvm install 22` e `nvm use 22`.
  - macOS / Linux: instale o [nvm](https://github.com/nvm-sh/nvm) e depois rode `nvm install 22` e `nvm use 22`.

> O React Router exige Node **22.22.0 ou mais novo**. Um Node 22 mais antigo (como o 22.14) mostra um aviso e o app pode não carregar. Rode `nvm install 22` de novo para pegar o 22.x mais recente.

Feche e abra o terminal de novo depois de instalar qualquer coisa, para ele enxergar o novo `PATH`.

### Passo 2. Baixe o código

```bash
git clone https://github.com/JolinaJ/NestTrack.git
cd NestTrack
```

Se você já clonou, só atualize:

```bash
git checkout main
git pull
```

### Passo 3. Prepare o ambiente Python (API)

Um ambiente virtual ("venv") mantém os pacotes Python deste projeto separados do resto da sua máquina. Ele fica em `api/venv/`, que está no gitignore.

**3a. Crie o venv.** Só precisa fazer isso uma vez.

Windows PowerShell:
```powershell
python -m venv api/venv
```

macOS / Linux:
```bash
python3 -m venv api/venv
```

**3b. Ative o venv.** Faça isso toda vez que abrir um terminal novo para a API.

Windows PowerShell:
```powershell
api\venv\Scripts\Activate.ps1
```

macOS / Linux:
```bash
source api/venv/bin/activate
```

O prompt agora começa com `(venv)`. É assim que você sabe que ele está ativo.

> **Windows: apareceu "running scripts is disabled on this system"?** Rode isto uma vez e tente ativar de novo:
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
> ```

**3c. Instale os pacotes.**

```bash
pip install -r api/requirements-dev.txt
pip install -r api/requirements-import.txt
```

A primeira linha instala o Flask, o SDK do Dropbox e o pytest. A segunda instala as bibliotecas usadas na importação dos dados do laboratório (rasterio, Pillow). Na primeira vez leva um ou dois minutos.

**3d. Confira se funcionou.**

```bash
python -c "import flask, dropbox, rasterio; print('ok')"
```

Deve aparecer `ok`.

### Passo 4. Crie o seu arquivo `api/.env`

A API lê as configurações e os segredos do arquivo `api/.env`. Esse arquivo está **no gitignore e nunca vai para o repositório**, então cada pessoa cria o seu a partir do modelo.

**4a. Copie o modelo.**

Windows PowerShell:
```powershell
Copy-Item api/.env.example api/.env
```

macOS / Linux:
```bash
cp api/.env.example api/.env
```

**4b. Preencha os valores.** Abra `api/.env` no seu editor. Ele fica assim:

```
DROPBOX_APP_KEY=your_app_key_here
DROPBOX_APP_SECRET=your_app_secret_here
DROPBOX_SCOPED_FOLDER=Nest Track
DROPBOX_REDIRECT_URI=http://localhost:5000/auth/dropbox/callback
FRONTEND_ORIGIN=http://localhost:5173
FLASK_SECRET_KEY=change_me
```

| Chave | O que colocar | De onde vem |
|---|---|---|
| `DROPBOX_APP_KEY` | A chave do app do Dropbox | Peça ao Alvaro. Ele manda em particular |
| `DROPBOX_APP_SECRET` | O segredo do app do Dropbox | Igual ao de cima |
| `FLASK_SECRET_KEY` | Um texto aleatório e longo | Gere o seu, veja o 4c |
| `DROPBOX_SCOPED_FOLDER` | Deixe como `Nest Track` | |
| `DROPBOX_REDIRECT_URI` | Deixe como está para desenvolvimento local | |
| `FRONTEND_ORIGIN` | Deixe como está para desenvolvimento local | |

**4c. Gere a sua `FLASK_SECRET_KEY`.** Com o venv ativo:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Copie o texto que aparecer no lugar de `change_me`. Cada pessoa da equipe usa a sua. Ela assina o cookie que protege o login do Dropbox, então só precisa ser aleatória e privada.

> Nunca cole o `api/.env` no Discord, num PR ou numa issue. Se algum segredo vazar, avise o Alvaro para ele ser trocado.

### Passo 5. Inicie a API

Num terminal com o venv ativo (passo 3b), na raiz do repositório:

```bash
flask --app api/app.py run --port 5000 --debug
```

Deve aparecer:

```
 * Running on http://127.0.0.1:5000
 * Debugger is active!
```

O `--debug` reinicia o servidor sempre que você salva um arquivo Python. **Deixe esse terminal aberto**: fechá-lo para a API.

Teste no navegador: abra http://localhost:5000/api/dropbox/status. Deve aparecer:

```json
{"account": null, "connected": false}
```

`connected: false` é o esperado. Você conecta o Dropbox no passo 7.

### Passo 6. Inicie o app React

Abra um **segundo** terminal e entre na pasta `react`:

```bash
cd react
npm install
npm run dev
```

- `npm install` baixa os pacotes do frontend para `react/node_modules/`. Rode na primeira vez e de novo sempre que o `react/package.json` mudar.
- `npm run dev` inicia o servidor de desenvolvimento. Deve aparecer:

```
  ➜  Local:   http://localhost:5173/
```

Deixe esse terminal aberto também.

### Passo 7. Abra o app e conecte o Dropbox

1. Acesse **http://localhost:5173/annotate**.
2. A barra lateral mostra um botão azul **Connect Dropbox**. Clique nele.
3. Abre uma janela pop-up na página de login do Dropbox. Entre com a **conta de Dropbox do NestTrack** (peça o login ao Alvaro). Não use o seu Dropbox pessoal.
4. Clique em **Allow** (ou **Permitir**, se o Dropbox estiver em português).
5. O pop-up fecha sozinho. A barra lateral passa a mostrar **NestTrack Project** e a lista de sequências em **Sequences/sites**.

Você só faz isso uma vez por máquina. A conexão continua valendo depois de reiniciar.

### Passo 8. Use o app

- Clique numa sequência da barra lateral, como `6thBridge_2023_10`. Abre a imagem da primeira data de voo, com a **Timeline** de todas as datas na parte de baixo.
- **Trocar de data**: clique numa data da timeline, use os botões **‹** / **›** nas pontas dela, ou aperte **←** / **→**. **Home** e **End** pulam para a primeira e a última data.
- **Selecionar várias datas**: **Shift**+clique seleciona um intervalo, **Ctrl**+clique adiciona ou remove uma data. O **×** no topo da timeline limpa a seleção.
- **Zoom e movimento**: use a roda do mouse ou os botões **+** / **−** (ou **↑** / **↓**) para dar zoom, e arraste para mover a imagem. O botão de mira embaixo deles centraliza a imagem de novo.
- **Esconder painéis**: os botões **Sequences** e **Timeline** no topo mostram ou escondem a barra lateral e a timeline.
- Na timeline, os números em vermelho são as caixas previstas pelo modelo naquela data, e os em rosa são as anotações salvas.

Pronto. O NestTrack está rodando.

---

## Uso no dia a dia

Com tudo configurado, para começar a trabalhar você abre dois terminais:

**Terminal 1, a API** (na raiz do repositório):

Windows PowerShell:
```powershell
api\venv\Scripts\Activate.ps1
flask --app api/app.py run --port 5000 --debug
```

macOS / Linux:
```bash
source api/venv/bin/activate
flask --app api/app.py run --port 5000 --debug
```

**Terminal 2, o app React:**

```bash
cd react
npm run dev
```

Depois abra http://localhost:5173/annotate.

Para parar qualquer um dos servidores, aperte **Ctrl+C** no terminal dele.

### Depois de puxar mudanças novas

As mudanças dos colegas podem adicionar pacotes. Depois de um `git pull`, rode as duas instalações de novo. Se nada mudou, elas terminam rápido.

```bash
pip install -r api/requirements-dev.txt -r api/requirements-import.txt   # venv ativo, na raiz do repositório
cd react && npm install
```

Compare também o `api/.env.example` com o seu `api/.env`. Se o modelo ganhou uma chave nova, adicione no seu.

## Rodando num servidor

Num servidor ele roda como um único processo: o Flask serve a página pronta e a API juntas, então não há um segundo servidor nem Node para rodar.

A página pronta fica versionada em `react/build/client`, então um clone novo já vem com ela. Você só reconstrói quando o front-end muda (precisa do Node, veja o passo 1):

```bash
cd react
npm install
npm run build
```

Configure o `api/.env` como no passo 4, mais as chaves só de servidor no fim do `api/.env.example`: `NESTTRACK_PASSWORD` para o login compartilhado, e `FRONTEND_ORIGIN` e `DROPBOX_REDIRECT_URI` apontando para o endereço do próprio servidor. Depois, dentro de `api/`:

```bash
pip install -r requirements.txt
python serve.py
```

Ele escuta na porta 8000 (mude com `PORT`). Todo mundo entra uma vez com a senha compartilhada. Atrás de https com nginx ou Apache, defina também `SECURE_COOKIES=1` e `TRUST_PROXY=1` para que os logins e o redirecionamento do Dropbox usem o endereço real.

## Rodando os testes

Os testes da API ficam em `tests/`. Eles simulam o Dropbox, então não precisam de conexão nem de `.env`. Com o venv ativo, na raiz do repositório:

```bash
python -m pytest
```

Todos os testes devem passar, algo como `18 passed`.

Para checar o TypeScript do frontend:

```bash
cd react
npm run typecheck
```

## Resolução de problemas

| O que aparece | Por quê | Como resolver |
|---|---|---|
| `Node v22.x detected. react-router requires a Node version greater than 22.22.0` | O Node está antigo demais | `nvm install 22`, depois `nvm use 22`, depois reabra o terminal |
| `Cannot GET /` em localhost:5173 | O servidor de desenvolvimento não terminou de iniciar, comum logo depois de trocar a versão do Node | Aperte Ctrl+C no terminal do React e rode `npm run dev` de novo |
| `ModuleNotFoundError: No module named 'flask'` (ou `dropbox`, `rasterio`, `pytest`...) | O venv não está ativo, ou faltam pacotes | Ative o venv (passo 3b) e rode `pip install -r api/requirements-dev.txt` |
| `KeyError: 'DROPBOX_APP_KEY'` ou `KeyError: 'FLASK_SECRET_KEY'` ao iniciar a API | O `api/.env` não existe ou essa chave está vazia | Faça o passo 4. Confira se o arquivo é `api/.env` e não `api/.env.txt` |
| `py` / `python` não é reconhecido (Windows) | O Python não está no `PATH` | Reinstale o Python com "Add python.exe to PATH" marcado, ou use o caminho completo, por exemplo `$env:LOCALAPPDATA\Programs\Python\Python312\python.exe` |
| `running scripts is disabled on this system` ao ativar o venv | Política de execução do PowerShell | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| A barra lateral diz **Connect Dropbox to load sequences** | Esta máquina ainda não conectou, ou a conexão foi revogada | Clique em **Connect Dropbox** (passo 7) |
| Clicar em **Connect Dropbox** não faz nada | O navegador bloqueou o pop-up | Permita pop-ups para `localhost:5173` e clique de novo |
| O pop-up diz **Dropbox authorization failed** | Geralmente é um link de login velho ou reutilizado | Feche o pop-up e clique em **Connect Dropbox** de novo |
| O Dropbox mostra o erro "invalid redirect_uri" | O `DROPBOX_REDIRECT_URI` não bate com o que está cadastrado no App Console do Dropbox | Use exatamente `http://localhost:5000/auth/dropbox/callback`. O dono do app cadastra URLs novas no App Console em Settings, OAuth 2, Redirect URIs |
| A barra lateral está vazia e o console do navegador mostra um erro de CORS | O app React não está no `FRONTEND_ORIGIN` | Abra o app exatamente em `http://localhost:5173`, não em `127.0.0.1:5173` |
| `Address already in use` / porta 5000 ou 5173 ocupada | Um servidor antigo ainda está rodando | Aperte Ctrl+C no terminal dele. No macOS, o AirPlay Receiver usa a porta 5000: desligue em Ajustes do Sistema, Geral, AirDrop e Handoff |
| Não consegue apagar ou recriar o `api/venv` no Windows ("access denied") | A API ainda está rodando e segurando os arquivos | Pare a API com Ctrl+C antes |
| O `curl` no PowerShell se comporta de um jeito estranho | No PowerShell, `curl` é um apelido para `Invoke-WebRequest` | Use `curl.exe` |

---

## IDs das sequências

Uma sequência é um ponto observado ao longo dos voos de uma temporada. O ID dela é `{site}_{year}_{sample_id}`, como `Joule_2026_7`.

Não inventamos isso. O laboratório já numera esses pontos. O app Shiny antigo deles (`weecology/EvergladesTools`, branch `exp-nest-detect-imagery`) tem um CSV de amostras em `App/Zooniverse/experiments/nest_detector_imagery_sample_locations.csv`. Para cada local e ano, ele mistura ninhos detectados com aves vistas só uma vez, embaralha e numera de 1 a N no `sample_id`. Depois que um local-ano é gravado, ele nunca é renumerado, então os IDs são estáveis.

- `site` é a grafia do laboratório, só letras e números: `Joule`, `JetportSouth`, `6thBridge`. Sem underline, porque é por ele que separamos as partes.
- `year` tem quatro dígitos.
- `sample_id` é o número que o laboratório deu ao ponto dentro daquele local-ano.
- Os recortes de amostra do Henry ainda não têm `sample_id`, então o número do conjunto de recortes entra no lugar: os recortes `birds10` de 6thBridge viram `6thBridge_2023_10`. O campo `source.crop_set` do arquivo diz de onde veio.

O ID precisa casar com `^[A-Za-z0-9]+_\d{4}_\d+$` (definido em `api/naming.py`). Cada sequência é uma pasta com esse nome dentro da pasta `Nest Track` do Dropbox, e os dados ficam em `<sequence_id>/sequence.json`. O `sequence_id` dentro do arquivo precisa ser igual ao nome da pasta, senão a API responde 404.

Cada arquivo de sequência tem um bloco `source` dizendo de onde ele veio: a linha de amostra do laboratório para um ponto real, ou o conjunto e a pasta de recortes no caso dos recortes do Henry. Ele deixa de fora `known_nest` e `num_obs` de propósito. Esses campos dizem se o ponto é um ninho ou um controle, que é justamente a pergunta feita ao anotador, e a API manda o arquivo inteiro para o navegador. O gabarito fica num lugar que a API nunca entrega.

## Organização no Dropbox

```
Nest Track/                     # DROPBOX_SCOPED_FOLDER
├── 6thBridge_2023_10/          # uma pasta por ID de sequência
│   ├── sequence.json           # frames, datas de voo, caixas do modelo
│   ├── crops/                  # um JPEG por data de voo
│   │   └── 6thBridge_02_17_2023__same_area.jpg
│   └── annotations/            # um arquivo por salvamento, criada no primeiro salvamento
│       └── 20261115T235124683000Z.json
├── 6thBridge_2023_30/
│   └── ...
└── _raw/                       # dados brutos do laboratório; pastas que começam com _ são ignoradas pela API
```

As imagens nunca passam pelo Flask. `/crops/<sequence_id>/<file>.jpg` redireciona o navegador para um link temporário de download do Dropbox (válido por cerca de 4 horas), e o navegador baixa a imagem direto do Dropbox.

A pasta `data/` do repositório guarda cópias locais antigas dos arquivos de sequência e um exemplo de anotação salva. A API lê as sequências do Dropbox, não de `data/`.

## Anotações salvas

O que o anotador salva fica separado do material de partida. `GET /api/sequences/<id>` só entrega os frames e as caixas do modelo. O trabalho do anotador passa por duas rotas:

- `POST /api/sequences/<id>/annotations` recebe um salvamento e grava no Dropbox em `<id>/annotations/<timestamp utc>.json`. Cada envio cria um arquivo novo, então duas pessoas trabalhando no mesmo ponto nunca sobrescrevem uma à outra. Um salvamento que não segue o formato abaixo recebe 400 com um `error` dizendo o que está errado.
- `GET /api/sequences/<id>/annotations` devolve o mais recente desses arquivos, ou 204 sem corpo quando ninguém salvou nada ainda.

Os salvamentos vão para o Dropbox, junto com os crops da sequência (veja "Organização no Dropbox" acima), então todo mundo vê os mesmos salvamentos, não importa em qual computador a API está rodando. Nada é gravado localmente. `data/examples/6thBridge_2023_10.annotation.json` é um exemplo completo de salvamento.

No app, **Save** envia as caixas da tela como um novo salvamento e mostra se deu certo. **Model boxes** liga e desliga as caixas do modelo (ligadas por padrão), e o salvamento registra isso em `pre_labels_shown`. Abrir uma sequência carrega o salvamento mais recente. Se você tentar sair da página ou abrir outra sequência com edições não salvas, o app pergunta antes.

Um salvamento fica assim:

```json
{
  "schema_version": "0.2.0",
  "sequence_id": "6thBridge_2023_10",
  "session": {
    "annotator": "briar",
    "opened_at": "2026-10-21T19:00:00Z",
    "submitted_at": "2026-10-21T19:04:30Z",
    "pre_labels_shown": true
  },
  "frames": [
    {
      "frame_index": 1,
      "annotations": [
        {
          "annotation_id": "ann-1-0",
          "track_id": "trk-1",
          "from_prediction": "pred-1-2",
          "action": "accepted",
          "label": "bird",
          "box_pct": {"x": 91.689, "y": 66.359, "width": 2.902, "height": 2.902},
          "note": "Great Egret"
        }
      ]
    }
  ]
}
```

- `sequence_id` precisa ser igual ao da URL.
- `session` diz quem fez e quando. `opened_at` e `submitted_at` estão em ISO 8601, em UTC, para podermos comparar com os horários de cada foto do laboratório. `pre_labels_shown` diz se as caixas do modelo estavam na tela. A validação às cegas roda com elas desligadas. `annotator` é opcional, já que não existem contas de usuário.
- `frames` tem uma entrada por data de voo que o anotador mexeu, identificada pelo `frame_index` do arquivo da sequência. Deixe de fora uma data que ele nem olhou. Uma lista `annotations` vazia quer dizer que ele olhou e não havia nada para marcar.
- Cada caixa é uma anotação:
  - `label` é `bird` (ave) ou `nest` (ninho). Foi só isso que o laboratório pediu em 25 de setembro.
  - `species` é opcional: uma das espécies do Label Studio do laboratório (`SPECIES` em `react/app/config/settings.ts`), ou `null`. Ovos e qualquer outra coisa vão em `note`.
  - `action` é `accepted` (uma caixa do modelo que ele aprovou), `rejected` (uma caixa do modelo que ele recusou) ou `added` (uma caixa que ele desenhou). As caixas recusadas continuam no salvamento, para o laboratório ver onde o modelo errou.
  - `from_prediction` é o `prediction_id` da caixa do modelo de onde a anotação veio, e precisa existir naquele frame. É `null` quando a ação é `added`.
  - `box_pct` é onde a caixa ficou, em porcentagem da imagem como em todo o resto. Numa caixa aceita, pode ser diferente da do modelo se o anotador a moveu.
  - `track_id` liga a mesma ave ou o mesmo ninho entre datas diferentes. Caixas com o mesmo `track_id` são a mesma coisa. `null` quer dizer sem ligação.
  - `note` é texto livre e pode ficar vazio.

Para testar, na raiz do repositório, com a API rodando e o Dropbox conectado (no Windows, use `curl.exe`):

```
curl -i -X POST -H "Content-Type: application/json" --data @data/examples/6thBridge_2023_10.annotation.json http://127.0.0.1:5000/api/sequences/6thBridge_2023_10/annotations
curl -i http://127.0.0.1:5000/api/sequences/6thBridge_2023_10/annotations
```

O primeiro responde 201 e o nome do arquivo novo. O segundo devolve esse arquivo. Abra `6thBridge_2023_10` no app e as caixas salvas aparecem em 22 de fevereiro e 1º de março.

## Adicionando dados do laboratório

Você só precisa disso para adicionar sequências **novas**. Para anotar no dia a dia, não.

As imagens reais vêm da pasta de Dropbox do Henry, `Nest_track_CIS4301`, com uma pasta por local. Cada pasta de local tem `birds10/geotiffs/` e `birds30/geotiffs/`, com um GeoTIFF por data de voo, e ao lado de cada uma uma pasta `birds10_predicts/` ou `birds30_predicts/` com um CSV das caixas do modelo por data, além de um `summary.csv`. Estudantes não têm acesso ao Dropbox da UF, então há uma cópia no OneDrive da UF da Jolina, e o link está no Discord da equipe.

1. Baixe um local e descompacte em `lab_data/` na raiz do repositório, para ficar, por exemplo, `lab_data/6thbridge/birds10/geotiffs/`.
2. Confira se a sua API já conectou ao Dropbox pelo menos uma vez (passo 7). A importação usa a mesma conexão.
3. Com o venv ativo, na raiz do repositório, rode um conjunto de recortes por vez:

   ```bash
   python scripts/import_crops.py lab_data/6thbridge birds10
   python scripts/import_crops.py lab_data/6thbridge birds30
   ```

Cada execução converte os GeoTIFFs em JPEGs, envia para `<sequence_id>/crops/` na pasta `Nest Track` do Dropbox e envia o `<sequence_id>/sequence.json`. Antes, ela confere o resultado com o `summary.csv` do laboratório e se recusa a enviar uma sequência que daria problema na API ou no app. Atualize o app e a sequência nova aparece na barra lateral.

`lab_data/` está no gitignore, então os arquivos do laboratório nunca vão para o repositório.

## Status

Em desenvolvimento ativo. Navegar pelas sequências, a timeline, o armazenamento no Dropbox e a API de salvar e carregar anotações já funcionam. Os próximos passos são o editor de anotações e a hospedagem.
