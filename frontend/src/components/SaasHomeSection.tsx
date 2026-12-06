'use client';

import React, { useState } from 'react';
import { ArrowRight, Layers, Sparkles, Terminal } from 'lucide-react';
import WatermelonHeroStudio from '@/components/WatermelonHeroStudio';
import { WatermelonBentoGrid } from '@/components/watermelon/bento-grid';
import { OnboardingChecklist } from '@/components/watermelon/onboarding-checklist';
import {
  CallChip,
  StatusMark,
  ThoughtLine,
  VoicePill,
} from '@/components/micro';
import { useRoundOneTheme } from '@/components/micro/useRoundOneTheme';

interface RoleTemplate {
  id: string;
  badge: string;
  duration: string;
  title: string;
  summary: string;
  tags: string[];
}

const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    id: 'backend-systems',
    badge: 'Backend · L5/L6',
    duration: '30 min',
    title: 'Senior Backend Distributed Systems',
    summary: 'Concurrency control, cache invalidation, SQL indexing & adaptive voice debugging.',
    tags: ['Python / Go', 'System Design', 'SQL'],
  },
  {
    id: 'frontend-architect',
    badge: 'Frontend · Staff',
    duration: '25 min',
    title: 'Staff Frontend React Architect',
    summary: 'Rendering performance, state synchronization, accessibility & live DOM debugging.',
    tags: ['TypeScript', 'React', 'Core Web Vitals'],
  },
  {
    id: 'fullstack-product',
    badge: 'Full-Stack · Senior',
    duration: '30 min',
    title: 'Full-Stack TypeScript Engineer',
    summary: 'End-to-end API design, schema evolution, error resilience & algorithmic problem solving.',
    tags: ['Node 22', 'TypeScript', 'REST / Auth'],
  },
  {
    id: 'applied-ai',
    badge: 'AI / ML · Applied',
    duration: '35 min',
    title: 'Applied AI & Evaluation Engineer',
    summary: 'RAG grounding, tool-calling latency budgets, eval harnesses & structured outputs.',
    tags: ['Python', 'LLMs', 'Evals'],
  },
];

const METRICS = [
  { value: '4,111+', label: 'Blind LeetCode & system challenges' },
  { value: '< 450ms', label: 'Conversational AI turn latency' },
  { value: '5 Runtimes', label: 'Node, Python, C++, Java & SQL' },
  { value: 'AES-256-GCM', label: 'BYOK encrypted provider vault' },
];

export default function SaasHomeSection() {
  const { isDark, palette } = useRoundOneTheme();
  const [voiceStatus, setVoiceStatus] = useState('Standby — test live Alex Voice AI probe');
  const [judgeStatus, setJudgeStatus] = useState<'idle' | 'running' | 'done' | 'error'>('done');

  const openTrial = () => {
    if (typeof window !== 'undefined' && typeof (window as any).handleStartTrialClick === 'function') {
      (window as any).handleStartTrialClick();
    }
  };

  const launchTemplate = (title: string) => {
    if (typeof window !== 'undefined' && typeof (window as any).handleBoltRoleStart === 'function') {
      (window as any).handleBoltRoleStart(title);
      return;
    }
    openTrial();
  };

  const openLab = () => {
    if (typeof window !== 'undefined' && typeof (window as any).switchFrontTab === 'function') {
      (window as any).switchFrontTab('lab');
    }
  };

  const openPricing = () => {
    if (typeof window !== 'undefined' && typeof (window as any).switchFrontTab === 'function') {
      (window as any).switchFrontTab('pricing');
    }
  };

  return (
    <div className="tw-reset-scope w-full text-zinc-950 dark:text-zinc-50">
      {/* 1. Centered Clean Modern SaaS Hero (Linear / Ashby / Vercel clarity) */}
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 lg:pt-16 lg:pb-14 text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-3.5 py-1 text-xs font-medium text-zinc-700 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-[#e8551a] dark:bg-[#ff6a2b]" />
          <span>Autonomous Technical Screening</span>
          <span className="text-zinc-300 dark:text-zinc-700">|</span>
          <span className="font-mono text-[11px] font-semibold text-[#e8551a] dark:text-[#ff834f]">
            10 Free Rounds Included
          </span>
        </div>

        <h1 className="mx-auto mt-6 max-w-3xl font-['Plus_Jakarta_Sans','Inter',sans-serif] text-4xl font-extrabold tracking-[-0.035em] text-zinc-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08] dark:text-white">
          Screen engineers cleanly.{' '}
          <span className="bg-gradient-to-r from-[#e8551a] to-[#f97316] bg-clip-text text-transparent dark:from-[#ff6a2b] dark:to-[#fb923c]">
            Hire with verified proof.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
          Conduct live voice technical interviews, benchmark real code across hidden edge suites, and receive quote-verified candidate dossiers in under 30 seconds.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={openTrial}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#e8551a] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c94410] dark:bg-[#ff6a2b] dark:hover:bg-[#ff834f]"
          >
            <span>Start 10 Free Interviews</span>
            <ArrowRight size={15} />
          </button>

          <button
            type="button"
            onClick={openPricing}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-800 shadow-2xs transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80"
          >
            <span>View Pricing</span>
          </button>

          <button
            type="button"
            onClick={openLab}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-100/70 px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <Sparkles size={14} className="text-[#e8551a] dark:text-[#ff6a2b]" />
            <span>Interactive UI Lab</span>
          </button>
        </div>

        {/* Clean Framed Interactive Product Preview Window */}
        <div className="mx-auto mt-10 max-w-5xl overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-[0_24px_70px_-24px_rgba(9,9,11,0.16)] dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.8)]">
          <WatermelonHeroStudio />
          {/* Integrated Live Micro Telemetry Footer Bar inside Product Frame */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 bg-zinc-50/90 px-4 py-2.5 text-left dark:border-zinc-800 dark:bg-zinc-900/80">
            <div className="flex flex-wrap items-center gap-3">
              <VoicePill
                mode="toggle"
                reactive="simulated"
                waveform
                showTime
                accentColor={palette.accent}
                iconColor={palette.muted}
                background={palette.chipBg}
                onStart={() => setVoiceStatus('Streaming candidate audio probe...')}
                onStop={({ duration }) => setVoiceStatus(`Turn captured (${(duration / 1000).toFixed(1)}s)`)}
              />
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{voiceStatus}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <CallChip
                icon="terminal"
                name="judge.execute"
                argument="hidden_suites"
                status={judgeStatus}
                showTimer={false}
                color={palette.ink}
                surfaceColor={palette.chipBg}
                progressColor={palette.accent}
                doneColor={palette.success}
                onRetry={() => {
                  setJudgeStatus('running');
                  setTimeout(() => setJudgeStatus('done'), 750);
                }}
              />
              <StatusMark
                status="done"
                strike={false}
                label="Sandbox Ready"
                color={palette.accent}
                doneColor={palette.success}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Understated 4-Column SaaS Trust Strip */}
      <section className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/80 rounded-2xl border border-zinc-200/80 bg-white/85 backdrop-blur-md dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/75 lg:grid-cols-4">
          {METRICS.map((m) => (
            <div key={m.value} className="px-5 py-5 text-left">
              <div className="font-mono text-xl font-bold tracking-tight text-zinc-950 dark:text-white">
                {m.value}
              </div>
              <div className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {m.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Structured Bento Capabilities Section */}
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold tracking-wider text-[#e8551a] uppercase dark:text-[#ff6a2b]">
              Platform Capabilities
            </div>
            <h2 className="mt-2 font-['Plus_Jakarta_Sans','Inter',sans-serif] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              Everything needed for high-signal engineering hiring
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              Built for engineering leaders who want structured technical signal before investing panel hours.
            </p>
          </div>
          <ThoughtLine
            label="Evaluating..."
            doneLabel="Zero-hallucination evidence verification active"
            glyph="sparkle"
            working={false}
            color={palette.ink}
            glyphColor={palette.accent}
          />
        </div>

        <WatermelonBentoGrid />
      </section>

      {/* 4. Ready-to-Use Interview Templates + Autonomous Pipeline */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#e8551a] uppercase dark:text-[#ff6a2b]">
              <Layers size={13} /> Role Templates &amp; Workflow
            </div>
            <h2 className="mt-2 font-['Plus_Jakarta_Sans','Inter',sans-serif] text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              Launch calibrated rounds in one click
            </h2>
          </div>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Select any template to configure custom rubrics immediately
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5">
            <OnboardingChecklist title="How Every Round Runs" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {ROLE_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="group flex flex-col justify-between rounded-2xl border border-zinc-200/90 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {tpl.badge}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {tpl.duration}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold tracking-tight text-zinc-950 dark:text-white">
                    {tpl.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {tpl.summary}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {tpl.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-zinc-200/80 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => launchTemplate(tpl.title)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#e8551a] transition group-hover:translate-x-0.5 dark:text-[#ff6a2b]"
                  >
                    <span>Use template</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Clean Bottom Conversion Strip */}
      <section className="mx-auto max-w-6xl px-4 pt-4 pb-16 sm:px-6">
        <div
          className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-zinc-200/90 bg-white/90 p-7 sm:flex-row sm:items-center sm:p-9 dark:border-zinc-800 dark:bg-zinc-900/85"
          style={{
            boxShadow: isDark
              ? '0 24px 60px -28px rgba(0, 0, 0, 0.75)'
              : '0 20px 50px -28px rgba(9, 9, 11, 0.14)',
          }}
        >
          <div className="max-w-xl">
            <h2 className="font-['Plus_Jakarta_Sans','Inter',sans-serif] text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl dark:text-white">
              Ready to streamline engineering interviews?
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Start with 10 free AI interviews or open the interactive UI Lab to test all 34 physics &amp; motion controls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openTrial}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#e8551a] px-5 text-sm font-semibold text-white transition hover:bg-[#c94410] dark:bg-[#ff6a2b] dark:hover:bg-[#ff834f]"
            >
              <span>Create Free Workspace</span>
              <ArrowRight size={14} />
            </button>
            <button
              type="button"
              onClick={openLab}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Terminal size={14} />
              <span>UI Lab</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
