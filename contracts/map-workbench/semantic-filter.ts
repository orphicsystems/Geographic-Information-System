/** Shared semantic filter for one committed as-of. Display only; no admission or tag upgrade. */
import {mapTime} from './time.ts';

export const evidenceTags = ['VERIFIED', 'INFERRED', 'ASSUMED', 'DERIVED'] as const;
export type EvidenceTag = typeof evidenceTags[number];
export type SemanticView = {
  schema: 'wls.semantic-filter.v1';
  product: 'materials' | 'corridor' | 'procurement';
  cutoff: string;
  query: string;
  evidenceTags: EvidenceTag[] | null;
};

const products = ['materials', 'corridor', 'procurement'];

export function semanticQuery(query: unknown): string {
  if (typeof query !== 'string' || !query.isWellFormed() || new TextEncoder().encode(query).length > 4096)
    throw Error('semantic-query');
  return query.toLowerCase();
}

export function semanticView(input: unknown): SemanticView {
  const value = input as any;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('semantic-view');
  if (!products.includes(value.product)) throw Error('semantic-view');
  const cutoff = mapTime(value.cutoff, true);
  const query = typeof value.query === 'string' ? value.query : (() => { throw Error('semantic-query'); })();
  semanticQuery(query);
  let tags: EvidenceTag[] | null = null;
  if (value.evidenceTags !== null && value.evidenceTags !== undefined) {
    if (!Array.isArray(value.evidenceTags) || value.evidenceTags.length > evidenceTags.length) throw Error('semantic-evidence-tag');
    const selected: EvidenceTag[] = value.evidenceTags.map((tag: unknown) => {
      if (!evidenceTags.includes(tag as EvidenceTag)) throw Error('semantic-evidence-tag');
      return tag as EvidenceTag;
    });
    if (new Set(selected).size !== selected.length) throw Error('semantic-evidence-tag');
    tags = selected;
  }
  return {schema: 'wls.semantic-filter.v1', product: value.product, cutoff, query, evidenceTags: tags};
}

export function semanticTextMatch(label: string, id: string, query: string): boolean {
  return (label + ' ' + id).toLowerCase().includes(semanticQuery(query));
}

export function semanticMatch(record: any, view: SemanticView, label: (record: any) => string): boolean {
  const committed = semanticView(view);
  if (record?.cutoff !== undefined && record.cutoff !== null && record.cutoff !== committed.cutoff)
    throw Error('semantic-as-of-diverged');
  if (committed.evidenceTags) {
    if (!committed.evidenceTags.includes(record?.evidenceTag)) return false;
  }
  return semanticTextMatch(label(record), String(record?.id ?? ''), committed.query);
}

export function coordinateSemanticViews(views: unknown[]): SemanticView {
  if (!Array.isArray(views) || views.length < 1 || views.length > 8) throw Error('semantic-view');
  const [first, ...rest] = views.map(semanticView);
  for (const view of rest) {
    if (view.product !== first.product || view.cutoff !== first.cutoff || view.query !== first.query
      || JSON.stringify(view.evidenceTags) !== JSON.stringify(first.evidenceTags))
      throw Error('semantic-view-diverged');
  }
  return first;
}
