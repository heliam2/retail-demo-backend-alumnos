// Delivery selection from Diseño de casos, columns A/F/L, Excel v1.37, with explicit scope exclusions.
const cp = number => 'CP-' + String(number).padStart(3, '0');
const catalogueExclusions = ['CP-012', 'CP-013'].map(id => ({
  id, reason: 'Excluded from automation scope by the user; original Excel and historical results retained',
}));
const wishlistRollbackExclusions = ['CP-037', 'CP-038'].map(id => ({
  id, reason: 'Excluded from automation scope by the user; historical tooling blocks retained',
}));
const visitorReviewExclusion = {
  id: 'CP-047', reason: 'Excluded from automation scope by the user; historical results retained',
};
const deliveryCheckoutExclusions = ['CP-015', 'CP-039'].map(id => ({
  id, reason: 'Excluded from final delivery by the user; historical results retained',
}));
const campaign = Object.freeze({
  name: 'candidatos-si',
  karate: [2,3,4,5,6,7,10,11,16,17,18,19,20,21,22,23,24,25,26,27,28,30,32,33,35,36,42,43,44,49,50,51,52,53,54,58,64,65,68,69,70,72,73].map(cp),
  e2e: [23,69].map(cp),
  get planned() { return new Set([...this.karate, ...this.e2e]).size; },
  exclusions: [
    { id: 'CP-008', reason: 'Local scope decision; original Excel preserved' },
    { id: 'CP-009', reason: 'Local scope decision; original Excel preserved' },
    ...catalogueExclusions,
    ...wishlistRollbackExclusions,
    ...deliveryCheckoutExclusions,
    { id: 'CP-031', reason: 'Excluded from automation scope by the user; original Excel and historical results retained' },
    ...[1,29,41,55].map(number => ({ id: cp(number), reason: 'Excluded from Playwright scope by the user' })),
    { id: 'CP-045', reason: 'Local scope decision; original tests preserved' },
    visitorReviewExclusion,
    { id: 'CP-074', reason: 'Administrative scope excluded; original sources preserved' },
    { id: 'CP-056', reason: 'No independently observable payment record; residual risk: payment reconciliation unverified' },
    { id: 'CP-057', reason: 'No payment query interface; residual risk: payment authorization unverified' },
    { id: 'CP-059', reason: 'No defined checkout operation identity; residual risk: retry deduplication unverified' },
  ],
});
function summarizeCases(rows, planned, inventory = rows) {
  if (new Set(rows.map(row => row.key)).size !== rows.length) throw new Error('Duplicate scenario identity');
  const cases = planned.map(id => {
    const variants = rows.filter(row => row.ids.includes(id));
    const expectedVariants = inventory.filter(row => row.ids.includes(id)).map(row => row.key);
    const missingVariants = expectedVariants.filter(key => !variants.some(row => row.key === key));
    const status = variants.some(row => row.status === 'failed') ? 'failed' :
      variants.some(row => row.status === 'blocked') ? 'blocked' :
      expectedVariants.length && !missingVariants.length && variants.every(row => expectedVariants.includes(row.key) && row.status === 'passed') ? 'passed' : 'not-run';
    return { id, status, variants: variants.map(row => row.key), expectedVariants, missingVariants };
  });
  return { counts: { planned: planned.length, implemented: cases.filter(row => row.expectedVariants.length).length,
    executed: cases.filter(row => ['passed', 'failed'].includes(row.status)).length,
    passed: cases.filter(row => row.status === 'passed').length, failed: cases.filter(row => row.status === 'failed').length,
    blocked: cases.filter(row => row.status === 'blocked').length, notRun: cases.filter(row => row.status === 'not-run').length }, cases };
}
module.exports = { campaign, catalogueExclusions, wishlistRollbackExclusions, visitorReviewExclusion, deliveryCheckoutExclusions, summarizeCases };
