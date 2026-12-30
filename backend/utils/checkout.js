import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import Product from '../models/Product.js';

export const destinations = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands',
  'Dadra and Nagar Haveli and Daman and Diu', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
];

export function ownedOrders(user) {
  // Older orders predate customer_id. Never match a missing or empty email.
  return user.email
    ? { $or: [{ customer_id: user.id }, { customer_id: null, customer_email: user.email }] }
    : { customer_id: user.id };
}

export function checkoutError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function orderCustomization(product, value) {
  if (!product.customizable) return null;
  const images = value?.images ?? (value?.image ? [value.image] : []);
  const limit = product.max_customization_images ?? 1;
  if (!Array.isArray(images) || images.length > limit ||
      images.some(image => typeof image !== 'string' || !/^https?:\/\//i.test(image))) {
    throw checkoutError(`Select up to ${limit} photos for ${product.name}.`);
  }
  if (!images.length && product.customization_options?.imageUpload !== false) {
    throw checkoutError(`Please upload a photo for ${product.name}.`);
  }
  return { ...value, images, image: images[0] || null };
}

export function priceCart(items, products, state) {
  if (!destinations.includes(state)) throw checkoutError('Select a valid shipping destination.');
  const catalog = new Map(products.map(product => [String(product._id), product]));
  const lines = items.map(item => {
    const product = catalog.get(String(item.product_id || item.id));
    if (!product || !product.is_active) throw checkoutError('A product is no longer available.', 409);
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) throw checkoutError('Invalid quantity.');
    const variants = product.customization_options?.sizes || [];
    const variant = variants.find(option => option.name === item.size);
    if ((variants.length || item.size) && !variant) throw checkoutError('Please reselect the product size.', 409);
    const price = Number(variant ? variant.price : product.price);
    if (!Number.isFinite(price) || price < 0) throw checkoutError('Product price unavailable.', 409);
    return {
      product_id: product._id, product_name: product.name, product_image: product.image_url,
      quantity: item.quantity, size: variant?.name || null, price: Math.round(price * 100) / 100,
      customization: orderCustomization(product, item.customization),
    };
  });
  const cents = lines.reduce((sum, line) => sum + Math.round(line.price * 100) * line.quantity, 0);
  const shipping = state === 'Andhra Pradesh' ? 0 : 70;
  if (!Number.isSafeInteger(cents + (shipping + 20) * 100)) throw checkoutError('Invalid total.');
  return { items: lines, subtotal: cents / 100, shipping_cost: shipping, service_charge: 20, total: cents / 100 + shipping + 20 };
}

function quantities(items) {
  const totals = new Map();
  for (const item of items) {
    const id = String(item.product_id);
    totals.set(id, (totals.get(id) || 0) + item.quantity);
  }
  return totals;
}

// Serialize overlapping carts before reading their active reservations. Expired
// reservations drop out of availability automatically, even after a restart.
async function lockProducts(ids, session) {
  const products = [];
  for (const id of [...new Set(ids)].sort()) {
    const product = await Product.findByIdAndUpdate(id, { $inc: { __v: 1 } }, { returnDocument: 'after', session });
    if (product) products.push(product);
  }
  return products;
}

async function hasStock(items, products, session, excludeId) {
  const ids = products.map(product => product._id);
  const holds = await Order.find({
    payment_status: 'pending', reserved_until: { $gt: new Date() }, 'items.product_id': { $in: ids },
    ...(excludeId && { _id: { $ne: excludeId } }),
  }).select('items.product_id items.quantity').session(session).lean();
  const held = quantities(holds.flatMap(order => order.items));
  const available = new Map(products.map(p => [String(p._id), p.stock_quantity - (held.get(String(p._id)) || 0)]));
  return [...quantities(items)].every(([id, quantity]) => (available.get(id) || 0) >= quantity);
}

export async function reserveCheckout(user, input) {
  const ids = input.items.map(item => item?.product_id || item?.id);
  if (!ids.every(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))) throw checkoutError('Invalid product.');
  return mongoose.connection.transaction(async session => {
    const products = await lockProducts(ids, session);
    const quote = priceCart(input.items, products, input.shipping_info?.state);
    const { address, landmark, city, state, pincode } = input.shipping_info;
    const details = {
      customer_id: user.id, customer_email: user.email || null, customer_name: input.customer_name,
      customer_phone: input.customer_phone,
      shipping_address: [address, landmark, city, state, pincode].filter(Boolean).join(', '),
      shipping_info: { address, landmark, city, state, pincode, phone: input.customer_phone, name: input.customer_name },
      ...quote,
    };
    const key = crypto.createHash('sha256').update(JSON.stringify(details)).digest('hex');
    const existing = await Order.findOne({
      customer_id: user.id, checkout_key: key, payment_status: 'pending', reserved_until: { $gt: new Date() },
    }).session(session);
    if (existing) return existing;
    if (mongoose.isObjectIdOrHexString(input.previous_order_id)) {
      await Order.updateOne({
        _id: input.previous_order_id, customer_id: user.id, payment_status: 'pending',
      }, { reserved_until: new Date(0) }, { session });
    }
    if (!await hasStock(quote.items, products, session)) throw checkoutError('Insufficient stock. Please update your cart.', 409);
    const [order] = await Order.create([{
      ...details, order_number: 'ORD-' + crypto.randomUUID().toUpperCase(),
      checkout_key: key, reserved_until: new Date(Date.now() + 15 * 60_000), payment_method: 'razorpay',
    }], { session });
    return order;
  });
}

async function allocateStock(order, session) {
  const units = quantities(order.items);
  const products = await lockProducts([...units.keys()], session);
  if (!await hasStock(order.items, products, session, order._id)) return false;
  for (const [id, count] of units) {
    await Product.updateOne({ _id: id }, { $inc: { stock_quantity: -count } }, { session });
  }
  return true;
}

export function resumeFulfillment(id, status) {
  return mongoose.connection.transaction(async session => {
    const order = await Order.findById(id).session(session);
    if (order.fulfillment_review && !['pending', 'cancelled'].includes(status)) {
      if (!await allocateStock(order, session)) throw checkoutError('Replenish stock before fulfilling this order.', 409);
      order.fulfillment_review = false;
    }
    order.order_status = status;
    return order.save({ session });
  });
}

// Gateway callbacks and webhooks can race or be redelivered. Only the first
// committed transition consumes stock or sends a confirmation.
export async function recordPayment(orderId, payment) {
  return mongoose.connection.transaction(async session => {
    const order = await Order.findById(orderId).session(session);
    if (!order || !payment.id || payment.order_id !== order.razorpay_order_id ||
        payment.status !== 'captured' || payment.currency !== 'INR' ||
        payment.amount !== Math.round(order.total * 100)) throw checkoutError('Payment capture or amount could not be verified.', 409);
    if (order.payment_status === 'paid' && order.razorpay_payment_id === payment.id) return { order, changed: false };
    if (order.payment_status !== 'pending') throw checkoutError('Order is no longer pending.', 409);
    if (order.checkout_key) {
      // A late capture may arrive after another checkout claimed the remaining stock.
      order.fulfillment_review = !await allocateStock(order, session);
    }
    order.payment_status = 'paid';
    order.order_status = order.fulfillment_review ? 'pending' : 'confirmed';
    order.razorpay_payment_id = payment.id;
    await order.save({ session });
    return { order, changed: true };
  });
}
