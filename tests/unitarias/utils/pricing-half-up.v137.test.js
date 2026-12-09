const { calculateOrderTotals } = require("../../../src/utils/pricing");

const buyerCoupon = {
  code: "V137HALFUP10", active: true, discountPercent: 10, minOrderAmount: 0,
  expiresAt: "2099-01-01T00:00:00.000Z",
};

test.each([
  // 10% discount: immediately below, on and above the 1.5 CLP half.
  [14, 1, 2],
  [15, 2, 2],
  [16, 2, 3],
  // 19% VAT on 49, 50 and 51 CLP net: immediately below, on and above 9.5 CLP.
  [54, 5, 9],
  [56, 6, 10],
  [57, 6, 10],
])("CP-028: Aplicar redondeo half-up en descuento e IVA — computes half-up to whole CLP for a subtotal of %i", (subtotal, discount, tax) => {
  const result = calculateOrderTotals({
    items: [{ productId: 1, quantity: 1 }],
    products: [{ id: 1, price: subtotal }],
    coupons: [buyerCoupon],
    couponCode: buyerCoupon.code,
  });

  expect(result).toMatchObject({ subtotal, discount, tax, couponApplied: buyerCoupon.code, error: null });
});
