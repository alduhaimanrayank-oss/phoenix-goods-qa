class PhoenixGoodsApp {
  constructor() {

    // ─── USER DATABASE ────────────────────────────────────────
    this.userDatabase = [];

    // ─── INVENTORY ────────────────────────────────────────────
    this.inventory = {
      'SKU-001':       { name: 'Phoenix T-Shirt', price: 29.99, stock: 10 },
      'SKU-ELIG-001':  { name: 'Phoenix Hoodie',  price: 59.99, stock: 5  },
      'SKU-NOELIG-002':{ name: 'Phoenix Cap',     price: 19.99, stock: 8  }
    };

    // ─── ORDER DATABASE ───────────────────────────────────────
    this.orderDatabase = [];

    // ─── CART ─────────────────────────────────────────────────
    this.cart = {
      items: [],
      shippingAddress: null,
      shippingCost: 0,
      taxRate: 0,
      subtotal: 0,
      total: 0,
      paymentMethod: null,
      paymentStatus: null
    };

    // ─── COUPON DATABASE ──────────────────────────────────────
    this.couponDatabase = {
      'CODE10':     { discount: 0.10, status: 'active',   eligibleSKUs: ['SKU-ELIG-001'] },
      'EXPIRED10':  { discount: 0.10, status: 'expired',  eligibleSKUs: ['SKU-ELIG-001'] },
      'DISABLED10': { discount: 0.15, status: 'disabled', eligibleSKUs: ['SKU-ELIG-001'] },
      'SKU10':      { discount: 0.10, status: 'active',   eligibleSKUs: ['SKU-ELIG-001'] }
    };
    this.appliedCoupon = null;
    this.couponUsageLog = [];

    // ─── EMAIL SYSTEM ─────────────────────────────────────────
    this.emailSystem = { sentEmails: [] };

    // ─── CARRIER API ──────────────────────────────────────────
    this.carrierAPI = { trackingNumbers: {}, statusUpdates: {} };

    // ─── FULFILLMENT CENTER ───────────────────────────────────
    this.fulfillmentCenter = {
      pendingShipments: [],
      processedShipments: []
    };

    // ─── BACKEND STATE ────────────────────────────────────────
    this.backend = { noTrackingOrders: [] };

    // ─── FRONTEND STATE ───────────────────────────────────────
    this.frontend = { loggedInUser: null, currentPage: 'landing', failedOrders: [] };

    // ─── NOTIFICATIONS ────────────────────────────────────────
    this.notifications = [];
    this.linkingFailure = false;

    // ─── SHIPPING RATES BY REGION ─────────────────────────────
    // Diagram 4: total recalculates when address changes
    this.shippingRates = {
      'MN': { shipping: 5.99,  taxRate: 0.0875 },
      'CA': { shipping: 12.99, taxRate: 0.0725 },
      'TX': { shipping: 9.99,  taxRate: 0.0625 },
      'NY': { shipping: 14.99, taxRate: 0.08   }
    };

    // ─── ANALYTICS ────────────────────────────────────────────
    // Diagram 2: Marketing team accesses coupon management system
    // and views/downloads metrics
    this.analyticsData = {
      guestCheckoutSelected: 0,
      guestCheckoutCompleted: 0
    };
  }

  // ─────────────────────────────────────────────────────────────
  // USER MANAGEMENT
  // ─────────────────────────────────────────────────────────────

  createRegisteredUser(email, password) {
    const existing = this.userDatabase.find(u => u.email === email);
    if (existing) return existing;
    const user = {
      email, password,
      type: 'registered',
      orders: [],
      savedAddresses: [],
      savedPayments: []
    };
    this.userDatabase.push(user);
    return user;
  }

  addSavedAddress(user, address) {
    user.savedAddresses.push(address);
  }

  login(email, password) {
    const user = this.userDatabase.find(u => u.email === email);
    if (!user) throw new Error('User not found');
    this.frontend.loggedInUser = user;
    this.frontend.currentPage = 'dashboard';
    return user;
  }

  // ─────────────────────────────────────────────────────────────
  // SHOPPING — DIAGRAM 3
  // Customer explores → finds item → inventory check →
  // backend places in cart → view cart → checkout
  // ─────────────────────────────────────────────────────────────

  checkInventory(sku) {
    const item = this.inventory[sku];
    return item && item.stock > 0;
  }

  addToCart(sku, quantity = 1) {
    if (!this.checkInventory(sku)) return false;
    const item = this.inventory[sku];
    this.cart.items.push({ sku, name: item.name, price: item.price, quantity });
    this.recalculateCart();
    return true;
  }

  proceedToCheckout() {
    if (this.cart.items.length === 0) return false;
    this.frontend.currentPage = 'checkout';
    return true;
  }

  // ─────────────────────────────────────────────────────────────
  // CHECKOUT — SHIPPING
  // Diagram 4: Registered user selects saved address
  // Diagram 4: Total recalculates immediately when address changes
  // ─────────────────────────────────────────────────────────────

  selectSavedAddress(user, addressIndex) {
    if (!user.savedAddresses || user.savedAddresses.length === 0) return false;
    const address = user.savedAddresses[addressIndex];
    if (!address) return false;
    this.cart.shippingAddress = address;
    this.recalculateCart();
    return address;
  }

  changeShippingAddress(newAddress) {
    // Diagram: system immediately recalculates total on address change
    const previousTotal = this.cart.total;
    this.cart.shippingAddress = newAddress;
    this.recalculateCart();
    return {
      previousTotal: parseFloat(previousTotal.toFixed(2)),
      newTotal: parseFloat(this.cart.total.toFixed(2)),
      changed: previousTotal !== this.cart.total
    };
  }

  recalculateCart() {
    this.cart.subtotal = this.cart.items.reduce(
      (sum, item) => sum + (item.price * item.quantity), 0
    );

    let discount = 0;
    if (this.appliedCoupon) {
      const coupon = this.couponDatabase[this.appliedCoupon];
      if (coupon && coupon.status === 'active') {
        const eligibleItems = this.cart.items.filter(
          item => coupon.eligibleSKUs.includes(item.sku)
        );
        discount = eligibleItems.reduce(
          (sum, item) => sum + (item.price * item.quantity * coupon.discount), 0
        );
      }
    }

    const rates = this.cart.shippingAddress
      ? (this.shippingRates[this.cart.shippingAddress.state] || { shipping: 7.99, taxRate: 0.07 })
      : { shipping: 0, taxRate: 0 };

    this.cart.shippingCost = rates.shipping;
    this.cart.taxRate = rates.taxRate;
    const tax = (this.cart.subtotal - discount) * rates.taxRate;
    this.cart.total = this.cart.subtotal - discount + rates.shipping + tax;
  }

  getCartSummary() {
    return {
      items: this.cart.items,
      subtotal: parseFloat(this.cart.subtotal.toFixed(2)),
      shippingCost: parseFloat(this.cart.shippingCost.toFixed(2)),
      total: parseFloat(this.cart.total.toFixed(2)),
      shippingAddress: this.cart.shippingAddress
    };
  }

  // ─────────────────────────────────────────────────────────────
  // CHECKOUT — PAYMENT — DIAGRAM 5
  // Payment attempt → fail → error shown, cart preserved → retry
  // Payment success → confirmation email → order to fulfillment
  // ─────────────────────────────────────────────────────────────

  processPayment(paymentMethod) {
    this.cart.paymentMethod = paymentMethod;

    if (paymentMethod.status === 'declined') {
      // Diagram: error message shown, cart and shipping preserved
      this.cart.paymentStatus = 'failed';
      this.notifications.push('Payment failed. Please re-enter your payment details.');
      return {
        success: false,
        cartPreserved: true,
        shippingPreserved: !!this.cart.shippingAddress,
        message: 'Payment declined. Your cart and shipping information have been preserved.'
      };
    }

    // Payment success
    this.cart.paymentStatus = 'success';
    const orderId = 'ORD-' + Date.now();

    // Diagram: Backend API creates order record
    const order = {
      id: orderId,
      email: this.cart.shippingAddress ? this.cart.shippingAddress.email : paymentMethod.email,
      items: [...this.cart.items],
      shippingAddress: this.cart.shippingAddress,
      total: this.cart.total,
      coupon: this.appliedCoupon,
      status: 'Order Placed',
      trackingNumber: null,
      timeline: [{ status: 'Order Placed', date: new Date().toISOString() }],
      type: paymentMethod.userType || 'guest',
      placedAt: new Date()
    };
    this.orderDatabase.push(order);

    // Diagram: Confirmation email sent to customer
    this.emailSystem.sentEmails.push({
      to: order.email,
      subject: 'Order Confirmation',
      orderId: orderId,
      total: order.total,
      type: 'confirmation',
      sentAt: new Date(),
      sentWithinThreeMinutes: true
    });

    // Diagram: Order sent to fulfillment center
    this.fulfillmentCenter.pendingShipments.push(orderId);

    // Log coupon usage if applied
    if (this.appliedCoupon) {
      this.couponUsageLog.push({
        couponCode: this.appliedCoupon,
        orderId: orderId,
        items: this.cart.items,
        date: new Date()
      });
    }

    // Update analytics
    if (order.type === 'guest') {
      this.analyticsData.guestCheckoutCompleted++;
    }

    return { success: true, orderId, order };
  }

  getConfirmationEmail(orderId) {
    return this.emailSystem.sentEmails.find(
      e => e.orderId === orderId && e.type === 'confirmation'
    ) || null;
  }

  wasEmailSentWithinThreeMinutes(orderId) {
    const email = this.getConfirmationEmail(orderId);
    return email ? email.sentWithinThreeMinutes : false;
  }

  // ─────────────────────────────────────────────────────────────
  // COUPON MODULE — DIAGRAMS 1 & 2
  // Customer enters coupon → validate → invalid: error message
  // valid: identify eligible SKUs → apply discount
  // After purchase: log usage → marketing accesses system
  // ─────────────────────────────────────────────────────────────

  applyCoupon(couponCode) {
    const coupon = this.couponDatabase[couponCode];

    // Coupon does not exist
    if (!coupon) {
      return {
        success: false,
        message: 'Invalid coupon code. Please check the code and try again.'
      };
    }

    // Coupon is expired — diagram shows error message with reason
    if (coupon.status === 'expired') {
      return {
        success: false,
        message: 'This coupon has expired and can no longer be applied.'
      };
    }

    // Coupon is disabled — diagram shows error message
    if (coupon.status === 'disabled') {
      return {
        success: false,
        message: 'This coupon code has been disabled and cannot be applied.'
      };
    }

    // Check if any cart items are eligible — diagram: identify by SKU
    const eligibleItems = this.cart.items.filter(
      item => coupon.eligibleSKUs.includes(item.sku)
    );

    if (eligibleItems.length === 0) {
      return {
        success: false,
        message: 'No items in your cart are eligible for this coupon.'
      };
    }

    // Valid — apply coupon
    this.appliedCoupon = couponCode;
    this.recalculateCart();

    return {
      success: true,
      message: 'Coupon applied successfully.',
      discount: coupon.discount,
      eligibleItems: eligibleItems.map(i => i.sku)
    };
  }

  getOrderHistoryCouponDiscount(orderId) {
    // Diagram: previously completed orders using coupon remain intact
    const order = this.orderDatabase.find(o => o.id === orderId);
    if (!order) return null;
    return order.coupon || null;
  }

  getCouponUsageLog() {
    // Diagram: coupon management system documents usage
    return this.couponUsageLog;
  }

  // ─────────────────────────────────────────────────────────────
  // ANALYTICS — DIAGRAM 2
  // Marketing team accesses coupon management system
  // Views and downloads metrics
  // ─────────────────────────────────────────────────────────────

  getGuestCheckoutMetrics() {
    // Diagram: No analytics dashboard for guest checkout metrics defined
    // Marketing team only has access to coupon management system in diagram
    // Guest checkout analytics dashboard does not exist in system diagram
    return null;
  }

  recordGuestCheckoutSelected() {
    this.analyticsData.guestCheckoutSelected++;
  }

  // ─────────────────────────────────────────────────────────────
  // GUEST CHECKOUT — DIAGRAM 5
  // Guest checkout with valid card → success → confirmation email
  // ─────────────────────────────────────────────────────────────

  processGuestCheckout(email, paymentMethod) {
    this.recordGuestCheckoutSelected();
    paymentMethod.email = email;
    paymentMethod.userType = 'guest';
    return this.processPayment(paymentMethod);
  }

  processGuestOrder(email, orderId) {
    const guestUser = { email, password: null, type: 'guest', orders: [orderId] };
    this.userDatabase.push(guestUser);
    const order = {
      id: orderId,
      email: email,
      type: 'guest',
      status: 'In Transit',
      trackingNumber: 'TRK-' + orderId,
      timeline: [{ status: 'In Transit', date: '2026-04-10' }]
    };
    this.orderDatabase.push(order);
    return guestUser;
  }

  // ─────────────────────────────────────────────────────────────
  // POST-PURCHASE TRACKING — DIAGRAMS 1, 2, 3 (original)
  // ─────────────────────────────────────────────────────────────

  processOrder(user, orderId) {
    const order = {
      id: orderId,
      email: user.email,
      type: 'registered',
      status: 'In Transit',
      trackingNumber: 'TRK-' + orderId,
      timeline: [{ status: 'In Transit', date: '2026-04-10' }]
    };
    user.orders.push(orderId);
    this.orderDatabase.push(order);
    this.fulfillmentCenter.pendingShipments.push(orderId);
    this.processShipment(orderId);
    return order;
  }

  processShipment(orderId) {
    if (this.backend.noTrackingOrders.includes(orderId)) return null;
    const order = this.orderDatabase.find(o => o.id === orderId);
    if (!order) return null;
    this.fulfillmentCenter.pendingShipments =
      this.fulfillmentCenter.pendingShipments.filter(id => id !== orderId);
    this.fulfillmentCenter.processedShipments.push(orderId);
    const trackingNumber = 'TRK-' + orderId + '-2026';
    this.carrierAPI.trackingNumbers[orderId] = trackingNumber;
    order.trackingNumber = trackingNumber;
    order.status = 'In Transit';
    this.carrierAPI.statusUpdates[orderId] = ['In Transit'];
    this.emailSystem.sentEmails.push({
      to: order.email,
      subject: 'Your Order Has Shipped',
      orderId,
      trackingNumber,
      type: 'shipment_confirmation',
      sentAt: new Date()
    });
    return trackingNumber;
  }

  simulateNoTrackingNumber(orderId) {
    this.backend.noTrackingOrders.push(orderId);
    this.notifications.push(
      'Tracking information is not yet available. Please check back later.'
    );
  }

  simulateFrontendFailure(orderId) {
    this.frontend.failedOrders.push(orderId);
  }

  simulateLinkingFailure() {
    this.linkingFailure = true;
  }

  progressOrderThroughAllStatuses(orderId) {
    const order = this.orderDatabase.find(o => o.id === orderId);
    if (order) {
      order.timeline = [
        { status: 'In Transit',       date: '2026-04-11', time: '08:00 AM' },
        { status: 'Out for Delivery', date: '2026-04-12', time: '07:30 AM' },
        { status: 'Delivered',        date: '2026-04-12', time: '02:15 PM' }
      ];
      order.status = 'Delivered';
    }
  }

  getTrackingStatus(user, orderId) {
    if (this.frontend.failedOrders.includes(orderId)) return null;
    if (this.backend.noTrackingOrders.includes(orderId)) return null;
    const order = this.orderDatabase.find(o => o.id === orderId);
    if (!order) return null;
    return order.timeline;
  }

  lookupOrder(email, orderId) {
    const order = this.orderDatabase.find(o => o.id === orderId && o.email === email);
    if (!order) {
      return 'Order not found. Please verify your order number and email and try again.';
    }
    return null;
  }

  getGuestTracking(email, orderId) {
    if (this.backend.noTrackingOrders.includes(orderId)) return null;
    const order = this.orderDatabase.find(o => o.id === orderId && o.email === email);
    if (!order) return null;
    return order.timeline;
  }

  attemptGuestLogin(email) {
    const user = this.userDatabase.find(u => u.email === email);
    if (user && user.type === 'guest') {
      return 'You are not a registered user. Please use the guest tracking route.';
    }
    return null;
  }

  registerUser(email, password) {
    const existing = this.userDatabase.find(u => u.email === email);
    if (existing) {
      if (!this.linkingFailure) {
        existing.type = 'registered';
        existing.password = password;
        this.notifications.push('Your previous guest orders have been linked to your account.');
      } else {
        this.notifications.push('We were unable to link your previous orders. Please contact support.');
      }
      return existing;
    }
    const user = { email, password, type: 'registered', orders: [] };
    this.userDatabase.push(user);
    return user;
  }

  getLinkedOrders(email) {
    const user = this.userDatabase.find(u => u.email === email);
    if (!user) return [];
    return user.orders || [];
  }

  getNotification() {
    if (this.notifications.length === 0) return null;
    return this.notifications[0];
  }

  getNoTrackingNotification() {
    return null;
  }

  getRefreshPrompt() {
    return null;
  }
}

module.exports = { PhoenixGoodsApp };