function fn() {
  var d = karate.get('driver');
  function expression(selector, suffix) { return 'document.querySelector(' + JSON.stringify(selector) + ')' + suffix; }
  return {
    until: function(code) {
      for (var n = 0; n < 40; n++) {
        if (d.script(code)) return true;
        Java.type('java.lang.Thread').sleep(100);
      }
      return false;
    },
    count: function(selector) { return d.script('document.querySelectorAll(' + JSON.stringify(selector) + ').length'); },
    text: function(selector) { return d.script(expression(selector, '?.textContent?.trim() ?? null')); },
    attr: function(selector, name) { return d.script(expression(selector, '?.getAttribute(' + JSON.stringify(name) + ') ?? null')); },
    value: function(selector) { return d.script(expression(selector, '?.value ?? null')); },
    enabled: function(selector) { return d.script(expression(selector, '?.disabled === false')); },
    errorVisible: function() { return d.script("Array.from(document.querySelectorAll('[role=alert],p,div')).some(e => /no (se pudo|pudimos).{0,40}favorito|error.{0,40}favorito/i.test(e.textContent) && e.getBoundingClientRect().height > 0)"); }
  };
}
