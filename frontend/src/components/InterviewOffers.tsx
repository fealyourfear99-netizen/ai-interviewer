import offers from '../../../backend/src/billing/interviewOffers.json';

export type InterviewOffer = (typeof offers)[number];
const rupees = (amount: number) => '₹' + amount.toLocaleString('en-IN');

export function InterviewOffers({ onChoose }: { onChoose: (offer: InterviewOffer) => void }) {
  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {offers.map(offer => {
        const single = offer.quantity === 1;
        const regularPrice = offer.quantity * offers[0].totalInr;
        return (
          <article key={offer.quantity} className={`flex flex-col rounded-xl border bg-[var(--surface)] p-6 md:p-8 ${single ? 'border-[var(--border)]' : 'border-[var(--accent)]'}`}>
            <h3 className="text-lg font-semibold">{single ? 'Single interview' : `${offer.quantity.toLocaleString('en-IN')}-interview pack`}</h3>
            <div className="mt-6 flex flex-wrap items-baseline gap-3">
              <strong className="text-4xl tracking-tight">{rupees(offer.totalInr)}</strong>
              {!single && <del aria-label={`Cost of ${offer.quantity} single interviews`} className="text-xl text-[var(--muted)]">{rupees(regularPrice)}</del>}
            </div>
            <p className="mt-2 flex-1 text-sm text-[var(--muted)]">
              {single ? 'One interview, paid once.' : `${rupees(offer.totalInr / offer.quantity)} per interview · Save ${rupees(regularPrice - offer.totalInr)} compared with buying individually.`}
            </p>
            <button type="button" onClick={() => onChoose(offer)} className="mt-7 self-start rounded-lg border border-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent)] hover:bg-[var(--bg)]">
              {single ? 'Buy one interview' : `Choose ${offer.quantity.toLocaleString('en-IN')} interviews`}
            </button>
          </article>
        );
      })}
    </div>
  );
}
