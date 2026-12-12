function fn() {
  var d = karate.get('driver');
  var card = d.text("[data-testid='product-card-1']");
  var price = d.text("[data-testid='product-card-1'] [data-testid='product-price']");
  var alias;
  try { alias = karate.eval('text(' + JSON.stringify("[data-testid='product-card-1']") + ')'); } catch (ignored) { alias = undefined; }
  function kind(value) { return ['string','object','number','undefined'].indexOf(typeof value) >= 0 ? typeof value : 'other'; }
  var dom = d.script("({ entry: document.querySelector('script[src$=\"smoke.jsx\"]') ? 'smoke' : document.querySelector('script[src$=\"mount.jsx\"]') ? 'mount' : 'missing', selectorCount: document.querySelectorAll('[data-testid=product-card-1]').length, visible: Boolean(document.querySelector('[data-testid=product-card-1]')?.getBoundingClientRect().height > 0), domNameContains: Boolean(document.querySelector('[data-testid=product-card-1] h3')?.textContent.includes('Synthetic component smoke')), domPriceMatches: document.querySelector('[data-testid=product-card-1] [data-testid=product-price]')?.textContent.trim() === '$18.990' })");
  return {
    entry: dom.entry, selectorCount: dom.selectorCount, visible: dom.visible,
    domNameContains: dom.domNameContains, domPriceMatches: dom.domPriceMatches,
    driverTextType: kind(card), driverTextLength: typeof card === 'string' ? card.length : 0,
    driverNameContains: typeof card === 'string' && card.indexOf('Synthetic component smoke') >= 0,
    driverPriceMatches: typeof price === 'string' && price.trim() === '$18.990',
    aliasTextType: kind(alias), aliasTextLength: typeof alias === 'string' ? alias.length : 0,
    aliasNameContains: typeof alias === 'string' && alias.indexOf('Synthetic component smoke') >= 0
  };
}
