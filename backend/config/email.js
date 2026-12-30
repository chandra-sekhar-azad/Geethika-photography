import nodemailer from 'nodemailer';
import './loadEnv.js';

const hasCredentials = () =>
  Boolean(String(process.env.EMAIL_USER || '').trim()) &&
  Boolean(String(process.env.EMAIL_PASSWORD || '').trim());

/** @returns {import('nodemailer').Transporter | null} */
function buildMailTransport() {
  if (!hasCredentials()) return null;

  const host = String(process.env.EMAIL_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.EMAIL_PORT || 587);
  const secure =
    process.env.EMAIL_SECURE === 'true' ||
    process.env.EMAIL_SECURE === '1' ||
    port === 465;

  const isProd = process.env.NODE_ENV === 'production';

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: String(process.env.EMAIL_USER).trim(),
      pass: String(process.env.EMAIL_PASSWORD).trim(),
    },
    // STARTTLS on 587 (Gmail, most providers)
    requireTLS: port === 587 && !secure,
    connectionTimeout: 25_000,
    greetingTimeout: 25_000,
    socketTimeout: 25_000,
    // In production use default certificate verification (stricter than dev-only bypass)
    tls: isProd
      ? { minVersion: 'TLSv1.2' }
      : { rejectUnauthorized: false },
  });
}

let transporter = buildMailTransport();

export const isEmailConfigured = () => Boolean(transporter);

export const recreateEmailTransport = () => {
  transporter = buildMailTransport();
};

if (!hasCredentials()) {
  console.warn(
    '⚠️  EMAIL_USER / EMAIL_PASSWORD are not set — OTP and transactional email will not send until configured on the server.'
  );
} else if (transporter) {
  transporter.verify((error) => {
    if (error) {
      console.error('❌ Email SMTP verify failed:', error.message);
      if (process.env.NODE_ENV === 'production') {
        console.error(
          '   Production checklist: set EMAIL_USER + EMAIL_PASSWORD (Gmail App Password), confirm host/port, and ensure outbound SMTP (587 or 465) is allowed on your host.'
        );
      }
    } else {
      console.log('✅ Email SMTP is reachable');
    }
  });
}

// Send OTP Email
export const sendOTPEmail = async (email, otp, purpose = 'verification') => {
  if (!transporter) {
    throw new Error(
      'Email is not configured on the server (missing EMAIL_USER / EMAIL_PASSWORD).'
    );
  }

  const subject =
    purpose === 'verification'
      ? 'Verify Your Email - Geethika Digital World'
      : 'Password Reset OTP - Geethika Digital World';

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Geethika Digital World</title>
      <style>
        body {
          margin: 0;
          padding: 0;
          background-color: #EDE8F2;
          font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          line-height: 1.65;
          color: #374151;
        }
        .outer {
          max-width: 600px;
          margin: 0 auto;
          padding: 32px 16px;
        }
        .card {
          background: #ffffff;
          border-radius: 20px;
          overflow: hidden;
          border: 1px solid #E5D9ED;
          box-shadow: 0 12px 40px rgba(157, 78, 141, 0.12);
        }
        .accent-bar {
          height: 4px;
          background: linear-gradient(90deg, #F7D060 0%, #EAB308 50%, #F7D060 100%);
        }
        .header {
          background: linear-gradient(145deg, #1766ab 0%, #125088 55%, #0e3d66 100%);
          color: #ffffff;
          padding: 36px 28px 32px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 22px;
          font-weight: 600;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .header .tagline {
          margin: 10px 0 0;
          font-size: 13px;
          opacity: 0.92;
          font-weight: 400;
          letter-spacing: 0.02em;
        }
        .content {
          padding: 32px 28px 28px;
        }
        .content h2 {
          margin: 0 0 12px;
          font-size: 20px;
          color: #1f2937;
          font-weight: 600;
        }
        .content p {
          margin: 0 0 14px;
          font-size: 15px;
          color: #4b5563;
        }
        .otp-box {
          background: linear-gradient(180deg, #FDF8FC 0%, #F9F5FC 100%);
          border: 2px solid #D4B8D0;
          border-radius: 16px;
          padding: 24px 20px;
          text-align: center;
          margin: 24px 0;
        }
        .otp-label {
          margin: 0;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          color: #1766ab;
        }
        .otp-code {
          font-size: 34px;
          font-weight: 700;
          color: #125088;
          letter-spacing: 0.35em;
          margin: 12px 0 8px;
          font-family: ui-monospace, 'Cascadia Code', Consolas, monospace;
        }
        .otp-expiry {
          margin: 0;
          font-size: 12px;
          color: #6b7280;
        }
        .note-list {
          margin: 20px 0 0;
          padding-left: 20px;
          font-size: 14px;
          color: #4b5563;
        }
        .note-list li {
          margin-bottom: 6px;
        }
        .signoff {
          margin-top: 28px;
          font-size: 15px;
          color: #374151;
        }
        .signoff strong {
          color: #125088;
        }
        .footer {
          text-align: center;
          padding: 20px 24px 28px;
          background: #FAF8FC;
          border-top: 1px solid #EDE8F2;
          font-size: 12px;
          color: #6b7280;
          line-height: 1.5;
        }
        .footer p {
          margin: 0 0 8px;
        }
      </style>
    </head>
    <body>
      <div class="outer">
        <div class="card">
          <div class="accent-bar"></div>
          <div class="header">
            <h1>Geethika Digital World</h1>
            <p class="tagline">Personalized gifts &amp; memories</p>
          </div>
          <div class="content">
            <h2>Hello!</h2>
            <p>${
              purpose === 'verification'
                ? 'Thank you for registering. Use the verification code below to confirm your email address.'
                : 'We received a request to reset your password. Use the code below to continue — it is valid for a short time only.'
            }</p>

            <div class="otp-box">
              <p class="otp-label">Your one-time code</p>
              <div class="otp-code">${otp}</div>
              <p class="otp-expiry">Expires in 10 minutes</p>
            </div>

            <p style="margin-top: 20px;"><strong style="color: #125088;">Please note</strong></p>
            <ul class="note-list">
              <li>Do not share this code with anyone.</li>
              <li>If you did not request this, you can safely ignore this email.</li>
            </ul>

            <p class="signoff">Warm regards,<br><strong>Geethika Digital World</strong></p>
          </div>
          <div class="footer">
            <p>This message was sent automatically. Please do not reply directly to this email.</p>
            <p>&copy; ${new Date().getFullYear()} Geethika Digital World. All rights reserved.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const fromAddress =
    process.env.EMAIL_FROM?.trim() ||
    `"Geethika Digital World" <${process.env.EMAIL_USER}>`;

  const mailOptions = {
    from: fromAddress,
    to: email,
    subject,
    html,
  };

  try {
    console.log(`📧 Sending email to: ${email}`);
    console.log(`📝 Subject: ${subject}`);

    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully!');
    console.log('📬 Message ID:', info.messageId);

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('❌ Email sending failed!');
    console.error('Error name:', error.name);
    console.error('Error message:', error.message);
    console.error('Error code:', error.code);
    console.error('Full error:', error);
    throw error;
  }
};

// Send Welcome Email
export const sendWelcomeEmail = async (email, name) => {
  if (!transporter) {
    console.warn('Welcome email skipped: email not configured');
    return;
  }

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Welcome — Geethika Digital World</title>
      <style>
        body {
          margin: 0;
          padding: 0;
          background-color: #EDE8F2;
          font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          line-height: 1.65;
          color: #374151;
        }
        .outer {
          max-width: 600px;
          margin: 0 auto;
          padding: 32px 16px;
        }
        .card {
          background: #ffffff;
          border-radius: 20px;
          overflow: hidden;
          border: 1px solid #E5D9ED;
          box-shadow: 0 12px 40px rgba(157, 78, 141, 0.12);
        }
        .accent-bar {
          height: 4px;
          background: linear-gradient(90deg, #F7D060 0%, #EAB308 50%, #F7D060 100%);
        }
        .header {
          background: linear-gradient(145deg, #1766ab 0%, #125088 55%, #0e3d66 100%);
          color: #ffffff;
          padding: 36px 28px 32px;
          text-align: center;
        }
        .header h1 {
          margin: 0;
          font-size: 22px;
          font-weight: 600;
          letter-spacing: 0.04em;
        }
        .header .tagline {
          margin: 10px 0 0;
          font-size: 13px;
          opacity: 0.92;
        }
        .content {
          padding: 32px 28px 28px;
        }
        .content h2 {
          margin: 0 0 12px;
          font-size: 20px;
          color: #1f2937;
          font-weight: 600;
        }
        .content p, .content li {
          font-size: 15px;
          color: #4b5563;
        }
        .content ul {
          margin: 12px 0 20px;
          padding-left: 20px;
        }
        .content li {
          margin-bottom: 8px;
        }
        .highlight {
          display: inline-block;
          margin-top: 8px;
          padding: 10px 16px;
          background: #FDF8FC;
          border-left: 4px solid #F7D060;
          border-radius: 0 8px 8px 0;
          font-size: 14px;
          color: #0e3d66;
        }
        .signoff {
          margin-top: 24px;
          font-size: 15px;
          color: #374151;
        }
        .signoff strong {
          color: #125088;
        }
        .footer {
          text-align: center;
          padding: 20px 24px 28px;
          background: #FAF8FC;
          border-top: 1px solid #EDE8F2;
          font-size: 12px;
          color: #6b7280;
          line-height: 1.5;
        }
        .footer p {
          margin: 0 0 8px;
        }
      </style>
    </head>
    <body>
      <div class="outer">
        <div class="card">
          <div class="accent-bar"></div>
          <div class="header">
            <h1>Welcome aboard</h1>
            <p class="tagline">Geethika Digital World</p>
          </div>
          <div class="content">
            <h2>Hello ${name}!</h2>
            <p>Your account is ready. We are glad you are here — explore personalized gifts, studio services, and more.</p>
            <p><strong style="color: #125088;">You can now:</strong></p>
            <ul>
              <li>Shop curated products and custom keepsakes</li>
              <li>Book professional photography &amp; services</li>
              <li>Track orders from your profile</li>
              <li>Discover offers and new arrivals</li>
            </ul>
            <p class="highlight">Questions? Reach us through the contact options on our website anytime.</p>
            <p class="signoff">Warm regards,<br><strong>Geethika Digital World</strong></p>
          </div>
          <div class="footer">
            <p>This message was sent automatically when you created your account.</p>
            <p>&copy; ${new Date().getFullYear()} Geethika Digital World. All rights reserved.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const fromAddress =
    process.env.EMAIL_FROM?.trim() ||
    `"Geethika Digital World" <${process.env.EMAIL_USER}>`;

  const mailOptions = {
    from: fromAddress,
    to: email,
    subject: 'Welcome to Geethika Digital World',
    html,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log('✅ Welcome email sent to:', email);
  } catch (error) {
    console.error('❌ Welcome email failed:', error);
  }
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getFromAddress = () =>
  process.env.EMAIL_FROM?.trim() ||
  `"Geethika Digital World" <${process.env.EMAIL_USER}>`;

const buildOrderItemsRows = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) {
    return `<tr><td colspan="3" style="padding:10px 12px;border-bottom:1px solid #EDE8F2;color:#4b5563;">Personalized Items</td></tr>`;
  }
  return items
    .map((item) => {
      const qty = Number(item.quantity) || 1;
      const price = Number(item.price) || 0;
      const lineTotal = qty * price;
      return `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #EDE8F2;color:#1f2937;">${escapeHtml(item.product_name || 'Item')}${item.size ? ' (' + escapeHtml(item.size) + ')' : ''}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #EDE8F2;text-align:center;color:#4b5563;">${qty}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #EDE8F2;text-align:right;color:#1f2937;font-weight:600;">&#8377;${lineTotal.toFixed(2)}</td>
        </tr>`;
    })
    .join('');
};

// Send Order Confirmation Email to Customer
export const sendOrderConfirmationEmail = async (order) => {
  if (!transporter) {
    console.warn('Order confirmation email skipped: email not configured');
    return { success: false, error: 'Email not configured' };
  }
  if (!order?.customer_email) {
    console.warn(`Order confirmation email skipped for #${order?.order_number}: no customer_email`);
    return { success: false, error: 'No customer email' };
  }

  const frontendUrl = process.env.FRONTEND_URL || 'https://geethikadigitalworld.com';
  const orderId = order._id || order.id || order.order_number;
  const trackUrl = `${frontendUrl}/order/${orderId}`;
  const customerName = escapeHtml(order.customer_name || 'Valued Customer');
  const orderNumber = escapeHtml(order.order_number);
  const total = Number(order.total || 0).toFixed(2);
  const subtotal = order.subtotal !== undefined ? Number(order.subtotal).toFixed(2) : null;
  const shippingCost = Number(order.shipping_cost || 0).toFixed(2);
  const serviceCharge = Number(order.service_charge || 0).toFixed(2);

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Order Confirmed #${orderNumber}</title>
    </head>
    <body style="margin:0;padding:0;background-color:#EDE8F2;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.6;color:#374151;">
      <div style="max-width:600px;margin:0 auto;padding:32px 16px;">
        <div style="background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #E5D9ED;box-shadow:0 12px 40px rgba(157,78,141,0.12);">
          <div style="height:4px;background:linear-gradient(90deg,#F7D060 0%,#EAB308 50%,#F7D060 100%);"></div>
          <div style="background:linear-gradient(145deg,#1766ab 0%,#125088 55%,#0e3d66 100%);color:#ffffff;padding:32px 28px;text-align:center;">
            <h1 style="margin:0;font-size:22px;font-weight:600;letter-spacing:0.04em;">Order Confirmed!</h1>
            <p style="margin:8px 0 0;font-size:13px;opacity:0.92;">Geethika Digital World</p>
          </div>
          <div style="padding:28px;">
            <h2 style="margin:0 0 12px;font-size:19px;color:#1f2937;">Hi ${customerName},</h2>
            <p style="margin:0 0 16px;font-size:15px;color:#4b5563;">
              Thank you for your order! We have received your payment and are preparing your items with care.
            </p>

            <div style="background:#FDF8FC;border:1px solid #E5D9ED;border-radius:12px;padding:16px;margin-bottom:20px;">
              <p style="margin:0 0 6px;font-size:14px;"><strong>Order Number:</strong> #${orderNumber}</p>
              <p style="margin:0 0 6px;font-size:14px;"><strong>Payment Method:</strong> ${escapeHtml(order.payment_method || 'Online')}</p>
              <p style="margin:0;font-size:14px;"><strong>Payment Status:</strong> ${escapeHtml(order.payment_status || 'paid')}</p>
            </div>

            <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px;">
              <thead>
                <tr style="background:#FAF8FC;">
                  <th style="padding:10px 12px;text-align:left;border-bottom:2px solid #E5D9ED;color:#125088;">Item</th>
                  <th style="padding:10px 12px;text-align:center;border-bottom:2px solid #E5D9ED;color:#125088;">Qty</th>
                  <th style="padding:10px 12px;text-align:right;border-bottom:2px solid #E5D9ED;color:#125088;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${buildOrderItemsRows(order.items)}
              </tbody>
            </table>

            <div style="text-align:right;font-size:14px;color:#4b5563;margin-bottom:20px;">
              ${subtotal !== null ? `<p style="margin:4px 0;">Subtotal: &#8377;${subtotal}</p>` : ''}
              ${Number(shippingCost) > 0 ? `<p style="margin:4px 0;">Shipping: &#8377;${shippingCost}</p>` : ''}
              ${Number(serviceCharge) > 0 ? `<p style="margin:4px 0;">Service Charge: &#8377;${serviceCharge}</p>` : ''}
              <p style="margin:8px 0 0;font-size:16px;font-weight:700;color:#125088;">Total Paid: &#8377;${total}</p>
            </div>

            ${order.shipping_address ? `
              <div style="background:#FAF8FC;border-left:4px solid #F7D060;padding:12px 16px;border-radius:0 8px 8px 0;margin-bottom:24px;">
                <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:#125088;">Shipping Address</p>
                <p style="margin:0;font-size:14px;color:#4b5563;">${escapeHtml(order.shipping_address)}</p>
              </div>
            ` : ''}

            <div style="text-align:center;margin:24px 0;">
              <a href="${trackUrl}" style="display:inline-block;background:#1766ab;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:14px;">
                Track Your Order
              </a>
            </div>

            <p style="margin:24px 0 0;font-size:14px;color:#374151;">
              Need help? Call us at <strong>+91 9492686421</strong>.<br>
              Warm regards,<br><strong style="color:#125088;">Geethika Digital World</strong>
            </p>
          </div>
          <div style="text-align:center;padding:18px 24px;background:#FAF8FC;border-top:1px solid #EDE8F2;font-size:12px;color:#6b7280;">
            &copy; ${new Date().getFullYear()} Geethika Digital World. All rights reserved.
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const info = await transporter.sendMail({
      from: getFromAddress(),
      to: order.customer_email,
      subject: `Order Confirmed #${order.order_number} - Geethika Digital World`,
      html,
    });
    console.log(`✅ Order confirmation email sent for #${order.order_number} to ${order.customer_email}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`❌ Order confirmation email failed for #${order.order_number}:`, error.message);
    return { success: false, error: error.message };
  }
};

// Send New Order Alert Email to Admin
export const sendAdminNewOrderEmail = async (order) => {
  if (!transporter) {
    console.warn('Admin order notification email skipped: email not configured');
    return { success: false, error: 'Email not configured' };
  }

  const adminEmail = process.env.ADMIN_EMAIL?.trim() || process.env.EMAIL_USER?.trim();
  if (!adminEmail) {
    console.warn('Admin order notification email skipped: ADMIN_EMAIL / EMAIL_USER not set');
    return { success: false, error: 'No admin email configured' };
  }

  const frontendUrl = process.env.FRONTEND_URL || 'https://geethikadigitalworld.com';
  const adminOrdersUrl = `${frontendUrl}/admin/orders`;
  const orderNumber = escapeHtml(order.order_number);
  const total = Number(order.total || 0).toFixed(2);

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>New Order #${orderNumber}</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.6;color:#374151;">
      <div style="max-width:600px;margin:0 auto;padding:24px 16px;">
        <div style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
          <div style="background:#125088;color:#ffffff;padding:24px;">
            <h1 style="margin:0;font-size:20px;">New Order Received</h1>
            <p style="margin:6px 0 0;font-size:14px;opacity:0.9;">Order #${orderNumber} &bull; &#8377;${total}</p>
          </div>
          <div style="padding:24px;">
            ${order.fulfillment_review ? '<p>Payment received after stock became unavailable. Review inventory before fulfillment.</p>' : ''}
            <h3 style="margin:0 0 10px;font-size:15px;color:#111827;">Customer Details</h3>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:14px;margin-bottom:20px;font-size:14px;">
              <p style="margin:0 0 4px;"><strong>Name:</strong> ${escapeHtml(order.customer_name)}</p>
              <p style="margin:0 0 4px;"><strong>Phone:</strong> ${escapeHtml(order.customer_phone)}</p>
              <p style="margin:0 0 4px;"><strong>Email:</strong> ${escapeHtml(order.customer_email || 'N/A')}</p>
              <p style="margin:0 0 4px;"><strong>Payment:</strong> ${escapeHtml(order.payment_method || 'Online')} (${escapeHtml(order.payment_status || 'paid')})</p>
              ${order.razorpay_payment_id ? `<p style="margin:0 0 4px;"><strong>Payment ID:</strong> ${escapeHtml(order.razorpay_payment_id)}</p>` : ''}
              ${order.shipping_address ? `<p style="margin:0;"><strong>Address:</strong> ${escapeHtml(order.shipping_address)}</p>` : ''}
            </div>

            <h3 style="margin:0 0 10px;font-size:15px;color:#111827;">Ordered Items</h3>
            <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px;">
              <thead>
                <tr style="background:#f9fafb;">
                  <th style="padding:10px 12px;text-align:left;border-bottom:2px solid #e5e7eb;">Item</th>
                  <th style="padding:10px 12px;text-align:center;border-bottom:2px solid #e5e7eb;">Qty</th>
                  <th style="padding:10px 12px;text-align:right;border-bottom:2px solid #e5e7eb;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${buildOrderItemsRows(order.items)}
              </tbody>
            </table>

            <p style="text-align:right;font-size:16px;font-weight:700;color:#111827;margin:0 0 24px;">
              Total: &#8377;${total}
            </p>

            <div style="text-align:center;">
              <a href="${adminOrdersUrl}" style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;">
                View in Admin Panel
              </a>
            </div>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const info = await transporter.sendMail({
      from: getFromAddress(),
      to: adminEmail,
      subject: `New Order #${order.order_number} (₹${total}) - ${order.customer_name}`,
      html,
    });
    console.log(`✅ Admin order notification email sent for #${order.order_number} to ${adminEmail}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`❌ Admin order notification email failed for #${order.order_number}:`, error.message);
    return { success: false, error: error.message };
  }
};

export default transporter;
