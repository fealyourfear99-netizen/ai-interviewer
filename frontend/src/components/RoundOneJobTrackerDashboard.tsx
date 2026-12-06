'use client';

import React, { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Briefcase,
  Check,
  Code2,
  Copy,
  CreditCard,
  EllipsisVertical,
  Eye,
  FileText,
  Globe,
  KeyRound,
  Link2,
  LogOut,
  Mic,
  Moon,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

import {
  CustomersIcon,
  JobActiveIcon,
  JobCustomerIcon,
  JobDraftIcon,
  JobTimeIcon,
  JobsIcon,
  LogoutIcon,
  MenuIcon,
  NotificationIcon,
  SearchIcon,
  SettingsIcon,
} from '@/components/dashboards/jobtracker-dashboard/assets/icons';
import { Logo } from '@/components/dashboards/jobtracker-dashboard/assets/logo';
import { EstimatesContent } from '@/components/dashboards/jobtracker-dashboard/components/dashboard/job-details/estimates-content';
import type { EstimateSection } from '@/components/dashboards/jobtracker-dashboard/data';
import {
  CallChip,
  GlideSelect,
  LatticeLoader,
  PromptBar,
  SquishSwitch,
  StatusMark,
  ThoughtLine,
  VoicePill,
  WakeSlider,
} from '@/components/micro';
import { useRoundOneTheme } from '@/components/micro/useRoundOneTheme';

interface RoundOneJob {
  id: string;
  title: string;
  category?: string;
  purpose?: string;
  skills?: string;
  qualifications?: string;
  experience_required?: string;
  leetcode_problem?: string;
  terminal_required?: number | boolean;
  word_editor_required?: number | boolean;
  resume_required?: number | boolean;
  max_minutes?: number;
  max_questions?: number;
  question_mode?: string;
  is_active?: number | boolean;
  created_at?: string;
}

interface RoundOneInterview {
  id: string;
  candidate_name?: string;
  candidate_email?: string;
  job_title?: string;
  job_id?: string;
  state?: string;
  score?: number | null;
  verdict?: string | null;
  manual_decision?: string | null;
  duration_seconds?: number | null;
  category?: string;
  summary?: string;
}

interface WorkspaceSnapshot {
  isAuthenticated: boolean;
  token: string | null;
  user: {
    id?: string;
    email?: string;
    full_name?: string;
    fullName?: string;
    role?: string;
  } | null;
  org: {
    name?: string;
    credits?: number;
    included_interviews?: number;
  } | null;
  jobs: RoundOneJob[];
  interviews: RoundOneInterview[];
}

type RoutePath =
  | '/jobs'
  | `/jobs/${string}`
  | '/'
  | '/tools'
  | '/invite'
  | '/classic-jobs'
  | '/keys'
  | '/metrics';

const NavContext = React.createContext<{
  pathname: RoutePath;
  navigate: (next: RoutePath) => void;
} | null>(null);

function useDashNav() {
  const ctx = React.useContext(NavContext);
  if (!ctx) throw new Error('useDashNav must be used inside RoundOneJobTrackerDashboard');
  return ctx;
}

function readSnapshot(): WorkspaceSnapshot {
  if (typeof window !== 'undefined' && typeof (window as any).getRoundOneWorkspaceSnapshot === 'function') {
    return (window as any).getRoundOneWorkspaceSnapshot();
  }
  return {
    isAuthenticated: typeof document !== 'undefined' && document.body.classList.contains('is-authenticated'),
    token: typeof localStorage !== 'undefined' ? localStorage.getItem('roundone_token') : null,
    user: null,
    org: null,
    jobs: [],
    interviews: [],
  };
}

function buildEstimateSectionsForJob(job: RoundOneJob): EstimateSection[] {
  const skills = String(job.skills || 'Problem Solving, System Design, Communication')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const mins = Number(job.max_minutes || 20);
  const qCount = Number(job.max_questions || 6);

  return [
    {
      id: 'sec-voice',
      number: '01',
      title: 'Adaptive Voice AI & Technical Deep-Dive',
      items: [
        {
          id: `${job.id}-voice-probe`,
          number: '01',
          name: 'Alex Voice AI Conversational Probe',
          unit: 'EA',
          quantity: qCount,
          price: 0.15,
          markupPercent: 0,
          tax: 'included',
        },
        ...(skills.slice(0, 3).map((sk, idx) => ({
          id: `${job.id}-sk-${idx}`,
          number: `0${idx + 2}`,
          name: `Rubric Dimension: ${sk}`,
          unit: 'HR',
          quantity: Math.max(1, Math.round(mins / 15)),
          price: 0.1,
          markupPercent: 0,
          tax: 'included',
        }))),
      ],
    },
    {
      id: 'sec-judge',
      number: '02',
      title: 'Code Execution & Proctoring Telemetry',
      items: [
        {
          id: `${job.id}-sandbox`,
          number: '01',
          name: job.leetcode_problem
            ? `DSA Challenge: ${job.leetcode_problem.split(':')[0]}`
            : 'Multi-Language Live Sandbox Judge',
          unit: 'EA',
          quantity: job.terminal_required ? 1 : 0,
          price: 0.1,
          markupPercent: 0,
          tax: 'included',
        },
        {
          id: `${job.id}-integrity`,
          number: '02',
          name: 'Keystroke Dynamics & Camera Audit',
          unit: 'LS',
          quantity: 1,
          price: 0.05,
          markupPercent: 0,
          tax: 'included',
        },
      ],
    },
  ];
}

function LegacyWorkspaceTabHost({
  tabName,
  onSyncTrigger,
}: {
  tabName: 'jobs' | 'candidates' | 'keys' | 'metrics';
  onSyncTrigger?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const pane = document.getElementById(`tab-${tabName}`);
    const mainEl = document.querySelector('body > main');
    if (!host || !pane || !mainEl) return undefined;

    const prevDisplay = pane.style.display;
    host.appendChild(pane);
    pane.style.display = 'block';

    if (typeof (window as any).switchTab === 'function') {
      onSyncTrigger?.();
      (window as any).switchTab(tabName);
    }

    return () => {
      pane.style.display = prevDisplay || 'none';
      if (pane.parentElement === host) {
        mainEl.appendChild(pane);
      }
    };
  }, [tabName, onSyncTrigger]);

  return (
    <section className="@container min-w-0 px-4 pt-4 pb-8 sm:px-6 sm:pt-6 lg:px-10">
      <div ref={hostRef} id="jt-workspace-slot" className="jt-legacy-slot" />
    </section>
  );
}

function R1Sidebar({
  snapshot,
  responsesCount,
}: {
  snapshot: WorkspaceSnapshot;
  responsesCount: number;
}) {
  const { pathname, navigate } = useDashNav();
  const { isMobile, setOpenMobile } = useSidebar();
  const { isDark } = useRoundOneTheme();

  const navItems: { label: string; href: RoutePath; icon: React.ComponentType<any>; badge?: number }[] = [
    { label: 'AI Interviews', href: '/jobs', icon: JobsIcon, badge: snapshot.jobs.length || undefined },
    { label: 'Candidates', href: '/', icon: CustomersIcon, badge: snapshot.interviews.length || undefined },
    { label: 'AI Studio Tools', href: '/tools', icon: Sparkles },
    { label: 'Send Invites', href: '/invite', icon: UserPlus },
    { label: '100+ Role Bank', href: '/classic-jobs', icon: Briefcase },
    { label: 'Team & API Keys', href: '/keys', icon: KeyRound },
    { label: 'Usage & Billing', href: '/metrics', icon: CreditCard },
  ];

  const handleNav = (href: RoutePath) => {
    navigate(href);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="offcanvas" className="border-none">
      <SidebarHeader className="gap-5 p-3 transition-[padding] duration-200">
        <div className="flex items-center justify-between px-2 pt-1">
          <a
            href="#jobs"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/jobs');
            }}
            className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Logo className="size-6 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate text-lg font-bold tracking-tight">
              ROUND<span className="text-primary">ONE</span>
            </span>
          </a>
          <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-[10px] font-semibold">
            STUDIO
          </Badge>
        </div>

        <Button
          type="button"
          className="h-10 w-full justify-start gap-2 rounded-xl font-semibold shadow-sm"
          onClick={() => (window as any).startInterviewCreationWizard?.()}
        >
          <Plus className="size-4" />
          <span>New AI Interview</span>
        </Button>

        <SidebarMenu className="gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.label}
                  className={cn(
                    'h-10 gap-3 rounded-xl px-3 text-sm font-medium tracking-tight text-muted-foreground',
                    active && 'bg-background text-primary shadow-xs',
                    !active && 'hover:!bg-background hover:!text-foreground'
                  )}
                  onClick={() => handleNav(item.href)}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                      {item.badge}
                    </span>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="px-3 py-2">
        <div className="rounded-xl border border-border/60 bg-background/70 p-3 text-xs">
          <div className="flex items-center justify-between font-semibold">
            <span className="text-muted-foreground">Responses Drawer</span>
            <span className="text-primary">{responsesCount}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2 h-8 w-full justify-start gap-2 rounded-lg text-xs"
            onClick={() => (window as any).openResponsesDrawer?.()}
          >
            <FileText className="size-3.5 text-primary" />
            <span>View Scorecards</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1.5 h-8 w-full justify-start gap-2 rounded-lg text-xs"
            onClick={() => (window as any).openQuestionBankModal?.()}
          >
            <BookOpen className="size-3.5 text-primary" />
            <span>4,111+ LeetCode Bank</span>
          </Button>
        </div>
      </SidebarContent>

      <SidebarFooter className="p-3">
        <SidebarMenu className="gap-1.5">
          <SidebarMenuItem className="flex items-center gap-1">
            <SidebarMenuButton
              className="h-10 flex-1 gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:!bg-background hover:!text-foreground"
              onClick={() => (window as any).openOrgCareersPage?.()}
            >
              <Globe className="size-4" />
              <span className="truncate">Careers Portal</span>
            </SidebarMenuButton>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="size-10 shrink-0 rounded-xl text-muted-foreground hover:!bg-background hover:!text-foreground"
              onClick={(e) => (window as any).toggleTheme?.(e)}
              aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
              title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            >
              {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              className="h-10 gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:!bg-background hover:!text-foreground"
              onClick={() => (window as any).togglePublicShowcase?.('home')}
            >
              <SettingsIcon className="size-4" />
              <span className="truncate">Public Showcase</span>
            </SidebarMenuButton>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              className="h-10 gap-3 rounded-xl px-3 text-sm font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => (window as any).roundOneSignOut?.(false)}
            >
              <LogoutIcon className="size-4" />
              <span className="truncate">Sign Out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function R1TopNavbar({
  snapshot,
  responsesCount,
}: {
  snapshot: WorkspaceSnapshot;
  responsesCount: number;
}) {
  const isMobile = useIsMobile();
  const { pathname, navigate } = useDashNav();

  const meta: { label: string; icon: React.ComponentType<any> } = pathname.startsWith('/jobs')
    ? { label: 'AI Interviews', icon: JobsIcon }
    : pathname === '/tools'
      ? { label: 'AI Interview Studio Tools', icon: Sparkles }
      : pathname === '/invite'
        ? { label: 'Send Invites & Cohort', icon: UserPlus }
        : pathname === '/classic-jobs'
          ? { label: '100+ Role Templates', icon: Briefcase }
          : pathname === '/keys'
            ? { label: 'Team & API Vault', icon: KeyRound }
            : pathname === '/metrics'
              ? { label: 'Usage, Credits & Billing', icon: CreditCard }
              : { label: 'Candidates & Pipeline', icon: CustomersIcon };

  const PageIcon = meta.icon;
  const userName = snapshot.user?.full_name || snapshot.user?.fullName || snapshot.user?.email || 'Recruiter';
  const userEmail = snapshot.user?.email || 'recruiter@roundone.ai';
  const initials = userName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'R1';
  const credits =
    snapshot.org?.credits !== undefined
      ? snapshot.org.credits
      : snapshot.org?.included_interviews !== undefined
        ? snapshot.org.included_interviews
        : 10;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border/60 px-4 sm:px-6 lg:px-10">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger size="icon-lg" className="md:hidden" aria-label="Toggle sidebar" />
        <PageIcon className="hidden size-5 shrink-0 text-primary md:block" />
        <span className="truncate text-lg font-semibold tracking-tight">{meta.label}</span>
        <Badge variant="secondary" className="hidden sm:inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium">
          {credits} Credits Ready
        </Badge>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="hidden h-9 rounded-full px-3 lg:inline-flex"
          onClick={() => (window as any).openQuestionBankModal?.()}
        >
          <BookOpen className="size-4 text-primary" />
          <span>4,111+ Bank</span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="icon-lg"
          className="relative rounded-full"
          aria-label="Open responses and scorecards"
          onClick={() => (window as any).openResponsesDrawer?.()}
          title="Responses & AI Scorecards"
        >
          <NotificationIcon className="size-5" />
          {responsesCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              {responsesCount > 9 ? '9+' : responsesCount}
            </span>
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'lg' }),
              'gap-1.5 rounded-full p-1 pr-2'
            )}
            aria-label="Open recruiter menu"
          >
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary/15 font-bold text-primary">{initials}</AvatarFallback>
            </Avatar>
            <MenuIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align={isMobile ? 'center' : 'end'}
            sideOffset={8}
            collisionPadding={isMobile ? 16 : 8}
            className="w-72 rounded-xl p-2"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
                <Avatar className="size-9">
                  <AvatarFallback className="bg-primary/15 font-bold text-primary">{initials}</AvatarFallback>
                </Avatar>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{userName}</span>
                  <span className="block truncate text-xs font-normal text-muted-foreground">{userEmail}</span>
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem className="rounded-lg" onClick={() => (window as any).startInterviewCreationWizard?.()}>
                <Plus />
                New AI Interview Round
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-lg" onClick={() => (window as any).openResponsesDrawer?.()}>
                <FileText />
                Responses &amp; Scorecards ({responsesCount})
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-lg" onClick={() => (window as any).openQuestionBankModal?.()}>
                <BookOpen />
                4,111+ LeetCode Bank
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-lg" onClick={() => (window as any).openOrgCareersPage?.()}>
                <Globe />
                Public Careers Portal
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-lg" onClick={() => navigate('/keys')}>
                <KeyRound />
                Team &amp; API Key Vault
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-lg" onClick={() => navigate('/metrics')}>
                <CreditCard />
                Usage &amp; Billing ({credits} credits)
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              className="rounded-lg"
              onClick={() => (window as any).roundOneSignOut?.(false)}
            >
              <LogOut />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function JobsKanbanBoard({
  snapshot,
  responsesCount,
}: {
  snapshot: WorkspaceSnapshot;
  responsesCount: number;
}) {
  const { navigate } = useDashNav();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return snapshot.jobs;
    return snapshot.jobs.filter(
      (j) =>
        String(j.title || '').toLowerCase().includes(q) ||
        String(j.skills || '').toLowerCase().includes(q) ||
        String(j.category || '').toLowerCase().includes(q)
    );
  }, [snapshot.jobs, query]);

  const completedJobIds = useMemo(() => {
    const set = new Set<string>();
    snapshot.interviews.forEach((iv) => {
      if (iv.job_id && (iv.score !== null && iv.score !== undefined)) {
        set.add(iv.job_id);
      }
    });
    return set;
  }, [snapshot.interviews]);

  const activeJobs = filtered.filter((j) => j.is_active !== 0 && !completedJobIds.has(j.id));
  const completedJobs = filtered.filter((j) => j.is_active !== 0 && completedJobIds.has(j.id));
  const archivedJobs = filtered.filter((j) => j.is_active === 0);

  const blueprintTemplates = [
    { id: 'tpl-backend', title: 'Senior Backend Engineer', category: 'Backend', mins: 25, skills: 'System Design, Distributed Cache, Python DSA' },
    { id: 'tpl-frontend', title: 'Staff Frontend Architect', category: 'Frontend', mins: 20, skills: 'React, State Architecture, Core Web Vitals' },
  ];

  return (
    <section className="@container min-w-0 px-4 pt-4 pb-8 sm:px-6 sm:pt-7 lg:px-10">
      {/* Header Row matching JobTracker */}
      <div className="flex flex-col gap-4 sm:gap-6 @4xl:flex-row @4xl:items-center @4xl:justify-between">
        <div className="flex items-center justify-between gap-3 @4xl:shrink-0">
          <div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">AI Interviews</h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Launch voice + live coding rounds, share test links, and audit candidate evidence.
            </p>
          </div>
          <Button
            className="h-10 rounded-lg px-3 sm:hidden"
            onClick={() => (window as any).startInterviewCreationWizard?.()}
          >
            New
            <Plus className="size-4" />
          </Button>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row @4xl:w-auto">
          <div className="relative min-w-0 flex-1 sm:mr-auto sm:max-w-80 lg:max-w-96 @4xl:mr-0 @4xl:w-80 @4xl:flex-none">
            <SearchIcon className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 rounded-xl border-0 bg-muted pl-10 shadow-none md:text-base"
              placeholder="Search AI interview rounds..."
              aria-label="Search AI interview rounds"
            />
          </div>
          <Button
            size="lg"
            className="hidden h-11 rounded-xl px-4 text-base sm:inline-flex"
            onClick={() => (window as any).startInterviewCreationWizard?.()}
          >
            New Interview
            <Plus className="size-5" />
          </Button>
        </div>
      </div>

      {/* Quick AI-Interview Toolkit Bar */}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => (window as any).openQuestionBankModal?.()}>
          <BookOpen className="size-4 text-primary" />
          <span>4,111+ LeetCode Questions</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => (window as any).openResponsesDrawer?.()}>
          <FileText className="size-4 text-primary" />
          <span>Responses &amp; Scorecards ({responsesCount})</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => (window as any).openOrgCareersPage?.()}>
          <Globe className="size-4 text-primary" />
          <span>Careers Portal</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => navigate('/tools')}>
          <Mic className="size-4 text-primary" />
          <span>Voice &amp; Judge Lab</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => navigate('/classic-jobs')}>
          <Briefcase className="size-4 text-primary" />
          <span>100+ Role Library</span>
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => navigate('/invite')}>
          <UserPlus className="size-4 text-primary" />
          <span>Bulk Invites</span>
        </Button>
      </div>

      {/* 4-Column JobTracker Kanban Board */}
      <div className="mt-6 grid items-start gap-3 sm:mt-7 @2xl:grid-cols-2 @4xl:grid-cols-3 @5xl:grid-cols-4">
        {/* Column 1: Blueprints / Draft Launch */}
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/70 p-2">
          <div className="flex items-center justify-between px-2 pt-1.5">
            <span className="font-medium text-[#3283ff] dark:text-[#66a3ff]">Role Blueprints</span>
            <Badge variant="secondary" className="size-6 rounded-full bg-[#3283ff]/10 p-0 text-xs text-[#3283ff]">
              {blueprintTemplates.length}
            </Badge>
          </div>
          {blueprintTemplates.map((tpl) => (
            <Card
              key={tpl.id}
              className="cursor-pointer gap-3 rounded-xl border bg-card py-4 transition-colors hover:border-primary/40"
              onClick={() => (window as any).startInterviewCreationWizardWithRole?.(tpl.title, tpl.category)}
            >
              <CardHeader className="gap-1.5 px-4 pb-0">
                <div className="flex items-center justify-between gap-2">
                  <Badge className="rounded-full bg-[#3283ff]/10 text-[#3283ff] hover:bg-[#3283ff]/15">
                    <JobDraftIcon className="size-3.5" /> Blueprint
                  </Badge>
                  <span className="text-xs text-muted-foreground">{tpl.mins}m</span>
                </div>
                <CardTitle className="mt-1 text-base font-medium leading-snug">{tpl.title}</CardTitle>
              </CardHeader>
              <CardContent className="px-4 text-xs text-muted-foreground">
                <p className="line-clamp-2">{tpl.skills}</p>
                <div className="mt-3 flex items-center justify-between font-semibold text-primary">
                  <span>1-Click Launch</span>
                  <Plus className="size-3.5" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Column 2: Active Screening */}
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/70 p-2">
          <div className="flex items-center justify-between px-2 pt-1.5">
            <span className="font-medium text-[#ff5600] dark:text-[#ff7a38]">Active Screening</span>
            <Badge variant="secondary" className="size-6 rounded-full bg-[#ff5600]/10 p-0 text-xs text-[#ff5600]">
              {activeJobs.length}
            </Badge>
          </div>
          {activeJobs.map((job) => (
            <RoundOneJobCard key={job.id} job={job} status="active" onOpen={() => navigate(`/jobs/${job.id}`)} />
          ))}
          {activeJobs.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
              <span>No active screening rounds</span>
              <Button size="sm" variant="outline" onClick={() => (window as any).startInterviewCreationWizard?.()}>
                Create Round
              </Button>
            </div>
          )}
        </div>

        {/* Column 3: Completed / Has Scored Candidates */}
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/70 p-2">
          <div className="flex items-center justify-between px-2 pt-1.5">
            <span className="font-medium text-[#00c238] dark:text-[#35d968]">Scored Rounds</span>
            <Badge variant="secondary" className="size-6 rounded-full bg-[#00c238]/10 p-0 text-xs text-[#00c238]">
              {completedJobs.length}
            </Badge>
          </div>
          {completedJobs.map((job) => (
            <RoundOneJobCard key={job.id} job={job} status="complete" onOpen={() => navigate(`/jobs/${job.id}`)} />
          ))}
          {completedJobs.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Rounds appear here once scored
            </div>
          )}
        </div>

        {/* Column 4: Archived / Paused */}
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/70 p-2">
          <div className="flex items-center justify-between px-2 pt-1.5">
            <span className="font-medium text-[#c57d00] dark:text-[#e4a83e]">Paused / Closed</span>
            <Badge variant="secondary" className="size-6 rounded-full bg-[#fef6e7] p-0 text-xs text-[#c57d00]">
              {archivedJobs.length}
            </Badge>
          </div>
          {archivedJobs.map((job) => (
            <RoundOneJobCard key={job.id} job={job} status="closed" onOpen={() => navigate(`/jobs/${job.id}`)} />
          ))}
          {archivedJobs.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No paused rounds
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function RoundOneJobCard({
  job,
  status,
  onOpen,
}: {
  job: RoundOneJob;
  status: 'active' | 'complete' | 'closed';
  onOpen: () => void;
}) {
  return (
    <Card
      className="cursor-pointer gap-3 rounded-xl border bg-card py-4 transition-colors hover:border-primary/50"
      onClick={onOpen}
    >
      <CardHeader className="gap-2 px-4 pb-0">
        <div className="flex items-center justify-between gap-2">
          <Badge
            variant="secondary"
            className={cn(
              'h-6 rounded-full px-2.5 font-normal',
              status === 'active'
                ? 'bg-[#ff5600]/10 text-[#ff5600]'
                : status === 'complete'
                  ? 'bg-[#00c238]/10 text-[#00c238]'
                  : 'bg-[#fef6e7] text-[#c57d00]'
            )}
          >
            {status === 'active' ? <JobActiveIcon className="size-3.5" /> : <Check className="size-3.5" />}
            {status === 'active' ? 'Active' : status === 'complete' ? 'Scored' : 'Closed'}
          </Badge>
          <span className="text-xs font-medium text-muted-foreground">#{job.id.slice(-5)}</span>
        </div>
        <CardTitle className="text-base font-medium leading-snug">{job.title}</CardTitle>
      </CardHeader>
      <Separator />
      <CardContent className="space-y-2 px-4 text-xs">
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <JobCustomerIcon className="size-3.5 text-[#15803d]" /> Category
          </span>
          <span className="font-medium text-foreground">{job.category || 'Engineering'}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <JobTimeIcon className="size-3.5 text-[#7c3aed]" /> Format
          </span>
          <span className="font-medium text-foreground">
            {job.max_minutes || 15}m &middot; {job.max_questions || 6} Qs
          </span>
        </div>
        <div className="flex items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 flex-1 rounded-lg text-xs"
            onClick={() => (window as any).openShareModalForJob?.(job.id, encodeURIComponent(job.title))}
          >
            <Link2 className="size-3" /> Share Link
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 rounded-lg px-2 text-xs"
            onClick={() => (window as any).previewJobQuestions?.(job.id, encodeURIComponent(job.title))}
            title="Preview AI Questions"
          >
            <Eye className="size-3.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function RoundOneJobDetails({
  jobId,
  snapshot,
}: {
  jobId: string;
  snapshot: WorkspaceSnapshot;
}) {
  const { navigate } = useDashNav();
  const job = snapshot.jobs.find((j) => j.id === jobId) || snapshot.jobs[0];
  const [copied, setCopied] = useState(false);

  if (!job) {
    return (
      <section className="px-4 py-8 sm:px-6 lg:px-10">
        <Button variant="outline" size="sm" onClick={() => navigate('/jobs')}>
          <ArrowLeft className="size-4" /> Back to AI Interviews
        </Button>
        <div className="mt-6 rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          Select an interview round or create a new AI Interview to inspect its rubric pipeline.
        </div>
      </section>
    );
  }

  const candidateUrl = `${window.location.origin}/interview.html?job=${encodeURIComponent(job.id)}`;
  const roleCandidates = snapshot.interviews.filter((iv) => iv.job_id === job.id);

  return (
    <section className="@container min-w-0 px-4 pt-4 pb-8 sm:px-6 sm:pt-7 lg:px-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => navigate('/jobs')}>
            <ArrowLeft className="size-4" /> All Rounds
          </Button>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{job.title}</h2>
            <p className="text-xs text-muted-foreground">
              {job.max_minutes || 15} mins &middot; {job.max_questions || 6} AI Questions &middot; {job.category || 'Engineering'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => {
              navigator.clipboard?.writeText(candidateUrl).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            <Copy className="size-3.5" />
            <span>{copied ? 'Link Copied!' : 'Copy Test Link'}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => (window as any).openShareModalForJob?.(job.id, encodeURIComponent(job.title))}
          >
            <Link2 className="size-3.5" /> Share &amp; Invite
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => (window as any).previewJobQuestions?.(job.id, encodeURIComponent(job.title))}
          >
            <Eye className="size-3.5" /> Questions
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => (window as any).editInterview?.(job.id)}
          >
            <Pencil className="size-3.5" /> Edit
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="rounded-xl"
            onClick={() => (window as any).deleteInterview?.(job.id, encodeURIComponent(job.title))}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </div>
      </div>

      <Tabs defaultValue="rubric" className="gap-0">
        <TabsList variant="line" className="h-12 w-full justify-start gap-0 border-b p-0">
          <TabsTrigger value="rubric" className="h-full flex-none px-4 text-sm font-medium data-[state=active]:text-primary">
            Rubric &amp; Cost Matrix
          </TabsTrigger>
          <TabsTrigger value="candidates" className="h-full flex-none px-4 text-sm font-medium data-[state=active]:text-primary">
            Candidates ({roleCandidates.length})
          </TabsTrigger>
          <TabsTrigger value="preview" className="h-full flex-none px-4 text-sm font-medium data-[state=active]:text-primary">
            Candidate Test Room
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rubric" className="mt-6">
          <EstimatesContent key={job.id} sections={buildEstimateSectionsForJob(job)} />
        </TabsContent>

        <TabsContent value="candidates" className="mt-6">
          {roleCandidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-12 text-center text-muted-foreground">
              <span>No candidates screened yet for this role.</span>
              <Button size="sm" onClick={() => (window as any).selectJobForCandidates?.(job.id)}>
                Invite Candidates
              </Button>
            </div>
          ) : (
            <CandidateRowsTable rows={roleCandidates} />
          )}
        </TabsContent>

        <TabsContent value="preview" className="mt-6">
          <Card className="rounded-2xl border p-6">
            <h3 className="text-base font-semibold">Direct Candidate Screening Link</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Share this unique encrypted room link with candidates or test your interview setup live.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Input readOnly value={candidateUrl} className="max-w-xl font-mono text-xs" />
              <Button asChild>
                <a href={candidateUrl} target="_blank" rel="noopener noreferrer">
                  Launch Candidate Room
                </a>
              </Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  );
}

function CandidateRowsTable({ rows }: { rows: RoundOneInterview[] }) {
  return (
    <Table className="min-w-[44rem] table-fixed text-sm">
      <colgroup>
        <col className="w-[26%]" />
        <col className="w-[26%]" />
        <col className="w-[24%]" />
        <col className="w-[14%]" />
        <col className="w-[10%]" />
      </colgroup>
      <TableHeader className="[&_tr]:border-0">
        <TableRow className="bg-muted hover:bg-muted!">
          <TableHead className="h-11 px-4 font-normal text-muted-foreground first:rounded-l-xl">Candidate</TableHead>
          <TableHead className="h-11 px-4 font-normal text-muted-foreground">Email</TableHead>
          <TableHead className="h-11 px-4 font-normal text-muted-foreground">Interview Role</TableHead>
          <TableHead className="h-11 px-4 font-normal text-muted-foreground">Score &amp; Status</TableHead>
          <TableHead className="h-11 px-4 text-center font-normal text-muted-foreground last:rounded-r-xl">Tools</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((cand) => {
          const name = cand.candidate_name || 'Candidate';
          const scoreLabel = cand.score !== null && cand.score !== undefined ? `${cand.score}/100` : (cand.state || 'Invited');
          return (
            <TableRow key={cand.id} className="h-16 hover:bg-muted/30">
              <TableCell className="px-4 font-medium">
                <div className="flex items-center gap-3">
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary/15 text-xs font-bold text-primary">
                      {name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{name}</span>
                </div>
              </TableCell>
              <TableCell className="truncate px-4 text-muted-foreground">{cand.candidate_email || '—'}</TableCell>
              <TableCell className="truncate px-4 text-muted-foreground">{cand.job_title || 'AI Screening'}</TableCell>
              <TableCell className="px-4">
                <Badge
                  variant="secondary"
                  className={cn(
                    'rounded-full font-medium',
                    cand.score != null && cand.score >= 70
                      ? 'bg-[#00c238]/10 text-[#00c238]'
                      : 'bg-primary/10 text-primary'
                  )}
                >
                  {scoreLabel}
                </Badge>
              </TableCell>
              <TableCell className="px-4 text-center">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={cn(buttonVariants({ variant: 'ghost', size: 'icon-lg' }), 'rounded-full text-muted-foreground')}
                    aria-label={`Actions for ${name}`}
                  >
                    <EllipsisVertical className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => (window as any).openResponsesDrawer?.()}>
                      <FileText /> View Scorecard
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => (window as any).switchTab?.('candidates')}>
                      <Users /> Open in Full Roster
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          );
        })}
        {rows.length === 0 && (
          <TableRow>
            <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
              No candidates found yet. Send invites to begin autonomous AI screening.
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

function CandidatesContentView({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { navigate } = useDashNav();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return snapshot.interviews;
    return snapshot.interviews.filter(
      (c) =>
        String(c.candidate_name || '').toLowerCase().includes(q) ||
        String(c.candidate_email || '').toLowerCase().includes(q) ||
        String(c.job_title || '').toLowerCase().includes(q)
    );
  }, [snapshot.interviews, query]);

  return (
    <section className="@container min-w-0 px-4 pt-4 pb-8 sm:px-6 sm:pt-7 lg:px-10">
      <div className="flex flex-col gap-4 sm:gap-6 @4xl:flex-row @4xl:items-center @4xl:justify-between">
        <div className="flex items-center justify-between gap-3 @4xl:shrink-0">
          <div>
            <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">Candidates</h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Track live AI interviews, evidence scores, and invite links across cohorts.
            </p>
          </div>
          <Button className="h-10 rounded-lg px-3 sm:hidden" onClick={() => navigate('/invite')}>
            Invite <Plus className="size-4" />
          </Button>
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row @4xl:w-auto">
          <div className="relative min-w-0 flex-1 sm:mr-auto sm:max-w-80 lg:max-w-96 @4xl:mr-0 @4xl:w-80 @4xl:flex-none">
            <SearchIcon className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 rounded-xl border-0 bg-muted pl-10 shadow-none md:text-base"
              placeholder="Search candidates, email, role..."
              aria-label="Search candidates"
            />
          </div>
          <Button size="lg" className="hidden h-11 rounded-xl px-4 text-base sm:inline-flex" onClick={() => navigate('/invite')}>
            Invite Candidates <UserPlus className="size-4" />
          </Button>
        </div>
      </div>

      <div className="mt-6 sm:mt-8">
        <CandidateRowsTable rows={filtered} />
      </div>
    </section>
  );
}

function AiInterviewToolsHub({ responsesCount }: { responsesCount: number }) {
  const { navigate } = useDashNav();
  const { isMobile, palette } = useRoundOneTheme();
  const [voiceLog, setVoiceLog] = useState('Click mic to test Alex Voice AI probe');
  const [judgeStatus, setJudgeStatus] = useState<'running' | 'done' | 'error'>('running');
  const [blindMode, setBlindMode] = useState(true);
  const [telemetry, setTelemetry] = useState(true);
  const [threshold, setThreshold] = useState(75);
  const [runtime, setRuntime] = useState('python');
  const [promptMsg, setPromptMsg] = useState('Compose custom follow-up or /probe-complexity');

  const toolLaunchers = [
    {
      title: 'AI Interview Creation Wizard',
      desc: 'Build custom voice + DSA screening rounds with role skills and automated rubrics.',
      icon: Plus,
      cta: 'Launch Wizard',
      onClick: () => (window as any).startInterviewCreationWizard?.(),
    },
    {
      title: '4,111+ LeetCode Question Bank',
      desc: 'Attach blind DSA challenges with verified hidden edge-case test suites.',
      icon: BookOpen,
      cta: 'Browse Bank',
      onClick: () => (window as any).openQuestionBankModal?.(),
    },
    {
      title: `Responses & Scorecards (${responsesCount})`,
      desc: 'Inspect transcript quotes, camera integrity signals, and export PDF dossiers.',
      icon: FileText,
      cta: 'Open Drawer',
      onClick: () => (window as any).openResponsesDrawer?.(),
    },
    {
      title: 'Public Branded Careers Portal',
      desc: 'Copy your organization link so candidates apply and start screening 24/7.',
      icon: Globe,
      cta: 'Open Portal',
      onClick: () => (window as any).openOrgCareersPage?.(),
    },
    {
      title: 'Team & BYOK API Vault',
      desc: 'Manage AES-256-GCM encrypted Gemini / OpenAI / Anthropic provider keys.',
      icon: KeyRound,
      cta: 'Open Vault',
      onClick: () => navigate('/keys'),
    },
    {
      title: 'Usage, Credits & Billing',
      desc: 'Monitor screening balance, Stripe USD / UPI INR top-ups, and invoices.',
      icon: CreditCard,
      cta: 'Open Billing',
      onClick: () => navigate('/metrics'),
    },
  ];

  return (
    <section className="@container min-w-0 px-4 pt-4 pb-8 sm:px-6 sm:pt-7 lg:px-10">
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight sm:text-3xl">AI Interview Studio Tools</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          All round builders, voice AI probes, sandbox evaluators, proctoring switches, and vault controls in one workspace.
        </p>
      </div>

      {/* Tool Launch Cards */}
      <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {toolLaunchers.map((tool) => {
          const Icon = tool.icon;
          return (
            <Card key={tool.title} className="rounded-2xl border p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
                <Button size="sm" variant="outline" className="rounded-xl" onClick={tool.onClick}>
                  {tool.cta}
                </Button>
              </div>
              <h3 className="mt-4 text-base font-semibold">{tool.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tool.desc}</p>
            </Card>
          );
        })}
      </div>

      {/* Interactive Micro AI-Interview Controls Strip */}
      <div className="mt-6 grid gap-4 @3xl:grid-cols-2">
        <Card className="rounded-2xl border p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Live Voice AI &amp; Sandbox Telemetry</h3>
            <StatusMark status="done" label="Connected" color={palette.accent} doneColor={palette.success} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <VoicePill
              mode="toggle"
              reactive="simulated"
              waveform
              showTime
              accentColor={palette.accent}
              iconColor={palette.muted}
              background={palette.chipBg}
              onStart={() => setVoiceLog('Streaming 44.1kHz interview audio...')}
              onStop={({ duration }) => setVoiceLog(`Verified ${(duration / 1000).toFixed(1)}s clip`)}
            />
            <CallChip
              icon="terminal"
              name="judge.execute"
              argument={`${runtime}.run`}
              status={judgeStatus}
              showTimer
              color={palette.ink}
              surfaceColor={palette.chipBg}
              progressColor={palette.accent}
              doneColor={palette.success}
              errorColor={palette.danger}
              onRetry={() => setJudgeStatus('running')}
            />
            <LatticeLoader status="working" label="AST Index Ready" color={palette.accent} showTimer={false} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{voiceLog}</p>
          <div className="mt-3">
            <PromptBar
              width={isMobile ? 256 : 320}
              placeholder="Send follow-up or /probe-complexity..."
              background={palette.chipBg}
              menuBackground={palette.surface}
              color={palette.ink}
              sparkColor={palette.amber}
              commands={[
                { key: 'probe', name: '/probe-complexity', description: 'Ask Big-O follow-up' },
                { key: 'design', name: '/ask-system-design', description: 'Scale architecture' },
              ]}
              onSend={(txt) => setPromptMsg(`Queued AI follow-up: "${txt || 'probe'}"`)}
            />
            <p className="mt-2 text-xs text-muted-foreground">{promptMsg}</p>
          </div>
          <div className="mt-3">
            <ThoughtLine
              label="Calibrating rubric quotes..."
              doneLabel="Rubric calibrated"
              glyph="sparkle"
              working={false}
              color={palette.ink}
              glyphColor={palette.accent}
            />
          </div>
        </Card>

        <Card className="rounded-2xl border p-5">
          <h3 className="text-base font-semibold">Default Interview Guardrails</h3>
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Blind Name &amp; School Masking</span>
              <SquishSwitch
                checked={blindMode}
                onChange={setBlindMode}
                trackColor={palette.trackBg}
                trackOnColor={palette.accent}
                thumbColor={palette.ink}
                thumbOnColor="#ffffff"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Keystroke &amp; Camera Anti-Cheat</span>
              <SquishSwitch
                checked={telemetry}
                onChange={setTelemetry}
                trackColor={palette.trackBg}
                trackOnColor={palette.accent}
                thumbColor={palette.ink}
                thumbOnColor="#ffffff"
              />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Default Runtime Sandbox
              </div>
              <GlideSelect
                value={runtime}
                onChange={setRuntime}
                accentColor={palette.accent}
                surfaceColor={palette.chipBg}
                highlightColor={palette.subBg}
                textColor={palette.ink}
                options={[
                  { value: 'python', label: 'Python 3.12', tag: 'DSA' },
                  { value: 'cpp', label: 'C++ 20 GCC', tag: 'Fast' },
                  { value: 'node', label: 'Node.js 22', tag: 'Web' },
                  { value: 'sql', label: 'PostgreSQL 16', tag: 'SQL' },
                ]}
              />
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Auto-Shortlist Threshold ({Math.round(threshold)}%)
              </div>
              <WakeSlider
                value={threshold}
                onChange={setThreshold}
                min={40}
                max={98}
                bars={24}
                fillColor={palette.accent}
                trackColor={palette.trackBg}
                crestColor={palette.amber}
                showValue
                formatValue={(v) => `${Math.round(v)}%`}
              />
            </div>
          </div>
        </Card>
      </div>
    </section>
  );
}

export function RoundOneJobTrackerDashboard() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(readSnapshot);
  const [pathname, setPathname] = useState<RoutePath>('/jobs');
  const [responsesCount, setResponsesCount] = useState<number>(0);
  const suppressTabSyncRef = useRef(false);

  const handleLegacySyncTrigger = React.useCallback(() => {
    suppressTabSyncRef.current = true;
    window.setTimeout(() => {
      suppressTabSyncRef.current = false;
    }, 60);
  }, []);

  useEffect(() => {
    const host = document.getElementById('react-dashboard-dock');
    if (host) host.setAttribute('data-react-mounted', '1');

    const sync = () => {
      setSnapshot(readSnapshot());
      const badgeEl = document.getElementById('responses-count-badge');
      const countNum = parseInt(badgeEl?.textContent || '0', 10);
      setResponsesCount(Number.isFinite(countNum) ? countNum : 0);
    };

    sync();

    const onAuth = () => sync();
    const onJobs = () => sync();
    const onInterviews = () => sync();
    const onTab = (e: Event) => {
      if (suppressTabSyncRef.current) return;
      const tab = (e as CustomEvent)?.detail?.tab;
      setPathname((curr) => {
        if (tab === 'candidates') return curr === '/invite' ? curr : '/invite';
        if (tab === 'keys') return '/keys';
        if (tab === 'metrics') return '/metrics';
        if (tab === 'jobs') return curr === '/classic-jobs' ? curr : '/jobs';
        return curr;
      });
    };

    const bodyObs = new MutationObserver(sync);
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    window.addEventListener('roundone:auth-state', onAuth);
    window.addEventListener('roundone:jobs-loaded', onJobs);
    window.addEventListener('roundone:interviews-loaded', onInterviews);
    window.addEventListener('roundone:dashboard-tab', onTab);

    return () => {
      bodyObs.disconnect();
      window.removeEventListener('roundone:auth-state', onAuth);
      window.removeEventListener('roundone:jobs-loaded', onJobs);
      window.removeEventListener('roundone:interviews-loaded', onInterviews);
      window.removeEventListener('roundone:dashboard-tab', onTab);
    };
  }, []);

  if (!snapshot.isAuthenticated) {
    return null;
  }

  let routeContent: ReactNode;
  if (pathname.startsWith('/jobs/')) {
    routeContent = <RoundOneJobDetails jobId={pathname.slice('/jobs/'.length)} snapshot={snapshot} />;
  } else if (pathname === '/jobs') {
    routeContent = <JobsKanbanBoard snapshot={snapshot} responsesCount={responsesCount} />;
  } else if (pathname === '/tools') {
    routeContent = <AiInterviewToolsHub responsesCount={responsesCount} />;
  } else if (pathname === '/invite') {
    routeContent = <LegacyWorkspaceTabHost key="invite" tabName="candidates" onSyncTrigger={handleLegacySyncTrigger} />;
  } else if (pathname === '/classic-jobs') {
    routeContent = <LegacyWorkspaceTabHost key="classic-jobs" tabName="jobs" onSyncTrigger={handleLegacySyncTrigger} />;
  } else if (pathname === '/keys') {
    routeContent = <LegacyWorkspaceTabHost key="keys" tabName="keys" onSyncTrigger={handleLegacySyncTrigger} />;
  } else if (pathname === '/metrics') {
    routeContent = <LegacyWorkspaceTabHost key="metrics" tabName="metrics" onSyncTrigger={handleLegacySyncTrigger} />;
  } else {
    routeContent = <CandidatesContentView snapshot={snapshot} />;
  }

  return (
    <NavContext.Provider value={{ pathname, navigate: setPathname }}>
      <div className="tw-reset-scope">
        <TooltipProvider>
          <SidebarProvider
            defaultOpen
            className="jobtracker-dashboard h-svh min-h-0 overflow-hidden"
            style={
              {
                '--sidebar-width': '17rem',
                '--sidebar-width-icon': '3.5rem',
              } as CSSProperties
            }
          >
            <R1Sidebar snapshot={snapshot} responsesCount={responsesCount} />
            <SidebarInset className="h-svh overflow-hidden bg-background">
              <R1TopNavbar snapshot={snapshot} responsesCount={responsesCount} />
              <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{routeContent}</div>
            </SidebarInset>
          </SidebarProvider>
        </TooltipProvider>
      </div>
    </NavContext.Provider>
  );
}

export default RoundOneJobTrackerDashboard;
