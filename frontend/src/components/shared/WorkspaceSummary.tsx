import type { ReactNode } from 'react';

type Metric = {
  label: string;
  value: ReactNode;
  detail: ReactNode;
};

export function WorkspaceSummary({ items }: { items: Metric[] }) {
  return (
    <dl className="fh-summary" aria-label="Workspace totals">
      {items.map(({ label, value, detail }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd>{detail}</dd>
        </div>
      ))}
    </dl>
  );
}
