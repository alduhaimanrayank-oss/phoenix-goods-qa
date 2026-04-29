Feature: Phoenix Goods E-Commerce Platform
  As a Phoenix Goods customer
  I want to complete checkout, apply coupons, and track my orders
  So that I have a seamless shopping experience

  Scenario: ST-003 Registered user selects a saved shipping address during checkout
    Given a registered customer with email "reg@email.com" and password "Pass123" has two saved addresses
    And the customer has item "SKU-001" in their cart
    When the customer proceeds to checkout and selects their first saved address
    Then the selected address is populated into the shipping section
    And the checkout advances without requiring the user to re-enter address data

  Scenario: ST-004 Order total updates immediately after shipping address change
    Given a registered customer with email "reg@email.com" and password "Pass123" has item "SKU-001" in their cart
    And the shipping address is set to state "MN"
    When the customer changes the shipping address to state "CA"
    Then the order total is immediately recalculated
    And the new total differs from the original total

  Scenario: ST-005 Customer retries payment after failure without re-entering shipping details
    Given a registered customer with email "reg@email.com" and password "Pass123" has item "SKU-001" in their cart
    And the shipping address is set to state "MN"
    When the customer submits a declined payment method
    Then a payment error message is displayed
    And the cart items and shipping information are preserved
    When the customer submits a valid payment method
    Then the order is successfully placed

  Scenario: ST-006 Successful checkout sends confirmation email within three minutes
    Given a registered customer with email "reg@email.com" and password "Pass123" has item "SKU-001" in their cart
    And the shipping address is set to state "MN"
    When the customer submits a valid payment method
    Then the order is successfully placed
    And a confirmation email is sent to "reg@email.com"
    And the confirmation email is sent within three minutes

  Scenario: ST-007 Disabled coupon code is rejected at checkout
    Given a registered customer with email "reg@email.com" and password "Pass123" has item "SKU-ELIG-001" in their cart
    And the customer has a previously completed order "ORD-HIST-001" that used coupon "CODE10"
    When the customer applies coupon code "DISABLED10"
    Then the coupon is rejected
    And an error message is displayed to the customer
    And the previously completed order "ORD-HIST-001" coupon discount remains intact

  Scenario: NS-003 Expired coupon code is rejected with expiration message
    Given a registered customer with email "reg@email.com" and password "Pass123" has item "SKU-ELIG-001" in their cart
    When the customer applies coupon code "EXPIRED10"
    Then the coupon is rejected
    And the message indicates the coupon has expired


  Scenario: RA-005 Guest enters wrong order number when attempting to view tracking
    Given a guest customer completed checkout with email "guest@email.com" and order "ORD-005"
    When the guest enters email "guest@email.com" and incorrect order number "ORD-999"
    Then the user is notified the order was not found and prompted to try again

  Scenario: RA-008 Guest orders successfully link after registration with same email
    Given a guest customer completed checkout with email "guest@email.com" and order "ORD-008"
    When the guest registers with the same email "guest@email.com" and password "Pass123"
    Then order "ORD-008" is linked and visible in the registered account

  Scenario: AB-002 Guest checkout with valid card payment
    Given a guest customer has item "SKU-001" in their cart
    And the shipping address is set to state "MN"
    When the guest customer submits a valid card payment with email "guest@email.com"
    Then the order is successfully placed
    And a confirmation email is sent to "guest@email.com"

  Scenario: ST-008 Marketing analyst views guest checkout metrics
    Given guest checkout activity exists in the system
    When a marketing analyst accesses the guest checkout report
    Then the system displays the number of users who selected guest checkout
    And the system displays the number of users who completed guest checkout