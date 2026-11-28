import express from 'express';
import { body, validationResult } from 'express-validator';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { logAdminAction, getChanges } from '../middleware/auditLog.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import WhatsAppTemplate from '../models/WhatsAppTemplate.js';
import { sendWhatsAppMessage } from '../config/whatsapp.js';
import { sendOrderConfirmationEmail, sendAdminNewOrderEmail } from '../config/email.js';
import { replaceTemplatePlaceholders } from '../utils/templateParser.js';
import razorpay from '../config/razorpay.js';
import crypto from 'crypto';

const router = express.Router();

const generateOrderNumber = () => {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 7);
  return `ORD-${timestamp}-${random}`.toUpperCase();
};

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
      _id: orderId,
      customer_email: req.user.email,
      payment_status: 'pending',
    });
    if (!order) {
      return res.status(404).json({ error: 'Pending order not found.' });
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

    const razorpayOrder = await razorpay.orders.create(options);
    order.razorpay_order_id = razorpayOrder.id;
    await order.save();

    res.json({
      success: true,
      order_id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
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

    // Mark only the authenticated customer's matching pending order as paid.
    const order = await Order.findOneAndUpdate(
      {
        _id: orderId,
        customer_email: req.user.email,
        payment_status: 'pending',
        razorpay_order_id,
      },
      {
        payment_status: 'paid',
        order_status: 'confirmed',
        razorpay_payment_id,
        razorpay_order_id,
        razorpay_signature,
      },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ error: 'Pending order not found' });
    }

    console.log('✅ Razorpay payment verified for order:', order.order_number);

    // Send customer (WhatsApp + Email) and admin (Email) notifications asynchronously
    notifyOrderConfirmed(order);

    res.json({ success: true, message: 'Payment verified successfully', order });
  } catch (error) {
    console.error('Razorpay verification error:', error);
    res.status(500).json({ error: 'Payment verification failed' });
  }
});

// Test Mode: Bypass payment and mark order as paid (for development/testing)
router.post('/test-payment/:orderId', async (req, res) => {
  try {
    if (process.env.NODE_ENV !== 'development' && !process.env.ENABLE_TEST_PAYMENTS) {
      return res.status(403).json({ error: 'Test payments not enabled' });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.orderId,
      {
        payment_status: 'paid',
        order_status: 'confirmed',
        razorpay_payment_id: 'TEST_MODE_SUCCESS',
      },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    console.log('✅ Test payment processed for order:', order.order_number);

    // Send customer (WhatsApp + Email) and admin (Email) notifications asynchronously
    notifyOrderConfirmed(order);

    res.json({ success: true, message: 'Test payment successful', order });
  } catch (error) {
    console.error('Test payment error:', error);
    res.status(500).json({ error: 'Test payment failed' });
  }
});
// Create order
router.post('/',
  [
    body('customer_name').trim().notEmpty(),
    body('customer_phone').trim().notEmpty(),
    body('shipping_address').trim().notEmpty(),
    body('items').isArray({ min: 1 }),
    body('total').isFloat({ min: 0 })
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const {
        customer_name, customer_email, customer_phone,
        shipping_address, items, subtotal, shipping_cost = 0,
        service_charge = 0, total, payment_method = 'razorpay', shipping_info
      } = req.body;

      const orderNumber = generateOrderNumber();

      const shippingAddressText = shipping_address ||
        (shipping_info ? `${shipping_info.address}, ${shipping_info.city}, ${shipping_info.state} - ${shipping_info.pincode}` : null);

      // Build order items and update stock
      const orderItems = items.map((item) => ({
        product_id: item.product_id || item.id || null,
        product_name: item.name,
        product_image: item.image || item.image_url || null,
        quantity: item.quantity,
        price: item.price || item.finalPrice,
        customization: item.customization || null,
      }));

      // Update stock for each product
      for (const item of items) {
        const pid = item.product_id || item.id;
        if (pid) {
          await Product.findByIdAndUpdate(pid, {
            $inc: { stock_quantity: -item.quantity },
          });
        }
      }

      const order = await Order.create({
        order_number: orderNumber,
        customer_name,
        customer_email,
        customer_phone,
        shipping_address: shippingAddressText,
        shipping_info,
        items: orderItems,
        subtotal,
        shipping_cost,
        service_charge,
        total,
        payment_method: payment_method || 'razorpay',
        payment_status: 'pending',
        order_status: 'pending',
      });

      res.status(201).json({
        message: 'Order created successfully',
        order: {
          id: order._id,
          order_number: order.order_number,
          total: order.total,
          status: order.order_status,
        },
      });
    } catch (error) {
      console.error('Create order error:', error);
      res.status(500).json({
        error: 'Failed to create order',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  }
);

// Get user's orders (authenticated)
router.get('/my-orders', authenticate, async (req, res) => {
  try {
    const rawLimit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const rawOffset = Math.max(Number(req.query.offset) || 0, 0);
    const userEmail = req.user.email;

    const orders = await Order.find({ customer_email: userEmail, payment_status: 'paid' })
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
    const order = await Order.findById(req.params.id).lean();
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

// Update payment status
router.patch('/:id/payment', async (req, res) => {
  try {
    const { razorpay_payment_id, razorpay_signature } = req.body;
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { razorpay_payment_id, razorpay_signature, payment_status: 'paid', order_status: 'confirmed' },
      { new: true }
    );
    if (!order) return res.status(404).json({ error: 'Order not found' });

    notifyOrderConfirmed(order);

    res.json({ message: 'Payment updated successfully', order });
  } catch (error) {
    console.error('Update payment error:', error);
    res.status(500).json({ error: 'Failed to update payment' });
  }
});

// Update order status (admin only)
router.patch('/:id/status', authenticate, isAdmin, async (req, res) => {
  try {
    const { order_status, payment_status } = req.body;
    const oldOrder = await Order.findById(req.params.id);
    if (!oldOrder) return res.status(404).json({ error: 'Order not found' });

    const updates = {};
    if (order_status) updates.order_status = order_status;
    if (payment_status) updates.payment_status = payment_status;

    const order = await Order.findByIdAndUpdate(req.params.id, updates, { new: true });

    const changes = getChanges(oldOrder, order);
    await logAdminAction(req, 'UPDATE', 'order', order._id, order.order_number, changes);

    if (order_status && oldOrder.order_status !== order_status) {
      const user = await User.findOne({ email: order.customer_email });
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
    res.status(500).json({ error: 'Failed to update order status' });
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
