import express from 'express';
import { body, validationResult } from 'express-validator';
import Order from '../models/Order.js';
import { checkoutError, ownedOrders, recordPayment, reserveCheckout, resumeFulfillment } from '../utils/checkout.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { logAdminAction, getChanges } from '../middleware/auditLog.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import WhatsAppTemplate from '../models/WhatsAppTemplate.js';
import { sendWhatsAppMessage } from '../config/whatsapp.js';
import { sendOrderConfirmationEmail, sendAdminNewOrderEmail } from '../config/email.js';
import { invalidateCache } from '../middleware/cache.js';
import { replaceTemplatePlaceholders } from '../utils/templateParser.js';
import razorpay from '../config/razorpay.js';
import crypto from 'crypto';

const router = express.Router();

/**
 * Sends a detailed WhatsApp order confirmation message to the customer
 */
export const sendOrderPlacedWhatsApp = async (order) => {
  try {
    if (!order || !order.customer_phone) return;

    const frontendUrl = process.env.FRONTEND_URL || 'https://geethikadigitalworld.com';
    const customerName = order.customer_name || 'Valued Customer';

    // Format items list
    let itemsText = '';
    if (Array.isArray(order.items) && order.items.length > 0) {
      itemsText = order.items
        .map((item) => `• ${item.product_name} (x${item.quantity}) - ₹${item.price * item.quantity}`)
        .join('\n');
    } else {
      itemsText = '• Personalized Items';
    }

    // Check if admin has created or edited an Order Confirmation template in the dashboard
    let customTemplate = null;
    try {
      customTemplate = await WhatsAppTemplate.findOne({
        $or: [
          { name: { $regex: /order confirmation/i } },
          { subject: { $regex: /order confirm/i } },
          { category: 'transactional' },
        ],
        is_active: { $ne: false },
      }).lean();
    } catch (e) {
      console.warn('Could not query WhatsAppTemplate:', e.message);
    }

    let message = '';
    if (customTemplate && customTemplate.message) {
      // Replace placeholders: {{name}}, {{customer_name}}, {{order_number}}, {{total}}, {{details}}, {{address}}, {{order_url}}, etc.
      message = replaceTemplatePlaceholders(customTemplate.message, {
        name: customerName,
        customer_name: customerName,
        phone: order.customer_phone,
        email: order.customer_email || '',
        order_number: order.order_number,
        total: order.total,
        details: itemsText,
        items: itemsText,
        address: order.shipping_address || '',
        shipping_address: order.shipping_address || '',
        order_url: `${frontendUrl}/order/${order._id || order.id || order.order_number}`,
        date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      });
    } else {
      message = `🎉 *Order Confirmed!*

Hi *${customerName}*, thank you for your order with *Geethika Digital World*! 💝

📦 *Order Number:* #${order.order_number}
💰 *Total Paid:* ₹${order.total}
💳 *Payment Status:* Paid (${order.payment_method || 'Online'})

*Items Ordered:*
${itemsText}
${order.shipping_address ? `\n📍 *Shipping Address:*\n${order.shipping_address}\n` : ''}
🔗 *Track Your Order:*
${frontendUrl}/order/${order._id || order.id}

We are preparing your order with care. You will receive updates as it progresses.

Need help? Reply to this message or call +91 9492686421.`.trim();
    }

    const result = await sendWhatsAppMessage(order.customer_phone, message);
    if (result.success) {
      console.log(`✅ Order placed WhatsApp notification sent for #${order.order_number} to ${order.customer_phone}`);
    } else {
      console.error(`⚠️ Failed to send order placed WhatsApp notification for #${order.order_number}:`, result.error);
    }
  } catch (err) {
    console.error('Error sending order placed WhatsApp notification:', err.message);
  }
};

/**
 * Triggers customer (WhatsApp + Email) and admin (Email) notifications for a confirmed order
 */
const notifyOrderConfirmed = (order) => {
  sendOrderPlacedWhatsApp(order).catch((err) =>
    console.error('WhatsApp order notification error:', err)
  );
  sendOrderConfirmationEmail(order).catch((err) =>
    console.error('Customer order confirmation email error:', err)
  );
  sendAdminNewOrderEmail(order).catch((err) =>
    console.error('Admin new order email error:', err)
  );
};

// Create Razorpay Order
router.post('/create-razorpay-order', authenticate, async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(503).json({ error: 'Razorpay is not configured on the server.' });
    }

    const { orderId } = req.body;
    if (!orderId || !/^[a-f\d]{24}$/i.test(orderId)) {
      return res.status(400).json({ error: 'A valid order ID is required.' });
    }

    // Never trust an amount sent by the browser. Charge the total on the pending
    // order that belongs to the authenticated customer instead.
    const order = await Order.findOne({
      _id: orderId, customer_id: req.user.id, payment_status: 'pending', reserved_until: { $gt: new Date() },
    });
    if (!order) {
      return res.status(404).json({ error: 'Checkout expired. Return to shipping details to refresh your order.' });
    }

    const amount = Math.round(Number(order.total) * 100);
    if (!Number.isSafeInteger(amount) || amount < 100) {
      return res.status(400).json({ error: 'Order amount must be at least ₹1.00.' });
    }

    const options = {
      amount, // paise
      currency: 'INR',
      receipt: order.order_number.slice(0, 40),
    };

    let gatewayId = order.razorpay_order_id;
    if (!gatewayId) {
      const created = await razorpay.orders.create(options);
      // Concurrent retries must receive the same gateway order.
      const stored = await Order.findOneAndUpdate(
        { _id: orderId, razorpay_order_id: null, reserved_until: { $gt: new Date() } },
        { razorpay_order_id: created.id }, { new: true }
      );
      gatewayId = stored?.razorpay_order_id || (await Order.findById(orderId))?.razorpay_order_id;
      if (!gatewayId) return res.status(409).json({ error: 'Checkout expired. Refresh your order.' });
    }

    res.json({
      success: true, order_id: gatewayId, amount, currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (error) {
    console.error('Razorpay order creation error:', error);
    if (error.statusCode === 401) {
      return res.status(401).json({ error: 'Razorpay authentication failed. Check server credentials.' });
    }
    res.status(500).json({ error: 'Failed to create Razorpay order' });
  }
});

// Verify Razorpay Payment
router.post('/verify-razorpay-payment', authenticate, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
      return res.status(400).json({ error: 'Payment verification fields are required.' });
    }
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ error: 'Razorpay is not configured on the server.' });
    }

    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');

    const receivedSignature = Buffer.from(razorpay_signature, 'utf8');
    const expectedSignatureBuffer = Buffer.from(expectedSignature, 'utf8');
    if (
      receivedSignature.length !== expectedSignatureBuffer.length ||
      !crypto.timingSafeEqual(expectedSignatureBuffer, receivedSignature)
    ) {
      return res.status(400).json({ error: 'Payment verification failed. Invalid signature.' });
    }

    const order = await Order.findOne({ _id: orderId, ...ownedOrders(req.user), razorpay_order_id });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (!razorpay) throw checkoutError('Payment gateway unavailable.', 503);
    await settlePayment(order, await razorpay.payments.fetch(razorpay_payment_id));
    res.json({ success: true });
  } catch (error) {
    res.status(error.status || 500).json({ error: 'Payment confirmation pending. Check your order history before retrying.' });
  }
});

async function settlePayment(order, payment) {
  const result = await recordPayment(order._id, payment);
  if (!result.changed) return;
  invalidateCache((key) => key.startsWith('/api/products'));
  if (result.order.fulfillment_review) {
    sendAdminNewOrderEmail(result.order).catch(err => console.error('Admin payment notification failed:', err.message));
  } else {
    notifyOrderConfirmed(result.order);
  }
}

// Handles captured payments even when the customer closes the checkout tab.
router.post('/razorpay-webhook', async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.sendStatus(503);
  const signature = Buffer.from(req.get('x-razorpay-signature') || '');
  if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(req.body).digest('hex'));
  if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) return res.sendStatus(401);
  try {
    const event = JSON.parse(req.body);
    if (event.event !== 'payment.captured') return res.sendStatus(204);
    const payment = event.payload.payment.entity;
    if (!payment.order_id) return res.sendStatus(204);
    const order = await Order.findOne({ razorpay_order_id: payment.order_id });
    if (!order) return res.sendStatus(204);
    await settlePayment(order, payment);
    res.sendStatus(204);
  } catch (error) {
    console.error('Payment webhook failed:', error.message);
    res.sendStatus(500);
  }
});

router.post('/', authenticate, [
  body('customer_name').isString().trim().notEmpty(),
  body('customer_phone').isString().trim().notEmpty(),
  body('shipping_info.address').isString().trim().notEmpty(),
  body('shipping_info.city').isString().trim().notEmpty(),
  body('shipping_info.pincode').isString().trim().notEmpty(),
  body('items').isArray({ min: 1 }),
], async (req, res) => {
  if (!validationResult(req).isEmpty()) return res.status(400).json({ error: 'Provide shipping details and cart items.' });
  try {
    const order = await reserveCheckout(req.user, req.body);
    res.status(201).json({ order: {
      id: order._id, order_number: order.order_number, total: order.total, items: order.items,
      subtotal: order.subtotal, service_charge: order.service_charge, shipping_cost: order.shipping_cost,
    } });
  } catch (error) {
    console.error('Checkout failed:', error.message);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to prepare checkout.' });
  }
});

const customerFields = 'order_number customer_name customer_email customer_phone shipping_address shipping_info items subtotal shipping_cost service_charge total payment_method payment_status order_status expected_delivery_date razorpay_order_id razorpay_payment_id createdAt updatedAt';

// Get user's orders (authenticated)
router.get('/my-orders', authenticate, async (req, res) => {
  try {
    const rawLimit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const rawOffset = Math.max(Number(req.query.offset) || 0, 0);


    const orders = await Order.find({ ...ownedOrders(req.user), payment_status: 'paid' }).select(customerFields)
      .sort({ createdAt: -1 })
      .skip(rawOffset)
      .limit(rawLimit)
      .lean();

    // Ensure product_id in items is always a plain string for frontend use
    const formatted = orders.map(o => ({
      ...o,
      id: o._id.toString(),
      items: (o.items || []).map(item => ({
        ...item,
        product_id: item.product_id ? item.product_id.toString() : null,
      })),
    }));

    res.json({ orders: formatted, count: formatted.length });
  } catch (error) {
    console.error('Get user orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get all orders (admin only)
router.get('/', authenticate, isAdmin, async (req, res) => {
  try {
    const rawLimit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const rawOffset = Math.max(Number(req.query.offset) || 0, 0);
    const { status } = req.query;

    const filter = {};
    if (status) filter.order_status = status;

    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(rawOffset)
      .limit(rawLimit)
      .lean();

    res.json({ orders: orders.map(o => ({ ...o, id: o._id })), count: orders.length });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get single order
router.get('/:id', authenticate, async (req, res) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(req.params.id)) return res.status(404).json({ error: 'Order not found' });
    const admin = ['admin', 'super_admin'].includes(req.user.role);
    const order = await Order.findOne({ _id: req.params.id, ...(admin ? {} : ownedOrders(req.user)) })
      .select(admin ? '-razorpay_signature -checkout_key' : customerFields).lean();
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    // Return order with all items included
    console.log('Returning order:', order.order_number, 'with', order.items?.length || 0, 'items');
    res.json({ 
      ...order,
      id: order._id,
      items: order.items || []
    });
  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// Update order status (admin only)
router.patch('/:id/status', authenticate, isAdmin, async (req, res) => {
  try {
    const { order_status, payment_status, expected_delivery_date } = req.body;
    const oldOrder = await Order.findById(req.params.id);
    if (!oldOrder) return res.status(404).json({ error: 'Order not found' });

    if (order_status && !Order.schema.path('order_status').enumValues.includes(order_status)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }
    if (payment_status && payment_status !== oldOrder.payment_status) {
      return res.status(400).json({ error: 'Payment status is managed by the payment gateway.' });
    }

    let parsedDeliveryDate;
    if (expected_delivery_date !== undefined) {
      if (expected_delivery_date === null || expected_delivery_date === '') {
        parsedDeliveryDate = null;
      } else {
        parsedDeliveryDate = new Date(expected_delivery_date);
        if (Number.isNaN(parsedDeliveryDate.getTime())) {
          return res.status(400).json({ error: 'Invalid expected delivery date.' });
        }
      }
    }

    let order = order_status ? await resumeFulfillment(req.params.id, order_status) : oldOrder;
    if (order_status) {
      invalidateCache((key) => key.startsWith('/api/products'));
    }
    if (expected_delivery_date !== undefined) {
      order = await Order.findByIdAndUpdate(
        req.params.id,
        { expected_delivery_date: parsedDeliveryDate },
        { new: true }
      );
    }

    const changes = getChanges(oldOrder, order);
    await logAdminAction(req, 'UPDATE', 'order', order._id, order.order_number, changes);

    if (
      parsedDeliveryDate &&
      (!oldOrder.expected_delivery_date ||
        oldOrder.expected_delivery_date.getTime() !== parsedDeliveryDate.getTime()) &&
      (!order_status || oldOrder.order_status === order_status)
    ) {
      const user = order.customer_id
        ? await User.findById(order.customer_id)
        : order.customer_email && (await User.findOne({ email: order.customer_email }));
      if (user) {
        const formattedDelivery = parsedDeliveryDate.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        await Notification.create({
          user_id: user._id,
          title: 'Expected Delivery Date Updated',
          message: `Expected delivery date for order ${order.order_number} is ${formattedDelivery}.`,
          type: 'order',
          link: `/order/${order._id}`,
        });
      }
    }

    if (order_status && oldOrder.order_status !== order_status) {
      const user = order.customer_id ? await User.findById(order.customer_id) : order.customer_email && await User.findOne({ email: order.customer_email });
      if (user) {
        let title = 'Order Update';
        let message = `Your order ${order.order_number} status has been updated to ${order_status}.`;
        
        if (order_status === 'shipped') {
          title = 'Order Shipped';
          message = `Great news! Your order ${order.order_number} is on its way.`;
        } else if (order_status === 'delivered') {
          title = 'Order Delivered';
          message = `Your order ${order.order_number} has been delivered. Enjoy!`;
        }

        await Notification.create({
          user_id: user._id,
          title,
          message,
          type: 'order',
          link: `/order/${order._id}`
        });
      }

      // Send WhatsApp Notification with dynamic placeholder replacement
      if (order.customer_phone) {
        const statusEmojis = {
          'pending': '⏳',
          'processing': '📦',
          'shipped': '🚚',
          'delivered': '✅',
          'cancelled': '❌'
        };
        const statusMessages = {
          'pending': 'Your order is pending confirmation',
          'processing': 'Your order is being processed',
          'shipped': 'Your order has been shipped!',
          'delivered': 'Your order has been delivered',
          'cancelled': 'Your order has been cancelled'
        };
        
        const frontendUrl = process.env.FRONTEND_URL || 'https://geethikadigitalworld.com';
        
        let statusTemplate = null;
        try {
          // Look for template matching current status keyword (e.g., shipped, delivered)
          statusTemplate = await WhatsAppTemplate.findOne({
            $or: [
              { name: { $regex: new RegExp(order_status, 'i') } },
              { subject: { $regex: new RegExp(order_status, 'i') } },
            ],
            is_active: { $ne: false },
          }).lean();
        } catch (e) {
          console.warn('Could not query status WhatsAppTemplate:', e.message);
        }

        let waMessage = '';
        if (statusTemplate && statusTemplate.message) {
          waMessage = replaceTemplatePlaceholders(statusTemplate.message, {
            name: order.customer_name,
            customer_name: order.customer_name,
            phone: order.customer_phone,
            email: order.customer_email || '',
            order_number: order.order_number,
            status: order_status,
            order_status: statusMessages[order_status] || order_status,
            total: order.total,
            order_url: `${frontendUrl}/order/${order._id}`,
            date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
          });
        } else {
          waMessage = `${statusEmojis[order_status] || '📦'} *Order Update*\n\nHi ${order.customer_name}!\n\n*Order #${order.order_number}*\nStatus: ${statusMessages[order_status] || `Your order status is now ${order_status}`}\n\nView details: ${frontendUrl}/order/${order._id}\n\nQuestions? Call us at +91 9492686421`;
        }
        
        // Send asynchronously without awaiting
        sendWhatsAppMessage(order.customer_phone, waMessage).catch(err => console.error('Failed to send WA update:', err));
      }
    }

    res.json({ message: 'Order status updated successfully', order });
  } catch (error) {
    console.error('Update order status error:', error);
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Failed to update order status' });
  }
});

// Delete a single order (admin only)
router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ message: 'Order deleted successfully' });
  } catch (error) {
    console.error('Delete order error:', error);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

// Delete multiple orders (admin only) — for bulk test cleanup
router.delete('/', authenticate, isAdmin, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Provide an array of order ids to delete' });
    }
    const result = await Order.deleteMany({ _id: { $in: ids } });
    res.json({ message: `Deleted ${result.deletedCount} order(s)` });
  } catch (error) {
    console.error('Bulk delete orders error:', error);
    res.status(500).json({ error: 'Failed to delete orders' });
  }
});

export default router;
