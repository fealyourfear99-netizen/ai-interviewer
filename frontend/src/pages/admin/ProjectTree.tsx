import { useState, useEffect } from 'react';
import { apiFetch } from '@/lib/api';
import { TreeView, type Plan } from './TreeView';

import type { AdminUser } from './types';
export function ProjectTree({ token, user }: { token: string; user: AdminUser | null }) {
  const [data, setData] = useState<Plan>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setError(false);
    apiFetch<Plan>('/api/admin/project-tree', { tokenOverride: token, signal: ctrl.signal })
      .then((plan) => {
        if (!ctrl.signal.aborted) setData(plan);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true);
      });
    return () => ctrl.abort();
  }, [token, retry]);
  if (error)
    return (
      <div role="alert" className="p-8">
        Could not load the project tree.{' '}
        <button className="r1-btn-secondary" onClick={() => setRetry((n) => n + 1)}>
          Retry
        </button>
      </div>
    );
  return data ? (
    <TreeView data={data} user={user} />
  ) : (
    <p role="status" className="p-8">
      Loading project tree…
    </p>
  );
}
