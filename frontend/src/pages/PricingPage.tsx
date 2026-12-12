import { PageShell } from '@/components/layout/PageShell';
import { PricingTeaserSection } from '@/components/home/PricingTeaserSection';
import { useDocumentHead } from '@/lib/seo';

export function PricingPage() {
  useDocumentHead({ title: 'Interview Pricing — FlexHire', description: 'Buy one interview for ₹30 or choose a prepaid pack of up to 1,000 interviews at ₹14 each.' });
  return <PageShell><PricingTeaserSection standalone /></PageShell>;
}
