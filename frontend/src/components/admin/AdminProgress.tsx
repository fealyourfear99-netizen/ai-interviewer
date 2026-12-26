import { Check } from 'lucide-react';

export function AdminProgress({ step }: { step: 1 | 2 }) {
  return (
    <ol aria-label="Admin sign-in progress" className="fh-admin-steps">
      {['Account', 'Access code'].map((label, index) => (
        <li
          key={label}
          aria-current={step === index + 1 ? 'step' : undefined}
          data-complete={step > index + 1 || undefined}
        >
          <span aria-hidden="true">{step > index + 1 ? <Check size={14} /> : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
