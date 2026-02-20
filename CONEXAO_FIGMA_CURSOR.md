# Conexão Figma ↔ Cursor (nosso MCP)

Para o Cursor conseguir **rodar coisas no Figma** pelo chat (ex.: "roda o diagnóstico", "aplica rename na página atual"), usamos o **nosso próprio MCP** (`crialice-mcp`) e o **plugin Crialice Assistant** com bridge WebSocket embutido. Nada de MCP externo nem token do Figma.

---

## 1. O que você precisa

- **Cursor**
- **Figma Desktop** (app) com o arquivo aberto
- **Node.js 18+** (`node --version`)
- **Plugin Crialice Assistant** (este projeto) instalado no Figma em modo desenvolvimento

---

## 2. Configurar o MCP no Cursor (~2 min)

1. No Cursor: **Settings** (Cmd+,) → **Features → MCP** (ou procure por MCP).
2. Abra o arquivo de configuração dos MCP (ex.: `~/.cursor/mcp.json` ou o do projeto).
3. Adicione o servidor **crialice-mcp** apontando para o pacote local:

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

**Importante:** use o caminho **absoluto** até o `dist/index.js` do `crialice-mcp` no seu Mac (troque `cintia` pelo seu usuário se precisar).

4. Se quiser usar outra porta para o WebSocket (em vez de 8765):

```json
{
  "mcpServers": {
    "crialice": {
      "command": "node",
      "args": ["/caminho/para/Crialice/crialice-mcp/dist/index.js"],
      "env": {
        "CRIALICE_MCP_WS_PORT": "9876"
      }
    }
  }
}
```

5. Salve e **reinicie o Cursor** (fechar e abrir).

---

## 3. Build do MCP (uma vez)

Na pasta do projeto:

```bash
cd /Users/cintia/Desktop/Crialice/crialice-mcp
npm install
npm run build
```

O Cursor inicia o MCP sozinho quando precisar; o servidor WebSocket sobe na porta 8765 (ou na que você definiu).

---

## 4. Iniciar o MCP **antes** de conectar (obrigatório)

O botão **Conectar ao Cursor** só funciona se algo estiver escutando na porta **8765**. Faça **uma** das opções:

- **Opção A:** No **Cursor**, abra o chat e peça por exemplo: *"Verifica o status do Figma"*. O Cursor vai acionar o MCP e o servidor WebSocket sobe na 8765. Depois disso, no Figma, clique em **Conectar ao Cursor**.
- **Opção B:** No **terminal**, rode o MCP à mão e deixe aberto:
  ```bash
  cd /Users/cintia/Desktop/Crialice/crialice-mcp
  npm run start
  ```
  Quando aparecer a mensagem de que o WebSocket está escutando, vá ao Figma e clique em **Conectar ao Cursor**.

Se você clicar em Conectar sem o MCP rodando, o plugin mostra "Conectando…" e depois de alguns segundos: "Não conectou. Inicie o MCP antes…".

---

## 5. Plugin Crialice Assistant no Figma (~2 min)

1. No Figma Desktop: **Plugins → Development → Import plugin from manifest…**
2. Selecione o **manifest.json** do plugin:  
   `Crialice/figma-assistant/manifest.json`
3. Abra o documento em que quer atuar.
4. **Plugins → Development → Crialice Assistant** (ou **Open Assistant** no menu).
5. **Com o MCP já rodando** (ver secção 4), na aba **Comandos**, na seção **Cursor (MCP)**, clique em **Conectar ao Cursor**.
6. Quando aparecer **Conectado ao Cursor (MCP).**, a ponte está ativa.

Sempre que for usar o chat do Cursor para mandar comandos ao Figma: Figma aberto, plugin aberto e **Conectar ao Cursor** clicado.

---

## 6. Testar a conexão

Com o Cursor reiniciado, o MCP ativo e o plugin conectado no Figma, no chat você pode pedir:

- **"Verifica o status do Figma"** → uso a tool `crialice_status` e digo se está conectado.
- **"Aplica rename na página atual"** → uso `crialice_run_command` com `rename` e `current-page`.
- **"Roda o diagnóstico no documento"** → uso `crialice_execute` com um script que chama a mesma lógica do plugin (ou você usa a aba Protótipo do plugin para diagnóstico completo).

---

## 7. Tools do MCP (o que o Cursor pode chamar)

| Tool | Descrição |
|------|------------|
| **crialice_status** | Diz se o plugin está conectado ao MCP. |
| **crialice_execute** | Executa código JavaScript no contexto do Figma (tem acesso ao `figma`). Parâmetros: `code` (string), `timeout` (opcional). |
| **crialice_run_command** | Roda um comando do plugin: `rename`, `structure`, `replace-broken-tokens`, `create-layout`, `adjust-autolayout`. Parâmetros: `command`, `scope` (`selection`, `current-page`, `entire-document`). |

---

## 8. Resumo do fluxo

| Onde | O quê |
|------|--------|
| **Cursor** | Você pede no chat; o assistente chama as tools do MCP (`crialice_status`, `crialice_execute`, `crialice_run_command`). |
| **crialice-mcp** | Servidor MCP (stdio com o Cursor + WebSocket na porta 8765). Repassa as chamadas para o plugin. |
| **Figma Desktop** | App aberto com o documento e o **Crialice Assistant** aberto e **Conectar ao Cursor** ativo. |
| **Plugin Crialice Assistant** | UI com botão de conexão; quando conectado, recebe pedidos do MCP e executa no documento (código ou comandos). |

Assim você pede no Cursor e as ações rodam no Figma pelo nosso plugin, sem depender de outro MCP nem de token.
