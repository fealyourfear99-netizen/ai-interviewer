import type { AuthOrg, AuthUser } from '@/contexts/AuthContext';

export function shouldSetUpRecruiter(user: AuthUser | null, org: AuthOrg | null, provider?: string) {
  return !!user && !!org && ['owner', 'admin'].includes(user.org_role || user.role) &&
    (provider === 'google' || provider === 'github') && !org.discovery_source;
}

export function workspaceDestination(value: string | null) {
  if (!value || value.includes('\\') || /[\u0000-\u001f]/.test(value)) return '/app';
  return /^\/app(?:[/?#]|$)/.test(value) && !value.startsWith('/app/setup') ? value : '/app';
}
