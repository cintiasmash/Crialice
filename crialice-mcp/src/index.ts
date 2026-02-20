/**
 * Crialice MCP — Servidor MCP que conecta o Cursor ao plugin Crialice Assistant no Figma.
 * O plugin no Figma conecta via WebSocket a este servidor; as tools enviam comandos ao plugin.
 */

import { WebSocketServer, WebSocket } from "ws";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const WS_PORT = Number(process.env.CRIALICE_MCP_WS_PORT) || 8765;

// Cliente WebSocket conectado (plugin do Figma)
let connectedSocket: WebSocket | null = null;
const pendingRequests = new Map<
  string,
  { resolve: (value: unknown) => void; reject: (err: Error) => void; timeout: ReturnType<typeof setTimeout> }
>();

function setConnected(socket: WebSocket | null) {
  connectedSocket = socket;
}

function isConnected(): boolean {
  return connectedSocket != null && connectedSocket.readyState === 1; // OPEN
}

function sendToFigma<T>(message: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  if (!connectedSocket || connectedSocket.readyState !== 1) {
    return Promise.reject(new Error("Plugin Crialice Assistant não está conectado. Abra o Figma, rode o plugin e use 'Open Assistant' (ou conecte ao bridge)."));
  }
  const id = `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error("Timeout aguardando resposta do Figma."));
    }, timeoutMs);
    pendingRequests.set(id, {
      resolve: (v: unknown) => resolve(v as T),
      reject,
      timeout,
    });
    connectedSocket!.send(JSON.stringify({ ...message, id }));
  });
}

// WebSocket server para o plugin conectar
const wss = new WebSocketServer({ port: WS_PORT, host: "127.0.0.1" });

wss.on("connection", (ws: WebSocket) => {
  setConnected(ws);
  ws.on("message", (data: Buffer | ArrayBuffer | Buffer[]) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === "result" && msg.id) {
        const pending = pendingRequests.get(msg.id);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequests.delete(msg.id);
          pending.resolve(msg.result);
        }
      } else if (msg.type === "error" && msg.id) {
        const pending = pendingRequests.get(msg.id);
        if (pending) {
          clearTimeout(pending.timeout);
          pendingRequests.delete(msg.id);
          pending.reject(new Error(String(msg.message ?? msg.error)));
        }
      }
    } catch (_) {
      // ignore parse errors
    }
  });
  ws.on("close", () => setConnected(null));
  ws.on("error", () => setConnected(null));
});

wss.on("error", (err: Error) => {
  console.error("[crialice-mcp] WebSocket server error:", err.message);
});

const server = new McpServer(
  {
    name: "crialice-mcp",
    version: "1.0.0",
  },
  {
    capabilities: { tools: {} },
  }
);

// Tool: status da conexão com o Figma
server.registerTool(
  "crialice_status",
  {
    description:
      "Verifica se o plugin Crialice Assistant está conectado ao MCP (Figma aberto com o plugin rodando e bridge conectado).",
    inputSchema: {},
  },
  async () => {
    const connected = isConnected();
    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify(
            {
              connected,
              message: connected
                ? "Plugin Crialice Assistant conectado. Pode usar crialice_execute ou crialice_run_command."
                : "Nenhum plugin conectado. Abra o Figma, abra o Crialice Assistant e conecte ao bridge (ou use Open Assistant).",
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// Tool: executar código no contexto do Figma (como figma_execute)
server.registerTool(
  "crialice_execute",
  {
    description:
      "Executa código JavaScript no contexto do Figma (tem acesso ao global figma). Use para operações que não são cobertas por crialice_run_command. O código deve retornar um valor serializável (JSON). CUIDADO: pode modificar o documento.",
    inputSchema: {
      code: z.string().describe("Código JavaScript a executar no Figma. Exemplo: (async () => { await figma.loadAllPagesAsync(); return { pages: figma.root.children.length }; })()"),
      timeout: z.number().optional().default(10000).describe("Timeout em ms (default 10000)"),
    },
  },
  async ({ code, timeout }) => {
    const result = await sendToFigma<unknown>(
      { type: "execute", code },
      timeout
    );
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
    };
  }
);

// Tool: rodar comando do plugin (rename, structure, etc.)
server.registerTool(
  "crialice_run_command",
  {
    description:
      "Executa um comando do Crialice Assistant no documento: rename, structure, replace-broken-tokens, create-layout, adjust-autolayout. Para diagnóstico e protótipo use a UI do plugin ou crialice_execute com código customizado.",
    inputSchema: {
      command: z
        .enum(["rename", "structure", "replace-broken-tokens", "create-layout", "adjust-autolayout"])
        .describe("Comando do plugin"),
      scope: z
        .enum(["selection", "current-page", "entire-document"])
        .default("current-page")
        .describe("Escopo: selection (seleção atual), current-page ou entire-document"),
    },
  },
  async ({ command, scope }) => {
    const result = await sendToFigma<string>(
      { type: "run_command", command, scope },
      30000
    );
    return {
      content: [{ type: "text" as const, text: result ?? "OK" }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Log para stderr para não interferir no stdio do MCP
  process.stderr.write(`[crialice-mcp] WebSocket server listening on ws://127.0.0.1:${WS_PORT}\n`);
  process.stderr.write("[crialice-mcp] Abra o Figma, rode o Crialice Assistant e conecte ao bridge.\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
