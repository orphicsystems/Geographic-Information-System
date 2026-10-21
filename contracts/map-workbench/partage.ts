/** Selective control reuse. Not a package install or a second shell. */
const fail = (code: string): never => { throw Error(code); };
const text = (value: unknown) => {
  if (typeof value !== 'string' || !value.trim() || value.length > 160 || /[<>]/.test(value) || /[\u0000-\u001f]/.test(value))
    fail('partage-label');
  return value;
};

export function partageDecision(input: unknown) {
  const value = input as any;
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('partage-request');
  if (value.owner !== undefined && value.owner !== 'host') fail('partage-owner');
  if (value.id !== 'MREF-01' || value.export !== 'legend') fail('partage-excluded');
  return {
    schema: 'wls.map-partage.v1' as const,
    id: 'MREF-01' as const,
    export: 'legend' as const,
    role: 'structured-display' as const,
    label: text(value.label),
    mounted: false,
    packageInstalled: false,
    owners: { command: 'host', status: 'host', layout: 'host' } as const,
    excluded: ['react', 'html-control', 'maplibre-gl-extend', 'maplibre-gl-html-widget'],
  };
}
