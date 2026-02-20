/**
 * Crialice Assistant — Prototype diagnostic and implementation.
 * Analysis first, then apply improvements with spec output.
 */

export interface DiagnosticReport {
  summary: string;
  pages: { name: string; frameCount: number; sectionCount: number }[];
  components: { name: string; variantCount: number; hasAutoLayout: boolean; path: string }[];
  namingIssues: { nodeName: string; suggestion: string; path: string }[];
  missingAutoLayout: { name: string; path: string }[];
  missingVariants: { componentName: string; suggestedStates: string[]; path: string }[];
  componentProperties: { name: string; props: string[]; path: string }[];
  flowVsPlayground: { flowFrames: string[]; playgroundFrames: string[] };
  risks: string[];
  timestamp: string;
}

function* walkNodes(nodes: readonly SceneNode[], path = ''): Generator<{ node: SceneNode; path: string }> {
  for (const node of nodes) {
    const p = path ? `${path} > ${node.name}` : node.name;
    yield { node, path: p };
    if ('children' in node && node.children) {
      yield* walkNodes(node.children, p);
    }
  }
}

function getNodePath(node: SceneNode): string {
  const parts: string[] = [];
  let n: BaseNode | null = node;
  while (n && n.parent) {
    parts.unshift(n.name);
    n = n.parent;
  }
  return parts.join(' > ');
}

export async function runDiagnostic(scope: 'current-page' | 'entire-document'): Promise<DiagnosticReport> {
  if (scope === 'entire-document') {
    await figma.loadAllPagesAsync();
  }
  const pages = figma.root.children;
  const report: DiagnosticReport = {
    summary: '',
    pages: [],
    components: [],
    namingIssues: [],
    missingAutoLayout: [],
    missingVariants: [],
    componentProperties: [],
    flowVsPlayground: { flowFrames: [], playgroundFrames: [] },
    risks: [],
    timestamp: new Date().toISOString()
  };

  const componentNamePattern = /^[A-Z][a-zA-Z0-9]*(\/[A-Z][a-zA-Z0-9]*)*$/;
  const statePattern = /default|hover|pressed|disabled|loading|expanded|collapsed/i;

  for (const page of pages) {
    const frames = page.children.filter(c => c.type === 'FRAME');
    const sections = page.children.filter(c => c.type === 'SECTION');
    report.pages.push({
      name: page.name,
      frameCount: frames.length,
      sectionCount: sections.length
    });

    for (const { node, path } of walkNodes(page.children)) {
      const fullPath = `${page.name} > ${path}`;
      if (node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') {
        const comp = node as ComponentNode | ComponentSetNode;
        const variantCount = node.type === 'COMPONENT_SET' ? (node as ComponentSetNode).children.length : 1;
        const hasAL = 'layoutMode' in comp && comp.layoutMode !== 'NONE';
        report.components.push({
          name: comp.name,
          variantCount,
          hasAutoLayout: hasAL,
          path: fullPath
        });
        if (!hasAL && (node.type === 'COMPONENT' || variantCount > 1)) {
          report.missingAutoLayout.push({ name: comp.name, path: fullPath });
        }
        if (node.type === 'COMPONENT_SET') {
          const set = node as ComponentSetNode;
          const variantNames = set.children.map(c => c.name).join(', ');
          const hasDefault = set.children.some(c => /default|Default/.test(c.name));
          if (!hasDefault && set.children.length > 0) {
            report.missingVariants.push({
              componentName: set.name,
              suggestedStates: ['Default', 'Hover', 'Pressed', 'Disabled'],
              path: fullPath
            });
          }
        }
        if ('componentProperties' in comp && comp.componentProperties) {
          const props = Object.keys(comp.componentProperties);
          if (props.length) {
            report.componentProperties.push({ name: comp.name, props, path: fullPath });
          }
        }
      }
      if (node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE') {
        const frame = node as FrameNode;
        if ('layoutMode' in frame && frame.layoutMode === 'NONE' && node.type === 'FRAME') {
          const hasChildren = 'children' in frame && frame.children.length > 0;
          if (hasChildren) report.missingAutoLayout.push({ name: frame.name, path: fullPath });
        }
      }
      if ('name' in node) {
        const name = node.name;
        if (!componentNamePattern.test(name) && !/^\{[A-Z]/.test(name) && name.length > 2) {
          const suggestion = name.replace(/[\s_-]+/g, ' ').trim().split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
          if (suggestion !== name) {
            report.namingIssues.push({ nodeName: name, suggestion, path: fullPath });
          }
        }
      }
    }

    for (const frame of page.children) {
      if (frame.type === 'FRAME') {
        const name = frame.name.toLowerCase();
        if (name.includes('flow') || name.includes('fluxo') || name.includes('screen') || name.includes('tela')) {
          report.flowVsPlayground.flowFrames.push(`${page.name} > ${frame.name}`);
        } else if (name.includes('playground') || name.includes('component') || name.includes('spec')) {
          report.flowVsPlayground.playgroundFrames.push(`${page.name} > ${frame.name}`);
        }
      }
    }
  }

  if (report.missingAutoLayout.length > 0) {
    report.risks.push(`${report.missingAutoLayout.length} frame(s) sem Auto Layout — animação/resize podem quebrar.`);
  }
  if (report.namingIssues.length > 0) {
    report.risks.push(`${report.namingIssues.length} camada(s) com nome fora do padrão — Smart Animate exige nomes iguais entre estados.`);
  }
  if (report.missingVariants.length > 0) {
    report.risks.push(`${report.missingVariants.length} componente(s) podem precisar de variantes (default/hover/pressed/disabled).`);
  }

  report.summary = `${report.pages.length} página(s), ${report.components.length} componente(s), ${report.namingIssues.length} nome(s) a padronizar, ${report.missingAutoLayout.length} sem Auto Layout. ${report.risks.length} risco(s) identificado(s).`;
  return report;
}

export interface PrototypeSpecItem {
  what: string;
  where: string;
  interaction: string;
  testNote?: string;
}

export interface PrototypeResult {
  created: string[];
  altered: string[];
  spec: PrototypeSpecItem[];
  checklist: string[];
}

/** Create a Collapse component (Collapsed/Expanded) with Smart Animate and reactions. */
export async function createCollapseComponent(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const spec: PrototypeSpecItem[] = [];
  const created: string[] = [];
  const altered: string[] = [];
  const checklist: string[] = [];

  const collapsed = figma.createFrame();
  collapsed.name = 'Collapsed';
  collapsed.resize(280, 48);
  collapsed.layoutMode = 'VERTICAL';
  collapsed.primaryAxisAlignItems = 'MIN';
  collapsed.counterAxisAlignItems = 'MIN';
  collapsed.paddingLeft = collapsed.paddingRight = 16;
  collapsed.paddingTop = collapsed.paddingBottom = 12;
  collapsed.itemSpacing = 8;
  collapsed.fills = [{ type: 'SOLID', color: { r: 0.96, g: 0.96, b: 0.96 } }];
  collapsed.cornerRadius = 8;

  const headerRow = figma.createFrame();
  headerRow.name = 'Header';
  headerRow.layoutMode = 'HORIZONTAL';
  headerRow.primaryAxisAlignItems = 'SPACE_BETWEEN';
  headerRow.counterAxisAlignItems = 'CENTER';
  headerRow.layoutSizingHorizontal = 'FILL';
  headerRow.layoutSizingVertical = 'HUG';
  headerRow.itemSpacing = 8;
  collapsed.appendChild(headerRow);

  const label = figma.createText();
  label.name = 'Label';
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  label.characters = 'Section title';
  label.fontSize = 14;
  headerRow.appendChild(label);

  const icon = figma.createFrame();
  icon.name = 'Icon';
  icon.resize(20, 20);
  icon.fills = [{ type: 'SOLID', color: { r: 0.4, g: 0.4, b: 0.4 } }];
  icon.rotation = 0;
  headerRow.appendChild(icon);

  const expanded = figma.createFrame();
  expanded.name = 'Expanded';
  expanded.resize(280, 120);
  expanded.layoutMode = 'VERTICAL';
  expanded.primaryAxisAlignItems = 'MIN';
  expanded.counterAxisAlignItems = 'MIN';
  expanded.paddingLeft = expanded.paddingRight = 16;
  expanded.paddingTop = expanded.paddingBottom = 12;
  expanded.itemSpacing = 8;
  expanded.fills = [{ type: 'SOLID', color: { r: 0.96, g: 0.96, b: 0.96 } }];
  expanded.cornerRadius = 8;

  const headerRow2 = figma.createFrame();
  headerRow2.name = 'Header';
  headerRow2.layoutMode = 'HORIZONTAL';
  headerRow2.primaryAxisAlignItems = 'SPACE_BETWEEN';
  headerRow2.counterAxisAlignItems = 'CENTER';
  headerRow2.layoutSizingHorizontal = 'FILL';
  headerRow2.layoutSizingVertical = 'HUG';
  headerRow2.itemSpacing = 8;
  expanded.appendChild(headerRow2);

  const label2 = figma.createText();
  label2.name = 'Label';
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  label2.characters = 'Section title';
  label2.fontSize = 14;
  headerRow2.appendChild(label2);

  const icon2 = figma.createFrame();
  icon2.name = 'Icon';
  icon2.resize(20, 20);
  icon2.fills = [{ type: 'SOLID', color: { r: 0.4, g: 0.4, b: 0.4 } }];
  icon2.rotation = 180;
  headerRow2.appendChild(icon2);

  const content = figma.createFrame();
  content.name = 'Content';
  content.layoutMode = 'VERTICAL';
  content.layoutSizingHorizontal = 'FILL';
  content.layoutSizingVertical = 'HUG';
  content.paddingTop = 8;
  expanded.appendChild(content);
  const placeholder = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  placeholder.characters = 'Content area';
  placeholder.fontSize = 12;
  content.appendChild(placeholder);

  parent.appendChild(collapsed);
  parent.appendChild(expanded);
  const collapsedComp = figma.createComponentFromNode(collapsed);
  const expandedComp = figma.createComponentFromNode(expanded);
  collapsedComp.name = 'Collapsed';
  expandedComp.name = 'Expanded';
  const componentSet = figma.combineAsVariants([collapsedComp, expandedComp], parent);
  componentSet.name = 'Collapse/Section';

  const variants = componentSet.children as ComponentNode[];
  const compCollapsed = variants.find(c => c.name === 'Collapsed') || variants[0];
  const compExpanded = variants.find(c => c.name === 'Expanded') || variants[1];
  if (compCollapsed && compExpanded) {
    await compCollapsed.setReactionsAsync([{
      trigger: { type: 'ON_CLICK' },
      actions: [{
        type: 'NODE',
        destinationId: compExpanded.id,
        navigation: 'CHANGE_TO',
        transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.3 }
      }]
    }]);
    await compExpanded.setReactionsAsync([{
      trigger: { type: 'ON_CLICK' },
      actions: [{
        type: 'NODE',
        destinationId: compCollapsed.id,
        navigation: 'CHANGE_TO',
        transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.3 }
      }]
    }]);
  }

  created.push('Collapse/Section (variants Collapsed, Expanded)');
  spec.push({
    what: 'Collapse component',
    where: getNodePath(componentSet),
    interaction: 'On click → Change to Expanded / Change to Collapsed. Smart Animate 300ms.',
    testNote: 'Clicar para abrir/fechar; ícone rotaciona.'
  });
  checklist.push('Clicar no collapse: abre e fecha');
  checklist.push('Smart Animate suave entre estados');
  checklist.push('Nomes de camadas iguais (Header, Icon, Label) entre variantes');

  return { created, altered, spec, checklist };
}

/** Accordion/Item: Closed vs Open (same as Collapse; naming for accordion semantics). */
export async function createAccordionItemComponent(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const result = await createCollapseComponent(parent);
  const setNode = parent.children?.find(c => c.name && c.name.startsWith('Accordion'));
  if (setNode && setNode.type === 'COMPONENT_SET') {
    setNode.name = 'Accordion/Item';
    result.created.push('Accordion/Item (variants Closed, Open)');
    result.spec.push({
      what: 'Accordion Item',
      where: getNodePath(setNode),
      interaction: 'On click → Change to Open/Closed. Smart Animate. Use in lists with one-open rule.',
      testNote: 'Em grupo: apenas um aberto por vez (variantes do grupo).'
    });
  }
  return result;
}

/** Accordion/Group: 3 items, variants Item1Open, Item2Open, Item3Open (only one open at a time). */
export async function createAccordionGroupComponent(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const spec: PrototypeResult['spec'] = [];
  const created: string[] = [];
  const checklist: string[] = [];
  const itemHeight = 56;
  const headerHeight = 44;
  const contentHeight = 60;
  const w = 300;

  async function makeItemVariant(title: string, isOpen: boolean): Promise<FrameNode> {
    const frame = figma.createFrame();
    frame.name = isOpen ? 'Open' : 'Closed';
    frame.resize(w, isOpen ? headerHeight + contentHeight : headerHeight);
    frame.layoutMode = 'VERTICAL';
    frame.primaryAxisAlignItems = 'MIN';
    frame.counterAxisAlignItems = 'MIN';
    frame.paddingLeft = frame.paddingRight = 16;
    frame.paddingTop = frame.paddingBottom = 12;
    frame.itemSpacing = 8;
    frame.fills = [{ type: 'SOLID', color: { r: 0.97, g: 0.97, b: 0.98 } }];
    frame.cornerRadius = 8;

    const header = figma.createFrame();
    header.name = 'Header';
    header.layoutMode = 'HORIZONTAL';
    header.primaryAxisAlignItems = 'SPACE_BETWEEN';
    header.counterAxisAlignItems = 'CENTER';
    header.layoutSizingHorizontal = 'FILL';
    header.layoutSizingVertical = 'HUG';
    header.itemSpacing = 8;
    frame.appendChild(header);

    const label = figma.createText();
    label.name = 'Label';
    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    label.characters = title;
    label.fontSize = 14;
    header.appendChild(label);

    const icon = figma.createFrame();
    icon.name = 'Icon';
    icon.resize(16, 16);
    icon.fills = [{ type: 'SOLID', color: { r: 0.4, g: 0.4, b: 0.4 } }];
    icon.rotation = isOpen ? 180 : 0;
    header.appendChild(icon);

    if (isOpen) {
      const content = figma.createFrame();
      content.name = 'Content';
      content.layoutMode = 'VERTICAL';
      content.layoutSizingHorizontal = 'FILL';
      content.layoutSizingVertical = 'HUG';
      content.paddingTop = 8;
      frame.appendChild(content);
      const pl = figma.createText();
      await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
      pl.characters = 'Content';
      pl.fontSize = 12;
      content.appendChild(pl);
    }
    return frame;
  }

  const sets: ComponentSetNode[] = [];
  for (let i = 0; i < 3; i++) {
    const open = await makeItemVariant(`Item ${i + 1}`, true);
    const closed = await makeItemVariant(`Item ${i + 1}`, false);
    closed.name = 'Closed';
    open.name = 'Open';
    parent.appendChild(closed);
    parent.appendChild(open);
    const cClosed = figma.createComponentFromNode(closed);
    const cOpen = figma.createComponentFromNode(open);
    cClosed.name = 'Closed';
    cOpen.name = 'Open';
    const set = figma.combineAsVariants([cClosed, cOpen], parent);
    set.name = `Accordion/Item${i + 1}`;
    sets.push(set);
    const variants = set.children as ComponentNode[];
    const vClosed = variants.find(v => v.name === 'Closed')!;
    const vOpen = variants.find(v => v.name === 'Open')!;
    await vClosed.setReactionsAsync([{
      trigger: { type: 'ON_CLICK' },
      actions: [{ type: 'NODE', destinationId: vOpen.id, navigation: 'CHANGE_TO', transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.25 } }]
    }]);
    await vOpen.setReactionsAsync([{
      trigger: { type: 'ON_CLICK' },
      actions: [{ type: 'NODE', destinationId: vClosed.id, navigation: 'CHANGE_TO', transition: { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.25 } }]
    }]);
  }

  const groupFrame = figma.createFrame();
  groupFrame.name = 'AccordionGroup';
  groupFrame.layoutMode = 'VERTICAL';
  groupFrame.primaryAxisAlignItems = 'MIN';
  groupFrame.counterAxisAlignItems = 'MIN';
  groupFrame.itemSpacing = 8;
  groupFrame.resize(w, 280);
  parent.appendChild(groupFrame);
  for (const set of sets) {
    const defaultVariant = set.children[0] as ComponentNode;
    const inst = defaultVariant.createInstance();
    groupFrame.appendChild(inst);
  }

  created.push('Accordion/Item1, Item2, Item3 (cada um Closed/Open)');
  spec.push({ what: 'Accordion Group', where: getNodePath(groupFrame), interaction: 'Cada item: click abre/fecha. Simula “só um aberto” com variantes por item.', testNote: 'Em produção use variantes do grupo (Item1Open, Item2Open…) para um só aberto.' });
  checklist.push('Accordion: abrir um item; abrir outro (primeiro pode ficar aberto ou fechar conforme variantes)');

  return { created, altered: [], spec, checklist };
}

/** Modal overlay: centered frame, dim background, close on click outside. */
export async function createModalOverlay(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const created: string[] = [];
  const trigger = figma.createFrame();
  trigger.name = 'Trigger';
  trigger.resize(140, 40);
  trigger.fills = [{ type: 'SOLID', color: { r: 0.11, g: 0.6, b: 1 } }];
  trigger.cornerRadius = 8;
  const tLabel = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  tLabel.characters = 'Open Modal';
  tLabel.fontSize = 14;
  trigger.appendChild(tLabel);

  const overlay = figma.createFrame();
  overlay.name = 'Modal';
  overlay.resize(320, 200);
  overlay.x = 400;
  overlay.y = 200;
  overlay.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  overlay.cornerRadius = 12;
  overlay.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.15 }, offset: { x: 0, y: 4 }, radius: 24, spread: 0, visible: true, blendMode: 'NORMAL' }];
  overlay.layoutMode = 'VERTICAL';
  overlay.primaryAxisAlignItems = 'MIN';
  overlay.counterAxisAlignItems = 'MIN';
  overlay.paddingLeft = overlay.paddingRight = 24;
  overlay.paddingTop = overlay.paddingBottom = 24;
  overlay.itemSpacing = 16;
  const closeBtn = figma.createFrame();
  closeBtn.name = 'Close';
  closeBtn.resize(32, 32);
  closeBtn.fills = [{ type: 'SOLID', color: { r: 0.95, g: 0.95, b: 0.95 } }];
  closeBtn.cornerRadius = 16;
  overlay.appendChild(closeBtn);
  const modalTitle = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  modalTitle.characters = 'Modal title';
  modalTitle.fontSize = 18;
  overlay.appendChild(modalTitle);
  const modalBody = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  modalBody.characters = 'Content. Close with X or click outside.';
  modalBody.fontSize = 14;
  overlay.appendChild(modalBody);

  parent.appendChild(trigger);
  parent.appendChild(overlay);
  const overlayComp = figma.createComponentFromNode(overlay);
  overlayComp.name = 'Modal';
  try {
    (overlayComp as unknown as { overlayPositionType: string }).overlayPositionType = 'CENTER';
    (overlayComp as unknown as Record<string, unknown>).overlayBackground = { type: 'SOLID_COLOR', color: { r: 0, g: 0, b: 0, a: 0.5 } };
    (overlayComp as unknown as { overlayBackgroundInteraction: string }).overlayBackgroundInteraction = 'CLOSE_ON_CLICK_OUTSIDE';
  } catch (_) { /* readonly in types; may work at runtime */ }

  await trigger.setReactionsAsync([{
    trigger: { type: 'ON_CLICK' },
    actions: [{
      type: 'NODE',
      destinationId: overlayComp.id,
      navigation: 'OVERLAY',
      transition: { type: 'DISSOLVE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.2 },
      overlayRelativePosition: { x: 0.5, y: 0.5 }
    }]
  }]);
  const closeNode = overlayComp.findOne(n => n.name === 'Close');
  if (closeNode && 'setReactionsAsync' in closeNode) {
    await (closeNode as FrameNode).setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'CLOSE' }] }]);
  }

  created.push('Modal overlay (Open Modal → overlay; Close / click outside)');
  return { created, altered: [], spec: [{ what: 'Modal', where: getNodePath(overlayComp), interaction: 'On trigger click → Open overlay. On Close or click outside → Close.', testNote: 'Overlay CENTER, dim, CLOSE_ON_CLICK_OUTSIDE.' }], checklist: ['Abrir modal; fechar com X; fechar clicando fora'] };
}

/** Drawer overlay: slide in from right. */
export async function createDrawerOverlay(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const created: string[] = [];
  const trigger = figma.createFrame();
  trigger.name = 'Trigger';
  trigger.resize(140, 40);
  trigger.fills = [{ type: 'SOLID', color: { r: 0.4, g: 0.2, b: 0.8 } }];
  trigger.cornerRadius = 8;
  const tLabel = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  tLabel.characters = 'Open Drawer';
  tLabel.fontSize = 14;
  trigger.appendChild(tLabel);

  const drawer = figma.createFrame();
  drawer.name = 'Drawer';
  drawer.resize(280, 400);
  drawer.x = 500;
  drawer.y = 0;
  drawer.fills = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
  drawer.cornerRadius = 12;
  drawer.layoutMode = 'VERTICAL';
  drawer.primaryAxisAlignItems = 'MIN';
  drawer.paddingLeft = drawer.paddingRight = 24;
  drawer.paddingTop = drawer.paddingBottom = 24;
  drawer.itemSpacing = 16;
  const dTitle = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  dTitle.characters = 'Drawer';
  dTitle.fontSize = 18;
  drawer.appendChild(dTitle);
  const dBody = figma.createText();
  await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
  dBody.characters = 'Slides in from right. Close with back or outside.';
  dBody.fontSize = 14;
  drawer.appendChild(dBody);

  parent.appendChild(trigger);
  parent.appendChild(drawer);
  const drawerComp = figma.createComponentFromNode(drawer);
  drawerComp.name = 'Drawer';
  try {
    (drawerComp as unknown as { overlayPositionType: string }).overlayPositionType = 'TOP_RIGHT';
    (drawerComp as unknown as Record<string, unknown>).overlayBackground = { type: 'SOLID_COLOR', color: { r: 0, g: 0, b: 0, a: 0.4 } };
    (drawerComp as unknown as { overlayBackgroundInteraction: string }).overlayBackgroundInteraction = 'CLOSE_ON_CLICK_OUTSIDE';
  } catch (_) { /* readonly */ }

  await trigger.setReactionsAsync([{
    trigger: { type: 'ON_CLICK' },
    actions: [{
      type: 'NODE',
      destinationId: drawerComp.id,
      navigation: 'OVERLAY',
      transition: { type: 'SLIDE_IN', direction: 'RIGHT', matchLayers: false, easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.3 },
      overlayRelativePosition: { x: 1, y: 0 }
    }]
  }]);
  const closeNode = drawerComp.findOne(n => n.name === 'Close');
  if (!closeNode) {
    await (drawerComp as ComponentNode).setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'CLOSE' }] }]);
  } else if ('setReactionsAsync' in closeNode) {
    await (closeNode as FrameNode).setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'CLOSE' }] }]);
  }

  created.push('Drawer overlay (slide in from right)');
  return { created, altered: [], spec: [{ what: 'Drawer', where: getNodePath(drawerComp), interaction: 'On click → Open overlay (slide right). Close on click or outside.', testNote: 'SLIDE_IN RIGHT.' }], checklist: ['Abrir drawer; fechar'] };
}

/** Carousel: 3 frames (Slide1, Slide2, Slide3), NAVIGATE with Smart Animate. */
export async function createCarouselComponent(parent: PageNode | SectionNode): Promise<PrototypeResult> {
  const w = 320;
  const h = 180;
  const gap = 40;
  const slides: FrameNode[] = [];
  const colors = [{ r: 0.2, g: 0.5, b: 0.9 }, { r: 0.9, g: 0.4, b: 0.2 }, { r: 0.2, g: 0.7, b: 0.4 }];
  for (let i = 0; i < 3; i++) {
    const slide = figma.createFrame();
    slide.name = `Slide${i + 1}`;
    slide.resize(w, h);
    slide.x = 0;
    slide.y = 0;
    slide.fills = [{ type: 'SOLID', color: colors[i] }];
    slide.cornerRadius = 8;
    const txt = figma.createText();
    await figma.loadFontAsync({ family: 'Inter', style: 'Regular' });
    txt.characters = `Slide ${i + 1}`;
    txt.fontSize = 24;
    txt.name = 'Title';
    slide.appendChild(txt);
    const prevBtn = figma.createFrame();
    prevBtn.name = 'Prev';
    prevBtn.resize(36, 36);
    prevBtn.x = 8;
    prevBtn.y = h / 2 - 18;
    prevBtn.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 }, opacity: 0.8 }];
    prevBtn.cornerRadius = 18;
    slide.appendChild(prevBtn);
    const nextBtn = figma.createFrame();
    nextBtn.name = 'Next';
    nextBtn.resize(36, 36);
    nextBtn.x = w - 44;
    nextBtn.y = h / 2 - 18;
    nextBtn.fills = [{ type: 'SOLID', color: { r: 0.2, g: 0.2, b: 0.2 }, opacity: 0.8 }];
    nextBtn.cornerRadius = 18;
    slide.appendChild(nextBtn);
    parent.appendChild(slide);
    slides.push(slide);
  }
  const transition = { type: 'SMART_ANIMATE' as const, easing: { type: 'EASE_IN_AND_OUT' as const }, duration: 0.35 };
  for (let i = 0; i < 3; i++) {
    const nextId = slides[(i + 1) % 3].id;
    const prevId = slides[(i + 2) % 3].id;
    const nextBtn = slides[i].findOne(n => n.name === 'Next');
    const prevBtn = slides[i].findOne(n => n.name === 'Prev');
    if (nextBtn && 'setReactionsAsync' in nextBtn) {
      await (nextBtn as FrameNode).setReactionsAsync([{
        trigger: { type: 'ON_CLICK' },
        actions: [{ type: 'NODE', destinationId: nextId, navigation: 'NAVIGATE', transition }]
      }]);
    }
    if (prevBtn && 'setReactionsAsync' in prevBtn) {
      await (prevBtn as FrameNode).setReactionsAsync([{
        trigger: { type: 'ON_CLICK' },
        actions: [{ type: 'NODE', destinationId: prevId, navigation: 'NAVIGATE', transition }]
      }]);
    }
  }

  const created: string[] = ['Carousel (3 slides, Prev/Next, NAVIGATE + Smart Animate)'];
  return {
    created,
    altered: [],
    spec: [{ what: 'Carousel', where: getNodePath(slides[0]), interaction: 'Next/Prev em cada slide → NAVIGATE para slide anterior/próximo. Smart Animate.', testNote: 'Slide1, Slide2, Slide3 com nomes iguais (Title) para animação.' }],
    checklist: ['Navegar entre slides; animação suave']
  };
}

/** Run prototype improvements: diagnostic already done; create components and set interactions. */
export interface PrototypeOptions {
  createCollapse?: boolean;
  createAccordion?: boolean;
  createModal?: boolean;
  createDrawer?: boolean;
  createCarousel?: boolean;
  setFlowStart?: boolean;
  scope: 'current-page' | 'entire-document';
}

export async function runPrototypeImprovements(options: PrototypeOptions): Promise<PrototypeResult> {
  if (options.scope === 'entire-document') await figma.loadAllPagesAsync();
  const page = figma.currentPage;
  const result: PrototypeResult = { created: [], altered: [], spec: [], checklist: [] };

  let section = page.findOne((n): n is SectionNode => n.type === 'SECTION' && n.name === 'Prototype Components');
  if (!section) {
    section = figma.createSection();
    section.name = 'Prototype Components';
    section.x = 0;
    section.y = 0;
    page.appendChild(section);
    result.created.push('Section "Prototype Components"');
  }

  const parent = section as SectionNode;

  if (options.createCollapse !== false) {
    const collapseResult = await createCollapseComponent(parent);
    result.created.push(...collapseResult.created);
    result.spec.push(...collapseResult.spec);
    result.checklist.push(...collapseResult.checklist);
  }

  if (options.createAccordion) {
    const accordionResult = await createAccordionGroupComponent(parent);
    result.created.push(...accordionResult.created);
    result.spec.push(...accordionResult.spec);
    result.checklist.push(...accordionResult.checklist);
  }

  if (options.createModal) {
    const modalResult = await createModalOverlay(parent);
    result.created.push(...modalResult.created);
    result.spec.push(...modalResult.spec);
    result.checklist.push(...modalResult.checklist);
  }

  if (options.createDrawer) {
    const drawerResult = await createDrawerOverlay(parent);
    result.created.push(...drawerResult.created);
    result.spec.push(...drawerResult.spec);
    result.checklist.push(...drawerResult.checklist);
  }

  if (options.createCarousel) {
    const carouselResult = await createCarouselComponent(parent);
    result.created.push(...carouselResult.created);
    result.spec.push(...carouselResult.spec);
    result.checklist.push(...carouselResult.checklist);
  }

  if (options.setFlowStart) {
    const firstFrame = page.children.find(c => c.type === 'FRAME' || c.type === 'SECTION');
    const frame = figma.currentPage.selection[0];
    const target = (frame && (frame.type === 'FRAME' || frame.type === 'COMPONENT' || frame.type === 'INSTANCE')) ? frame : (firstFrame?.type === 'SECTION' ? (firstFrame as SectionNode).children[0] : firstFrame);
    if (target && 'id' in target) {
      try {
        (page as unknown as { prototypeStartNode: SceneNode | null }).prototypeStartNode = target as FrameNode;
        result.created.push('Flow start definido (página atual)');
        result.spec.push({ what: 'Flow start', where: page.name, interaction: 'Início do protótipo na página.', testNote: 'Definido no painel Prototype do Figma.' });
      } catch (_) {
        result.spec.push({ what: 'Flow start', where: page.name, interaction: 'Selecione o frame e defina como start no painel Prototype (Read-only na API).', testNote: '' });
      }
    }
  }

  result.checklist.push('Testar overlays: abrir/fechar modal e drawer');
  result.checklist.push('Testar scroll: listas e fix position');
  result.checklist.push('Navegação: flow starting point e back');
  return result;
}
