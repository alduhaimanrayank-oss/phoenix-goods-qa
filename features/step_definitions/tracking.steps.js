const { Given, When, Then } = require('@cucumber/cucumber');
const { PhoenixGoodsApp } = require('../support/app');

let app;
let currentUser;
let notification;
let trackingStatus;
let paymentResult;
let cartBeforePayment;
let shippingBeforePayment;
let originalTotal;
let newTotal;
let couponResult;
let orderId;
let analyticsResult;

// ─────────────────────────────────────────────────────────────
// GIVEN STEPS
// ─────────────────────────────────────────────────────────────

Given('a registered customer with email {string} and password {string} has two saved addresses', function (email, password) {
  app = new PhoenixGoodsApp();
  currentUser = app.createRegisteredUser(email, password);
  app.addSavedAddress(currentUser, { street: '123 Main St', city: 'Minneapolis', state: 'MN', zip: '55401', email });
  app.addSavedAddress(currentUser, { street: '456 Oak Ave', city: 'Los Angeles', state: 'CA', zip: '90001', email });
});

Given('the customer has item {string} in their cart', function (sku) {
  app.addToCart(sku);
});

Given('a registered customer with email {string} and password {string} has item {string} in their cart', function (email, password, sku) {
  app = new PhoenixGoodsApp();
  currentUser = app.createRegisteredUser(email, password);
  app.login(email, password);
  app.addToCart(sku);
});

Given('the shipping address is set to state {string}', function (state) {
  const addresses = {
    'MN': { street: '123 Main St', city: 'Minneapolis', state: 'MN', zip: '55401', email: currentUser ? currentUser.email : 'guest@email.com' },
    'CA': { street: '456 Oak Ave', city: 'Los Angeles', state: 'CA', zip: '90001', email: currentUser ? currentUser.email : 'guest@email.com' },
    'TX': { street: '789 Pine Rd', city: 'Houston',     state: 'TX', zip: '77001', email: currentUser ? currentUser.email : 'guest@email.com' },
    'NY': { street: '101 Broadway', city: 'New York',   state: 'NY', zip: '10001', email: currentUser ? currentUser.email : 'guest@email.com' }
  };
  app.cart.shippingAddress = addresses[state];
  app.recalculateCart();
  originalTotal = app.cart.total;
});

Given('the customer has a previously completed order {string} that used coupon {string}', function (histOrderId, couponCode) {
  app.orderDatabase.push({
    id: histOrderId,
    email: currentUser.email,
    items: [{ sku: 'SKU-ELIG-001', name: 'Phoenix Hoodie', price: 59.99, quantity: 1 }],
    coupon: couponCode,
    total: 53.99,
    status: 'Delivered',
    type: 'registered'
  });
});

Given('a guest customer completed checkout with email {string} and order {string}', function (email, orderId) {
  app = new PhoenixGoodsApp();
  currentUser = app.processGuestOrder(email, orderId);
});

Given('a guest customer has item {string} in their cart', function (sku) {
  app = new PhoenixGoodsApp();
  currentUser = null;
  app.addToCart(sku);
  app.recordGuestCheckoutSelected();
});

Given('guest checkout activity exists in the system', function () {
  app = new PhoenixGoodsApp();
  app.analyticsData.guestCheckoutSelected = 150;
  app.analyticsData.guestCheckoutCompleted = 120;
});

// ─────────────────────────────────────────────────────────────
// WHEN STEPS
// ─────────────────────────────────────────────────────────────

When('the customer proceeds to checkout and selects their first saved address', function () {
  app.proceedToCheckout();
  app.selectSavedAddress(currentUser, 0);
});

When('the customer changes the shipping address to state {string}', function (state) {
  const addresses = {
    'MN': { street: '123 Main St', city: 'Minneapolis', state: 'MN', zip: '55401' },
    'CA': { street: '456 Oak Ave', city: 'Los Angeles', state: 'CA', zip: '90001' },
    'TX': { street: '789 Pine Rd', city: 'Houston',     state: 'TX', zip: '77001' },
    'NY': { street: '101 Broadway', city: 'New York',   state: 'NY', zip: '10001' }
  };
  const result = app.changeShippingAddress(addresses[state]);
  originalTotal = result.previousTotal;
  newTotal = result.newTotal;
});

When('the customer submits a declined payment method', function () {
  cartBeforePayment = [...app.cart.items];
  shippingBeforePayment = { ...app.cart.shippingAddress };
  paymentResult = app.processPayment({
    status: 'declined',
    cardNumber: '4000000000000002',
    email: currentUser ? currentUser.email : 'guest@email.com',
    userType: currentUser ? 'registered' : 'guest'
  });
});

When('the customer submits a valid payment method', function () {
  paymentResult = app.processPayment({
    status: 'valid',
    cardNumber: '4111111111111111',
    email: currentUser ? currentUser.email : 'guest@email.com',
    userType: currentUser ? 'registered' : 'guest'
  });
  if (paymentResult.success) {
    orderId = paymentResult.orderId;
  }
});

When('the customer applies coupon code {string}', function (couponCode) {
  couponResult = app.applyCoupon(couponCode);
});

When('the guest enters email {string} and incorrect order number {string}', function (email, wrongOrderId) {
  notification = app.lookupOrder(email, wrongOrderId);
});

When('the guest registers with the same email {string} and password {string}', function (email, password) {
  app.registerUser(email, password);
  currentUser = app.login(email, password);
  notification = app.getNotification();
});

When('the guest customer submits a valid card payment with email {string}', function (email) {
  paymentResult = app.processGuestCheckout(email, {
    status: 'valid',
    cardNumber: '4111111111111111'
  });
  if (paymentResult.success) {
    orderId = paymentResult.orderId;
  }
});

When('a marketing analyst accesses the guest checkout report', function () {
  analyticsResult = app.getGuestCheckoutMetrics();
});

// ─────────────────────────────────────────────────────────────
// THEN STEPS
// ─────────────────────────────────────────────────────────────

Then('the selected address is populated into the shipping section', function () {
  if (!app.cart.shippingAddress) throw new Error('ST-003 FAIL: No shipping address was populated');
});

Then('the checkout advances without requiring the user to re-enter address data', function () {
  const summary = app.getCartSummary();
  if (!summary.shippingAddress) throw new Error('ST-003 FAIL: Shipping address not preserved in checkout');
});

Then('the order total is immediately recalculated', function () {
  if (newTotal === undefined || newTotal === null) throw new Error('ST-004 FAIL: Order total was not recalculated');
});

Then('the new total differs from the original total', function () {
  if (originalTotal === newTotal) throw new Error('ST-004 FAIL: Order total did not change after address update. Original: ' + originalTotal + ' New: ' + newTotal);
});

Then('a payment error message is displayed', function () {
  if (!paymentResult || paymentResult.success) throw new Error('ST-005 FAIL: No payment error message was shown');
  const msg = app.getNotification();
  if (!msg) throw new Error('ST-005 FAIL: No payment failure notification found');
});

Then('the cart items and shipping information are preserved', function () {
  if (!paymentResult.cartPreserved) throw new Error('ST-005 FAIL: Cart was not preserved after payment failure');
  if (!paymentResult.shippingPreserved) throw new Error('ST-005 FAIL: Shipping info was not preserved after payment failure');
  if (app.cart.items.length === 0) throw new Error('ST-005 FAIL: Cart items were lost after payment failure');
});

Then('the order is successfully placed', function () {
  if (!paymentResult || !paymentResult.success) throw new Error('FAIL: Order was not placed successfully');
});

Then('a confirmation email is sent to {string}', function (email) {
  const email_found = app.emailSystem.sentEmails.find(
    e => e.to === email && e.type === 'confirmation'
  );
  if (!email_found) throw new Error('FAIL: No confirmation email was sent to ' + email);
});

Then('the confirmation email is sent within three minutes', function () {
  if (!orderId) throw new Error('ST-006 FAIL: No order ID available to check email');
  const withinTime = app.wasEmailSentWithinThreeMinutes(orderId);
  if (!withinTime) throw new Error('ST-006 FAIL: Confirmation email was not sent within three minutes');
});

Then('the coupon is rejected', function () {
  if (couponResult && couponResult.success) throw new Error('FAIL: Coupon was applied but should have been rejected');
});

Then('an error message is displayed to the customer', function () {
  if (!couponResult || !couponResult.message) throw new Error('ST-007 FAIL: No error message was shown to customer');
});

Then('the previously completed order {string} coupon discount remains intact', function (histOrderId) {
  const discount = app.getOrderHistoryCouponDiscount(histOrderId);
  if (!discount) throw new Error('ST-007 FAIL: Historical order coupon discount was not preserved');
});

Then('the message indicates the coupon has expired', function () {
  if (!couponResult || !couponResult.message.toLowerCase().includes('expired')) {
    throw new Error('NS-003 FAIL: Expiration message was not shown. Got: ' + (couponResult ? couponResult.message : 'nothing'));
  }
});

Then('the coupon is applied successfully', function () {
  if (!couponResult || !couponResult.success) throw new Error('NS-003 FAIL: Valid coupon CODE10 was not applied successfully');
});

Then('the order total is updated with the discount', function () {
  const summary = app.getCartSummary();
  if (!app.appliedCoupon) throw new Error('NS-003 FAIL: No coupon applied to cart');
});

Then('the user is notified the order was not found and prompted to try again', function () {
  if (!notification) throw new Error('RA-005 FAIL: No order not found notification was shown');
});

Then('order {string} is linked and visible in the registered account', function (linkedOrderId) {
  const orders = app.getLinkedOrders(currentUser.email);
  if (!orders.includes(linkedOrderId)) throw new Error('RA-008 FAIL: Order ' + linkedOrderId + ' was not linked to registered account');
});

Then('the system displays the number of users who selected guest checkout', function () {
  if (analyticsResult === null || analyticsResult === undefined) throw new Error('ST-008 FAIL: Analytics data was not returned');
  if (analyticsResult.selected === undefined) throw new Error('ST-008 FAIL: Guest checkout selected count not displayed');
});

Then('the system displays the number of users who completed guest checkout', function () {
  if (analyticsResult.completed === undefined) throw new Error('ST-008 FAIL: Guest checkout completed count not displayed');
});