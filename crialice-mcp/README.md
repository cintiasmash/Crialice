# Crialice MCP

Servidor MCP que conecta o **Cursor** ao plugin **Crialice Assistant** no Figma via WebSocket.

- O Cursor fala com este servidor por **stdio** (MCP).
- O plugin no Figma conecta a este servidor por **WebSocket** (porta 8765).
- As tools enviam comandos ao plugin e devolvem o resultado ao Cursor.

## Uso rápido

1. **Build**
   ```bash
   npm install && npm run build
   ```

2. **Configurar no Cursor** (em `~/.cursor/mcp.json` ou equivalente):
   ```json
   {
     "mcpServers": {
       "crialice": {
         "command": "node",
         "args": ["/caminho/absoluto/para/Crialice/crialice-mcp/dist/index.js"]
       }
     }
   }
   ```

3. No **Figma**: abra o plugin Crialice Assistant e clique em **Conectar ao Cursor**.

4. No chat do Cursor você pode pedir, por exemplo: *"Verifica o status do Figma"* ou *"Aplica rename na página atual"*.

## Variável de ambiente

- `CRIALICE_MCP_WS_PORT` — Porta do WebSocket (default: 8765).

## Tools

- **crialice_status** — Verifica se o plugin está conectado.
- **crialice_execute** — Executa código JS no Figma (`code`, `timeout` opcional).
- **crialice_run_command** — Roda comando do plugin (`command`, `scope`).

Documentação completa: [CONEXAO_FIGMA_CURSOR.md](../CONEXAO_FIGMA_CURSOR.md) na raiz do projeto.
