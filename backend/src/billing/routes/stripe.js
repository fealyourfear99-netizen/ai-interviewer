import crypto from 'crypto';
import { adminStore, writeBatch } from '../../db/adminStore.js';
import { getEffectivePaymentConfig } from '../../services/platform/platformConfigService.js';
import { getEffectiveSubscriptionPlans, buildSubscriptionQuote } from '../pricing.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerStripeRoutes(
  billingRouter,
  { getStripeClient, attachOrderInvoiceDetails, fulfillPaidOrder, verifyStripeSignature },
) {
  // ─── POST /billing/webhook/stripe ─────────────────────────────────────────────
  // Signed Stripe webhook handler (Checkout, Payments, Recurring Subscriptions & Invoices)
  billingRouter.post('/webhook/stripe', async (req, res) => {
    try {
      const secret = getEffectivePaymentConfig().stripeWebhookSecret;
      if (!secret) {
        return res
          .status(503)
          .json({ error: 'STRIPE_WEBHOOK_SECRET is not configured on this server.' });
      }
      const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body || {});
      const sig = req.headers['stripe-signature'];
      const stripe = getStripeClient();

      let event = req.body || {};
      if (stripe) {
        try {
          event = stripe.webhooks.constructEvent(rawBody, sig, secret);
        } catch {
          recordServerEvent({
            level: 'warn',
            source: 'billing.webhook.stripe',
            message: 'Invalid Stripe webhook signature rejected',
            requestId: req.requestId || null,
          });
          return res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
        }
      } else if (!verifyStripeSignature(rawBody, sig, secret)) {
        recordServerEvent({
          level: 'warn',
          source: 'billing.webhook.stripe',
          message: 'Invalid Stripe webhook HMAC signature rejected',
          requestId: req.requestId || null,
        });
        return res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
      }

      const obj = event.data?.object || {};

      if (event.type === 'checkout.session.completed') {
        const orderId = obj.metadata?.orderId || obj.client_reference_id;
        if (!orderId)
          return res.status(400).json({ error: 'Missing orderId metadata in Stripe event.' });

        await adminStore.run(
          'UPDATE billing_orders SET stripe_session_id = COALESCE(?, stripe_session_id) WHERE id = ?',
          obj.id || null,
          orderId,
        );

        if (obj.invoice) {
          await attachOrderInvoiceDetails(stripe, orderId, obj.invoice);
        }
        if (obj.subscription && obj.metadata?.orgId) {
          await adminStore.run(
            `
          UPDATE organizations
          SET stripe_customer_id = COALESCE(?, stripe_customer_id),
              stripe_subscription_id = ?,
              stripe_subscription_status = 'active'
          WHERE id = ?
        `,
            obj.customer || null,
            String(obj.subscription),
            obj.metadata.orgId,
          );
        }

        const result = await fulfillPaidOrder(orderId, {
          provider: 'stripe',
          externalRef: obj.id || event.id,
          ipAddress: req.ip,
        });
        if (!result.ok) return res.status(result.status || 404).json({ error: result.error });
        return res.json({ received: true, fulfilled: !result.alreadyPaid, orderId });
      }

      if (event.type === 'payment_intent.succeeded') {
        const orderId = obj.metadata?.orderId || obj.client_reference_id;
        if (!orderId)
          return res.status(400).json({ error: 'Missing orderId metadata in Stripe event.' });

        const result = await fulfillPaidOrder(orderId, {
          provider: 'stripe',
          externalRef: obj.id || event.id,
          ipAddress: req.ip,
        });
        if (!result.ok) return res.status(result.status || 404).json({ error: result.error });
        return res.json({ received: true, fulfilled: !result.alreadyPaid, orderId });
      }

      if (event.type === 'invoice.paid' || event.type === 'invoice.payment_succeeded') {
        const invoiceId = obj.id || null;
        const pdfUrl = obj.invoice_pdf || null;
        const hostedUrl = obj.hosted_invoice_url || null;

        if (invoiceId) {
          await adminStore.run(
            `
          UPDATE billing_orders
          SET invoice_pdf_url = COALESCE(?, invoice_pdf_url),
              hosted_invoice_url = COALESCE(?, hosted_invoice_url)
          WHERE stripe_invoice_id = ?
        `,
            pdfUrl,
            hostedUrl,
            invoiceId,
          );
        }

        const metaOrderId =
          obj.metadata?.orderId || obj.parent?.subscription_details?.metadata?.orderId;
        if (metaOrderId) {
          await attachOrderInvoiceDetails(stripe, metaOrderId, obj);
        }

        // Auto-renewal cycle: replenish credits & extend subscription period automatically
        if (obj.billing_reason === 'subscription_cycle' && obj.subscription) {
          const subId = String(obj.subscription);
          const alreadyLogged = invoiceId
            ? await adminStore.get(
                'SELECT id FROM billing_orders WHERE stripe_invoice_id = ?',
                invoiceId,
              )
            : null;
          if (!alreadyLogged) {
            const org = await adminStore.get(
              'SELECT id, subscription_plan_id FROM organizations WHERE stripe_subscription_id = ?',
              subId,
            );
            if (org && org.subscription_plan_id) {
              const plan = getEffectiveSubscriptionPlans({ includeInactive: true }).find(
                (p) => p.id === org.subscription_plan_id,
              );
              if (plan) {
                if (!invoiceId) throw Error('Renewal invoice ID required');
                const renewOrderId =
                  'ord_ren_' +
                  crypto.createHash('sha256').update(invoiceId).digest('hex').slice(0, 40);
                const paid = obj.amount_paid != null ? obj.amount_paid / 100 : null;
                const amountInr = obj.currency === 'inr' ? paid : null;
                const rate = Number(
                  obj.parent?.subscription_details?.metadata?.usdToInrRate ||
                    obj.subscription_details?.metadata?.usdToInrRate,
                );
                const amountUsd =
                  amountInr !== null
                    ? rate > 0
                      ? +(amountInr / rate).toFixed(2)
                      : plan.priceUsd
                    : (paid ?? plan.priceUsd);
                const quote = { ...buildSubscriptionQuote({ planId: plan.id }), amountInr };

                const expiresAt = new Date();
                expiresAt.setMonth(expiresAt.getMonth() + plan.months);
                await writeBatch([
                  [
                    `
                  INSERT INTO billing_orders
                    (id, org_id, type, plan_id, quantity, duration_minutes, amount_usd, status, paid_at, quote_json, stripe_invoice_id, invoice_pdf_url, hosted_invoice_url, created_at)
                  VALUES (?, ?, 'subscription', ?, NULL, NULL, ?, 'paid', CURRENT_TIMESTAMP, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                `,
                    [
                      renewOrderId,
                      org.id,
                      plan.id,
                      amountUsd,
                      JSON.stringify(quote),
                      invoiceId,
                      pdfUrl,
                      hostedUrl,
                    ],
                    true,
                  ],
                  [
                    `
                  UPDATE organizations
                  SET included_interviews = included_interviews + ?,
                      subscription_expires_at = ?,
                      stripe_subscription_status = 'active'
                  WHERE id = ?
                `,
                    [plan.includedInterviews, expiresAt.toISOString(), org.id],
                    true,
                  ],
                  [
                    `
                  INSERT INTO billing_events (id, org_id, order_id, event, amount_usd, created_at)
                  VALUES (?, ?, ?, 'payment_confirmed:stripe_renewal', ?, CURRENT_TIMESTAMP)
                `,
                    ['be_' + crypto.randomUUID(), org.id, renewOrderId, amountUsd],
                    true,
                  ],
                ]);

                return res.json({ received: true, renewed: true, orderId: renewOrderId });
              }
            }
          }
        }
        return res.json({ received: true, invoiceRecorded: true });
      }

      if (
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted'
      ) {
        const subId = obj.id;
        const nextStatus =
          event.type === 'customer.subscription.deleted' ? 'canceled' : obj.status || 'active';
        if (subId) {
          await adminStore.run(
            'UPDATE organizations SET stripe_subscription_status = ? WHERE stripe_subscription_id = ?',
            nextStatus,
            String(subId),
          );
        }
        return res.json({ received: true, subscriptionStatus: nextStatus });
      }

      res.json({ received: true, ignored: true, type: event.type || 'unknown' });
    } catch (err) {
      recordServerEvent({
        level: 'error',
        source: 'billing.webhook.stripe',
        message: err.message,
        requestId: req.requestId || null,
      });
      res.status(500).json({ error: err.message });
    }
  });
}
