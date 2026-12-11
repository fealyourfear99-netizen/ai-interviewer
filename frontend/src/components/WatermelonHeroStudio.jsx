import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Code2, Mic, ShieldCheck, Award } from 'lucide-react';
import { TranscribeVoiceMessage } from '@/components/watermelon/voice-transcribe';

const TABS = [
  { id: 'code', label: 'Live DSA Code', icon: Code2 },
  { id: 'voice', label: 'Voice AI Probe', icon: Mic },
  { id: 'proctor', label: 'Vision Proctor', icon: ShieldCheck },
  { id: 'dossier', label: '30-Sec Dossier', icon: Award },
];

const RUBRIC_ROWS = [
  { label: 'Algorithmic Rigor', value: 96 },
  { label: 'System Trade-offs', value: 92 },
  { label: 'Code Clarity', value: 94 },
];

export default function WatermelonHeroStudio() {
  const [tab, setTab] = useState('code');

  const spring = { type: 'spring', stiffness: 360, damping: 28 };

  return (
    <div className="tw-reset-scope w-full text-left">
      {/* Window Chrome + Watermelon Spring Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="block h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span className="block h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <span className="block h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <i className="bi bi-lock-fill text-[#e8551a] dark:text-[#ff6a2b]" />
            <span>flexhire.live/live/sr-backend-409</span>
          </span>
        </div>

        {/* Watermelon Motion Spring Tabs */}
        <div
          className="flex flex-wrap items-center gap-1 rounded-full border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950"
          role="tablist"
          aria-label="Hero product studio views"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? 'text-white dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-studio-mode-pill"
                    transition={spring}
                    className="absolute inset-0 rounded-full bg-[#e8551a] shadow-2xs dark:bg-[#ff6a2b]"
                  />
                )}
                <Icon size={12} className="relative z-10 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span>380ms Voice &middot; Verified</span>
        </span>
      </div>

      {/* Animated Viewport Body */}
      <AnimatePresence mode="wait" initial={false}>
        {tab === 'code' && (
          <motion.div
            key="code"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr]"
          >
            <div className="flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8551a]/25 bg-[#fff3ed] text-[#e8551a] dark:border-[#ff6a2b]/30 dark:bg-[#ff6a2b]/15 dark:text-[#ff834f]">
                    <i className="bi bi-soundwave" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-zinc-950 dark:text-zinc-50">Alex &middot; AI Staff Interviewer</div>
                    <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">Adaptive Depth Probe &bull; Round #8421</div>
                  </div>
                </div>
                <span className="rounded-md border border-emerald-500/25 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                  94 / 100 Hire
                </span>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#e8551a] dark:text-[#ff834f] uppercase">
                  <i className="bi bi-mic-fill" /> Live Follow-up Question
                </div>
                <p className="m-0 text-sm leading-relaxed text-zinc-900 dark:text-zinc-100">
                  &ldquo;Your HashMap solution runs in O(n) time. If the stream exceeds RAM and keys are skewed, how do you shard state safely?&rdquo;
                </p>
              </div>

              <div className="grid gap-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                {RUBRIC_ROWS.map((row, idx) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    <span className="min-w-[125px]">{row.label}</span>
                    <div className="h-1.5 flex-1 max-w-[155px] overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${row.value}%` }}
                        transition={{ duration: 0.65, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full bg-gradient-to-r from-[#e8551a] to-[#ff834f] dark:from-[#ff6a2b] dark:to-[#ffb088]"
                      />
                    </div>
                    <span className="font-mono text-zinc-950 dark:text-zinc-50">{row.value}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Deep Obsidian Zinc IDE Pane */}
            <div className="flex flex-col justify-between gap-3.5 bg-[#09090b] p-5 font-mono text-zinc-100">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5 text-xs text-zinc-400">
                <span><i className="bi bi-filetype-ts mr-1.5 text-[#ffb088]" />solution.ts &middot; LeetCode #1 Two Sum</span>
                <span className="text-[#ff834f]">Node 22 Sandbox</span>
              </div>
              <pre className="m-0 overflow-x-auto text-xs leading-relaxed text-zinc-200">{`export function twoSum(nums: number[], target: number) {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need)!, i];
    seen.set(nums[i], i); // O(1) lookup
  }
  return [];
}`}</pre>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <span className="font-bold text-emerald-400">
                  <i className="bi bi-check-circle-fill mr-1.5 text-emerald-400" /> 3/3 Hidden Edge Cases Passed
                </span>
                <span className="text-zinc-400">Runtime: 1.4ms &bull; O(n) Time &bull; 0 Pastes</span>
              </div>
            </div>
          </motion.div>
        )}

        {tab === 'voice' && (
          <motion.div
            key="voice"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 gap-5 bg-white p-5 dark:bg-zinc-950 lg:grid-cols-2"
          >
            <div className="flex flex-col justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-wider text-[#e8551a] dark:text-[#ff834f] uppercase">
                  Watermelon Live Audio Stream
                </div>
                <h3 className="mt-0.5 mb-2 text-base font-bold text-zinc-950 dark:text-white">
                  Click Play to Hear Adaptive Follow-Up Syncing
                </h3>
              </div>
              <TranscribeVoiceMessage
                duration={7}
                transcription="Your hash map gives O(n) lookup. How would you partition consistent keys if one tenant accounts for 40% of the traffic spike?"
                defaultShowTranscription={true}
                inlineTranscription={true}
              />
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#c94410] dark:text-[#ff834f] font-mono">REAL-TIME VOICE TELEMETRY</span>
                <span className="rounded-full bg-orange-50 px-2 py-0.5 font-mono text-[10px] text-[#8a2a06] dark:bg-[#ff6a2b]/20 dark:text-[#ffb088]">380ms RTT</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="font-mono text-lg font-extrabold text-zinc-950 dark:text-white">Gemini 3</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Reasoning Model</div>
                </div>
                <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="font-mono text-lg font-extrabold text-[#e8551a] dark:text-[#ff6a2b]">9.5 / 10</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Technical Clarity</div>
                </div>
              </div>
              <p className="m-0 text-xs text-zinc-600 dark:text-zinc-400">
                Every spoken answer is timestamped, cross-checked against actual submitted AST &amp; runtime logs, and attached directly to the candidate scorecard.
              </p>
            </div>
          </motion.div>
        )}

        {tab === 'proctor' && (
          <motion.div
            key="proctor"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 gap-3.5 bg-white p-5 dark:bg-zinc-950 sm:grid-cols-2 lg:grid-cols-4"
          >
            {[
              { k: 'Gaze Lock', v: '99.8%', sub: 'Centered on IDE', badge: 'Verified' },
              { k: 'Clipboard Guard', v: '0 Pastes', sub: 'Native typing cadence', badge: 'Clean' },
              { k: 'Multi-Face Scan', v: '1 Person', sub: 'Zero external prompts', badge: 'Passing' },
              { k: 'Tab Focus', v: '100%', sub: 'Full window isolation', badge: 'Locked' },
            ].map((item, idx) => (
              <motion.div
                key={item.k}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05, ...spring }}
                className="flex flex-col justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">{item.k}</span>
                  <span className="rounded-md bg-orange-50 px-2 py-0.5 font-mono text-[10px] font-bold text-[#c94410] dark:bg-[#ff6a2b]/18 dark:text-[#ff834f]">{item.badge}</span>
                </div>
                <div className="font-mono text-2xl font-extrabold text-zinc-950 dark:text-white">{item.v}</div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">{item.sub}</div>
              </motion.div>
            ))}
          </motion.div>
        )}

        {tab === 'dossier' && (
          <motion.div
            key="dossier"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-4 bg-white p-5 dark:bg-zinc-950"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div>
                <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">SCORECARD DOSSIER #8421 &middot; READY IN 28S</div>
                <div className="text-lg font-bold text-zinc-950 dark:text-white">Aarav Mehta &mdash; Senior Backend Systems</div>
              </div>
              <span className="rounded-full bg-[#e8551a] px-3 py-1 font-mono text-xs font-bold text-white dark:bg-[#ff6a2b]">
                94 / 100 &middot; STRONG HIRE
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">HIDDEN SUITES</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-[#e8551a] dark:text-[#ff6a2b]">12 / 12 Passed</div>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">ANTI-HALLUCINATION</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-zinc-950 dark:text-white">100% Quoted</div>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">ATS WEBHOOK</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-zinc-950 dark:text-white">HMAC Signed</div>
              </div>
            </div>
            <div className="rounded-xl border border-[#e8551a]/25 bg-orange-50/60 px-4 py-3 text-xs leading-relaxed text-zinc-900 dark:border-[#ff6a2b]/25 dark:bg-[#ff6a2b]/10 dark:text-zinc-100">
              <strong className="font-mono text-[#c94410] dark:text-[#ff834f]">Verified Transcript Quote (12:44):</strong> &ldquo;Correctly bounded tail latency with token bucket rate limiting in Lua, then derived the O(1) space two-pointer fallback live.&rdquo;
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
