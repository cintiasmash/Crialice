/**
 * Crialice Assistant — UI (iframe).
 * Tabs: Comandos | Histórico | Protótipo.
 * Bridge WebSocket: conecta ao crialice-mcp para o Cursor enviar comandos ao Figma.
 */

const BRIDGE_WS_URL = 'ws://localhost:8765';
let bridgeSocket: WebSocket | null = null;

const commandSelect = document.getElementById('command') as HTMLSelectElement;
const scopeSelect = document.getElementById('scope') as HTMLSelectElement;
const scopeHint = document.getElementById('scopeHint') as HTMLParagraphElement;
const runBtn = document.getElementById('run') as HTMLButtonElement;
const resultEl = document.getElementById('result') as HTMLDivElement;
const historyList = document.getElementById('historyList') as HTMLDivElement;
const diagnosticReport = document.getElementById('diagnosticReport') as HTMLDivElement;
const runDiagnosticBtn = document.getElementById('runDiagnostic') as HTMLButtonElement;
const prototypeScope = document.getElementById('prototypeScope') as HTMLSelectElement;
const runPrototypeBtn = document.getElementById('runPrototype') as HTMLButtonElement;
const prototypeResult = document.getElementById('prototypeResult') as HTMLDivElement;
const prototypeSpec = document.getElementById('prototypeSpec') as HTMLDivElement;
const prototypeChecklist = document.getElementById('prototypeChecklist') as HTMLUListElement;

function setResult(text: string, isError = false) {
  resultEl.textContent = text;
  resultEl.className = isError ? 'error' : 'success';
  resultEl.style.display = text ? 'block' : 'none';
}

function setScopeHint(selectionCount: number, _pageCount: number) {
  if (selectionCount > 0) {
    scopeHint.textContent = `${selectionCount} node(s) selecionado(s).`;
  } else {
    scopeHint.textContent = 'Nenhuma seleção: escopo "Selection" usará a página atual.';
  }
}

// Tabs
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    const id = (tab as HTMLElement).dataset.tab;
    const panel = document.getElementById('panel-' + id);
    if (panel) panel.classList.add('active');
  });
});

function renderHistory(entries: { id: string; time: string; action: string; details: string; scope?: string }[]) {
  if (entries.length === 0) {
    historyList.innerHTML = '<div class="history-empty">Nenhuma alteração ainda.</div>';
    return;
  }
  historyList.innerHTML = entries.map(e =>
    `<div class="history-item">
       <span class="history-time">${e.time}</span>
       <div>
         <div class="history-action">${e.action}</div>
         <div class="history-details">${e.details}${e.scope ? ' · ' + e.scope : ''}</div>
       </div>
     </div>`
  ).join('');
}

function renderDiagnostic(report: {
  summary: string;
  pages: { name: string; frameCount: number; sectionCount: number }[];
  namingIssues: { nodeName: string; suggestion: string; path: string }[];
  missingAutoLayout: { name: string; path: string }[];
  missingVariants: { componentName: string; suggestedStates: string[]; path: string }[];
  risks: string[];
}) {
  let html = `<div class="diagnostic-summary">${report.summary}</div>`;
  if (report.pages.length) {
    html += '\nPáginas: ' + report.pages.map(p => `${p.name} (${p.frameCount} frames, ${p.sectionCount} sections)`).join('; ');
  }
  if (report.namingIssues.length) {
    html += '\n\nNomes a padronizar: ' + report.namingIssues.slice(0, 10).map(n => `"${n.nodeName}" → ${n.suggestion}`).join('; ');
    if (report.namingIssues.length > 10) html += ` … +${report.namingIssues.length - 10} mais`;
  }
  if (report.missingAutoLayout.length) {
    html += '\n\nSem Auto Layout: ' + report.missingAutoLayout.slice(0, 8).map(m => m.name).join(', ');
    if (report.missingAutoLayout.length > 8) html += ` … +${report.missingAutoLayout.length - 8} mais`;
  }
  if (report.missingVariants.length) {
    html += '\n\nVariantes sugeridas: ' + report.missingVariants.slice(0, 5).map(v => v.componentName).join(', ');
  }
  if (report.risks.length) {
    html += '\n\n<div class="diagnostic-risks">Riscos: ' + report.risks.join(' ') + '</div>';
  }
  diagnosticReport.innerHTML = html;
  diagnosticReport.style.display = 'block';
}

function renderPrototypeResult(result: { created: string[]; altered: string[]; spec: { what: string; where: string; interaction: string; testNote?: string }[]; checklist: string[] }) {
  let specHtml = '';
  if (result.created.length) specHtml += 'Criado: ' + result.created.join(', ') + '\n\n';
  if (result.spec.length) {
    specHtml += 'Spec:\n' + result.spec.map(s =>
      `• ${s.what}\n  Onde: ${s.where}\n  Interação: ${s.interaction}${s.testNote ? '\n  Teste: ' + s.testNote : ''}`
    ).join('\n\n');
  }
  prototypeSpec.textContent = specHtml || 'Nenhuma alteração de protótipo aplicada.';
  prototypeChecklist.innerHTML = result.checklist.map(c => `<li>${c}</li>`).join('');
  prototypeResult.style.display = 'block';
}

// ——— Bridge Cursor MCP ———
function setBridgeStatus(text: string, connected: boolean) {
  const el = document.getElementById('bridgeStatus');
  const btn = document.getElementById('bridgeConnect') as HTMLButtonElement;
  if (el) el.textContent = text;
  if (btn) {
    btn.textContent = connected ? 'Desconectar' : 'Conectar ao Cursor';
    btn.disabled = false;
  }
}

const CONNECT_TIMEOUT_MS = 6000;

function connectBridge() {
  const btn = document.getElementById('bridgeConnect') as HTMLButtonElement;
  if (bridgeSocket != null && bridgeSocket.readyState === WebSocket.OPEN) {
    bridgeSocket.close();
    bridgeSocket = null;
    setBridgeStatus('Desconectado.', false);
    return;
  }
  if (btn) btn.disabled = true;
  setBridgeStatus('Conectando…', false);
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const clearTimeoutIfAny = () => {
    if (timeoutId != null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };
  try {
    const ws = new WebSocket(BRIDGE_WS_URL);
    ws.onopen = () => {
      clearTimeoutIfAny();
      setBridgeStatus('Conectado ao Cursor (MCP).', true);
    };
    ws.onclose = () => {
      clearTimeoutIfAny();
      bridgeSocket = null;
      setBridgeStatus('Desconectado. Clique para reconectar.', false);
    };
    ws.onerror = () => {
      clearTimeoutIfAny();
      setBridgeStatus('Erro de conexão. O MCP está rodando na porta 8765?', false);
    };
    ws.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data as string);
        if (data.id && (data.type === 'execute' || data.type === 'run_command')) {
          if (data.type === 'execute') {
            parent.postMessage({ pluginMessage: { type: 'bridge-execute', id: data.id, code: data.code } }, '*');
          } else {
            parent.postMessage({ pluginMessage: { type: 'bridge-run_command', id: data.id, command: data.command, scope: data.scope || 'current-page' } }, '*');
          }
        }
      } catch (_) { /* ignore */ }
    };
    bridgeSocket = ws;
    timeoutId = setTimeout(() => {
      if (ws.readyState === WebSocket.CONNECTING) {
        ws.close();
        bridgeSocket = null;
        setBridgeStatus('Não conectou. Inicie o MCP antes: no terminal, cd crialice-mcp && node dist/index.js (ou use o chat do Cursor para acionar o MCP).', false);
      }
      timeoutId = null;
    }, CONNECT_TIMEOUT_MS);
  } catch (e) {
    setBridgeStatus('Erro: ' + (e instanceof Error ? e.message : String(e)), false);
  }
}

document.getElementById('bridgeConnect')?.addEventListener('click', connectBridge);

runBtn.addEventListener('click', () => {
  const command = commandSelect.value;
  const scope = scopeSelect.value as 'selection' | 'current-page' | 'entire-document';
  if (command === 'create-layout') {
    parent.postMessage({ pluginMessage: { type: 'run', payload: { command, scope: 'current-page' } } }, '*');
  } else {
    parent.postMessage({ pluginMessage: { type: 'run', payload: { command, scope } } }, '*');
  }
  setResult('Executando…');
  runBtn.disabled = true;
  setTimeout(() => { runBtn.disabled = false; }, 1500);
});

runDiagnosticBtn.addEventListener('click', () => {
  const scope = (document.getElementById('diagnosticScope') as HTMLSelectElement).value as 'current-page' | 'entire-document';
  parent.postMessage({ pluginMessage: { type: 'get-diagnostic', diagnosticScope: scope } }, '*');
  runDiagnosticBtn.disabled = true;
  setTimeout(() => { runDiagnosticBtn.disabled = false; }, 2000);
});

runPrototypeBtn.addEventListener('click', () => {
  const scope = prototypeScope.value as 'current-page' | 'entire-document';
  const createCollapse = (document.getElementById('optCollapse') as HTMLInputElement).checked;
  const createAccordion = (document.getElementById('optAccordion') as HTMLInputElement).checked;
  const createModal = (document.getElementById('optModal') as HTMLInputElement).checked;
  const createDrawer = (document.getElementById('optDrawer') as HTMLInputElement).checked;
  const createCarousel = (document.getElementById('optCarousel') as HTMLInputElement).checked;
  const setFlowStart = (document.getElementById('optFlowStart') as HTMLInputElement).checked;
  parent.postMessage({
    pluginMessage: {
      type: 'run-prototype',
      prototypeOptions: {
        createCollapse,
        createAccordion,
        createModal,
        createDrawer,
        createCarousel,
        setFlowStart,
        scope
      }
    }
  }, '*');
  runPrototypeBtn.disabled = true;
  setTimeout(() => { runPrototypeBtn.disabled = false; }, 4000);
});

window.onmessage = (event: MessageEvent) => {
  const msg = event.data?.pluginMessage;
  if (!msg) return;
  if (msg.type === 'init') {
    const c = msg.command || 'open-assistant';
    const opt = Array.from(commandSelect.options).find((o: HTMLOptionElement) => o.value === c);
    if (opt) commandSelect.value = c;
    parent.postMessage({ pluginMessage: { type: 'get-context' } }, '*');
    parent.postMessage({ pluginMessage: { type: 'get-history' } }, '*');
  }
  if (msg.type === 'context') {
    setScopeHint(msg.selectionCount || 0, msg.pageCount || 1);
  }
  if (msg.type === 'result') {
    setResult(msg.text || 'Concluído.');
  }
  if (msg.type === 'error') {
    setResult(msg.text || 'Erro', true);
  }
  if (msg.type === 'history' && Array.isArray(msg.entries)) {
    renderHistory(msg.entries);
  }
  if (msg.type === 'diagnostic' && msg.report) {
    renderDiagnostic(msg.report);
  }
  if (msg.type === 'prototype-result' && msg.result) {
    renderPrototypeResult(msg.result);
  }
  if (msg.type === 'bridge-result' && msg.id != null && bridgeSocket?.readyState === WebSocket.OPEN) {
    bridgeSocket.send(JSON.stringify({ type: 'result', id: msg.id, result: msg.result }));
  }
  if (msg.type === 'bridge-error' && msg.id != null && bridgeSocket?.readyState === WebSocket.OPEN) {
    bridgeSocket.send(JSON.stringify({ type: 'error', id: msg.id, message: msg.message }));
  }
};
