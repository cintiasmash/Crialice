/**
 * Crialice Assistant — Enterprise Figma rules reference.
 * Naming, Atomic Design, Auto Layout, Tokens, Color governance.
 * Always ask for approval before applying destructive actions.
 */

export const CONTEXTS = ['Shop', 'Share', 'Giftee'] as const;
export const ATOMIC_LEVELS = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'] as const;

/** Layer naming: PascalCase, no spaces, no snake/kebab. Variables as {PascalCase}. */
export function normalizeLayerName(name: string): string {
  let out = name.trim();
  // Normalize variable placeholders: { text } -> {Text}, partner_name -> {PartnerName}
  out = out.replace(/\{\s*([^}]+)\s*\}/g, (_, v) => {
    const normalized = v.trim().replace(/[\s_-]+/g, ' ').split(' ')
      .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('');
    return `{${normalized}}`;
  });
  // Non-variable parts: PascalCase (e.g. "campaign name" -> "CampaignName")
  const parts: string[] = [];
  let i = 0;
  while (i < out.length) {
    if (out[i] === '{') {
      const end = out.indexOf('}', i);
      if (end !== -1) {
        parts.push(out.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }
    const chunk: string[] = [];
    while (i < out.length && out[i] !== '{') {
      const c = out[i];
      if (c === ' ' || c === '_' || c === '-') {
        if (chunk.length) parts.push(chunk.join(''));
        chunk.length = 0;
        i++;
        continue;
      }
      chunk.push(c);
      i++;
    }
    if (chunk.length) {
      const word = chunk.join('');
      const pascal = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      parts.push(pascal);
    }
  }
  return parts.join('');
}

/** Check if name looks like a generic one to avoid (Component1, Frame23, Test). */
export function isGenericName(name: string): boolean {
  const lower = name.toLowerCase();
  if (/^(component|frame|group|rectangle|ellipse|text)\d*$/.test(lower)) return true;
  if (lower === 'test' || lower === 'copy' || lower === 'temp') return true;
  return false;
}

/** Responsive hierarchy: Root → Container → Stack → Block → Element. */
export const HIERARCHY_LEVELS = ['Root', 'Container', 'Stack', 'Block', 'Element'] as const;

/** Dimension token scale (numeric values for replacement when variable not available). */
export const DIMENSION_SCALE: Record<string, number> = {
  'dimension-1': 4,
  'dimension-2': 8,
  'dimension-3': 12,
  'dimension-4': 16,
  'dimension-5': 20,
  'dimension-6': 24,
  'dimension-8': 32,
  'dimension-9': 40,
  'dimension-10': 64,
};

/** Semantic color groups for governance (light/dark). */
export const SEMANTIC_GROUPS = [
  'background', 'surface', 'text', 'border', 'action', 'icon', 'overlay'
] as const;
