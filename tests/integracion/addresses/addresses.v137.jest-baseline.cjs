const { routes, customer, syntheticState, isolatedApi, token, authorized } = require("../../helpers/v137");

test("address update persists the new street without changing the other fields", async () => {
  const state = syntheticState();
  const address = {
    id: state.nextIds.address++,
    label: "Synthetic home",
    street: "Fixture Street 12",
    city: "Valparaiso",
    region: "Valparaiso",
    isDefault: true,
  };
  state.addresses[customer.id] = [address];
  const local = await isolatedApi(state);
  try {
    const session = await token(local.api);
    const street = "Fixture Street 34";
    const expected = { ...address, street };
    const { body } = await authorized(local.api, "put", routes.address(address.id), session).send({ street }).expect(200);

    expect(body).toEqual(expected);
    expect(local.disk().addresses[customer.id]).toEqual([expected]);
  } finally {
    await local.close();
  }
});
