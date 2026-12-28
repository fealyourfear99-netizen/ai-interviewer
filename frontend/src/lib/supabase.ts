import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseRuntimeConfig {
  isConfigured: boolean;
  supabaseUrl: string;
  supabaseAnonKey: string;
  publicAppUrl?: string;
  authOrigins?: string[];
  emailLinksEnabled?: boolean;
  enabledProviders?: Record<string, boolean>;
  verifiedOAuthProviders?: Record<string, boolean>;
  misconfiguredOAuthProviders?: string[];
  supabaseCallbackUrl?: string;
  passkeysEnabled?: boolean;
  disableSignup?: boolean;
  supabaseCaptchaEnabled?: boolean;
  supabaseCaptchaProvider?: string | null;
  captcha?: {
    enabled: boolean;
    provider: string;
    siteKey: string;
    supabaseNativeEnabled: boolean;
  };
}

let cachedConfig: SupabaseRuntimeConfig | null = null;
let configPromise: Promise<SupabaseRuntimeConfig> | null = null;
const clients = new Map<string, SupabaseClient>();

export async function fetchSupabaseConfig(forceRefresh = false): Promise<SupabaseRuntimeConfig> {
  if (cachedConfig && !forceRefresh) return cachedConfig;
  if (configPromise && !forceRefresh) return configPromise;

  configPromise = fetch(`/api/auth/supabase/config${forceRefresh ? '?refresh=1' : ''}`, {
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load Supabase config (${res.status})`);
      }
      const data = (await res.json()) as SupabaseRuntimeConfig;
      cachedConfig = data;
      return data;
    })
    .catch(() => {
      const empty: SupabaseRuntimeConfig = {
        isConfigured: false,
        supabaseUrl: '',
        supabaseAnonKey: '',
      };
      cachedConfig = empty;
      return empty;
    })
    .finally(() => {
      configPromise = null;
    });

  return configPromise;
}

export async function getSupabaseBrowserClient(
  forceRefresh = false,
  admin = false,
): Promise<{ client: SupabaseClient | null; config: SupabaseRuntimeConfig }> {
  const config = await fetchSupabaseConfig(forceRefresh);
  if (!config.isConfigured || !config.supabaseUrl || !config.supabaseAnonKey) {
    return { client: null, config };
  }

  const key = JSON.stringify([config.supabaseUrl, config.supabaseAnonKey, admin]);
  const existing = clients.get(key);
  if (existing) return { client: existing, config };
  const storageKey = admin ? 'roundone_admin_provider_session' : 'roundone_supabase_session';
  localStorage.removeItem(storageKey);
  const transient = new Map<string, string>();
  const clientInstance = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: admin === /^\/admin(?:\.html)?\/?$/.test(window.location.pathname),
      persistSession: true,
      autoRefreshToken: false,
      storageKey,
      // Only the short-lived PKCE verifier needs to survive recruiter OAuth navigation.
      storage: {
        getItem: (key) =>
          admin || key.endsWith('-code-verifier')
            ? sessionStorage.getItem(key)
            : (transient.get(key) ?? null),
        setItem: (key, value) => {
          if (admin || key.endsWith('-code-verifier')) sessionStorage.setItem(key, value);
          else transient.set(key, value);
        },
        removeItem: (key) => {
          sessionStorage.removeItem(key);
          transient.delete(key);
        },
      },
    },
  });

  clients.set(key, clientInstance);
  return { client: clientInstance, config };
}

export function getCanonicalRedirectUrl(
  path = '/auth/callback',
  config?: SupabaseRuntimeConfig | null,
): string {
  if (typeof window === 'undefined') return path;
  const { origin, hostname, protocol } = window.location;
  const local =
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    ['http:', 'https:'].includes(protocol);
  // PKCE verifiers are origin-bound. Never send a preview session to production.
  if (
    !['/auth/callback', '/admin'].includes(path) ||
    (!local && (protocol !== 'https:' || !config?.authOrigins?.includes(origin)))
  ) {
    throw new Error('This site is not configured for sign-in. Open the original FlexHire link.');
  }
  return origin + path;
}
