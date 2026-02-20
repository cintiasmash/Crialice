# Manual do usuário: Usar o Cursor com o plugin no Figma

Este manual explica **passo a passo** como configurar e usar a conexão entre o **Cursor** (editor onde você conversa com a IA) e o **Figma** (onde você desenha), usando o plugin **Crialice Assistant**. Não é preciso ser expert em tecnologia: basta seguir a ordem dos tópicos.

---

## O que você vai conseguir fazer

Depois de configurar tudo, você poderá **pedir coisas no chat do Cursor** e elas acontecerem **direto no seu arquivo do Figma**. Por exemplo:

- “Aplica rename na página atual”
- “Verifica se o Figma está conectado”
- “Cria um layout em frame na página atual”

Ou seja: você fala no Cursor e o Figma obedece, desde que o plugin esteja aberto e conectado.

---

## O que é cada coisa (em poucas palavras)

| Nome | O que é |
|------|--------|
| **Cursor** | O programa onde você escreve código e conversa com a IA pelo chat. |
| **Figma** | O programa onde você desenha telas e interfaces (o app Figma Desktop, não o navegador). |
| **Plugin** | Um “complemento” que roda dentro do Figma e adiciona funções (no nosso caso, o Crialice Assistant). |
| **MCP** | A “ponte” que permite o Cursor falar com o Figma. Nosso MCP se chama **crialice-mcp** e fica na pasta do projeto. |
| **Conectar ao Cursor** | Botão dentro do plugin no Figma que liga o plugin ao Cursor. Sem clicar nele, o Cursor não consegue mandar comandos. |

---

## O que você precisa ter antes de começar

1. **Cursor** instalado no seu computador.
2. **Figma Desktop** instalado (o aplicativo do Figma, não usar só no navegador).
3. **Node.js** instalado (versão 18 ou mais nova).  
   - Se não tiver: vá em [nodejs.org](https://nodejs.org), baixe a versão “LTS” e instale.  
   - Para conferir: abra o **Terminal** (no Mac: Procura por “Terminal”), digite `node --version` e aperte Enter. Deve aparecer algo como `v18.x.x` ou `v20.x.x`.
4. **A pasta do projeto Crialice** no seu computador (por exemplo em `Desktop/Crialice`), com as pastas `figma-assistant` e `crialice-mcp`.

Se algo disso faltar, faça a instalação antes de seguir.

---

## Parte 1: Deixar o plugin pronto no Figma

### 1.1 Compilar o plugin (uma vez)

O plugin precisa ser “compilado” antes de usar no Figma.

1. Abra o **Terminal** (Mac: aplicativo Terminal).
2. Vá até a pasta do plugin. Exemplo (troque pelo seu nome de usuário e caminho):
   ```bash
   cd /Users/cintia/Desktop/Crialice/figma-assistant
   ```
3. Instale as dependências e compile:
   ```bash
   npm install
   npm run build
   ```
4. Quando terminar sem erros, o plugin está pronto.

### 1.2 Instalar o plugin no Figma

1. Abra o **Figma Desktop** (o app).
2. No menu do topo: **Plugins** → **Development** → **Import plugin from manifest…**
3. Na janela que abrir, navegue até a pasta do plugin e escolha o arquivo **manifest.json** (ele fica dentro da pasta `figma-assistant`).
4. Clique em **Abrir** (ou **Open**). O plugin passa a aparecer em **Plugins → Development** com o nome **Crialice Assistant**.

### 1.3 Abrir o plugin quando for usar

1. Abra o arquivo do Figma em que você quer que o Cursor atue.
2. No menu: **Plugins** → **Development** → **Crialice Assistant** (ou **Open Assistant**).
3. Abre um painel do plugin com abas: **Comandos**, **Histórico**, **Protótipo**.

O plugin em si já pode ser usado normalmente por aí (comandos, histórico, protótipo). A parte abaixo é para **ligar** esse plugin ao Cursor.

---

## Parte 2: Deixar o MCP pronto para o Cursor

O MCP é um pequeno “servidor” que fica na pasta `crialice-mcp` do projeto. O Cursor vai usá-lo para falar com o Figma.

### 2.1 Compilar o MCP (uma vez)

1. Abra o **Terminal**.
2. Vá até a pasta do MCP. Exemplo:
   ```bash
   cd /Users/cintia/Desktop/Crialice/crialice-mcp
   ```
3. Rode:
   ```bash
   npm install
   npm run build
   ```
4. Quando terminar sem erros, o MCP está pronto.

### 2.2 Descobrir o caminho do arquivo do MCP

O Cursor precisa do **caminho completo** até o arquivo que inicia o MCP.

- Esse arquivo é: **index.js**
- Ele fica dentro da pasta **dist**, que fica dentro da pasta **crialice-mcp**.

Exemplo no Mac:
- Se o projeto está em `Desktop/Crialice` e seu usuário é “cintia”, o caminho costuma ser:
  ```
  /Users/cintia/Desktop/Crialice/crialice-mcp/dist/index.js
  ```
- Troque **cintia** pelo **nome do seu usuário** no Mac (o mesmo que aparece na pasta “Users” do Finder).

Para conferir se o arquivo existe:
1. Abra o **Finder**.
2. Vá em **Desktop** → **Crialice** → **crialice-mcp** → **dist**.
3. Deve existir um arquivo chamado **index.js**. Clique com o botão direito nele → **Copiar “index.js” como nome** (ou “Obter informações”) e veja o caminho completo, ou anote: `.../Crialice/crialice-mcp/dist/index.js`.

---

## Parte 3: Configurar o Cursor para usar o MCP

### 3.1 Abrir a configuração de MCP do Cursor

1. Abra o **Cursor**.
2. No menu: **Cursor** → **Settings** (ou atalho **Cmd + ,**).
3. Na busca das configurações, digite **MCP**.
4. Deve aparecer algo como **Features → MCP** ou um link para editar o arquivo de configuração dos servidores MCP. Clique para abrir esse arquivo (por exemplo `mcp.json`).

Se o Cursor pedir para criar o arquivo, crie. O conteúdo será em formato JSON (listas e chaves como no exemplo abaixo).

### 3.2 Colar a configuração do nosso MCP

No arquivo de configuração MCP do Cursor, você precisa ter um “servidor” chamado **crialice** que aponta para o **index.js** do MCP.

**Exemplo** (use o **caminho do seu computador** no lugar do que está em `args`):

```json
{
  "mcpServers": {
    "crialice": {
      "command": "node",
      "args": ["/Users/cintia/Desktop/Crialice/crialice-mcp/dist/index.js"]
    }
  }
}
```

- Troque **cintia** pelo **seu usuário** do Mac, se for diferente.
- Se o projeto estiver em outra pasta (por exemplo em Documentos), troque também essa parte do caminho: o importante é que **args** aponte para o arquivo **index.js** que está em **crialice-mcp/dist/index.js**.

Salve o arquivo e **feche e abra o Cursor de novo** para ele carregar o MCP.

---

## Parte 4: Conectar o plugin ao Cursor (toda vez que for usar)

Para o Cursor conseguir mandar comandos para o Figma, o plugin precisa estar **aberto** e **conectado**.

1. Abra o **Figma Desktop** e o **arquivo** em que quer trabalhar.
2. Abra o plugin: **Plugins** → **Development** → **Crialice Assistant** (ou **Open Assistant**).
3. No painel do plugin, vá na aba **Comandos**.
4. No topo, na parte **Cursor (MCP)**:
   - Clique no botão **Conectar ao Cursor**.
   - Quando aparecer a mensagem **Conectado ao Cursor (MCP).**, está tudo certo.

Enquanto essa mensagem estiver aparecendo, o Cursor pode enviar comandos para o Figma. Se fechar o plugin ou o Figma, ou se aparecer “Desconectado”, é preciso abrir de novo o plugin e clicar em **Conectar ao Cursor** outra vez.

---

## Parte 5: Usar no dia a dia

1. Deixe o **Figma** aberto, com o **plugin Crialice Assistant** aberto e **Conectado ao Cursor**.
2. No **Cursor**, abra o **chat** (onde você fala com a IA).
3. Escreva em português o que você quer que aconteça no Figma. Exemplos:
   - “Verifica se o Figma está conectado”
   - “Aplica rename na página atual”
   - “Aplica structure na página atual”

A IA do Cursor vai usar o MCP para mandar o comando ao plugin; o plugin executa no documento e o resultado pode aparecer no chat.

---

## Problemas comuns

### “Plugin Crialice Assistant não está conectado”

- Abra o **Figma** e o **plugin** (Plugins → Development → Crialice Assistant).
- Na aba **Comandos**, clique em **Conectar ao Cursor** e espere aparecer **Conectado ao Cursor (MCP).**.
- Se ainda não funcionar, feche o Cursor, abra de novo e tente conectar o plugin outra vez.

### “Não encontro o arquivo de configuração MCP” / “Não sei onde fica o mcp.json”

- No Cursor: **Settings** → busque por **MCP** e veja se há um link como “Edit in settings.json” ou “Open MCP config”. Use esse link para abrir o arquivo certo.
- Em alguns casos o arquivo fica em: `~/.cursor/mcp.json` (no Mac, na sua pasta de usuário, dentro da pasta `.cursor`).

### O Cursor não executa nada no Figma

- Confirme que você **reiniciou o Cursor** depois de alterar o arquivo de configuração MCP.
- Confirme que no Figma está escrito **Conectado ao Cursor (MCP).** na seção Cursor (MCP) do plugin.
- Confirme que o caminho em **args** no `mcp.json` está correto (pasta **crialice-mcp**, depois **dist**, depois **index.js**).

### Não sei meu “nome de usuário” do Mac

- No Mac: abra o **Finder**, clique em **Ir** no menu do topo e segure a tecla **Option**: aparece a opção **Biblioteca** (Library). Entre na pasta **Users**. O nome da pasta que é a sua “casa” é o seu nome de usuário (por exemplo **cintia**). Esse é o nome que você usa no caminho `/Users/cintia/...`.

---

## Resumo rápido (checklist)

- [ ] Node.js instalado (versão 18+).
- [ ] Plugin compilado (`figma-assistant`: `npm install` e `npm run build`).
- [ ] Plugin importado no Figma (Import plugin from manifest → escolher `figma-assistant/manifest.json`).
- [ ] MCP compilado (`crialice-mcp`: `npm install` e `npm run build`).
- [ ] Cursor configurado com o MCP (arquivo MCP com `command: "node"` e `args` com o caminho de `crialice-mcp/dist/index.js`).
- [ ] Cursor reiniciado depois de salvar a configuração MCP.
- [ ] Ao usar: Figma aberto → plugin Crialice Assistant aberto → **Conectar ao Cursor** clicado.

Se todos os itens estiverem ok e o plugin mostrar **Conectado ao Cursor (MCP).**, você pode pedir no chat do Cursor as ações no Figma e usar o manual como referência sempre que precisar.
