/** Browser display binding for the shared semantic filter. Not admission. */
import {semanticTextMatch} from '../../contracts/map-workbench/semantic-filter.ts';

export function markSemantic(el: Element, label: string, id: string) {
  el.setAttribute('data-semantic-label', label);
  el.setAttribute('data-semantic-id', id);
}

export function applySemanticVisibility(root: ParentNode, query: string) {
  let shown = 0, total = 0;
  for (const el of root.querySelectorAll('[data-semantic-id]')) {
    total++;
    const match = semanticTextMatch(el.getAttribute('data-semantic-label') ?? '', el.getAttribute('data-semantic-id') ?? '', query);
    if (match) shown++;
    if (el instanceof SVGElement) el.style.display = match ? '' : 'none';
    else (el as HTMLElement).hidden = !match;
  }
  return {shown, total};
}
