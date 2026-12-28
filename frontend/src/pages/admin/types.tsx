export interface AdminUser {
  permission?: 'owner' | 'administrator' | 'developer';
  id: string;
  fullName?: string;
  full_name?: string;
  email: string;
  admin_uid?: string;
  role: string;
}

export interface AdminStatsPayload {
  stats: {
    studio?: {
      ready: number;
      held: number;
      failed: number;
      used: number;
      revise: number;
      rejected: number;
      avg: number | null;
    } | null;
    users: { total: number; pending: number; approved: number; suspended: number };
    orgs: number;
    jobs: number;
    interviews: {
      total: number;
      completed: number;
      inProgress: number;
      disqualified: number;
      attempted: number;
    };
    candidates: number;
    feedbacks: number;
    tokens: { inputTokens: number; outputTokens: number; estCostInr: number; estCostUsd: number };
    topCompanies: Array<{
      id: string;
      name: string;
      plan?: string;
      included_interviews?: number;
      job_count: number;
      interview_count: number;
      completed_count: number;
      live_count: number;
    }>;
    quickActions: Array<{ type: string; label: string; tone: string }>;
    avgScore: number | null;
    completionRate: number;
    activitiesToday: number;
    charts: { labels: string[]; interviews: number[]; users: number[]; activities: number[] };
  };
}

export interface PlatformUserRow {
  id: string;
  full_name: string;
  email: string;
  approval_status: string;
  is_verified: number;
  org_id: string | null;
  org_name: string | null;
  org_plan: string | null;
  org_credits: number | null;
  total_jobs: number;
  total_interviews: number;
  total_spent_usd: number;
  created_at: string;
}

export interface BillingOrderRow {
  id: string;
  org_id: string;
  org_name: string | null;
  recruiter_email: string | null;
  type: string;
  plan_id: string | null;
  quantity: number | null;
  amount_usd: number;
  status: string;
  payment_method: string | null;
  utr_number: string | null;
  created_at: string;
}

export interface CouponRow {
  code: string;
  discount_percent: number;
  discount_usd: number;
  max_uses: number;
  used_count: number;
  active: number;
}

export interface ActivityItem {
  id?: string;
  action: string;
  actor_email?: string;
  actor_name?: string;
  created_at: string;
}

export interface DiagnosticsPayload {
  runtime?: {
    nodeVersion: string;
    nodeEnv: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    memoryHeapMb: number;
    platform: string;
  };
  database?: {
    sqliteOk: boolean;
    postgresConfigured: boolean;
    postgresConnected: boolean;
    postgresLatencyMs: number | null;
    tableCounts: Record<string, number>;
  };
  integrations?: {
    emailConfigured: boolean;
    emailProvider: string;
    stripeConfigured: boolean;
    razorpayConfigured: boolean;
    upiDirectConfigured: boolean;
    bankTransferConfigured: boolean;
  };
}

export interface AdminSettingsPayload {
  settings: Record<string, string>;
  supabaseStatus?: { isConfigured: boolean; url?: string };
}

export type AdminTab =
  | 'tree'
  | 'history'
  | 'incidents'
  | 'support'
  | 'team'
  | 'overview'
  | 'users'
  | 'billing'
  | 'cms'
  | 'system';

export type AuthMode = 'provider' | 'login' | 'register' | 'reset';
