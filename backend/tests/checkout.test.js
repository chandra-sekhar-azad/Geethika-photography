import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { destinations, ownedOrders, priceCart, recordPayment, reserveCheckout, resumeFulfillment } from '../utils/checkout.js';

const product = { _id: '123', name: 'Print', is_active: true, price: 100, customization_options: { sizes: [{ name: 'A4', price: 145.50 }] } };
const cart = [{ id: '123', quantity: 2, size: 'A4' }];

test('quote snapshots catalog variant and computes fees in rupees', () => {
  const quote = priceCart(cart, [product], 'Delhi');
  assert.equal(quote.total, 381);
  assert.equal(quote.items[0].size, 'A4');
  assert.equal(quote.items[0].price, 145.50);
  assert.equal(priceCart(cart, [product], 'Andhra Pradesh').total, 311);
  assert.equal(new Set(destinations).size, 36);
});

test('unavailable variants and fractional quantities fail before checkout', () => {
  assert.throws(() => priceCart([{ ...cart[0], size: 'A3' }], [product], 'Delhi'), /size/);
  assert.throws(() => priceCart([{ ...cart[0], quantity: 1.5 }], [product], 'Delhi'), /quantity/);
});

test('accounts without email have no legacy email fallback', () => {
  assert.deepEqual(ownedOrders({ id: 'abc' }), { customer_id: 'abc' });
});

// An explicit local replica-set port keeps this test isolated from application data.
test('checkout reservations, concurrent retries, expiration and capture', { skip: !process.env.CHECKOUT_TEST_PORT }, async t => {
  const port = Number(process.env.CHECKOUT_TEST_PORT);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
  const dbName = 'checkout_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:' + port, { dbName, serverSelectionTimeoutMS: 4000 });
  t.after(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await Promise.all([Product.init(), Order.init()]);
  const p = await Product.create({ name: 'Print', slug: 'print', price: 80, stock_quantity: 1 });
  const user = { id: new mongoose.Types.ObjectId().toString(), email: 'buyer@example.test' };
  const other = { id: new mongoose.Types.ObjectId().toString(), email: 'other@example.test' };
  const input = { customer_name: 'Buyer', customer_phone: '123', shipping_address: 'Test address', shipping_info: { address: 'Test address', city: 'Delhi', pincode: '110001', state: 'Delhi' }, items: [{ id: String(p._id), quantity: 1 }] };
  const [first, retry] = await Promise.all([reserveCheckout(user, input), reserveCheckout(user, input)]);
  assert.equal(String(first._id), String(retry._id));
  assert.equal(first.total, 170);
  assert.equal(await Order.countDocuments(ownedOrders(other)), 0);
  assert.equal(await Order.countDocuments(ownedOrders(user)), 1);
  await assert.rejects(reserveCheckout(other, input), /stock/);
  assert.equal((await Product.findById(p._id)).stock_quantity, 1);
  await Order.updateOne({ _id: first._id }, { reserved_until: new Date(0), razorpay_order_id: 'first' });
  const second = await reserveCheckout(other, input);
  await Order.updateOne({ _id: second._id }, { razorpay_order_id: 'second' });
  const payment = { id: 'capture', order_id: 'second', status: 'captured', currency: 'INR', amount: 17000 };
  await assert.rejects(recordPayment(second._id, { ...payment, status: 'authorized' }), /verified/);
  await assert.rejects(recordPayment(second._id, { ...payment, amount: 16900 }), /verified/);
  const results = await Promise.all([recordPayment(second._id, payment), recordPayment(second._id, payment)]);
  assert.equal(results.filter(result => result.changed).length, 1);
  assert.equal((await Product.findById(p._id)).stock_quantity, 0);
  const late = await recordPayment(first._id, { ...payment, id: 'late', order_id: 'first' });
  assert.ok(late.order.fulfillment_review);
  assert.equal(late.order.payment_status, 'paid');
  assert.equal((await Product.findById(p._id)).stock_quantity, 0);
  await assert.rejects(resumeFulfillment(first._id, 'processing'), /Replenish/);
  await Product.updateOne({ _id: p._id }, { stock_quantity: 1 });
  const resumed = await resumeFulfillment(first._id, 'processing');
  assert.equal(resumed.fulfillment_review, false);
  assert.equal((await Product.findById(p._id)).stock_quantity, 0);
});

test('customized items retain every photo within the product limit and support legacy carts', () => {
  const customizable = { ...product, customizable: true, max_customization_images: 2 };
  const images = ['https://example.test/one.jpg', 'https://example.test/two.jpg'];
  const line = customization => [{ ...cart[0], customization }];
  const quote = priceCart(line({ images }), [customizable], 'Delhi');
  assert.deepEqual(quote.items[0].customization.images, images);
  assert.throws(() => priceCart(line({ images: [...images, images[0]] }), [customizable], 'Delhi'), /up to 2/);
  assert.throws(() => priceCart(line({}), [customizable], 'Delhi'), /upload a photo/);
  const legacy = { ...customizable, max_customization_images: undefined };
  assert.deepEqual(priceCart(line({ image: images[0] }), [legacy], 'Delhi').items[0].customization.images, images.slice(0, 1));
  assert.throws(() => priceCart(line({ images }), [legacy], 'Delhi'), /up to 1/);
});
