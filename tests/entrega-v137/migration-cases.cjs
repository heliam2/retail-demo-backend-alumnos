// The variants in each group follow the order of the frozen Jest baseline.
// The order of scenarios in Karate reports is irrelevant.
const groups = [
  ["componentes/auth-profile/auth-profile.v137", "componentes/auth-profile", [
    "CP-002.name-1", "CP-002.name-2", "CP-002.name-50", "CP-002.name-51",
    "CP-003.duplicate",
    "CP-004.no-at", "CP-004.no-domain", "CP-004.no-local", "CP-004.whitespace",
    "CP-005.password-5", "CP-005.password-6",
    "CP-064.password-11", "CP-064.password-12", "CP-064.password-13",
    "CP-065.no-letters", "CP-065.no-digits", "CP-065.no-special", "CP-065.all-classes",
    "CP-007.generic-login-error", "CP-053.same-password",
    "CP-054.password-5", "CP-054.password-6", "CP-054.password-12", "CP-054.password-13",
    "CP-054.no-letters", "CP-054.no-digits", "CP-054.no-special", "CP-060.generic-500",
  ]],
  ["componentes/cart-checkout/cart-checkout.v137", "componentes/cart-checkout", [
    "CP-016.sold-out", "CP-017.quantity-0", "CP-017.quantity-1", "CP-017.quantity-5",
    "CP-017.quantity-6", "CP-022.empty", "CP-028.half-up",
  ]],
  ["componentes/coupons/orders.quote.cp027", "componentes/coupon-use", ["CP-027.component"]],
  ["componentes/reviews/reviews.v137", "componentes/reviews", [
    "CP-040.list", "CP-042.rating-0", "CP-043.rating-6",
    "CP-073.comment-499", "CP-073.comment-500", "CP-073.comment-501",
  ]],
  ["integracion/auth-profile/auth-profile.v137", "integracion/auth-profile", [
    "CP-006.login", "CP-049.profile", "CP-052.password", "CP-067.expiry",
  ]],
  ["integracion/cart-checkout/cart-checkout.v137", "integracion/cart-checkout", [
    "CP-019.combine", "CP-021.relogin", "CP-023.quote", "CP-030.stock-drop", "CP-058.reprice",
  ]],
  ["integracion/coupons/coupon-quote.cp024-cp026", "integracion/coupon-quote", [
    "CP-024.valid", "CP-025.minimum", "CP-026.active-valid-enough", "CP-026.active-valid-low",
    "CP-026.active-expired-enough", "CP-026.active-expired-low", "CP-026.inactive-valid-enough",
    "CP-026.inactive-valid-low", "CP-026.inactive-expired-enough", "CP-026.inactive-expired-low", "CP-026.missing",
  ]],
  ["integracion/coupons/coupon-single-use.cp027", "integracion/coupon-use", ["CP-027.second-use", "CP-027.first-use"]],
  ["integracion/order-history/order-history.v137", "integracion/order-history", ["CP-032.own-order"]],
  ["integracion/reviews/reviews.v137", "integracion/reviews", ["CP-044.update", "CP-045.delete-own"]],
].map(([legacy, feature, keys]) => ({
  legacy: "tests/" + legacy + ".test.js",
  archive: "tests/" + legacy + ".jest-baseline.cjs",
  file: "tests/entrega-v137/" + feature + ".feature",
  level: feature.split("/")[0],
  keys,
}));

const idsFor = (key) => key === "CP-017.quantity-6" ? ["CP-017", "CP-018"] : [key.slice(0, 6)];
const variants = groups.flatMap(({ file, keys, level, archive }) => keys.map((key, index) => ({
  key, file, ids: idsFor(key), level, classification: "CP", scenario: key,
  source: archive, sourceVariant: index + 1,
})));
if (new Set(variants.map(({ key }) => key)).size !== variants.length) {
  throw new Error("Duplicate variant key in the migration inventory");
}

function expectedCases(selected) {
  return selected ? variants.filter(({ ids }) => ids.includes(selected)) : variants;
}

// Frozen migration groups above remain the historical 67-variant parity inventory.
// Scope exclusions are not skipped tests and never become passes.
const { campaign, catalogueExclusions, wishlistRollbackExclusions, visitorReviewExclusion, deliveryCheckoutExclusions } = require('./campaign.cjs');
const exclusions = [
  ...catalogueExclusions,
  ...wishlistRollbackExclusions,
  ...deliveryCheckoutExclusions,
  visitorReviewExclusion,
  { id: "CP-045", reason: "Excluded by the user in a separate scope decision; original tests retained" },
  { id: "CP-074", reason: "Administrative scope excluded; original sources retained" },
];
const profileComponent = "tests/entrega-v137/componentes/auth-profile.feature";
const additions = [
  { key: "CP-050.email-immutable", ids: ["CP-050"], file: profileComponent,
    level: "componentes", classification: "CP", source: profileComponent, sourceScenario: "CP-050" },
  { key: "CP-051.role-immutable", ids: ["CP-051"], file: profileComponent,
    level: "componentes", classification: "CP", source: profileComponent, sourceScenario: "CP-051" },
  { key: "CP-033.other-order", ids: ["CP-033"], file: "tests/entrega-v137/integracion/order-access.feature",
    level: "integracion", classification: "CP", source: "tests/entrega-v137/integracion/order-access.feature",
    sourceScenario: "CP-033.other-order" },
  { key: "CP-068.valparaiso", ids: ["CP-068"], file: "tests/entrega-v137/integracion/shipping.feature",
    level: "integracion", classification: "CP", source: "tests/integracion/shipping/despacho-regional.feature", sourceScenario: "CP-068" },
  { key: "CP-069.temuco", ids: ["CP-069"], file: "tests/entrega-v137/integracion/shipping.feature",
    level: "integracion", classification: "CP", source: "tests/integracion/shipping/despacho-regional.feature", sourceScenario: "CP-069" },
  { key: "CP-072.no-prior-purchase", ids: ["CP-072"], file: "tests/entrega-v137/componentes/reviews.feature",
    level: "componentes", classification: "CP", source: "tests/entrega-v137/componentes/reviews.feature", sourceScenario: "CP-072" },
  { key: "TECH.address-update", ids: [], file: "tests/entrega-v137/integracion/addresses.feature",
    level: "integracion", classification: "technical/noCP", source: "tests/integracion/addresses/addresses.v137.jest-baseline.cjs",
    sourceScenario: "address update persists the new street without changing the other fields" },
].map((entry) => ({ ...entry, scenario: entry.key }));

function deliveryCases(selected, scope) {
  if (selected === 'TECH.ui-smoke') return [{ key: selected, scenario: selected, ids: [], level: 'technical', classification: 'technical/noCP',
    file: 'tests/entrega-v137/support/ui-smoke.feature', source: 'tests/entrega-v137/support/ui-smoke.feature' }];
  const currentUI = selected || scope ? require('./ui-cases.cjs').uiCases : [];
  const active = [...variants, ...additions, ...currentUI].filter(({ ids }) => !ids.some((id) => exclusions.some((item) => item.id === id)));
  const candidates = scope ? campaign.karate : null;
  const eligible = candidates ? active.filter(({ ids }) => ids.length && ids.every(id => candidates.includes(id))) : active;
  return selected ? eligible.filter(({ ids, key }) => ids.includes(selected) || key === selected) : eligible;
}

function assertSelection(cases, expected) {
  if (!expected.length) throw new Error("Cannot validate a zero/empty scenario selection");
  const actual = new Map(cases.map((record) => [record.key, record]));
  if (cases.length !== expected.length || actual.size !== cases.length) {
    throw new Error("Karate selection did not produce the expected number of distinct variants (" + expected.length + ")");
  }
  for (const { key, file, ids } of expected) {
    const entry = actual.get(key);
    if (!entry || entry.file !== file || entry.ids.join(",") !== ids.join(",")) {
      throw new Error("Karate selection did not match the inventory for " + key);
    }
  }
}

module.exports = { groups, expectedCases, deliveryCases, exclusions, assertSelection };
