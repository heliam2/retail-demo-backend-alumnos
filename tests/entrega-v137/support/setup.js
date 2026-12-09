function fn() {
  var scope = 'file:tests/entrega-v137/support/';
  function control(action, data) {
    var payload = karate.merge(data || {}, { action: action });
    return karate.call(scope + 'controller.feature', {
      controlUrl: karate.get('v137ControlUrl'),
      controlSecret: karate.get('v137ControlSecret'),
      payload: payload
    }).result;
  }
  function start(kind, preset, quote) {
    var f = control('start', { kind: kind, preset: preset || 'empty', quote: quote });
    if (!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/api$/.test(f.baseUrl)) throw new Error('Fixture did not provide a loopback API');
    return f;
  }
  function login(f, credentials) {
    return karate.call(scope + 'login.feature', {
      apiUrl: f.baseUrl,
      credentials: credentials || f.customer
    }).session;
  }
  function add(f, session, productId, quantity) {
    return karate.call(scope + 'add-cart-item.feature', {
      apiUrl: f.baseUrl,
      authValue: 'Bearer ' + session,
      item: { productId: productId, quantity: quantity }
    });
  }
  function cart(f, session) {
    return karate.call(scope + 'cart.feature', {
      apiUrl: f.baseUrl, authValue: 'Bearer ' + session
    }).result;
  }
  return { control: control, start: start, login: login, add: add, cart: cart,
    close: function() { control('close'); },
    auth: function(token) { return 'Bearer ' + token; },
    snapshot: function() { return control('snapshot'); },
    clock: function(time) { control('clock', { time: time }); },
    product: function(id, fields) { control('product', { id: id, fields: fields }); },
    claims: function(token) {
      var Base64 = Java.type('java.util.Base64');
      var String = Java.type('java.lang.String');
      return karate.fromString('' + new String(Base64.getUrlDecoder().decode(token.split('.')[1]), 'UTF-8'));
    }
  };
}
