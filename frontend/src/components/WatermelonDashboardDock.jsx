import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import {
  Briefcase,
  Users,
  KeyRound,
  CreditCard,
  Plus,
  BookOpen,
  Globe,
  Sparkles,
  Zap,
  CheckCircle2,
  Activity,
} from 'lucide-react';

const TAB_ITEMS = [
  { id: 'jobs', label: 'AI Interviews', icon: Briefcase },
  { id: 'candidates', label: 'Candidates & Pipeline', icon: Users },
  { id: 'keys', label: 'Team & API Vault', icon: KeyRound },
  { id: 'metrics', label: 'Usage & Billing', icon: CreditCard },
];

function detectActiveDomTab() {
  const navBtns = Array.from(document.querySelectorAll('#main-nav-tabs .nav-btn'));
  for (const btn of navBtns) {
    if (btn.classList.contains('active')) {
      if (btn.dataset?.tab) return btn.dataset.tab;
      const oc = btn.getAttribute('onclick') || '';
      const m = oc.match(/switchTab\(['"]([^'"]+)['"]\)/);
      if (m?.[1]) return m[1];
    }
  }
  for (const item of TAB_ITEMS) {
    const pane = document.getElementById(`tab-${item.id}`);
    if (pane && pane.style.display !== 'none') {
      return item.id;
    }
  }
  return 'jobs';
}

function readDomStats() {
  const txt = (id, fallback) => {
    const el = document.getElementById(id);
    const val = el?.textContent?.trim();
    return val || fallback;
  };
  const extractMetricCount = (raw, fallback = '0') => {
    const match = String(raw || '').match(/\d[\d,]*/);
    return match ? match[0] : fallback;
  };

  return {
    name: txt('recruiter-welcome-name', 'Recruiter'),
    credits: extractMetricCount(txt('recruiter-welcome-credits', txt('billing-credits-remaining', '0'))),
    activeJobs: extractMetricCount(txt('active-jobs-count', '0')),
    candidates: extractMetricCount(txt('roster-count-all', '0')),
    selected: extractMetricCount(txt('roster-count-selected', '0')),
  };
}

export function WatermelonDashboardDock() {
  const [activeTab, setActiveTab] = useState('jobs');
  const [stats, setStats] = useState({
    name: 'Recruiter',
    credits: '0',
    activeJobs: '0',
    candidates: '0',
    selected: '0',
  });
  const lastTabRef = useRef('jobs');

  const syncFromDom = useCallback(() => {
    setStats(readDomStats());
    const domTab = detectActiveDomTab();
    if (domTab && domTab !== lastTabRef.current) {
      lastTabRef.current = domTab;
      setActiveTab(domTab);
      const pane = document.getElementById(`tab-${domTab}`);
      window.VisualTelemetry?.animateDashboardPane?.(pane);
    } else if (domTab) {
      setActiveTab(domTab);
    }
  }, []);

  useEffect(() => {
    const host = document.getElementById('react-dashboard-dock');
    if (host) {
      host.setAttribute('data-react-mounted', '1');
    }

    syncFromDom();

    const navRoot = document.getElementById('main-nav-tabs');
    const navObserver = new MutationObserver(() => syncFromDom());
    if (navRoot) {
      navObserver.observe(navRoot, {
        attributes: true,
        subtree: true,
        attributeFilter: ['class'],
      });
    }

    const paneObserver = new MutationObserver(() => syncFromDom());
    TAB_ITEMS.forEach(({ id }) => {
      const pane = document.getElementById(`tab-${id}`);
      if (pane) {
        paneObserver.observe(pane, {
          attributes: true,
          attributeFilter: ['style', 'class'],
        });
      }
    });

    const statIds = [
      'recruiter-welcome-name',
      'recruiter-welcome-credits',
      'active-jobs-count',
      'roster-count-all',
      'roster-count-selected',
      'billing-credits-remaining',
    ];
    const statObserver = new MutationObserver(() => setStats(readDomStats()));
    statIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        statObserver.observe(el, { childList: true, characterData: true, subtree: true });
      }
    });

    const onCustomTab = (e) => {
      const next = e?.detail?.tab;
      if (next) {
        lastTabRef.current = next;
        setActiveTab(next);
        const pane = document.getElementById(`tab-${next}`);
        window.VisualTelemetry?.animateDashboardPane?.(pane);
      }
    };
    window.addEventListener('roundone:dashboard-tab', onCustomTab);

    return () => {
      navObserver.disconnect();
      paneObserver.disconnect();
      statObserver.disconnect();
      window.removeEventListener('roundone:dashboard-tab', onCustomTab);
    };
  }, [syncFromDom]);

  const handleTabSelect = (tabId) => {
    lastTabRef.current = tabId;
    setActiveTab(tabId);
    if (typeof window.switchTab === 'function') {
      window.switchTab(tabId);
    }
    const pane = document.getElementById(`tab-${tabId}`);
    window.VisualTelemetry?.animateDashboardPane?.(pane);
  };

  const kpiCards = [
    {
      label: 'Active Rounds',
      value: stats.activeJobs,
      note: 'Configured · 100+ blueprints',
      icon: Activity,
      tone: 'ember',
    },
    {
      label: 'AI Credits Left',
      value: stats.credits,
      note: 'Auto-refill ready',
      icon: Zap,
      tone: 'amber',
    },
    {
      label: 'Pipeline Candidates',
      value: stats.candidates,
      note: 'In active screening',
      icon: Users,
      tone: 'neutral',
    },
    {
      label: 'Selected Top Tier',
      value: stats.selected,
      note: 'Merit shortlisted',
      icon: CheckCircle2,
      tone: 'emerald',
    },
  ];

  return (
    <motion.section
      id="wm-dashboard-dock"
      className="wm-dash-dock"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Recruiter Command Center"
    >
      <div className="wm-dash-top">
        <div className="wm-dash-identity">
          <div className="wm-dash-kicker">
            <Sparkles size={13} />
            <span>FlexHire Command Workspace</span>
          </div>
          <h2 className="wm-dash-heading">
            Welcome back, <span>{stats.name}</span>
          </h2>
          <p className="wm-dash-sub">
            Launch AI voice &amp; live DSA rounds, inspect proctoring dossiers, and manage hiring team quotas.
          </p>
        </div>

        <div className="wm-dash-actions">
          <motion.button
            type="button"
            className="wm-btn-ghost"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.openOrgCareersPage?.()}
          >
            <Globe size={15} />
            <span>Public Careers</span>
          </motion.button>
          <motion.button
            type="button"
            className="wm-btn-ghost"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.openQuestionBankModal?.()}
          >
            <BookOpen size={15} />
            <span>Question Bank</span>
          </motion.button>
          <motion.button
            type="button"
            className="wm-btn-primary"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              handleTabSelect('jobs');
              window.startInterviewCreationWizard?.();
            }}
          >
            <Plus size={15} />
            <span>New AI Interview</span>
          </motion.button>
        </div>
      </div>

      <div className="wm-dash-kpi-grid">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              className={`wm-dash-kpi wm-tone-${card.tone}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: idx * 0.05 }}
              whileHover={{ y: -2 }}
            >
              <div className="wm-dash-kpi-head">
                <span className="wm-dash-kpi-label">{card.label}</span>
                <span className="wm-dash-kpi-icon">
                  <Icon size={15} />
                </span>
              </div>
              <div className="wm-dash-kpi-value">{card.value}</div>
              <div className="wm-dash-kpi-note">{card.note}</div>
            </motion.div>
          );
        })}
      </div>

      <div className="wm-dash-nav-row" role="tablist" aria-label="Workspace sections">
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`wm-dash-tab ${isActive ? 'is-active' : ''}`}
              onClick={() => handleTabSelect(item.id)}
            >
              {isActive && (
                <motion.span
                  layoutId="wm-dash-tab-pill"
                  className="wm-dash-tab-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <span className="wm-dash-tab-inner">
                <Icon size={15} />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </motion.section>
  );
}

export default WatermelonDashboardDock;
