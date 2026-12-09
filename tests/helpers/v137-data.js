const bcrypt = require("bcryptjs");

const customer = { id: 101, name: "Synthetic Customer", email: "customer-v137@example.test", password: "Cust32!T", role: "customer" };
const registrant = { name: "Synthetic Registrant", email: "registrant-v137@example.test", password: "New81!T" };
const products = {
  main: { id: 410, name: "Synthetic Backpack", price: 17000, stock: 5 },
  second: { id: 420, name: "Synthetic Bottle", price: 4000, stock: 8 },
  third: { id: 430, name: "Synthetic Hat", price: 2300, stock: 3 },
  soldOut: { id: 440, name: "Synthetic Scarf", price: 9000, stock: 0 },
};
const updatedProduct = { name: "Synthetic Backpack V2", price: 18100 };
const updatedProfile = { name: "Updated Synthetic Customer", phone: "+56 9 0000 0123", birthDate: "1999-08-03" };

const stateCustomer = { ...customer, password: bcrypt.hashSync(customer.password, 8) };

function syntheticState(cart = []) {
  return {
    users: [{ ...stateCustomer }],
    products: Object.values(products).map((product) => ({ ...product })),
    carts: { [customer.id]: cart.map((item) => ({ ...item })) },
    orders: [],
    reviews: [],
    coupons: [],
    wishlists: {},
    addresses: {},
    stores: [],
    storeInventory: [],
    nextIds: { user: 103, order: 1, review: 1, address: 1 },
  };
}

module.exports = { customer, registrant, products, updatedProduct, updatedProfile, syntheticState };
