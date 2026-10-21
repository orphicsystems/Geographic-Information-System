/** One investigation presentation. Reads retained products; admits nothing. */
const products = ['materials', 'corridor', 'procurement'];

export async function loadInvestigation({cutoff, purpose, projectionRefs, load}) {
  const presented = {};
  for (const product of products) {
    if (!projectionRefs?.[product]) {
      presented[product] = {status: 'unavailable', reason: 'pin-absent'};
      continue;
    }
    try {
      presented[product] = {status:'retained', ...await load(product, projectionRefs[product])};
    } catch (error) {
      if (error?.code === 'rights-blocked') throw error;
      presented[product] = {status: 'unavailable', reason: error?.code || error?.message || 'unavailable'};
    }
  }
  const retained = products.filter(product => presented[product].status === 'retained');
  return {
    schema: 'wls.investigation.v1',
    pilot: 'TRADEWIND',
    cutoff,
    purpose: purpose ?? null,
    products: presented,
    coverage: retained.length === products.length ? 'complete-pins' : 'partial',
    physicalAcceptance: 'not-established',
    release: 'no-go',
    limitations: [
      'Retained product occurrences are presented together. This read does not acquire sources, execute analysis, or admit records.',
      'A missing pin or failed product read stays unavailable. It is not replaced with fixture evidence.',
    ],
  };
}
