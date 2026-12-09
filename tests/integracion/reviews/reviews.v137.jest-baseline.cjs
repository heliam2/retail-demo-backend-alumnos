const { routes, customer, products, registrant, syntheticState, isolatedApi, token, authorized } = require("../../helpers/v137");

test("CP-044: Actualizar reseña propia existente — publishing again updates the original review and persists exactly one review", async () => {
  const productId = products.main.id;
  const local = await isolatedApi(syntheticState([{ productId, quantity: 1 }]));
  try {
    const session = await token(local.api);
    await authorized(local.api, "post", routes.checkout, session).send({}).expect(201);
    const initial = (await authorized(local.api, "post", routes.reviews, session)
      .send({ productId, rating: 5, comment: "Synthetic first review" }).expect(201)).body;

    const updated = { productId, rating: 3, comment: "Synthetic updated review" };
    await authorized(local.api, "post", routes.reviews, session).send(updated).expect(200);
    const all = (await local.api.get(routes.productReviews(productId)).expect(200)).body;
    const unique = [expect.objectContaining({ ...updated, id: initial.id, userId: customer.id })];
    expect(all).toMatchObject({ count: 1, average: 3 });
    expect(all.reviews).toEqual(unique);
    expect(local.disk().reviews).toEqual(unique);
  } finally {
    await local.close();
  }
});

test("CP-045: Eliminar reseña propia — deleting the author's review preserves the other review and updates the average", async () => {
  const productId = products.main.id;
  const local = await isolatedApi(syntheticState([{ productId, quantity: 1 }]));
  try {
    const owner = await token(local.api);
    const registration = await local.api.post(routes.register).send(registrant).expect(201);
    const { token: other, user: otherUser } = registration.body;
    await authorized(local.api, "post", routes.cartItems, other).send({ productId, quantity: 1 }).expect(201);
    for (const session of [owner, other]) {
      await authorized(local.api, "post", routes.checkout, session).send({}).expect(201);
    }

    const ownReview = (await authorized(local.api, "post", routes.reviews, owner)
      .send({ productId, rating: 2, comment: "Synthetic review to remove" }).expect(201)).body;
    const retained = { productId, rating: 5, comment: "Synthetic review to retain" };
    const otherReview = (await authorized(local.api, "post", routes.reviews, other)
      .send(retained).expect(201)).body;
    const otherItem = expect.objectContaining({ ...retained, id: otherReview.id, userId: otherUser.id });
    const before = (await local.api.get(routes.productReviews(productId)).expect(200)).body;
    expect(before).toMatchObject({
      count: 2,
      average: 3.5,
      reviews: expect.arrayContaining([expect.objectContaining({ id: ownReview.id, userId: customer.id, rating: 2 }), otherItem]),
    });

    await authorized(local.api, "delete", routes.review(ownReview.id), owner).expect(204);

    const after = (await local.api.get(routes.productReviews(productId)).expect(200)).body;
    expect(after).toEqual({ count: 1, average: 5, reviews: [otherItem] });
    expect(local.disk().reviews).toEqual([otherItem]);
  } finally {
    await local.close();
  }
});
