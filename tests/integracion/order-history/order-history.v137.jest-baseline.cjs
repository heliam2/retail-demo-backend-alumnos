const { routes, customer, products, updatedProduct, syntheticState, isolatedApi, token, authorized } = require("../../helpers/v137");

test("CP-032: Consultar detalle de pedido propio — an owned order preserves purchased names and unit prices after the catalogue changes", async () => {
  const { id: productId, name, price: unitPrice } = products.main;
  const local = await isolatedApi(syntheticState([{ productId, quantity: 2 }]));
  try {
    const session = await token(local.api);
    const purchase = (await authorized(local.api, "post", routes.checkout, session).send({}).expect(201)).body;
    local.prepareProduct(productId, updatedProduct);
    const currentProduct = await local.api.get(routes.product(productId)).expect(200);
    expect(currentProduct.body).toMatchObject(updatedProduct);
    const history = await authorized(local.api, "get", routes.orders, session).expect(200);
    expect(history.body).toEqual([expect.objectContaining({ id: purchase.id })]);
    const detail = await authorized(local.api, "get", routes.order(purchase.id), session).expect(200);

    expect(detail.body).toMatchObject({
      id: purchase.id, userId: customer.id,
      items: [{ productId, name, unitPrice, quantity: 2 }],
    });
  } finally {
    await local.close();
  }
});
