const functions = require('firebase-functions');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');

admin.initializeApp();

// Configure this via Firebase environment variables:
// firebase functions:config:set smtp.email="your@gmail.com" smtp.password="app-password"
const smtpEmail = functions.config().smtp?.email;
const smtpPassword = functions.config().smtp?.password;

if (!smtpEmail || !smtpPassword) {
  console.warn('SMTP settings are not configured. Set smtp.email and smtp.password in Firebase functions config.');
}

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: smtpEmail,
    pass: smtpPassword,
  },
});

exports.sendOrderConfirmation = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'User must be authenticated to send order confirmation.');
  }

  const { orderId, email, name, items, total, shipping } = data;
  if (!email || !orderId || !items || !Array.isArray(items)) {
    throw new functions.https.HttpsError('invalid-argument', 'Missing order details.');
  }

  const itemRows = items.map(item => {
    const price = Number(item.price) || 0;
    return `<tr><td style="padding:8px 12px;border:1px solid #ddd;">${item.name}</td><td style="padding:8px 12px;border:1px solid #ddd;">${item.qty}</td><td style="padding:8px 12px;border:1px solid #ddd;">₹${price.toLocaleString('en-IN')}</td><td style="padding:8px 12px;border:1px solid #ddd;">₹${(price * item.qty).toLocaleString('en-IN')}</td></tr>`;
  }).join('');

  const html = `
    <div style="font-family:Arial,sans-serif;color:#333;">
      <h2>Order Confirmation</h2>
      <p>Hi ${name || 'Customer'},</p>
      <p>Your order <strong>#${orderId}</strong> has been placed successfully.</p>
      <table style="border-collapse:collapse;width:100%;max-width:700px;">
        <thead>
          <tr>
            <th style="padding:8px 12px;border:1px solid #ddd;text-align:left;background:#f7f7f7;">Product</th>
            <th style="padding:8px 12px;border:1px solid #ddd;text-align:center;background:#f7f7f7;">Qty</th>
            <th style="padding:8px 12px;border:1px solid #ddd;text-align:right;background:#f7f7f7;">Price</th>
            <th style="padding:8px 12px;border:1px solid #ddd;text-align:right;background:#f7f7f7;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemRows}
        </tbody>
      </table>
      <p><strong>Subtotal:</strong> ₹${total.toLocaleString('en-IN')}</p>
      <p><strong>Shipping:</strong> ₹${shipping.toLocaleString('en-IN')}</p>
      <p><strong>Grand Total:</strong> ₹${(total + shipping).toLocaleString('en-IN')}</p>
      <p>Thanks for shopping with Aura Apparel.</p>
    </div>
  `;

  const mailOptions = {
    from: smtpEmail,
    to: email,
    subject: `Aura Apparel Order Confirmation #${orderId}`,
    html,
  };
  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent:', info && (info.messageId || info.response));
    return { success: true, info: info && (info.messageId || info.response) };
  } catch (err) {
    console.error('Error sending email:', err);
    throw new functions.https.HttpsError('internal', 'Failed to send email');
  }
});
