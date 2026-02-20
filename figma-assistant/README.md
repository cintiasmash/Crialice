# Crialice Assistant — Plugin Figma

Plugin de assistente para Figma: tokens globais, renomear layers, substituir tokens quebrados, criar layouts/frames (estilo Figma Make), ajustar Auto Layout e aplicar as regras de governança (naming, Atomic Design, estrutura responsiva, cores semânticas).

O plugin também pode ser **controlado pelo Cursor** via MCP: você pede no chat e as ações rodam no documento aberto no Figma. Para isso, use o **crialice-mcp** (na pasta `crialice-mcp/` do projeto) e siga o **manual do usuário** em **[docs/manual-usuario-cursor-figma.md](../docs/manual-usuario-cursor-figma.md)** — ele explica tudo em linguagem simples, passo a passo.

## Como usar

1. **Instalar dependências e compilar**
   ```bash
   cd figma-assistant
   npm install
   npm run build
   ```
2. **Abrir no Figma**
   - Abra o **Figma desktop**.
   - Menu **Plugins → Development → Import plugin from manifest…**
   - Selecione o arquivo `manifest.json` desta pasta (`figma-assistant/manifest.json`).
3. **Executar**
   - **Plugins → Development → Crialice Assistant** (ou um subcomando do menu).
   - **Abas na UI:**
     - **Comandos** — Escolha comando e escopo (Selection / Current page / Entire document) e clique em **Aplicar (aprovar)**. Na parte **Cursor (MCP)** use **Conectar ao Cursor** para permitir comandos pelo chat do Cursor.
     - **Histórico** — Lista do que foi alterado nesta sessão (para desfazer use **Cmd+Z** no Figma).
     - **Protótipo** — 1) **Rodar diagnóstico** (analisa páginas, componentes, naming, Auto Layout, variantes e riscos). 2) **Aplicar melhorias** (cria Collapse com variantes e Smart Animate, seção "Prototype Components", spec e checklist).

## Comandos disponíveis

| Comando | Descrição |
|--------|------------|
| Rename layers (/rename) | Ajusta só o `.name` dos nós: PascalCase, `{Variables}`. |
| Enforce tokens (/tokens) | (Em refinamento) Troca valores fixos por tokens. |
| Enforce structure (/structure) | Aplica Auto Layout em frames que não têm. |
| Enforce flows (/flows) | (Em refinamento) Estrutura de fluxos. |
| Enforce prototype (/prototype) | (Em refinamento) Protótipo avançado. |
| Replace broken tokens | Remove referências a variáveis que não existem mais. |
| Global token change | (Em refinamento) Alteração global de tokens. |
| Create layout / frame | Cria um frame com Auto Layout no centro da viewport. |
| Adjust Auto Layout | Ajusta padding/gap de containers com Auto Layout. |
| Open Assistant | Abre o painel da assistente. |

## Regras

As regras de naming, Atomic Design, Auto Layout, tokens e cores estão em **RULES.md**. O plugin segue “sempre pedir aprovação” via botão **Apply** na UI.

## Cursor + Figma (MCP)

Para usar o Cursor para mandar comandos ao Figma, é preciso:

1. Configurar o MCP **crialice-mcp** no Cursor (ver [CONEXAO_FIGMA_CURSOR.md](../CONEXAO_FIGMA_CURSOR.md) na raiz do projeto).
2. No Figma, abrir o Crialice Assistant e, na aba Comandos, clicar em **Conectar ao Cursor**.

Manual completo para quem não é de tecnologia: **[docs/manual-usuario-cursor-figma.md](../docs/manual-usuario-cursor-figma.md)**.

## ID do plugin

O `manifest.json` usa um `id` local. Se for publicar na Community, crie um plugin em **Plugins → Development → New plugin**, copie o `id` numérico gerado e substitua no `manifest.json`.

## Desenvolvimento

- Edite os arquivos em `src/` (TypeScript).
- Após alterar, rode `npm run build` (ou `npm run watch` em outro terminal).
- No Figma: **Plugins → Development → Crialice Assistant** (e recarregue o plugin se precisar).

## Estrutura

```
figma-assistant/
  manifest.json    # Entrada do plugin no Figma
  ui.html          # Interface do painel
  dist/
    code.js        # Gerado a partir de src/code.ts
    ui.js          # Gerado a partir de src/ui.ts
    rules.js       # Gerado a partir de src/rules.ts
  src/
    code.ts        # Lógica principal (comandos, travessia, aprovação)
    ui.ts          # Lógica da UI
    rules.ts       # Normalização de nomes e constantes das regras
    global.d.ts
  RULES.md         # Regras de governança (referência)
  README.md
```

Com o tempo você pode pedir por aqui: “substituir tokens quebrados em todo o doc”, “criar layout com grid”, “ajustar nomes das variáveis nas layers”, etc., e vamos aperfeiçoando o plugin juntos.
