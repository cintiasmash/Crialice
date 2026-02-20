/**
 * Crialice Assistant — Main plugin code.
 * Runs inside Figma; has access to the current document (all pages with documentAccess).
 * Always asks for approval via UI before applying changes.
 * History log so the designer knows what was changed (use Cmd+Z to undo).
 */

import { normalizeLayerName, isGenericName } from './rules';
import { runDiagnostic, runPrototypeImprovements } from './prototype';

type Scope = 'selection' | 'current-page' | 'entire-document';

interface RunPayload {
  command: string;
  scope: Scope;
}

export interface HistoryEntry {
  id: string;
  time: string;
  action: string;
  details: string;
  scope?: string;
}

const changeLog: HistoryEntry[] = [];
let historyId = 0;

// ——— Bridge WebSocket (no main para evitar mixed content no iframe HTTPS) ———
const BRIDGE_WS_URL = 'ws://localhost:8765';
let bridgeSocket: WebSocket | null = null;
const CONNECT_TIMEOUT_MS = 6000;

function sendBridgeStatus(connected: boolean, text: string) {
  figma.ui.postMessage({ type: 'bridge-status', connected, text });
}

const WS_CONNECTING = 0;
const WS_OPEN = 1;

function connectBridge() {
  if (bridgeSocket != null && bridgeSocket.readyState === WS_OPEN) {
    bridgeSocket.close();
    bridgeSocket = null;
    sendBridgeStatus(false, 'Desconectado.');
    return;
  }
  const WebSocketClass = (globalThis as any).WebSocket as typeof WebSocket;
  if (typeof WebSocketClass !== 'function') {
    sendBridgeStatus(false, 'WebSocket não disponível neste ambiente.');
    return;
  }
  sendBridgeStatus(false, 'Conectando…');
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const ws = new WebSocketClass(BRIDGE_WS_URL);
    bridgeSocket = ws;
    timeoutId = setTimeout(() => {
      if (ws.readyState === WS_CONNECTING) {
        ws.close();
        bridgeSocket = null;
        sendBridgeStatus(false, 'Não conectou. Inicie o MCP antes: cd crialice-mcp && npm run start');
      }
      timeoutId = null;
    }, CONNECT_TIMEOUT_MS);
    ws.onopen = () => {
      if (timeoutId != null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      sendBridgeStatus(true, 'Conectado ao Cursor (MCP).');
    };
    ws.onclose = () => {
      if (timeoutId != null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      bridgeSocket = null;
      sendBridgeStatus(false, 'Desconectado. Clique para reconectar.');
    };
    ws.onerror = () => {
      if (timeoutId != null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      sendBridgeStatus(false, 'Erro de conexão. O MCP está rodando na porta 8765?');
    };
    ws.onmessage = async (event: { data: string }) => {
      try {
        const data = JSON.parse(event.data);
        if (!data.id) return;
        if (data.type === 'execute' && typeof data.code === 'string') {
          try {
            const fn = new Function('figma', `"use strict"; return (${data.code});`);
            let result = fn(figma);
            if (result && typeof (result as Promise<unknown>).then === 'function') {
              result = await (result as Promise<unknown>);
            }
            ws.send(JSON.stringify({ type: 'result', id: data.id, result }));
          } catch (e) {
            const err = e instanceof Error ? e.message : String(e);
            ws.send(JSON.stringify({ type: 'error', id: data.id, message: err }));
          }
          return;
        }
        if (data.type === 'run_command' && data.command) {
          try {
            const result = await runCommand({
              command: data.command,
              scope: (data.scope as Scope) || 'current-page'
            });
            ws.send(JSON.stringify({ type: 'result', id: data.id, result }));
          } catch (e) {
            const err = e instanceof Error ? e.message : String(e);
            ws.send(JSON.stringify({ type: 'error', id: data.id, message: err }));
          }
        }
      } catch (_) { /* ignore parse error */ }
    };
  } catch (e) {
    bridgeSocket = null;
    sendBridgeStatus(false, 'Erro: ' + (e instanceof Error ? e.message : String(e)));
  }
}

function disconnectBridge() {
  if (bridgeSocket != null) {
    bridgeSocket.close();
    bridgeSocket = null;
  }
  sendBridgeStatus(false, 'Desconectado.');
}

function pushHistory(action: string, details: string, scope?: string): void {
  const entry: HistoryEntry = {
    id: String(++historyId),
    time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    action,
    details,
    scope
  };
  changeLog.push(entry);
  figma.ui.postMessage({ type: 'history', entries: changeLog.slice() });
}

function getNodes(scope: Scope): readonly SceneNode[] {
  if (scope === 'selection') {
    const sel = figma.currentPage.selection;
    return sel.length ? sel : figma.currentPage.children.slice();
  }
  if (scope === 'current-page') {
    return figma.currentPage.children.slice();
  }
  // entire-document: collect from all pages
  const nodes: SceneNode[] = [];
  for (const page of figma.root.children) {
    nodes.push(...page.children.slice());
  }
  return nodes;
}

function* walk(nodes: readonly SceneNode[]): Generator<SceneNode> {
  for (const node of nodes) {
    yield node;
    if ('children' in node && node.children) {
      yield* walk(node.children);
    }
  }
}

function applyRename(nodes: readonly SceneNode[]): { done: number; skipped: number } {
  let done = 0;
  let skipped = 0;
  for (const node of walk(nodes)) {
    if (!('name' in node)) continue;
    const current = node.name;
    const normalized = normalizeLayerName(current);
    if (normalized === current) {
      if (isGenericName(current)) skipped++;
      continue;
    }
    node.name = normalized;
    done++;
  }
  return { done, skipped };
}

function applyStructure(nodes: readonly SceneNode[]): { done: number } {
  let done = 0;
  for (const node of walk(nodes)) {
    if (node.type !== 'FRAME' && node.type !== 'COMPONENT' && node.type !== 'INSTANCE') continue;
    const frame = node as FrameNode;
    if (frame.layoutMode === 'NONE') {
      frame.layoutMode = 'VERTICAL';
      frame.primaryAxisAlignItems = 'MIN';
      frame.counterAxisAlignItems = 'MIN';
      frame.paddingLeft = frame.paddingRight = frame.paddingTop = frame.paddingBottom = 0;
      frame.itemSpacing = 0;
      done++;
    }
  }
  return { done };
}

function replaceBrokenTokens(nodes: readonly SceneNode[]): { fixed: number } {
  const variableIds = new Set<string>();
  try {
    for (const col of figma.variables.getLocalVariableCollections()) {
      for (const v of col.variableIds) {
        variableIds.add(v);
      }
    }
  } catch (_) { /* no variables */ }
  let fixed = 0;
  for (const node of walk(nodes)) {
    if ('fills' in node && Array.isArray(node.fills)) {
      const fills = node.fills;
      for (const fill of fills) {
        if (fill.type === 'SOLID' && 'variableId' in fill && fill.variableId) {
          if (!variableIds.has(fill.variableId)) {
            (fill as { variableId?: string }).variableId = undefined;
            fixed++;
          }
        }
      }
    }
    if ('strokes' in node && Array.isArray(node.strokes)) {
      const strokes = node.strokes;
      for (const stroke of strokes) {
        if (stroke.type === 'SOLID' && 'variableId' in stroke && stroke.variableId) {
          if (!variableIds.has(stroke.variableId)) {
            (stroke as { variableId?: string }).variableId = undefined;
            fixed++;
          }
        }
      }
    }
  }
  return { fixed };
}

function createLayout(): string {
  const frame = figma.createFrame();
  frame.name = 'NewLayout';
  frame.resize(200, 120);
  frame.layoutMode = 'VERTICAL';
  frame.primaryAxisAlignItems = 'MIN';
  frame.counterAxisAlignItems = 'MIN';
  frame.paddingLeft = frame.paddingRight = 16;
  frame.paddingTop = frame.paddingBottom = 16;
  frame.itemSpacing = 8;
  frame.x = figma.viewport.center.x - 100;
  frame.y = figma.viewport.center.y - 60;
  figma.currentPage.appendChild(frame);
  figma.currentPage.selection = [frame];
  figma.viewport.scrollAndZoomIntoView([frame]);
  return 'Frame with Auto Layout created.';
}

function adjustAutoLayout(nodes: readonly SceneNode[]): { done: number } {
  let done = 0;
  for (const node of walk(nodes)) {
    if (node.type !== 'FRAME' && node.type !== 'COMPONENT' && node.type !== 'INSTANCE') continue;
    const frame = node as FrameNode;
    if (frame.layoutMode === 'NONE') continue;
    // Ensure sensible defaults
    if (frame.itemSpacing < 0) frame.itemSpacing = 0;
    if (frame.paddingLeft < 0) frame.paddingLeft = 0;
    if (frame.paddingRight < 0) frame.paddingRight = 0;
    if (frame.paddingTop < 0) frame.paddingTop = 0;
    if (frame.paddingBottom < 0) frame.paddingBottom = 0;
    done++;
  }
  return { done };
}

async function runCommand(payload: RunPayload): Promise<string> {
  const { command, scope } = payload;
  if (scope === 'entire-document') {
    await figma.loadAllPagesAsync();
  }
  const nodes = getNodes(scope);

  switch (command) {
    case 'rename': {
      const { done, skipped } = applyRename(nodes);
      pushHistory('Rename layers', `Renamed ${done} layer(s). Skipped ${skipped} generic.`, scope);
      return `Renamed ${done} layer(s). Skipped ${skipped} generic names.`;
    }
    case 'structure': {
      const { done } = applyStructure(nodes);
      pushHistory('Enforce structure', `Applied Auto Layout to ${done} frame(s).`, scope);
      return `Applied Auto Layout to ${done} frame(s).`;
    }
    case 'replace-broken-tokens': {
      const { fixed } = replaceBrokenTokens(nodes);
      pushHistory('Replace broken tokens', `Cleared ${fixed} broken variable reference(s).`, scope);
      return `Cleared ${fixed} broken variable reference(s).`;
    }
    case 'create-layout': {
      const msg = createLayout();
      pushHistory('Create layout', 'Frame with Auto Layout created.', 'current-page');
      return msg;
    }
    case 'adjust-autolayout': {
      const { done } = adjustAutoLayout(nodes);
      pushHistory('Adjust Auto Layout', `Adjusted ${done} container(s).`, scope);
      return `Adjusted ${done} Auto Layout container(s).`;
    }
    case 'tokens':
    case 'flows':
    case 'global-token-change':
      return `Command "${command}" is registered. Use the Prototype tab for analysis and improvements.`;
    case 'prototype':
      return `Use the Prototype tab: run Diagnostic first, then Apply improvements.`;
    default:
      return `Unknown command: ${command}.`;
  }
}

figma.showUI(__html__, { width: 420, height: 560 });

figma.ui.onmessage = async (msg: {
  type: string;
  payload?: RunPayload;
  diagnosticScope?: 'current-page' | 'entire-document';
  prototypeOptions?: { createCollapse?: boolean; scope: 'current-page' | 'entire-document' };
  id?: string;
  code?: string;
  command?: string;
  scope?: Scope;
}) => {
  // Bridge MCP: conectar/desconectar (WebSocket fica no main para evitar mixed content no iframe)
  if (msg.type === 'bridge-connect') {
    connectBridge();
    return;
  }
  if (msg.type === 'bridge-disconnect') {
    disconnectBridge();
    return;
  }
  if (msg.type === 'run' && msg.payload) {
    try {
      const result = await runCommand(msg.payload);
      figma.ui.postMessage({ type: 'result', text: result });
      figma.notify(result);
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      figma.ui.postMessage({ type: 'error', text: err });
      figma.notify('Error: ' + err, { error: true });
    }
    return;
  }
  if (msg.type === 'get-context') {
    const selection = figma.currentPage.selection.length;
    const pageCount = figma.root.children.length;
    figma.ui.postMessage({
      type: 'context',
      selectionCount: selection,
      pageCount,
      command: figma.command
    });
  }
  if (msg.type === 'get-history') {
    figma.ui.postMessage({ type: 'history', entries: changeLog.slice() });
    return;
  }
  if (msg.type === 'get-diagnostic' && msg.diagnosticScope) {
    try {
      const report = await runDiagnostic(msg.diagnosticScope);
      figma.ui.postMessage({ type: 'diagnostic', report });
      pushHistory('Diagnostic', report.summary, msg.diagnosticScope);
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      figma.ui.postMessage({ type: 'error', text: err });
    }
    return;
  }
  if (msg.type === 'run-prototype' && msg.prototypeOptions) {
    try {
      const result = await runPrototypeImprovements(msg.prototypeOptions);
      pushHistory('Prototype improvements', result.created.length ? result.created.join('; ') : 'Nenhum item criado.', msg.prototypeOptions.scope);
      figma.ui.postMessage({ type: 'prototype-result', result });
      figma.notify('Protótipo: ' + (result.created.length ? result.created.join(', ') : 'concluído'));
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e);
      figma.ui.postMessage({ type: 'error', text: err });
      figma.notify('Error: ' + err, { error: true });
    }
    return;
  }
};

// Send initial command (from menu) and context to UI
figma.ui.postMessage({
  type: 'init',
  command: figma.command || 'open-assistant'
});
