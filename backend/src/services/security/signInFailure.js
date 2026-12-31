import { recordServerEvent } from '../platform/serverMonitorService.js';

// Only fixed categories and numeric status codes can leave the delivery boundary.
// Provider messages can include addresses, sign-in URLs or credentials.
export function reportSignInFailure(source, error, delivery) {
  const status = delivery ? delivery.status : error?.status;
  const code = delivery
    ? ['smtp', 'resend', 'supabase', 'preferences', 'none'].includes(delivery.provider)
      ? delivery.provider + '_delivery_failed'
      : 'delivery_failed'
    : [
          'preview_provider_unavailable',
          'over_email_send_rate_limit',
          'email_address_not_authorized',
          'email_provider_disabled',
          'unexpected_failure',
        ].includes(error?.code)
      ? error.code
      : 'delivery_failed';
  const details = {
    code,
    status: Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined,
  };
  recordServerEvent({
    source,
    message:
      source === 'candidate.signin'
        ? 'Candidate sign-in delivery failed'
        : 'Could not send sign-in link',
    details,
  });
  if (process.env.VERCEL_ENV === 'preview')
    console.warn('Sign-in delivery failed', source, details);
}
