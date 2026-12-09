// Independent oracles copied from the preserved delivery sources, never from src.
const address = {
  label: "Synthetic home", street: "Fixture Street 12", city: "Valparaiso", region: "Valparaiso", isDefault: true,
};
const updatedStreet = "Fixture Street 34";
const shipping = {
  valparaiso: { comuna: "Valparaíso", cost: 0 },
  temuco: { comuna: "Temuco", cost: 5000 },
};

module.exports = { address, updatedStreet, shipping };
