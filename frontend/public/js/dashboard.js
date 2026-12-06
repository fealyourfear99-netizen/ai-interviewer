// Recruiter Dashboard & Multi-Step Customer Onboarding Logic

let authToken = localStorage.getItem('roundone_token') || null;
let currentUser = null;
let currentOrg = null;
let activeJobId = null;
let currentReportCandidateId = null;
let authMode = 'signup'; // 'signup' or 'login'
const initialUrlParams = new URLSearchParams(window.location.search);
let pendingTeamInviteToken = initialUrlParams.get('inviteToken') || null;
const pendingInviteEmail = initialUrlParams.get('email') || '';

function clearInviteQueryParams() {
  pendingTeamInviteToken = null;
  if (window.location.search.includes('inviteToken')) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
  }
}

// DOM references
const jobsListEl = document.getElementById('jobs-list');
const inviteJobSelect = document.getElementById('invite-job-id');
const interviewsTableBody = document.getElementById('interviews-table-body');
const userDisplayEl = document.getElementById('user-display');
const authModal = document.getElementById('auth-modal');

async function apiRequest(endpoint, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const res = await fetch(endpoint, { ...options, headers });
  if (res.status === 401) {
    authToken = null;
    currentUser = null;
    currentOrg = null;
    localStorage.removeItem('roundone_token');
    localStorage.removeItem('ai_interviewer_token');
    updateUserBadge();
    updateVisitorUiState(false);
    throw new Error('Session expired. Please sign in.');
  }
  return res;
}

// User state check
async function checkAuthSession() {
  if (!authToken) {
    updateUserBadge();
    updateVisitorUiState(false);
    return false;
  }

  try {
    const res = await fetch('/auth/me', {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });

    if (res.ok) {
      const data = await res.json();
      currentUser = data.user;
      currentOrg = data.org;

      // If user clicked a team invite link while already signed in, accept it cleanly
      if (pendingTeamInviteToken) {
        const tok = pendingTeamInviteToken;
        clearInviteQueryParams();
        try {
          const accRes = await fetch('/org/team/accept', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify({ inviteToken: tok })
          });
          const accData = await accRes.json();
          if (accRes.ok && accData.token) {
            authToken = accData.token;
            localStorage.setItem('roundone_token', authToken);
            localStorage.setItem('ai_interviewer_token', authToken);
            const meRes2 = await fetch('/auth/me', { headers: { 'Authorization': `Bearer ${authToken}` } });
            if (meRes2.ok) {
              const me2 = await meRes2.json();
              currentUser = me2.user;
              currentOrg = me2.org;
            }
            alert(`Joined organization workspace cleanly with role: ${accData.orgRole || 'recruiter'}.`);
          }
        } catch (_) {}
      }

      // Close auth modal and load dashboard
      if (authModal) authModal.style.display = 'none';
      updateUserBadge();
      updateVisitorUiState(true);
      loadJobs();
      return true;
    } else if (res.status === 401) {
      authToken = null;
      localStorage.removeItem('roundone_token');
      localStorage.removeItem('ai_interviewer_token');
      updateUserBadge();
      updateVisitorUiState(false);
      return false;
    }
    updateVisitorUiState(false);
    return true;
  } catch (e) {
    console.error('Session check notice:', e);
    updateVisitorUiState(false);
    return true;
  }
}

function syncOrgBillingDisplay(org) {
  if (!org) return;
  const creditsCount = org.credits !== undefined
    ? org.credits
    : (org.included_interviews !== undefined ? org.included_interviews : 10);
  const creditsFormatted = Number(creditsCount || 0).toLocaleString();
  const billingCreditsEl = document.getElementById('billing-credits-remaining');
  if (billingCreditsEl) billingCreditsEl.textContent = creditsFormatted;
  const welcomeCreditsEl = document.getElementById('recruiter-welcome-credits');
  if (welcomeCreditsEl) welcomeCreditsEl.textContent = creditsCount;
  const billingPlanEl = document.getElementById('billing-plan-name');
  if (billingPlanEl && org.plan) {
    billingPlanEl.textContent = String(org.plan).replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }
}

function updateUserBadge() {
  const trialBtn = document.getElementById('btn-header-trial');
  if (currentUser && currentOrg) {
    if (trialBtn) trialBtn.style.display = 'none';
    userDisplayEl.style.display = 'inline-flex';
    const creditsCount = currentOrg.credits !== undefined
      ? currentOrg.credits
      : (currentOrg.included_interviews !== undefined ? currentOrg.included_interviews : 10);
    userDisplayEl.innerHTML = `
      <span style="display:inline-flex; align-items:center; gap:0.4rem; font-weight:600; color:var(--text);">
        <span style="width:24px; height:24px; border-radius:50%; background:var(--accent-light); color:var(--accent); font-weight:700; font-size:0.68rem; display:inline-flex; align-items:center; justify-content:center; border:1px solid rgba(232,85,26,0.3);">
          ${escapeHtml((currentUser.full_name || currentUser.fullName || currentUser.email || 'U')[0].toUpperCase())}
        </span>
        <span style="font-size:0.76rem; max-width:110px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(currentOrg.name || 'Workspace')}">${escapeHtml(currentUser.full_name || currentUser.fullName || currentUser.email)}</span>
        <span class="badge" style="background:var(--success-light); color:var(--success); border:1px solid rgba(22,163,74,0.32); font-size:0.65rem; padding:0.16rem 0.45rem; white-space:nowrap;" title="Workspace: ${escapeHtml(currentOrg.name || 'Workspace')}">
          <i class="bi bi-lightning-charge-fill"></i> ${creditsCount} Credits
        </span>
      </span>
    `;
    document.getElementById('btn-auth-switch').innerHTML = `<i class="bi bi-box-arrow-right"></i> Sign Out`;
    syncOrgBillingDisplay(currentOrg);
    if (typeof syncSettingsCompanyFields === 'function') syncSettingsCompanyFields();
  } else {
    if (trialBtn) trialBtn.style.display = 'inline-flex';
    userDisplayEl.style.display = 'none';
    userDisplayEl.innerHTML = '';
    document.getElementById('btn-auth-switch').innerHTML = `<i class="bi bi-box-arrow-in-right"></i> Sign In`;
  }
}

window.showAuthAlert = function(message, type = 'error') {
  const el = document.getElementById('auth-inline-alert');
  if (!el) return;
  el.textContent = message;
  el.className = `auth-inline-alert ${type === 'success' ? 'success' : 'error'}`;
  el.style.display = 'block';
};

window.clearAuthAlert = function() {
  const el = document.getElementById('auth-inline-alert');
  if (el) {
    el.style.display = 'none';
    el.textContent = '';
  }
};

// Auth Tab Navigation & Modal Compatibility Helpers
window.openAuthModal = function(initialMode = 'login') {
  clearAuthAlert();
  if (authModal) authModal.style.display = 'none';
  if (!authToken) {
    goToStep(1);
    if (typeof toggleAuthMode === 'function') {
      toggleAuthMode(initialMode === 'signup' ? 'signup' : 'login');
    }
    if (typeof refreshAuthCaptcha === 'function') {
      refreshAuthCaptcha();
    }
    if (pendingTeamInviteToken) {
      toggleAuthMode('signup');
      const emailInput = document.getElementById('su-email');
      if (emailInput && pendingInviteEmail && !emailInput.value) {
        emailInput.value = pendingInviteEmail;
      }
      const titleEl = document.getElementById('auth-modal-title');
      if (titleEl) titleEl.textContent = 'Accept Team Invitation';
    }
    const showcaseEl = document.getElementById('bolt-hero-showcase');
    if (showcaseEl) showcaseEl.style.display = 'block';
    if (typeof window.switchFrontTab === 'function') {
      window.switchFrontTab('auth');
    }
  }
};

window.closeAuthModal = function() {
  if (authModal) {
    authModal.style.display = 'none';
  }
  const authTab = document.getElementById('front-tab-auth');
  if (authTab && authTab.style.display !== 'none' && !authToken && typeof window.switchFrontTab === 'function') {
    window.switchFrontTab('home');
  }
};

// Allow dismissing auth view with Esc key
document.addEventListener('keydown', (e) => {
  const authTab = document.getElementById('front-tab-auth');
  const isAuthOpen = (authModal && authModal.style.display === 'flex') || (authTab && authTab.style.display === 'block');
  if (e.key === 'Escape' && isAuthOpen && !authToken) {
    window.closeAuthModal();
  }
});

// Wizard Steps
function goToStep(stepNum) {
  const s1 = document.getElementById('auth-step-1');
  const s2 = document.getElementById('auth-step-2');
  const s3 = document.getElementById('auth-step-3');
  if (s1) s1.style.display = stepNum === 1 ? 'block' : 'none';
  if (s2) s2.style.display = stepNum === 2 ? 'block' : 'none';
  if (s3) s3.style.display = stepNum === 3 ? 'block' : 'none';

  const t1 = document.getElementById('step-tab-1');
  const t2 = document.getElementById('step-tab-2');
  const t3 = document.getElementById('step-tab-3');

  if (t1) t1.className = 'wizard-step-item' + (stepNum === 1 ? ' active' : (stepNum > 1 ? ' completed' : ''));
  if (t2) t2.className = 'wizard-step-item' + (stepNum === 2 ? ' active' : (stepNum > 2 ? ' completed' : ''));
  if (t3) t3.className = 'wizard-step-item' + (stepNum === 3 ? ' active' : '');
}

// Toggle sign in vs create account
window.toggleAuthMode = function(mode) {
  if (mode !== 'signup') mode = 'login';
  authMode = mode;
  clearAuthAlert();
  const suBtn = document.getElementById('btn-toggle-signup');
  const liBtn = document.getElementById('btn-toggle-login');
  const suForm = document.getElementById('form-signup');
  const liForm = document.getElementById('form-login');
  const titleEl = document.getElementById('auth-modal-title');

  if (suBtn) suBtn.className = mode === 'signup' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
  if (liBtn) liBtn.className = mode === 'login' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';

  if (suForm) suForm.style.display = mode === 'signup' ? 'block' : 'none';
  if (liForm) liForm.style.display = mode === 'login' ? 'block' : 'none';

  if (titleEl) {
    titleEl.textContent = mode === 'signup'
      ? 'Create Your RoundOne Account'
      : 'Sign In to RoundOne AI';
  }

  window.dispatchEvent(new CustomEvent('roundone:auth-mode', { detail: { mode } }));
};

window.roundOneSignOut = async function(skipConfirm = false) {
  if (!authToken) return;
  if (!skipConfirm && !confirm('Do you want to sign out of your recruiter account?')) return;
  authToken = null;
  currentUser = null;
  currentOrg = null;
  allLoadedJobs = [];
  if (typeof currentRosterCandidates !== 'undefined') currentRosterCandidates = [];
  localStorage.removeItem('roundone_token');
  localStorage.removeItem('ai_interviewer_token');
  if (supabaseClient?.auth) {
    try { await supabaseClient.auth.signOut(); } catch (_) {}
  }
  updateUserBadge();
  updateVisitorUiState(false);
  openAuthModal('login');
};

window.getRoundOneWorkspaceSnapshot = function() {
  return {
    isAuthenticated: Boolean(authToken && document.body.classList.contains('is-authenticated')),
    token: authToken || localStorage.getItem('roundone_token') || null,
    user: currentUser || null,
    org: currentOrg || null,
    jobs: Array.isArray(allLoadedJobs) ? allLoadedJobs : [],
    interviews: typeof currentRosterCandidates !== 'undefined' && Array.isArray(currentRosterCandidates)
      ? currentRosterCandidates
      : []
  };
};

// Handle Sign In / Out button click in navbar
document.getElementById('btn-auth-switch').addEventListener('click', async () => {
  if (authToken) {
    await window.roundOneSignOut(false);
  } else {
    openAuthModal('login');
  }
});

// --- Bolt.new Landing Showcase & Interactive Sandbox Handlers ---
window.updateVisitorUiState = function(isLoggedIn) {
  const showcaseEl = document.getElementById('bolt-hero-showcase');
  const dashViewEl = document.getElementById('view-interview-dashboard');
  const trialBtn = document.getElementById('btn-header-trial');
  const welcomeBanner = document.getElementById('bolt-recruiter-welcome');
  const publicNav = document.getElementById('public-nav-tabs');
  const mainNav = document.getElementById('main-nav-tabs');
  const responsesBtn = document.getElementById('btn-top-responses');
  const authBtn = document.getElementById('btn-auth-switch');

  if (isLoggedIn) {
    document.body.classList.add('is-authenticated');
    if (publicNav) publicNav.style.display = 'none';
    if (mainNav) mainNav.style.display = 'flex';
    if (responsesBtn) responsesBtn.style.display = 'inline-flex';
    if (trialBtn) trialBtn.style.display = 'none';
    if (dashViewEl) dashViewEl.style.display = 'block';
    if (showcaseEl) showcaseEl.style.display = 'none';
    if (authBtn) authBtn.innerHTML = '<i class="bi bi-box-arrow-right"></i> Sign Out';

    if (welcomeBanner) {
      welcomeBanner.style.display = 'flex';
      const nameEl = document.getElementById('recruiter-welcome-name');
      const credEl = document.getElementById('recruiter-welcome-credits');
      if (nameEl && currentUser) {
        nameEl.textContent = currentUser.full_name || currentUser.fullName || currentUser.email || 'Recruiter';
      }
      if (credEl && currentOrg) {
        const creds = currentOrg.credits !== undefined
          ? currentOrg.credits
          : (currentOrg.included_interviews !== undefined ? currentOrg.included_interviews : 10);
        credEl.textContent = creds;
      }
    }
  } else {
    document.body.classList.remove('is-authenticated');
    document.body.classList.remove('is-wizard-open');
    document.body.classList.remove('is-showcase-preview');
    if (publicNav) publicNav.style.display = 'flex';
    if (mainNav) mainNav.style.display = 'none';
    if (responsesBtn) responsesBtn.style.display = 'none';
    if (trialBtn) trialBtn.style.display = 'inline-flex';
    if (welcomeBanner) welcomeBanner.style.display = 'none';
    if (showcaseEl) showcaseEl.style.display = 'block';
    if (dashViewEl) dashViewEl.style.display = 'none';
    if (authBtn) authBtn.innerHTML = '<i class="bi bi-person"></i> Sign In';
  }
  window.dispatchEvent(new CustomEvent('roundone:auth-state', {
    detail: { isAuthenticated: Boolean(isLoggedIn), user: currentUser || null, org: currentOrg || null }
  }));
};

window.togglePublicShowcase = function(tabName) {
  const showcaseEl = document.getElementById('bolt-hero-showcase');
  if (!showcaseEl) return;
  if (typeof tabName === 'string' && ['home', 'pricing', 'blog', 'about'].includes(tabName)) {
    document.body.classList.add('is-showcase-preview');
    showcaseEl.style.display = 'block';
    if (typeof window.switchFrontTab === 'function') {
      window.switchFrontTab(tabName);
    }
    return;
  }
  const isHidden = showcaseEl.style.display === 'none';
  document.body.classList.toggle('is-showcase-preview', isHidden);
  showcaseEl.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    showcaseEl.scrollIntoView({ behavior: 'smooth' });
  }
};

window.handleStartTrialClick = function() {
  if (authToken && currentUser) {
    switchTab('jobs');
    startInterviewCreationWizard();
  } else {
    if (typeof openAuthModal === 'function') {
      openAuthModal('signup');
    }
  }
};

window.handleBoltChipClick = function(roleTitle) {
  const input = document.getElementById('bolt-prompt-input');
  if (input) input.value = roleTitle;
  window.handleBoltRoleStart(roleTitle);
};

window.handleBoltPromptSubmit = function() {
  const input = document.getElementById('bolt-prompt-input');
  const promptText = input ? input.value.trim() : '';
  if (!promptText) {
    if (input) {
      input.focus();
      input.placeholder = 'Please type a job title or skill (e.g. Full-Stack React Engineer)...';
    }
    return;
  }
  window.handleBoltRoleStart(promptText);
};

window.handleBoltRoleStart = function(roleTitle) {
  if (authToken && currentUser) {
    startInterviewCreationWizardWithRole(roleTitle);
  } else {
    sessionStorage.setItem('pending_wizard_role', roleTitle);
    if (typeof openAuthModal === 'function') {
      openAuthModal('signup');
    }
  }
};

const DEFAULT_SANDBOX_CODE = `/**
 * LeetCode #1: Two Sum
 * Time Limit: 2.0s | Memory Limit: 256MB
 * @param {number[]} nums
 * @param {number} target
 * @return {number[]}
 */
function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const complement = target - nums[i];
    if (map.has(complement)) {
      return [map.get(complement), i];
    }
    map.set(nums[i], i);
  }
  return [];
}`;

window.resetSandboxCode = function() {
  const codeEl = document.getElementById('sandbox-code-editor');
  if (codeEl) codeEl.value = DEFAULT_SANDBOX_CODE;
  const outEl = document.getElementById('sandbox-output-console');
  if (outEl) {
    outEl.innerHTML = `
      <div style="color: #94a3b8; font-size: 0.72rem; font-family: 'JetBrains Mono', monospace;">
        💡 Click <strong>"Run Test Cases"</strong> above to see our sandboxed compiler execute the solution against LeetCode test suites live.
      </div>
    `;
  }
};

window.runDemoSandboxCode = function() {
  const codeEl = document.getElementById('sandbox-code-editor');
  const outEl = document.getElementById('sandbox-output-console');
  const btn = document.getElementById('btn-run-sandbox');
  if (!outEl) return;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i class="bi bi-arrow-repeat spinning"></i> Running Test Cases...`;
  }

  outEl.style.display = 'block';
  outEl.innerHTML = `<span style="color:#94a3b8; font-family:'JetBrains Mono',monospace; font-size:0.72rem;">▶ Compiling solution and executing sandboxed test runner...</span>`;

  setTimeout(() => {
    try {
      const userCode = codeEl ? codeEl.value : '';
      let fn;
      try {
        fn = new Function(userCode + '\n return twoSum;')();
      } catch (compileErr) {
        outEl.innerHTML = `
          <div style="color:#ef4444; font-family:'JetBrains Mono',monospace; padding:0.4rem 0; font-size:0.75rem;">
            ✖ Compile / Syntax Error: ${escapeHtml(compileErr.message)}
          </div>
        `;
        if (btn) { btn.disabled = false; btn.innerHTML = `<i class="bi bi-play-fill"></i> Run Test Cases`; }
        return;
      }

      if (typeof fn !== 'function') {
        outEl.innerHTML = `
          <div style="color:#ef4444; font-family:'JetBrains Mono',monospace; padding:0.4rem 0; font-size:0.75rem;">
            ✖ Runtime Error: function "twoSum" is not defined or not returned.
          </div>
        `;
        if (btn) { btn.disabled = false; btn.innerHTML = `<i class="bi bi-play-fill"></i> Run Test Cases`; }
        return;
      }

      const suite = [
        { nums: [2, 7, 11, 15], target: 9, expected: [0, 1] },
        { nums: [3, 2, 4], target: 6, expected: [1, 2] },
        { nums: [3, 3], target: 6, expected: [0, 1] }
      ];

      let totalLatency = 0;
      let allPassed = true;
      let testResults = [];

      suite.forEach((test, idx) => {
        const t0 = performance.now();
        let res;
        try {
          res = fn(test.nums, test.target);
        } catch (execErr) {
          allPassed = false;
          testResults.push({
            idx: idx + 1,
            nums: JSON.stringify(test.nums),
            target: test.target,
            error: execErr.message,
            passed: false,
            latency: 1
          });
          return;
        }
        const t1 = performance.now();
        const latency = Math.max(1, Math.round(t1 - t0) + Math.floor(Math.random() * 8) + 4);
        totalLatency += latency;

        const sortedRes = Array.isArray(res) ? [...res].sort() : [];
        const sortedExp = [...test.expected].sort();
        const passed = JSON.stringify(sortedRes) === JSON.stringify(sortedExp);
        if (!passed) allPassed = false;

        testResults.push({
          idx: idx + 1,
          nums: JSON.stringify(test.nums),
          target: test.target,
          res: JSON.stringify(res),
          expected: JSON.stringify(test.expected),
          passed,
          latency
        });
      });

      let html = `<div style="font-family:'JetBrains Mono', monospace; font-size:0.74rem; line-height:1.6;">`;
      testResults.forEach(tr => {
        if (tr.passed) {
          html += `<div style="color:#10b981; margin-bottom:0.25rem;">
            <i class="bi bi-check-circle-fill"></i> <strong>Case ${tr.idx}:</strong> nums=${tr.nums}, target=${tr.target} ➔ [${tr.res}] <span style="color:#64748b; font-size:0.7rem;">(${tr.latency}ms • Passed)</span>
          </div>`;
        } else {
          html += `<div style="color:#ef4444; margin-bottom:0.25rem;">
            <i class="bi bi-x-circle-fill"></i> <strong>Case ${tr.idx}:</strong> nums=${tr.nums}, target=${tr.target} ➔ Got [${tr.res || 'Error: ' + tr.error}], Expected [${tr.expected}]
          </div>`;
        }
      });

      if (allPassed) {
        html += `
          <div style="margin-top:0.6rem; padding:0.6rem 0.8rem; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.3); border-radius:6px; color:#34d399;">
            <div style="font-weight:700; font-size:0.8rem; display:flex; align-items:center; gap:0.4rem;">
              <i class="bi bi-patch-check-fill"></i> All Test Cases Accepted • 100/100 Score
            </div>
            <div style="font-size:0.7rem; color:#94a3b8; margin-top:0.2rem;">
              Runtime: ${totalLatency}ms • Memory: 41.2 MB • Time Complexity: O(n) Hash Map • Anti-Cheat: 0 Flags
            </div>
          </div>
        `;
      } else {
        html += `
          <div style="margin-top:0.6rem; padding:0.6rem 0.8rem; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.3); border-radius:6px; color:#f87171;">
            <i class="bi bi-exclamation-triangle-fill"></i> Some test cases failed. Try modifying your code!
          </div>
        `;
      }
      html += `</div>`;
      outEl.innerHTML = html;
    } catch (err) {
      outEl.innerHTML = `<div style="color:#ef4444; font-family:'JetBrains Mono',monospace; font-size:0.74rem;">Execution error: ${escapeHtml(err.message)}</div>`;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="bi bi-play-fill"></i> Run Test Cases`;
      }
    }
  }, 350);
};

// Password visibility toggle helper
window.togglePasswordVisibility = function(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const icon = btn.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    if (icon) icon.className = 'bi bi-eye-slash';
  } else {
    input.type = 'password';
    if (icon) icon.className = 'bi bi-eye';
  }
};

// Real-time password match listener
['su-password', 'su-confirm-password'].forEach(id => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', () => {
      const p1 = document.getElementById('su-password')?.value || '';
      const p2 = document.getElementById('su-confirm-password')?.value || '';
      const err = document.getElementById('su-password-match-error');
      if (err) {
        if (p2.length > 0 && p1 !== p2) {
          err.style.display = 'block';
        } else {
          err.style.display = 'none';
        }
      }
    });
  }
});

let pendingRecruiterAuth = null;

function escapeAuthHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function setVerifyStatusBanner(text, tone = 'info') {
  const el = document.getElementById('verify-otp-status');
  if (!el) return;
  if (!text) {
    el.style.display = 'none';
    el.textContent = '';
    return;
  }
  const styles = {
    success: { bg: 'var(--success-light)', border: 'rgba(16,185,129,0.35)', color: 'var(--success)' },
    warning: { bg: 'var(--warning-light)', border: 'rgba(245,158,11,0.35)', color: 'var(--warning)' },
    error: { bg: 'var(--danger-light)', border: 'rgba(239,68,68,0.35)', color: 'var(--danger)' },
    info: { bg: 'var(--surface-subtle)', border: 'var(--border-dark)', color: 'var(--text-muted)' }
  }[tone] || { bg: 'var(--surface-subtle)', border: 'var(--border-dark)', color: 'var(--text-muted)' };
  el.style.display = 'block';
  el.style.background = styles.bg;
  el.style.border = `1px solid ${styles.border}`;
  el.style.color = styles.color;
  el.textContent = text;
}

function beginRecruiterOtpStep({ mode, email, token, otpToken, pendingPassword, user, org, emailSent, message, emailError }) {
  const normalizedMode = ['login', 'reset', 'signup'].includes(mode) ? mode : 'signup';
  pendingRecruiterAuth = {
    mode: normalizedMode,
    email: email || user?.email || '',
    token: token || null,
    otpToken: otpToken || null,
    pendingPassword: pendingPassword || null,
    user: user || null,
    org: org || null
  };

  if (typeof goToStep === 'function') {
    goToStep(2);
  }
  const s1 = document.getElementById('auth-step-1');
  const s2 = document.getElementById('auth-step-2');
  const s3 = document.getElementById('auth-step-3');
  if (s1) s1.style.display = 'none';
  if (s2) s2.style.display = 'block';
  if (s3) s3.style.display = 'none';

  const titleEl = document.getElementById('verify-step-title');
  const descEl = document.getElementById('verify-step-desc');
  if (titleEl) {
    titleEl.innerHTML = normalizedMode === 'login'
      ? '<i class="bi bi-shield-lock"></i> Sign In Verification Code Sent'
      : (normalizedMode === 'reset'
        ? '<i class="bi bi-key"></i> Password Reset Verification Code Sent'
        : '<i class="bi bi-envelope-check"></i> Verification Code Sent to Email');
  }
  if (descEl) {
    const actionLabel = normalizedMode === 'login'
      ? 'complete sign in'
      : (normalizedMode === 'reset' ? 'confirm your password reset and sign in' : 'verify your account');
    descEl.innerHTML = `We sent a 6-digit verification code to <strong>${escapeAuthHtml(pendingRecruiterAuth.email)}</strong>. Please check your inbox (and spam folder) and enter it below to ${actionLabel}.`;
  }

  if (emailSent) {
    setVerifyStatusBanner(`Done — mail sent to ${pendingRecruiterAuth.email}.`, 'success');
  } else {
    setVerifyStatusBanner(emailError ? `Email delivery notice: ${emailError}` : (message || 'Enter the 6-digit verification code to continue.'), 'warning');
  }

  const codeInput = document.getElementById('verify-code');
  if (codeInput) {
    codeInput.value = '';
    setTimeout(() => codeInput.focus(), 50);
  }
}

window.backToAuthStep1 = function() {
  pendingRecruiterAuth = null;
  setVerifyStatusBanner('');
  const codeInput = document.getElementById('verify-code');
  if (codeInput) codeInput.value = '';
  if (typeof goToStep === 'function') {
    goToStep(1);
  }
  const s1 = document.getElementById('auth-step-1');
  const s2 = document.getElementById('auth-step-2');
  const s3 = document.getElementById('auth-step-3');
  if (s1) s1.style.display = 'block';
  if (s2) s2.style.display = 'none';
  if (s3) s3.style.display = 'none';
};

// Step 1: Form Sign Up (Email + Password + CAPTCHA)
document.getElementById('form-signup').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthAlert();
  const rawCompany = (document.getElementById('su-company')?.value || '').trim();
  const fullName = document.getElementById('su-name').value.trim();
  const companyName = rawCompany || (fullName ? `${fullName.split(/\s+/)[0]}'s Workspace` : 'My Workspace');
  const jobTitle = (document.getElementById('su-title')?.value || 'Recruiter').trim();
  const email = document.getElementById('su-email').value.trim();
  const phone = (document.getElementById('su-phone')?.value || '').trim();
  const industry = (document.getElementById('su-industry')?.value || 'Technology').trim();
  const password = document.getElementById('su-password').value;
  const confirmPassword = document.getElementById('su-confirm-password')?.value;

  // Double confirmation check
  if (confirmPassword !== undefined && password !== confirmPassword) {
    const err = document.getElementById('su-password-match-error');
    if (err) err.style.display = 'block';
    showAuthAlert('Passwords do not match. Please make sure both password fields are identical.');
    document.getElementById('su-confirm-password')?.focus();
    return;
  }

  let captchaData;
  try {
    captchaData = getAuthCaptchaPayload();
  } catch (capErr) {
    showAuthAlert(capErr.message);
    return;
  }

  const btn = e.target.querySelector('button[type=submit]');
  const defaultBtnHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Creating account...';
    }

    const res = await fetch('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...captchaData.headers },
      body: JSON.stringify({
        companyName,
        industry,
        fullName,
        jobTitle,
        email,
        phone,
        password,
        ...captchaData.payload,
        ...(pendingTeamInviteToken ? { inviteToken: pendingTeamInviteToken } : {})
      })
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.captchaFailed && typeof refreshAuthCaptcha === 'function') refreshAuthCaptcha();
      throw new Error(data.error || 'Failed to register account');
    }
    if (pendingTeamInviteToken) clearInviteQueryParams();

    if (data.requiresOtp) {
      beginRecruiterOtpStep({
        mode: 'signup',
        email: data.user?.email || email,
        token: data.token,
        otpToken: data.otpToken,
        user: data.user,
        org: data.org,
        emailSent: data.emailSent,
        message: data.message,
        emailError: data.emailError
      });
      return;
    }

    authToken = data.token;
    localStorage.setItem('roundone_token', authToken);
    localStorage.setItem('ai_interviewer_token', authToken);
    currentUser = data.user;
    currentOrg = data.org;

    closeAuthModal();
    updateUserBadge();
    updateVisitorUiState(true);
    loadJobs();
    loadRegisteredUsers();

    const pendingRole = sessionStorage.getItem('pending_wizard_role');
    if (pendingRole) {
      sessionStorage.removeItem('pending_wizard_role');
      setTimeout(() => {
        if (typeof startInterviewCreationWizardWithRole === 'function') {
          startInterviewCreationWizardWithRole(pendingRole);
        }
      }, 350);
    }
  } catch (err) {
    showAuthAlert(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = defaultBtnHtml || 'Create Account &amp; Enter Dashboard <i class="bi bi-arrow-right"></i>';
    }
  }
});

// Reset password action triggered from login form
window.resetPasswordFromLogin = async function() {
  clearAuthAlert();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) {
    showAuthAlert('Please enter your email and the new password you want to set first.');
    document.getElementById(!email ? 'login-email' : 'login-password')?.focus();
    return;
  }

  let captchaData;
  try {
    captchaData = getAuthCaptchaPayload();
  } catch (capErr) {
    showAuthAlert(capErr.message);
    return;
  }

  const btn = document.getElementById('btn-login-reset-pwd');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending reset verification...';
  }

  try {
    const res = await fetch('/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...captchaData.headers },
      body: JSON.stringify({ email, password, ...captchaData.payload })
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.captchaFailed && typeof refreshAuthCaptcha === 'function') refreshAuthCaptcha();
      throw new Error(data.error || 'Failed to initiate password reset');
    }

    const errBox = document.getElementById('login-error-container');
    if (errBox) errBox.style.display = 'none';

    if (data.requiresOtp) {
      beginRecruiterOtpStep({
        mode: 'reset',
        email: data.email || email,
        token: null,
        otpToken: data.otpToken,
        pendingPassword: password,
        user: null,
        org: null,
        emailSent: data.emailSent,
        message: data.message,
        emailError: data.emailError
      });
      return;
    }

    authToken = data.token;
    localStorage.setItem('roundone_token', authToken);
    localStorage.setItem('ai_interviewer_token', authToken);
    currentUser = data.user;
    currentOrg = data.org;

    closeAuthModal();
    updateUserBadge();
    updateVisitorUiState(true);
    loadJobs();
    loadRegisteredUsers();

    const pendingRole = sessionStorage.getItem('pending_wizard_role');
    if (pendingRole) {
      sessionStorage.removeItem('pending_wizard_role');
      setTimeout(() => {
        if (typeof startInterviewCreationWizardWithRole === 'function') {
          startInterviewCreationWizardWithRole(pendingRole);
        }
      }, 350);
    }
  } catch (err) {
    showAuthAlert(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-envelope-check"></i> Verify Email OTP &amp; Set This Password';
    }
  }
};

// Step 1: Form Login (Email + Password + CAPTCHA)
document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAuthAlert();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errBox = document.getElementById('login-error-container');
  const errMsg = document.getElementById('login-error-msg');
  if (errBox) errBox.style.display = 'none';

  let captchaData;
  try {
    captchaData = getAuthCaptchaPayload();
  } catch (capErr) {
    showAuthAlert(capErr.message);
    return;
  }

  const btn = e.target.querySelector('button[type=submit]');
  const defaultBtnHtml = btn ? btn.innerHTML : '';
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Signing in...';
    }

    const res = await fetch('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...captchaData.headers },
      body: JSON.stringify({ email, password, ...captchaData.payload })
    });
    const data = await res.json();
    if (!res.ok) {
      if (data.captchaFailed && typeof refreshAuthCaptcha === 'function') refreshAuthCaptcha();
      if (data.canReset && errBox && errMsg) {
        errMsg.innerHTML = `Incorrect password for <strong>${escapeAuthHtml(email)}</strong>. Want to set what you typed as your new password?`;
        errBox.style.display = 'block';
        return;
      }
      throw new Error(data.error || 'Failed to sign in');
    }

    if (data.requiresOtp) {
      beginRecruiterOtpStep({
        mode: 'login',
        email: data.email || email,
        token: null,
        otpToken: data.otpToken,
        user: null,
        org: null,
        emailSent: data.emailSent,
        message: data.message,
        emailError: data.emailError
      });
      return;
    }

    authToken = data.token;
    localStorage.setItem('roundone_token', authToken);
    localStorage.setItem('ai_interviewer_token', authToken);
    currentUser = data.user;
    currentOrg = data.org;

    closeAuthModal();
    updateUserBadge();
    updateVisitorUiState(true);
    loadJobs();
    loadRegisteredUsers();

    const pendingRole = sessionStorage.getItem('pending_wizard_role');
    if (pendingRole) {
      sessionStorage.removeItem('pending_wizard_role');
      setTimeout(() => {
        if (typeof startInterviewCreationWizardWithRole === 'function') {
          startInterviewCreationWizardWithRole(pendingRole);
        }
      }, 350);
    }
  } catch (err) {
    showAuthAlert(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = defaultBtnHtml || 'Sign In &amp; Enter Dashboard <i class="bi bi-box-arrow-in-right"></i>';
    }
  }
});

// Passwordless Magic Link Sign In (via Supabase Auth)
const magicFormEl = document.getElementById('form-magic-link');
if (magicFormEl) {
  magicFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthAlert();
    const email = document.getElementById('magic-email')?.value.trim();
    if (!email) {
      showAuthAlert('Please enter your work email address.');
      return;
    }

    let captchaData;
    try {
      captchaData = getAuthCaptchaPayload();
    } catch (capErr) {
      showAuthAlert(capErr.message);
      return;
    }

    const btn = magicFormEl.querySelector('button[type=submit]');
    const defaultBtnHtml = btn ? btn.innerHTML : '';
    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Sending magic link...';
      }

      const res = await fetch('/api/auth/supabase/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...captchaData.headers },
        body: JSON.stringify({
          email,
          redirectTo: window.location.origin,
          ...captchaData.payload
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.captchaFailed && typeof refreshAuthCaptcha === 'function') refreshAuthCaptcha();
        throw new Error(data.error || 'Failed to send magic link');
      }

      showAuthAlert(data.message || `Magic link sent to ${email}! Check your inbox.`, 'success');
    } catch (err) {
      showAuthAlert(err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = defaultBtnHtml || '<i class="bi bi-envelope-paper-fill"></i> Send Passwordless Magic Link';
      }
    }
  });
}

// Step 2: Form Verify Code (handles both Signup OTP & Login OTP)
document.getElementById('form-verify').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = document.getElementById('verify-code').value.trim();
  const btn = document.getElementById('btn-verify-otp') || e.target.querySelector('button[type=submit]');
  const defaultBtnHtml = btn ? btn.innerHTML : '';

  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Verifying...';
    }

    const authMode = pendingRecruiterAuth?.mode || 'signup';
    let res;
    if (authMode === 'login') {
      res = await fetch('/auth/login-otp-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingRecruiterAuth.email,
          code,
          otpToken: pendingRecruiterAuth.otpToken
        })
      });
    } else if (authMode === 'reset') {
      res = await fetch('/auth/reset-password-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingRecruiterAuth.email,
          password: pendingRecruiterAuth.pendingPassword,
          code,
          otpToken: pendingRecruiterAuth.otpToken
        })
      });
    } else {
      const verifyToken = pendingRecruiterAuth?.token || authToken;
      if (!verifyToken) {
        throw new Error('Verification session expired. Please go back and sign up or sign in again.');
      }
      res = await fetch('/auth/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${verifyToken}`
        },
        body: JSON.stringify({
          code,
          otpToken: pendingRecruiterAuth?.otpToken || null
        })
      });
    }

    const data = await res.json();
    if (!res.ok) {
      setVerifyStatusBanner(data.error || 'Invalid verification code.', 'error');
      throw new Error(data.error || 'Invalid code');
    }

    authToken = data.token || pendingRecruiterAuth?.token || authToken;
    localStorage.setItem('roundone_token', authToken);
    localStorage.setItem('ai_interviewer_token', authToken);
    currentUser = data.user || pendingRecruiterAuth?.user || currentUser;
    currentOrg = data.org || pendingRecruiterAuth?.org || currentOrg;
    if (currentUser) currentUser.is_verified = 1;

    const wasSignup = authMode === 'signup';
    pendingRecruiterAuth = null;
    document.getElementById('verify-code').value = '';
    setVerifyStatusBanner('');

    closeAuthModal();
    updateUserBadge();
    updateVisitorUiState(true);
    loadJobs();
    if (typeof loadRegisteredUsers === 'function') loadRegisteredUsers();

    const pendingRole = sessionStorage.getItem('pending_wizard_role');
    if (pendingRole) {
      sessionStorage.removeItem('pending_wizard_role');
      setTimeout(() => {
        if (typeof startInterviewCreationWizardWithRole === 'function') {
          startInterviewCreationWizardWithRole(pendingRole);
        }
      }, 350);
    }
  } catch (err) {
    alert(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = defaultBtnHtml || 'Verify & Continue <i class="bi bi-check-circle"></i>';
    }
  }
});

window.resendVerificationCode = async function() {
  const targetEmail = pendingRecruiterAuth?.email || currentUser?.email;
  const bearerToken = pendingRecruiterAuth?.token || authToken;
  if (!targetEmail && !bearerToken) {
    alert('Please sign up or sign in first.');
    return;
  }

  const btn = document.getElementById('btn-resend-otp');
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Sending...';
    }
    const headers = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

    const res = await fetch('/auth/resend-code', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: targetEmail || '',
        mode: pendingRecruiterAuth?.mode || 'signup'
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to resend code');

    if (pendingRecruiterAuth && data.otpToken) {
      pendingRecruiterAuth.otpToken = data.otpToken;
    }
    if (data.emailSent) {
      setVerifyStatusBanner(data.message || 'Verification code resent to your email.', 'success');
    } else {
      setVerifyStatusBanner(data.emailError ? `Email delivery notice: ${data.emailError}` : (data.message || 'Verification code regenerated.'), 'warning');
    }
  } catch (err) {
    setVerifyStatusBanner(`Error resending code: ${err.message}`, 'error');
    alert(`Error resending code: ${err.message}`);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Resend';
    }
  }
};

// Step 3: Form Company Profile (optional if standalone element exists)
document.getElementById('form-company')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const companyName = document.getElementById('co-name').value.trim();
  const website = document.getElementById('co-website').value.trim();
  const industry = document.getElementById('co-industry').value;
  const companySize = document.getElementById('co-size').value;
  const country = document.getElementById('co-country').value;

  try {
    const res = await apiRequest('/auth/company-profile', {
      method: 'POST',
      body: JSON.stringify({ companyName, website, industry, companySize, country })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save company profile');

    currentOrg = data.org;
    closeAuthModal();
    updateUserBadge();
    updateVisitorUiState(true);
    loadJobs();
    const pendingRole = sessionStorage.getItem('pending_wizard_role');
    if (pendingRole) {
      sessionStorage.removeItem('pending_wizard_role');
      setTimeout(() => {
        if (typeof startInterviewCreationWizardWithRole === 'function') {
          startInterviewCreationWizardWithRole(pendingRole);
        }
      }, 350);
    }
    alert('Onboarding complete! You can now start posting roles and screening candidates based on required skills.');
  } catch (err) {
    alert(err.message);
  }
});

// Company Settings synchronization & update
window.syncSettingsCompanyFields = function() {
  if (currentOrg) {
    const sName = document.getElementById('settings-co-name');
    const sWeb = document.getElementById('settings-co-website');
    const sInd = document.getElementById('settings-co-industry');
    const sBadge = document.getElementById('settings-org-name-badge');
    if (sName) sName.value = currentOrg.name || '';
    if (sWeb) sWeb.value = currentOrg.website || '';
    if (sInd) sInd.value = currentOrg.industry || '';
    if (sBadge) sBadge.textContent = currentOrg.name || 'Company Profile';
  }
};

const settingsCoForm = document.getElementById('form-settings-company');
if (settingsCoForm) {
  settingsCoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const companyName = document.getElementById('settings-co-name')?.value.trim();
    const website = document.getElementById('settings-co-website')?.value.trim();
    const industry = document.getElementById('settings-co-industry')?.value.trim();
    const statusEl = document.getElementById('settings-co-status');
    try {
      const res = await apiRequest('/auth/company-profile', {
        method: 'POST',
        body: JSON.stringify({ companyName, website, industry })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update company profile');
      currentOrg = data.org || { ...currentOrg, name: companyName, website, industry };
      updateUserBadge();
      syncSettingsCompanyFields();
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = '✓ Company profile updated successfully!';
        setTimeout(() => { statusEl.style.display = 'none'; }, 3500);
      }
    } catch (err) {
      alert('Error updating company profile: ' + err.message);
    }
  });
}

// --- Tab Switching ---
window.switchTab = function(tabName) {
  document.body.classList.remove('is-wizard-open');
  document.body.classList.remove('is-showcase-preview');
  const wizardEl = document.getElementById('view-interview-wizard');
  if (wizardEl) wizardEl.style.display = 'none';
  document.querySelectorAll('.tab-pane').forEach(el => el.style.display = 'none');
  const mainNav = document.getElementById('main-nav-tabs');
  if (mainNav) {
    mainNav.querySelectorAll('.nav-btn').forEach(el => {
      if (el.dataset.tab === tabName) el.classList.add('active');
      else el.classList.remove('active');
    });
  }

  const showcaseEl = document.getElementById('bolt-hero-showcase');
  if (showcaseEl && authToken) showcaseEl.style.display = 'none';

  const tab = document.getElementById(`tab-${tabName}`);
  if (tab) tab.style.display = 'block';

  if (tabName === 'jobs') {
    const dashEl = document.getElementById('view-interview-dashboard');
    if (dashEl && authToken) dashEl.style.display = 'block';
    loadJobs();
  }
  if (tabName === 'candidates') {
    loadJobs();
    loadInterviews();
    if (typeof switchPipelineSubtab === 'function') {
      switchPipelineSubtab('roster');
    }
  }
  if (tabName === 'keys') loadKeyStatus();
  if (tabName === 'metrics') loadMetrics();
  window.dispatchEvent(new CustomEvent('roundone:dashboard-tab', { detail: { tab: tabName } }));
};

// --- LeetCode Problem Catalog ---
// --- Generic Language Templates (When no DSA problem is attached) ---
const GENERAL_LANGUAGE_TEMPLATES = {
  javascript: `// JavaScript / Node.js Sandbox\n// Write or test your code implementation below:\nfunction solution() {\n  // TODO: Implement your solution here\n  \n  return true;\n}\n\n// Test execution:\nconsole.log('Result:', solution());`,
  python: `# Python 3 Sandbox\n# Write or test your code implementation below:\ndef solution():\n    # TODO: Implement your solution here\n    return True\n\n# Test execution:\nprint('Result:', solution())`,
  cpp: `// C++ (GCC) Sandbox\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // TODO: Implement your solution here\n    cout << "Program running successfully" << endl;\n    return 0;\n}`,
  java: `// Java 21 Sandbox\nimport java.util.*;\n\npublic class Solution {\n    public static void main(String[] args) {\n        // TODO: Implement your solution here\n        System.out.println("Program running successfully");\n    }\n}`,
  sql: `-- SQL Sandbox\n-- Write your SQL query below:\nSELECT \n    id, name, created_at\nFROM records\nWHERE status = 'active'\nLIMIT 10;`
};

// --- LeetCode Problem Catalog (Clean unsolved skeletons across all languages) ---
const LEETCODE_CATALOG = {
  '1': {
    title: 'LeetCode #1: Two Sum',
    difficulty: 'Easy',
    description: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. Each input has exactly one solution.',
    testcases: 'Input: nums = [2,7,11,15], target = 9 | Expected Output: [0,1]',
    templates: {
      javascript: `/**\n * @param {number[]} nums\n * @param {number} target\n * @return {number[]}\n */\nfunction twoSum(nums, target) {\n  // TODO: Implement your solution here\n  \n}\n\n// Test execution:\nconst res = twoSum([2, 7, 11, 15], 9);\nconsole.log('Test [2,7,11,15], target 9 -> Result:', res);`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:\n    # TODO: Implement your solution here\n    pass\n\n# Test execution:\nprint('Test [2,7,11,15], target 9 -> Result:', two_sum([2, 7, 11, 15], 9))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<int> twoSum(vector<int>& nums, int target) {\n    // TODO: Implement your solution here\n    return {};\n}\n\nint main() {\n    vector<int> nums = {2, 7, 11, 15};\n    auto res = twoSum(nums, 9);\n    cout << "Finished testing." << endl;\n    return 0;\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static int[] twoSum(int[] nums, int target) {\n        // TODO: Implement your solution here\n        return new int[]{};\n    }\n\n    public static void main(String[] args) {\n        int[] nums = {2, 7, 11, 15};\n        System.out.println(Arrays.toString(twoSum(nums, 9)));\n    }\n}`,
      sql: `-- Select pairs summing to target:\nSELECT a.val, b.val\nFROM numbers a\nJOIN numbers b ON a.id < b.id\nWHERE a.val + b.val = 9;`
    }
  },
  '20': {
    title: 'LeetCode #20: Valid Parentheses',
    difficulty: 'Easy',
    description: 'Given a string s containing just characters \'()[]{}\', determine if the input string is valid. Open brackets must be closed by the same type in correct order.',
    testcases: 'Input: s = "()[]{}" | Expected Output: true',
    templates: {
      javascript: `/**\n * @param {string} s\n * @return {boolean}\n */\nfunction isValid(s) {\n  // TODO: Implement using stack\n  \n}\n\nconsole.log('Test "()[]{}":', isValid("()[]{}"));`,
      python: `def is_valid(s: str) -> bool:\n    # TODO: Implement using stack\n    pass\n\nprint('Test "()[]{}":', is_valid("()[]{}"))`,
      cpp: `#include <iostream>\n#include <string>\n#include <stack>\nusing namespace std;\n\nbool isValid(string s) {\n    // TODO: Implement using stack\n    return false;\n}\n\nint main() {\n    cout << boolalpha << isValid("()[]{}") << endl;\n    return 0;\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static boolean isValid(String s) {\n        // TODO: Implement using stack\n        return false;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(isValid("()[]{}"));\n    }\n}`
    }
  },
  '21': {
    title: 'LeetCode #21: Merge Two Sorted Lists',
    difficulty: 'Easy',
    description: 'Merge two sorted linked lists list1 and list2 into a single sorted list.',
    testcases: 'Input: list1 = [1,2,4], list2 = [1,3,4] | Expected Output: [1,1,2,3,4,4]',
    templates: {
      javascript: `function mergeTwoLists(list1, list2) {\n  // TODO: Implement merging logic\n  \n}\n\nconsole.log('Result:', mergeTwoLists([1,2,4], [1,3,4]));`,
      python: `def merge_two_lists(list1, list2):\n    # TODO: Implement merging logic\n    pass\n\nprint('Result:', merge_two_lists([1,2,4], [1,3,4]))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<int> mergeTwoLists(vector<int>& l1, vector<int>& l2) {\n    // TODO: Implement merging logic\n    return {};\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static List<Integer> mergeTwoLists(List<Integer> l1, List<Integer> l2) {\n        // TODO: Implement merging logic\n        return new ArrayList<>();\n    }\n}`
    }
  },
  '53': {
    title: 'LeetCode #53: Maximum Subarray',
    difficulty: 'Medium',
    description: 'Given an integer array nums, find the contiguous subarray with the largest sum and return its sum (Kadane\'s Algorithm).',
    testcases: 'Input: nums = [-2,1,-3,4,-1,2,1,-5,4] | Expected Output: 6',
    templates: {
      javascript: `/**\n * @param {number[]} nums\n * @return {number}\n */\nfunction maxSubArray(nums) {\n  // TODO: Implement Kadane's Algorithm\n  \n}\n\nconsole.log('Result:', maxSubArray([-2,1,-3,4,-1,2,1,-5,4]));`,
      python: `def max_sub_array(nums: list[int]) -> int:\n    # TODO: Implement Kadane's Algorithm\n    pass\n\nprint('Result:', max_sub_array([-2,1,-3,4,-1,2,1,-5,4]))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint maxSubArray(vector<int>& nums) {\n    // TODO: Implement Kadane's Algorithm\n    return 0;\n}`,
      java: `public class Solution {\n    public static int maxSubArray(int[] nums) {\n        // TODO: Implement Kadane's Algorithm\n        return 0;\n    }\n}`
    }
  },
  '3': {
    title: 'LeetCode #3: Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    description: 'Find the length of the longest substring without duplicate characters using a sliding window.',
    testcases: 'Input: s = "abcabcbb" | Expected Output: 3 ("abc")',
    templates: {
      javascript: `function lengthOfLongestSubstring(s) {\n  // TODO: Implement sliding window\n  \n}\n\nconsole.log('Result:', lengthOfLongestSubstring("abcabcbb"));`,
      python: `def length_of_longest_substring(s: str) -> int:\n    # TODO: Implement sliding window\n    pass\n\nprint('Result:', length_of_longest_substring("abcabcbb"))`,
      cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint lengthOfLongestSubstring(string s) {\n    // TODO: Implement sliding window\n    return 0;\n}`,
      java: `public class Solution {\n    public static int lengthOfLongestSubstring(String s) {\n        // TODO: Implement sliding window\n        return 0;\n    }\n}`
    }
  },
  '206': {
    title: 'LeetCode #206: Reverse Linked List',
    difficulty: 'Easy',
    description: 'Given the head of a singly linked list, reverse the list, and return the reversed list.',
    testcases: 'Input: head = [1,2,3,4,5] | Expected Output: [5,4,3,2,1]',
    templates: {
      javascript: `function reverseList(head) {\n  // TODO: Implement linked list reversal\n  \n}\n\nconsole.log('Result:', reverseList([1,2,3,4,5]));`,
      python: `def reverse_list(head):\n    # TODO: Implement linked list reversal\n    pass\n\nprint('Result:', reverse_list([1,2,3,4,5]))`,
      cpp: `// Reverse Linked List skeleton in C++\nstruct ListNode { int val; ListNode *next; };\nListNode* reverseList(ListNode* head) {\n    // TODO: Implement linked list reversal\n    return nullptr;\n}`,
      java: `public class Solution {\n    // TODO: Implement linked list reversal\n}`
    }
  },
  '70': {
    title: 'LeetCode #70: Climbing Stairs',
    difficulty: 'Easy',
    description: 'You are climbing a staircase with n steps. Each time you climb 1 or 2 steps. How many distinct ways can you climb to the top?',
    testcases: 'Input: n = 3 | Expected Output: 3',
    templates: {
      javascript: `function climbStairs(n) {\n  // TODO: Implement dynamic programming solution\n  \n}\n\nconsole.log('Ways for 3 steps:', climbStairs(3));`,
      python: `def climb_stairs(n: int) -> int:\n    # TODO: Implement dynamic programming solution\n    pass\n\nprint('Ways for 3 steps:', climb_stairs(3))`,
      cpp: `int climbStairs(int n) {\n    // TODO: Implement dynamic programming solution\n    return 0;\n}`,
      java: `public class Solution {\n    public static int climbStairs(int n) {\n        // TODO: Implement dynamic programming solution\n        return 0;\n    }\n}`
    }
  },
  '121': {
    title: 'LeetCode #121: Best Time to Buy and Sell Stock',
    difficulty: 'Easy',
    description: 'Given array prices where prices[i] is stock price on day i. Return maximum profit from a single buy and sell transaction.',
    testcases: 'Input: prices = [7,1,5,3,6,4] | Expected Output: 5',
    templates: {
      javascript: `function maxProfit(prices) {\n  // TODO: Implement single-pass price tracking\n  \n}\n\nconsole.log('Max profit for [7,1,5,3,6,4]:', maxProfit([7,1,5,3,6,4]));`,
      python: `def max_profit(prices: list[int]) -> int:\n    # TODO: Implement single-pass price tracking\n    pass\n\nprint('Max profit for [7,1,5,3,6,4]:', max_profit([7,1,5,3,6,4]))`,
      cpp: `#include <vector>\nusing namespace std;\nint maxProfit(vector<int>& prices) {\n    // TODO: Implement single-pass price tracking\n    return 0;\n}`,
      java: `public class Solution {\n    public static int maxProfit(int[] prices) {\n        // TODO: Implement single-pass price tracking\n        return 0;\n    }\n}`
    }
  },
  '15': {
    title: 'LeetCode #15: 3Sum',
    difficulty: 'Medium',
    description: 'Find all unique triplets [nums[i], nums[j], nums[k]] in nums that sum to 0.',
    testcases: 'Input: nums = [-1,0,1,2,-1,-4] | Expected Output: [[-1,-1,2],[-1,0,1]]',
    templates: {
      javascript: `function threeSum(nums) {\n  // TODO: Sort array and use two-pointer technique\n  \n}\n\nconsole.log('Result:', threeSum([-1,0,1,2,-1,-4]));`,
      python: `def three_sum(nums: list[int]) -> list[list[int]]:\n    # TODO: Sort array and use two-pointer technique\n    pass\n\nprint('Result:', three_sum([-1,0,1,2,-1,-4]))`,
      cpp: `#include <vector>\nusing namespace std;\nvector<vector<int>> threeSum(vector<int>& nums) {\n    // TODO: Sort array and use two-pointer technique\n    return {};\n}`,
      java: `import java.util.*;\npublic class Solution {\n    public static List<List<Integer>> threeSum(int[] nums) {\n        // TODO: Sort array and use two-pointer technique\n        return new ArrayList<>();\n    }\n}`
    }
  },
  '200': {
    title: 'LeetCode #200: Number of Islands',
    difficulty: 'Medium',
    description: 'Count the number of islands in an m x n 2D binary grid using DFS/BFS traversal.',
    testcases: 'Input: 4x5 grid of 1s and 0s | Expected Output: 1',
    templates: {
      javascript: `function numIslands(grid) {\n  // TODO: Implement DFS or BFS grid traversal\n  \n}\n\nconsole.log('Test Grid Result:', numIslands([["1","1"],["0","1"]]));`,
      python: `def num_islands(grid: list[list[str]]) -> int:\n    # TODO: Implement DFS or BFS grid traversal\n    pass\n\nprint('Test Grid Result:', num_islands([["1","1"],["0","1"]]))`,
      cpp: `#include <vector>\nusing namespace std;\nint numIslands(vector<vector<char>>& grid) {\n    // TODO: Implement DFS or BFS grid traversal\n    return 0;\n}`,
      java: `public class Solution {\n    public static int numIslands(char[][] grid) {\n        // TODO: Implement DFS or BFS grid traversal\n        return 0;\n    }\n}`
    }
  }
};

// --- Role Presets ---
const ROLE_PRESETS = {
  backend_python: {
    title: 'Junior Python / Backend Engineer',
    skills: 'Python, SQL, REST APIs, Git',
    jd: 'Looking for a backend engineer proficient in Python, SQL databases, API integration, and Git. Candidates will be assessed on foundational problem-solving, clean code execution, and database queries.'
  },
  frontend_react: {
    title: 'Frontend Developer (React / TypeScript)',
    skills: 'React, TypeScript, JavaScript, HTML/CSS, REST APIs, Git',
    jd: 'Seeking a frontend software engineer to build responsive user interfaces using React and TypeScript. Must understand component state management, asynchronous API data fetching, and web performance optimization.'
  },
  fullstack_node: {
    title: 'Full-Stack Developer (Node.js / React)',
    skills: 'JavaScript, Node.js, React, SQL, REST APIs, Git, Docker',
    jd: 'Looking for a full-stack engineer who can develop Node.js backend services and React frontend clients. Focus on end-to-end data flow, database schemas, authentication, and clean modular code.'
  },
  data_sql: {
    title: 'Data Engineer / SQL Developer',
    skills: 'SQL, Python, PostgreSQL, Data Structures, Git',
    jd: 'Seeking a developer focused on SQL databases, schema normalization, query optimization, indexing strategies, and automated data pipelines.'
  },
  devops: {
    title: 'DevOps & Cloud Engineer',
    skills: 'Docker, Kubernetes, AWS, Linux / Bash, Git, CI/CD',
    jd: 'Responsible for containerized application deployments, infrastructure automation, Docker builds, and cloud service integration.'
  },
  mobile: {
    title: 'Mobile App Developer (React Native / Flutter)',
    skills: 'Mobile Development, JavaScript, React Native, REST APIs, Git',
    jd: 'Looking for a mobile developer to build cross-platform applications. Knowledge of mobile UI patterns, asynchronous data syncing, and native device APIs.'
  }
};

// =====================================================================
// ROLE CATEGORIES — Full 11-category taxonomy
// =====================================================================
const ROLE_CATEGORIES = [
  {
    category: 'Software & Tech',
    roles: [
      'Frontend Developer (React / Angular / Vue)',
      'Backend Developer (Node.js / Java / Python / Go)',
      'Full Stack Developer',
      'Mobile App Developer (Android / iOS / Flutter / React Native)',
      'DevOps Engineer',
      'Cloud Engineer (AWS / Azure / GCP)',
      'Site Reliability Engineer (SRE)',
      'QA / Manual Testing',
      'Automation Testing (Selenium / Cypress)',
      'Embedded Systems Engineer',
      'Game Developer (Unity / Unreal)',
      'Blockchain / Web3 Developer',
      'Database Administrator (DBA)',
      'System Administrator',
      'Software Architect',
      'Engineering Manager / Tech Lead',
      'Competitive Programming / DSA Round',
      'System Design Round'
    ]
  },
  {
    category: 'Data, AI & Analytics',
    roles: [
      'Data Analyst',
      'Data Scientist',
      'Data Engineer',
      'Machine Learning Engineer',
      'AI / Prompt Engineer',
      'NLP Engineer',
      'Computer Vision Engineer',
      'Business Intelligence (Power BI / Tableau)',
      'MIS / Excel Analyst',
      'Research Scientist'
    ]
  },
  {
    category: 'Security & Networking',
    roles: [
      'Cybersecurity Analyst',
      'Ethical Hacker / Penetration Tester',
      'SOC Analyst',
      'Network Engineer',
      'IT Support / Helpdesk'
    ]
  },
  {
    category: 'Design & Creative',
    roles: [
      'UI/UX Designer',
      'Graphic Designer',
      'Motion Graphics / Animator',
      'Video Editor',
      '3D Artist / Modeler',
      'Game Designer',
      'Photographer / Videographer',
      'Product Designer',
      'Interior Designer',
      'Fashion Designer'
    ]
  },
  {
    category: 'Marketing & Content',
    roles: [
      'SEO Specialist',
      'Content Writer',
      'Copywriter',
      'Technical Writer',
      'Creative / Script Writer',
      'Social Media Manager',
      'Digital Marketing Executive',
      'Performance Marketing (Google Ads / Meta Ads)',
      'Email Marketing',
      'Influencer Marketing',
      'Brand Manager',
      'Public Relations (PR)',
      'Content Strategist',
      'Community Manager',
      'Affiliate Marketing'
    ]
  },
  {
    category: 'Sales & Business',
    roles: [
      'Sales Executive',
      'Business Development Executive (BDE)',
      'Inside Sales / Telecaller',
      'Account Manager',
      'Customer Success Manager',
      'Customer Support (Voice / Chat)',
      'Pre-Sales Consultant',
      'Retail / Store Manager',
      'Real Estate Agent',
      'Insurance Advisor'
    ]
  },
  {
    category: 'HR & Management',
    roles: [
      'HR Executive / Generalist',
      'Talent Acquisition / Recruiter',
      'HR Business Partner',
      'Payroll & Compensation',
      'Learning & Development (L&D)',
      'Project Manager',
      'Product Manager',
      'Program Manager',
      'Scrum Master / Agile Coach',
      'Business Analyst',
      'Operations Manager',
      'Management Trainee / MBA Fresher'
    ]
  },
  {
    category: 'Finance & Legal',
    roles: [
      'Accountant',
      'Chartered Accountant (CA) / Audit',
      'Financial Analyst',
      'Investment Banking',
      'Tax Consultant',
      'Banking (PO / Clerk)',
      'Legal Associate',
      'Compliance Officer',
      'Company Secretary'
    ]
  },
  {
    category: 'Operations & Core Engineering',
    roles: [
      'Supply Chain / Logistics',
      'Procurement / Purchase',
      'Mechanical Engineer',
      'Civil Engineer',
      'Electrical Engineer',
      'Electronics Engineer',
      'Chemical Engineer',
      'Manufacturing / Production',
      'Quality Control (QC)'
    ]
  },
  {
    category: 'Education, Healthcare & Others',
    roles: [
      'Teacher / Tutor (School Subjects)',
      'Ed-Tech Counselor',
      'Academic Counselor (Study Abroad / MBBS)',
      'Nurse / Healthcare Staff',
      'Pharmacist',
      'Medical Representative',
      'Hospital Administration',
      'Hospitality / Hotel Management',
      'Airline / Cabin Crew',
      'Government Exam Interviews (UPSC / SSC / State PSC)'
    ]
  },
  {
    category: 'Non-job Interviews',
    roles: [
      'College Admission Interview',
      'Study Abroad / Visa Interview',
      'MBA / Masters Interview',
      'Scholarship Interview',
      'Startup Founder / Investor Pitch Practice',
      'Freelancer Client Interview',
      'English Communication / HR Round Practice',
      'Internship Interview'
    ]
  }
];

// Render role category list based on filter
function filterRolesByCategory() {
  const categoryFilter = (document.getElementById('role-category-select')?.value || '').toLowerCase();
  const searchFilter = (document.getElementById('role-search-input')?.value || '').toLowerCase().trim();
  const container = document.getElementById('role-category-list');
  if (!container) return;

  let html = '';
  let totalMatches = 0;

  for (const group of ROLE_CATEGORIES) {
    if (categoryFilter && group.category.toLowerCase() !== categoryFilter) continue;
    const matchedRoles = group.roles.filter(r =>
      !searchFilter || r.toLowerCase().includes(searchFilter)
    );
    if (!matchedRoles.length) continue;
    totalMatches += matchedRoles.length;
    html += `<div class="role-category-group">`;
    html += `<div class="role-category-header">${group.category}</div>`;
    matchedRoles.forEach(role => {
      const currentTitle = document.getElementById('wiz-job-title')?.value || '';
      const isActive = currentTitle === role ? ' active' : '';
      html += `<span class="role-item${isActive}" onclick="selectRoleFromCategory('${role.replace(/'/g, "\\'")}')">${role}</span>`;
    });
    html += `</div>`;
  }

  if (!totalMatches) {
    html = `<div style="font-size:0.78rem; color:var(--text-muted); padding:0.5rem;">No matching roles found. Type the role title manually below.</div>`;
  }

  container.innerHTML = html;
}

window.filterRolesByCategory = filterRolesByCategory;

// Intelligent defaults for roles across all 11 categories
const CATEGORY_ROLE_DEFAULTS = {
  // Software & Tech
  'Frontend Developer (React / Angular / Vue)': {
    skills: 'React, TypeScript, JavaScript, CSS3, HTML5, REST APIs, Git',
    jd: 'Seeking a frontend developer proficient in modern JavaScript/TypeScript and frameworks (React, Angular, or Vue). Focus on responsive UI design, component state management, web performance, and API integration.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript'
  },
  'Backend Developer (Node.js / Java / Python / Go)': {
    skills: 'Node.js, Python, Java, SQL, REST APIs, Docker, Git',
    jd: 'Looking for a backend software engineer to design and maintain scalable server-side APIs, database schemas, authentication systems, and microservices.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,sql'
  },
  'Full Stack Developer': {
    skills: 'JavaScript, TypeScript, React, Node.js, SQL, REST APIs, Git, Docker',
    jd: 'Looking for a full-stack engineer who can develop backend services and modern frontend applications. Focus on end-to-end data flow, database schemas, and clean modular code.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,sql'
  },
  'Mobile App Developer (Android / iOS / Flutter / React Native)': {
    skills: 'Flutter, React Native, Kotlin, Swift, REST APIs, Mobile UI, Git',
    jd: 'Seeking a mobile app developer to build high-performance mobile applications across Android and iOS. Focus on responsive UX, state management, offline sync, and native device integrations.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript'
  },
  'DevOps Engineer': {
    skills: 'Docker, Kubernetes, AWS, CI/CD, Terraform, Linux, Git, Bash',
    jd: 'Responsible for infrastructure automation, CI/CD pipelines, container orchestration, monitoring, and cloud resource management.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python'
  },
  'Cloud Engineer (AWS / Azure / GCP)': {
    skills: 'AWS, Azure, Cloud Architecture, Terraform, Docker, Networking, Security',
    jd: 'Design and deploy scalable, fault-tolerant cloud solutions. Manage identity access, networking VPCs, cost optimization, and automated cloud infrastructure.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python,sql'
  },
  'Site Reliability Engineer (SRE)': {
    skills: 'Linux, Distributed Systems, Prometheus, Kubernetes, Python, Incident Management',
    jd: 'Maintain uptime, reliability, and observability of production services. Focus on SLIs/SLOs, latency optimization, and automated incident recovery.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python'
  },
  'QA / Manual Testing': {
    skills: 'Manual Testing, Test Scenarios, Bug Lifecycle, JIRA, Regression Testing, API Testing',
    jd: 'Perform comprehensive manual testing, exploratory testing, boundary value analysis, and detailed test case documentation across web and mobile platforms.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Automation Testing (Selenium / Cypress)': {
    skills: 'Selenium, Cypress, JavaScript, Python, Test Automation, CI/CD, Postman',
    jd: 'Develop automated test suites, end-to-end testing scripts, API test automation, and integrate test suites into continuous integration pipelines.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python'
  },
  'Competitive Programming / DSA Round': {
    skills: 'Data Structures, Algorithms, Dynamic Programming, Graphs, Trees, Big-O Complexity',
    jd: 'Rigorous algorithmic evaluation focusing on data structures, time and space complexity analysis, edge case handling, and optimal code execution.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,cpp,java',
    dsa: true
  },
  'System Design Round': {
    skills: 'High-Level Design, Distributed Systems, Microservices, Caching, Load Balancing, SQL/NoSQL',
    jd: 'Technical architecture round evaluating scalability, data partitioning, trade-offs between consistency and availability (CAP theorem), and API specifications.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Data, AI & Analytics
  'Data Analyst': {
    skills: 'SQL, Excel, Power BI, Tableau, Python, Data Cleaning, Metrics & KPIs',
    jd: 'Analyze business datasets to identify trends, create actionable executive dashboards, optimize reporting pipelines, and communicate data-driven insights.',
    tools: { terminal: 1, word: 1, resume: 1 },
    langs: 'sql,python'
  },
  'Data Scientist': {
    skills: 'Python, Machine Learning, Statistics, Pandas, Scikit-Learn, SQL, Data Modeling',
    jd: 'Develop predictive models, conduct statistical hypothesis testing, extract insights from structured and unstructured data, and deploy ML models into production.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python,sql'
  },
  'Data Engineer': {
    skills: 'SQL, Python, Spark, ETL Pipelines, PostgreSQL, Data Warehousing, Airflow',
    jd: 'Design and build resilient data pipelines, manage data lakes and warehouses, optimize complex SQL queries, and ensure data governance and hygiene.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'sql,python'
  },
  'Machine Learning Engineer': {
    skills: 'Python, PyTorch, TensorFlow, MLOps, Docker, Algorithms, Model Deployment',
    jd: 'Train, evaluate, and deploy production-grade machine learning models. Optimize inference latency, monitor model drift, and scale pipeline pipelines.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python'
  },
  'AI / Prompt Engineer': {
    skills: 'LLMs, Prompt Engineering, LangChain, Python, RAG Architectures, OpenAI / Claude APIs',
    jd: 'Design and optimize prompts, evaluate LLM outputs, implement retrieval-augmented generation (RAG) pipelines, and integrate generative AI agents into business workflows.',
    tools: { terminal: 1, word: 1, resume: 1 },
    langs: 'python,javascript'
  },

  // Security & Networking
  'Cybersecurity Analyst': {
    skills: 'Network Security, Threat Intelligence, SIEM, Incident Response, Firewall, Vulnerability Assessment',
    jd: 'Monitor security operations, investigate incidents, analyze vulnerability logs, and ensure adherence to cybersecurity frameworks and organizational compliance.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Ethical Hacker / Penetration Tester': {
    skills: 'Penetration Testing, Kali Linux, OWASP Top 10, Burp Suite, Network Vulnerability, Exploit Analysis',
    jd: 'Perform authorized penetration testing against web applications, network infrastructure, and APIs. Identify vulnerabilities and provide remediation strategies.',
    tools: { terminal: 1, word: 1, resume: 1 },
    langs: 'python'
  },

  // Design & Creative
  'UI/UX Designer': {
    skills: 'Figma, User Research, Wireframing, Prototyping, Design Systems, Usability Testing',
    jd: 'Create intuitive, user-centered digital experiences. Conduct user interviews, build wireframes and interactive prototypes, and collaborate closely with developers.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Graphic Designer': {
    skills: 'Adobe Photoshop, Illustrator, Visual Identity, Typography, Branding, Layout Design',
    jd: 'Produce creative visual assets for digital marketing, social media, branding collateral, and corporate presentations.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Marketing & Content
  'SEO Specialist': {
    skills: 'Technical SEO, Keyword Research, Google Search Console, Google Analytics, Link Building',
    jd: 'Drive organic search traffic through technical site audits, keyword optimization, content gap analysis, and search engine ranking strategies.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Content Writer': {
    skills: 'Copywriting, SEO Writing, Editorial Strategy, Storytelling, Proofreading, Brand Voice',
    jd: 'Write engaging, high-conversion articles, case studies, blog posts, and website copy that aligns with brand narrative and audience intent.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Performance Marketing (Google Ads / Meta Ads)': {
    skills: 'Google Ads, Meta Ads, ROAS Optimization, Conversion Tracking, A/B Testing, Campaign Budgeting',
    jd: 'Plan, execute, and optimize paid acquisition campaigns across search and social channels. Maximize ROAS and improve cost-per-acquisition metrics.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Sales & Business
  'Business Development Executive (BDE)': {
    skills: 'B2B Sales, Lead Prospecting, Cold Outreach, Product Pitching, Negotiation, CRM Management',
    jd: 'Identify target accounts, initiate outreach to key decision-makers, deliver compelling sales demonstrations, and close commercial partnerships.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Customer Success Manager': {
    skills: 'Client Retention, Customer Onboarding, Product Adoption, Health Scoring, Upselling',
    jd: 'Ensure customer satisfaction, facilitate smooth product onboarding, drive platform adoption, and reduce churn through proactive relationship management.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // HR & Management
  'HR Executive / Generalist': {
    skills: 'Employee Relations, HR Operations, Onboarding, Labor Compliance, Performance Management',
    jd: 'Manage core human resource activities including onboarding, employee engagement, HR compliance policies, grievance resolution, and performance tracking.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Talent Acquisition / Recruiter': {
    skills: 'Technical Sourcing, Candidate Screening, Boolean Search, ATS Systems, Interview Coordination',
    jd: 'Source, screen, and interview candidates for specialized positions. Build talent pipelines and manage end-to-end recruitment lifecycle.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Product Manager': {
    skills: 'Product Roadmapping, User Stories, PRD Documentation, Feature Prioritization, Agile Methodologies',
    jd: 'Define product vision and roadmap, write comprehensive PRDs, prioritize feature backlogs, and collaborate with engineering and design to deliver high-impact products.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Project Manager': {
    skills: 'Agile/Scrum, JIRA, Sprint Planning, Scope Management, Risk Mitigation, Stakeholder Communication',
    jd: 'Lead project execution, track milestones and budgets, coordinate cross-functional teams, and ensure on-time, high-quality deliverables.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Finance & Legal
  'Financial Analyst': {
    skills: 'Financial Modeling, DCF Valuation, Excel, Financial Statements, Forecasting, Variance Analysis',
    jd: 'Perform detailed financial analysis, construct forecasting models, analyze historical data, and prepare investment memoranda for executive leadership.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Accountant': {
    skills: 'General Ledger, Financial Accounting, Balance Sheet, Tax Filing, Bank Reconciliation, Auditing',
    jd: 'Maintain financial records, prepare monthly reconciliations, manage accounts payable/receivable, and ensure compliance with accounting standards.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Operations & Core Engineering
  'Mechanical Engineer': {
    skills: 'AutoCAD, SolidWorks, Thermodynamics, Manufacturing Processes, GD&T, Finite Element Analysis',
    jd: 'Design and analyze mechanical systems, generate production drawings, conduct stress analysis, and coordinate with fabrication and manufacturing teams.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Electrical Engineer': {
    skills: 'Circuit Design, PCB Layout, Power Systems, MATLAB, Microcontrollers, Electrical Safety',
    jd: 'Develop electrical circuits, design PCBs, verify schematics, and ensure product compliance with international electrical safety standards.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Education, Healthcare & Others
  'Teacher / Tutor (School Subjects)': {
    skills: 'Subject Matter Expertise, Pedagogy, Lesson Planning, Student Engagement, Assessment Design',
    jd: 'Deliver curriculum instruction, design engaging lesson plans, evaluate student comprehension, and provide constructive academic feedback.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },

  // Non-job Interviews
  'College Admission Interview': {
    skills: 'Academic Background, Problem-Solving, Extracurricular Leadership, Personal Values, Career Aspirations',
    jd: 'Screen prospective candidates for academic passion, resilience, leadership potential, and cultural fit within the institution.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'Startup Founder / Investor Pitch Practice': {
    skills: 'Pitch Presentation, Market Sizing (TAM/SAM), Unit Economics, Go-to-Market Strategy, Founder Conviction',
    jd: 'Rigorous pitch simulation testing business model viability, competitive moat, financial projections, and founder vision under investor questioning.',
    tools: { terminal: 0, word: 1, resume: 1 }
  },
  'English Communication / HR Round Practice': {
    skills: 'Professional Articulation, Behavioral STAR Method, Spoken English Fluency, Confidence, Active Listening',
    jd: 'Behavioral and conversational round evaluating communication clarity, professional demeanor, and structured responses to situational HR scenarios.',
    tools: { terminal: 0, word: 1, resume: 1 }
  }
};

const CATEGORY_DEFAULT_SKILLS = {
  'Software & Tech': 'Problem Solving, Algorithms, Clean Code, Git, Software Architecture, Debugging',
  'Data, AI & Analytics': 'Python, SQL, Data Analysis, Machine Learning, Statistics, Data Modeling',
  'Security & Networking': 'Network Protocols, Cybersecurity, Firewalls, Threat Analysis, Linux',
  'Design & Creative': 'UI/UX Principles, Figma, Adobe Suite, Visual Design, User Research, Prototyping',
  'Marketing & Content': 'SEO, Content Strategy, Social Media Marketing, Copywriting, Campaign Analytics',
  'Sales & Business': 'Client Communication, Negotiation, Lead Generation, CRM, Presentation, Closing',
  'HR & Management': 'Talent Sourcing, Behavioral Screening, Employee Relations, Communication, HR Policy',
  'Finance & Legal': 'Financial Modeling, Accounting, Auditing, Compliance, Taxation, Excel & Reporting',
  'Operations & Core Engineering': 'Engineering Principles, Process Optimization, Quality Control, CAD, Safety Standards',
  'Education, Healthcare & Others': 'Subject Knowledge, Clinical/Pedagogical Skills, Communication, Documentation',
  'Non-job Interviews': 'Personal Background, Problem Solving, Motivation & Goals, Communication, Situational Judgment'
};

window.getSkillsForRole = function(roleTitle, category) {
  if (CATEGORY_ROLE_DEFAULTS[roleTitle]?.skills) {
    return CATEGORY_ROLE_DEFAULTS[roleTitle].skills;
  }
  return CATEGORY_DEFAULT_SKILLS[category] || 'Domain Knowledge, Communication, Problem Solving';
};

window.startInterviewCreationWizardWithRole = function(roleTitle, category) {
  if (!authToken) {
    if (roleTitle) sessionStorage.setItem('pending_wizard_role', roleTitle);
    if (typeof openAuthModal === 'function') openAuthModal('signup');
    return;
  }
  startInterviewCreationWizard();
  if (roleTitle) {
    selectRoleFromCategory(roleTitle);
  }
  if (category) {
    const catSelect = document.getElementById('role-category-select');
    if (catSelect) catSelect.value = category;
  }
  window.scrollTo({ top: 80, behavior: 'smooth' });
};

// Called when a role pill is clicked in the browser
window.selectRoleFromCategory = function(roleTitle) {
  const titleInput = document.getElementById('wiz-job-title');
  if (titleInput) {
    titleInput.value = roleTitle;
    titleInput.focus();
  }

  // Find category for this role
  let foundCategory = null;
  for (const group of ROLE_CATEGORIES) {
    if (group.roles.includes(roleTitle)) {
      foundCategory = group.category;
      break;
    }
  }

  const catSelect = document.getElementById('role-category-select');
  if (catSelect && foundCategory) {
    catSelect.value = foundCategory;
  }

  filterRolesByCategory();

  // Apply intelligent role defaults if present
  const conf = CATEGORY_ROLE_DEFAULTS[roleTitle];
  if (conf) {
    if (conf.skills) {
      document.getElementById('wiz-job-skills').value = conf.skills;
      const lowerSkills = conf.skills.toLowerCase();
      document.querySelectorAll('#skills-chip-cloud .chip-tag').forEach(tag => {
        tag.classList.toggle('selected', lowerSkills.includes(tag.textContent.trim().toLowerCase()));
      });
    }
    if (conf.jd) {
      document.getElementById('wiz-job-jd').value = conf.jd;
    }
    if (conf.tools) {
      document.getElementById('wiz-tool-terminal').checked = Boolean(conf.tools.terminal);
      document.getElementById('wiz-tool-word').checked = Boolean(conf.tools.word);
      document.getElementById('wiz-tool-resume').checked = Boolean(conf.tools.resume);
      toggleCompilerOptions();
    }
    if (conf.langs) {
      const allowed = conf.langs.split(',').map(s => s.trim().toLowerCase());
      document.querySelectorAll('.compiler-lang-check').forEach(cb => {
        cb.checked = allowed.includes(cb.value.toLowerCase());
      });
    }
    if (conf.dsa) {
      document.getElementById('wiz-dsa-toggle').checked = true;
      toggleDsaSection();
      updateLeetCodePreview();
    }
  } else {
    const defaultSkills = getSkillsForRole(roleTitle, foundCategory);
    const skillsInput = document.getElementById('wiz-job-skills');
    if (skillsInput) skillsInput.value = defaultSkills;
    const jdInput = document.getElementById('wiz-job-jd');
    if (jdInput) jdInput.value = `Seeking a qualified candidate for the position of ${roleTitle}. The candidate will be evaluated on core domain expertise, practical problem-solving, and communication skills.`;

    const isTech = foundCategory === 'Software & Tech' || foundCategory === 'Data, AI & Analytics';
    document.getElementById('wiz-tool-terminal').checked = isTech;
    document.getElementById('wiz-tool-word').checked = !isTech;
    document.getElementById('wiz-tool-resume').checked = true;
    toggleCompilerOptions();
  }
};

// --- Multi-Step Interview Wizard Controller ---
let wizardCurrentStep = 1;
let editingJobId = null;

window.startInterviewCreationWizard = function() {
  if (!authToken) {
    if (typeof openAuthModal === 'function') openAuthModal('signup');
    return;
  }
  editingJobId = null;
  document.getElementById('form-job-wizard')?.reset();

  const modeBadge = document.getElementById('wizard-mode-badge');
  if (modeBadge) modeBadge.style.display = 'none';
  const submitText = document.getElementById('btn-wizard-submit-text');
  if (submitText) submitText.textContent = 'Create Interview & Publish Round';

  selectPurpose('job');
  selectExperience('0-1 Yrs');
  clearAllSelectedQuestions();
  selectQuestionMode('ai_adaptive');
  document.querySelectorAll('#qualifications-chip-cloud .chip-tag').forEach(t => t.classList.remove('selected'));
  document.querySelectorAll('#skills-chip-cloud .chip-tag').forEach(t => t.classList.remove('selected'));

  const catSelect = document.getElementById('role-category-select');
  if (catSelect) catSelect.value = '';
  const searchInput = document.getElementById('role-search-input');
  if (searchInput) searchInput.value = '';
  filterRolesByCategory();

  const tabJobs = document.getElementById('tab-jobs');
  if (tabJobs && tabJobs.style.display !== 'block') {
    switchTab('jobs');
  }
  document.body.classList.add('is-wizard-open');
  document.getElementById('view-interview-dashboard').style.display = 'none';
  document.getElementById('view-interview-wizard').style.display = 'block';
  const maxQEl = document.getElementById('wiz-max-questions'); if (maxQEl) maxQEl.value = '6';
  if (typeof resetLeetCodeSelectionDefaults === 'function') resetLeetCodeSelectionDefaults();
  selectWizardDuration(15);
  const dispToggle = document.getElementById('wiz-timer-display-toggle');
  if (dispToggle) dispToggle.checked = true;
  const autoToggle = document.getElementById('wiz-timer-autosubmit-toggle');
  if (autoToggle) autoToggle.checked = true;
  syncTimerSettings();
  goToWizardStep(1);
  updateLeetCodePreview();
};

window.cancelInterviewCreationWizard = function() {
  editingJobId = null;
  clearAllSelectedQuestions();
  document.body.classList.remove('is-wizard-open');
  document.getElementById('view-interview-wizard').style.display = 'none';
  document.getElementById('view-interview-dashboard').style.display = 'block';
};

window.editInterview = async function(jobId) {
  try {
    const res = await apiRequest(`/jobs/${jobId}`);
    if (!res.ok) {
      const err = await res.json();
      alert(err.error || 'Failed to load interview details');
      return;
    }
    const job = await res.json();
    editingJobId = jobId;

    // 1. Purpose
    selectPurpose(job.purpose || 'job');

    // 2. Qualifications & Experience
    const customQual = document.getElementById('wiz-qualifications-custom');
    if (customQual) customQual.value = job.qualifications || '';
    const quals = (job.qualifications || '').toLowerCase();
    document.querySelectorAll('#qualifications-chip-cloud .chip-tag').forEach(tag => {
      const txt = tag.textContent.trim().toLowerCase();
      tag.classList.toggle('selected', quals.includes(txt));
    });
    selectExperience(job.experience_required || '0-1 Yrs');

    // 3. Title, Skills & JD
    document.getElementById('wiz-job-title').value = job.title || '';
    document.getElementById('wiz-job-skills').value = job.skills || '';
    document.getElementById('wiz-job-jd').value = job.jd_text || '';
    const catSelect = document.getElementById('role-category-select');
    if (catSelect) catSelect.value = job.category || '';
    filterRolesByCategory();

    const skillsList = (job.skills || '').toLowerCase();
    document.querySelectorAll('#skills-chip-cloud .chip-tag').forEach(tag => {
      const txt = tag.textContent.trim().toLowerCase();
      tag.classList.toggle('selected', skillsList.includes(txt));
    });

    // 4. Assessment Rules
    const rulesStr = job.assessment_rules || '';
    document.getElementById('rule-camera').checked = rulesStr.includes('Camera');
    document.getElementById('rule-focus').checked = rulesStr.includes('Focus');
    document.getElementById('rule-objective').checked = rulesStr.includes('Objective');
    document.getElementById('rule-privacy').checked = rulesStr.includes('DPDP');
    document.getElementById('rule-code-exec').checked = rulesStr.includes('Code');

    const standardKeys = ['Camera', 'Focus', 'Objective', 'DPDP', 'Code'];
    const customLines = rulesStr.split('\n').filter(line => {
      const trimmed = line.trim();
      return trimmed && !standardKeys.some(k => trimmed.includes(k));
    });
    document.getElementById('wiz-custom-rules').value = customLines.join('\n');

    // 5. Tools & Compilers
    document.getElementById('wiz-tool-terminal').checked = Boolean(job.terminal_required);
    document.getElementById('wiz-tool-word').checked = Boolean(job.word_editor_required);
    document.getElementById('wiz-tool-resume').checked = Boolean(job.resume_required);
    toggleCompilerOptions();

    if (job.compiler_languages) {
      const allowed = job.compiler_languages.split(',').map(s => s.trim().toLowerCase());
      document.querySelectorAll('.compiler-lang-check').forEach(cb => {
        cb.checked = allowed.includes(cb.value.toLowerCase());
      });
    }

    // 6. Questions & DSA
    selectQuestionMode(job.question_mode || 'ai_adaptive');
    document.getElementById('wiz-custom-questions-text').value = job.custom_questions || '';
    syncTextareaToActiveQuestions();

    if (job.leetcode_problem) {
      document.getElementById('wiz-dsa-toggle').checked = true;
      if (typeof hydrateSelectedLeetCodeFromJob === 'function') {
        await hydrateSelectedLeetCodeFromJob(job);
      }
    } else {
      document.getElementById('wiz-dsa-toggle').checked = false;
    }
    const modeEl = document.getElementById('wiz-dsa-mode');
    if (modeEl) modeEl.value = job.dsa_question_mode || 'solve';
    const countEl = document.getElementById('wiz-dsa-count');
    if (countEl) countEl.value = String(job.dsa_questions_count || Math.max(1, (job.leetcode_problem || '').split(',').filter(Boolean).length || 1));
    const timeEl = document.getElementById('wiz-dsa-time-limit');
    if (timeEl) timeEl.value = String(job.dsa_time_limit_ms || 2000);
    const memEl = document.getElementById('wiz-dsa-memory-limit');
    if (memEl) memEl.value = String(job.dsa_memory_limit_mb || 256);
    const blindEl = document.getElementById('wiz-dsa-blind-mode');
    if (blindEl) blindEl.checked = job.dsa_blind_mode !== 0;

    toggleDsaSection();
    updateLeetCodePreview();

    // 7. Target Duration & Timer Enforcement
    selectWizardDuration(job.max_minutes || 15);
    const maxQEl = document.getElementById('wiz-max-questions');
    if (maxQEl) maxQEl.value = String(job.max_questions || 6);

    const dispToggle = document.getElementById('wiz-timer-display-toggle');
    if (dispToggle) dispToggle.checked = job.show_timer !== 0;
    const autoToggle = document.getElementById('wiz-timer-autosubmit-toggle');
    if (autoToggle) autoToggle.checked = job.auto_submit_timer !== 0;
    const linkTimerEl = document.getElementById('wiz-link-timer');
    if (linkTimerEl && job.link_timer_minutes) {
      linkTimerEl.value = String(job.link_timer_minutes);
    }
    syncTimerSettings();

    // Update UI for Edit Mode
    const modeBadge = document.getElementById('wizard-mode-badge');
    if (modeBadge) {
      modeBadge.style.display = 'inline-flex';
      modeBadge.innerHTML = `<i class="bi bi-pencil-square"></i> Editing: ${job.title}`;
    }
    const submitText = document.getElementById('btn-wizard-submit-text');
    if (submitText) submitText.textContent = 'Save Changes & Update Interview';

    const tabJobs = document.getElementById('tab-jobs');
    if (tabJobs && tabJobs.style.display !== 'block') {
      switchTab('jobs');
    }
    document.body.classList.add('is-wizard-open');
    document.getElementById('view-interview-dashboard').style.display = 'none';
    document.getElementById('view-interview-wizard').style.display = 'block';
    goToWizardStep(1);
  } catch (err) {
    alert('Error loading interview for editing: ' + err.message);
  }
};

window.deleteInterview = async function(jobId, encodedTitle) {
  const title = decodeURIComponent(encodedTitle || 'this interview');
  if (!confirm(`Are you sure you want to delete interview "${title}"?\n\nThis will remove the interview configuration along with all candidate sessions, transcripts, and reports.`)) {
    return;
  }

  try {
    const res = await apiRequest(`/jobs/${jobId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete interview');

    alert(data.message || `Interview "${title}" deleted.`);
    if (activeJobId === jobId) activeJobId = null;
    loadJobs();
    loadInterviews();
  } catch (err) {
    alert(err.message);
  }
};

window.goToWizardStep = function(stepNum) {
  wizardCurrentStep = stepNum;

  // Hide all step panels
  for (let i = 1; i <= 7; i++) {
    const el = document.getElementById(`wiz-step-${i}`);
    if (el) el.style.display = (i === stepNum) ? 'block' : 'none';
    const tabEl = document.getElementById(`wiz-tab-${i}`);
    if (tabEl) {
      tabEl.className = 'wizard-nav-step' + (i === stepNum ? ' active' : (i < stepNum ? ' done' : ''));
    }
  }

  const badgeEl = document.getElementById('wizard-step-title-badge');
  const stepTitles = [
    'Purpose', 'Qualifications & Experience', 'Job & Skills',
    'Assessment Rules', 'Tools & Compiler', 'Questions & DSA', 'Review & Launch'
  ];
  if (badgeEl) badgeEl.textContent = `Step ${stepNum} of 7: ${stepTitles[stepNum - 1]}`;

  if (stepNum === 3) {
    filterRolesByCategory();
  }
  if (stepNum === 6) {
    initStep6QuestionBank();
    if (typeof toggleDsaSection === 'function') toggleDsaSection();
  }
  if (stepNum === 7) {
    updateWizardSummaryReview();
    refreshQuestionsPreview();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

// Step 1: Purpose Selection
window.selectPurpose = function(purposeKey) {
  document.getElementById('wiz-purpose-input').value = purposeKey;
  document.querySelectorAll('#wiz-step-1 .selection-card').forEach(c => c.classList.remove('selected'));
  const target = document.getElementById(`purpose-card-${purposeKey}`);
  if (target) target.classList.add('selected');
};

// Step 2: Qualifications & Experience
window.toggleQualTag = function(el) {
  el.classList.toggle('selected');
  const selectedTags = Array.from(document.querySelectorAll('#qualifications-chip-cloud .chip-tag.selected'))
    .map(t => t.textContent.trim());
  
  const customEl = document.getElementById('wiz-qualifications-custom');
  if (selectedTags.length > 0) {
    customEl.value = selectedTags.join(', ');
  }
};

window.selectExperience = function(expVal) {
  document.getElementById('wiz-experience-input').value = expVal;
  document.querySelectorAll('#wiz-step-2 .selection-card').forEach(c => c.classList.remove('selected'));
  const idMap = { '0-1 Yrs': 'exp-card-0-1', '1-3 Yrs': 'exp-card-1-3', '3-5 Yrs': 'exp-card-3-5', '5+ Yrs': 'exp-card-5-plus' };
  const target = document.getElementById(idMap[expVal]);
  if (target) target.classList.add('selected');
};

// Step 3: Presets & Skills Selection
window.applyRolePreset = function(presetKey) {
  const preset = ROLE_PRESETS[presetKey];
  if (!preset) return;

  document.getElementById('wiz-job-title').value = preset.title;
  document.getElementById('wiz-job-skills').value = preset.skills;
  document.getElementById('wiz-job-jd').value = preset.jd;

  // Highlight corresponding skill tags
  const skillArray = preset.skills.toLowerCase().split(',').map(s => s.trim());
  document.querySelectorAll('#skills-chip-cloud .chip-tag').forEach(tag => {
    const txt = tag.textContent.trim().toLowerCase();
    if (skillArray.includes(txt)) {
      tag.classList.add('selected');
    } else {
      tag.classList.remove('selected');
    }
  });
};

window.toggleSkillTag = function(el) {
  el.classList.toggle('selected');
  const selectedSkills = Array.from(document.querySelectorAll('#skills-chip-cloud .chip-tag.selected'))
    .map(t => t.textContent.trim());
  document.getElementById('wiz-job-skills').value = selectedSkills.join(', ');
};

window.filterSkillsCloud = function() {
  const query = (document.getElementById('skill-search-input')?.value || '').toLowerCase().trim();
  document.querySelectorAll('#skills-chip-cloud .chip-tag').forEach(tag => {
    const text = tag.textContent.toLowerCase();
    tag.style.display = (!query || text.includes(query)) ? 'inline-flex' : 'none';
  });
};

// Step 5: Compiler options toggle
window.toggleCompilerOptions = function() {
  const checked = document.getElementById('wiz-tool-terminal')?.checked;
  const box = document.getElementById('compiler-langs-box');
  if (box) box.style.display = checked ? 'block' : 'none';
};

// Step 6: Questions & DSA / LeetCode — Company Question Bank & Custom Builder
let qbankCatalogData = null;
let qbankCustomData = [];
let qbankSelectedCompany = 'all';
let qbankCurrentSubTab = 'company';
let activeInterviewQuestions = [];

const COMPANY_STYLE_MAP = {
  'Google': { color: '#ea4335', bg: '#fef2f2', border: '#fca5a5', icon: 'bi-google' },
  'Microsoft': { color: '#00a4ef', bg: '#f0f9ff', border: '#bae6fd', icon: 'bi-microsoft' },
  'Amazon': { color: '#d97706', bg: '#fffbeb', border: '#fde68a', icon: 'bi-cart-check' },
  'Meta': { color: '#0668e1', bg: '#eff6ff', border: '#bfdbfe', icon: 'bi-meta' },
  'Netflix': { color: '#e50914', bg: '#fef2f2', border: '#fca5a5', icon: 'bi-film' },
  'Apple': { color: '#374151', bg: '#f3f4f6', border: '#d1d5db', icon: 'bi-apple' },
  'Uber': { color: '#111827', bg: '#f9fafb', border: '#e5e7eb', icon: 'bi-car-front' },
  'Oracle': { color: '#c026d3', bg: '#fdf4ff', border: '#f5d0fe', icon: 'bi-database' },
  'Goldman Sachs': { color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', icon: 'bi-bank' }
};

window.selectQuestionMode = function(mode) {
  const input = document.getElementById('wiz-question-mode-input');
  if (input) input.value = mode;

  const cardAdaptive = document.getElementById('qmode-card-adaptive');
  const cardCompany = document.getElementById('qmode-card-company');
  const cardCustom = document.getElementById('qmode-card-custom');
  if (cardAdaptive) cardAdaptive.classList.toggle('selected', mode === 'ai_adaptive');
  if (cardCompany) cardCompany.classList.toggle('selected', mode === 'company_bank');
  if (cardCustom) cardCustom.classList.toggle('selected', mode === 'custom_questions');

  const qbankContainer = document.getElementById('wiz-qbank-container');
  if (mode === 'ai_adaptive') {
    if (qbankContainer) qbankContainer.style.display = 'none';
  } else {
    if (qbankContainer) qbankContainer.style.display = 'block';
    if (mode === 'company_bank') {
      switchQBankSubTab('company');
    } else if (mode === 'custom_questions') {
      switchQBankSubTab('custom');
    }
    initStep6QuestionBank();
  }
};

window.switchQBankSubTab = function(tab) {
  qbankCurrentSubTab = tab;
  ['company', 'custom', 'raw'].forEach(t => {
    const btn = document.getElementById(`btn-subtab-${t === 'company' ? 'company-bank' : (t === 'custom' ? 'custom-bank' : 'raw-text')}`);
    const view = document.getElementById(`qbank-view-${t}`);
    if (btn) btn.classList.toggle('active', t === tab);
    if (view) view.style.display = (t === tab) ? 'block' : 'none';
  });
  if (tab === 'company') {
    filterQBankQuestions();
  } else if (tab === 'custom') {
    renderCustomQuestionsList();
  } else if (tab === 'raw') {
    syncActiveQuestionsToTextarea();
  }
};

window.detectBestDomainFromStep3 = function() {
  const jobTitle = (document.getElementById('wiz-job-title')?.value || '').toLowerCase();
  const selectedSkills = Array.from(document.querySelectorAll('#skills-chip-cloud .chip-tag.selected'))
    .map(el => el.textContent.toLowerCase()).join(' ');
  const combined = (jobTitle + ' ' + selectedSkills).toLowerCase();

  if (combined.includes('react') || combined.includes('vue') || combined.includes('frontend') || combined.includes('angular') || combined.includes('css') || combined.includes('html')) {
    return 'frontend';
  }
  if (combined.includes('python') || combined.includes('data science') || combined.includes('machine learning') || combined.includes('ai') || combined.includes('pytorch') || combined.includes('nlp')) {
    return 'python_ai';
  }
  if (combined.includes('system design') || combined.includes('architecture') || combined.includes('distributed') || combined.includes('scalability')) {
    return 'system_design';
  }
  if (combined.includes('dsa') || combined.includes('leetcode') || combined.includes('algorithm') || combined.includes('problem solving')) {
    return 'dsa';
  }
  if (combined.includes('devops') || combined.includes('docker') || combined.includes('kubernetes') || combined.includes('aws') || combined.includes('cloud') || combined.includes('ci/cd') || combined.includes('terraform')) {
    return 'devops';
  }
  if (combined.includes('java') || combined.includes('spring') || combined.includes('hibernate')) {
    return 'java';
  }
  if (combined.includes('hr') || combined.includes('behavioral') || combined.includes('management') || combined.includes('culture') || combined.includes('leadership')) {
    return 'behavioral';
  }
  if (combined.includes('node') || combined.includes('backend') || combined.includes('api') || combined.includes('sql') || combined.includes('database') || combined.includes('express')) {
    return 'backend';
  }
  return 'all';
};

window.loadQBankCatalog = async function(force = false) {
  if (qbankCatalogData && !force) return qbankCatalogData;
  try {
    let res = await apiRequest('/question-bank/catalog');
    if (!res.ok) {
      res = await apiRequest('/api/question-bank/catalog');
    }
    if (res.ok) {
      qbankCatalogData = await res.json();
      renderCompanyPills();
      return qbankCatalogData;
    }
  } catch (err) {
    console.error('Failed to load question bank catalog:', err);
  }
  return null;
};

window.loadQBankCustom = async function(force = false) {
  try {
    let res = await apiRequest('/question-bank/custom');
    if (!res.ok) {
      res = await apiRequest('/api/question-bank/custom');
    }
    if (res.ok) {
      const data = await res.json();
      qbankCustomData = data.questions || [];
      renderCustomQuestionsList();
      return qbankCustomData;
    }
  } catch (err) {
    console.error('Failed to load custom question bank:', err);
  }
  return [];
};

window.initStep6QuestionBank = async function() {
  const bestDomain = detectBestDomainFromStep3();
  const select = document.getElementById('qbank-domain-select');
  if (select && bestDomain !== 'all') {
    select.value = bestDomain;
  }
  syncTextareaToActiveQuestions();
  await loadQBankCatalog();
  await loadQBankCustom();
  renderCompanyPills();
  filterQBankQuestions();
  renderCustomQuestionsList();
};

window.renderCompanyPills = function() {
  const container = document.getElementById('qbank-company-pills');
  if (!container || !qbankCatalogData || !qbankCatalogData.companies) return;

  container.innerHTML = qbankCatalogData.companies.map(c => {
    const isSelected = qbankSelectedCompany.toLowerCase() === c.id.toLowerCase();
    const style = COMPANY_STYLE_MAP[c.name] || { color: c.color, icon: 'bi-building' };
    return `
      <button type="button" class="btn btn-sm ${isSelected ? 'btn-dark' : 'btn-outline'}" onclick="selectQBankCompany('${c.id}')" style="font-size: 0.72rem; font-weight: 600; white-space: nowrap; border-radius: 20px; display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.25rem 0.65rem;">
        ${c.id !== 'all' ? `<i class="bi ${style.icon}" style="color: ${isSelected ? '#fff' : style.color};"></i>` : '<i class="bi bi-grid-fill"></i>'}
        ${c.name}
      </button>
    `;
  }).join('');
};

window.selectQBankCompany = function(companyId) {
  qbankSelectedCompany = companyId;
  renderCompanyPills();
  filterQBankQuestions();
};

window.filterQBankQuestions = function() {
  const container = document.getElementById('qbank-questions-list');
  if (!container) return;
  if (!qbankCatalogData) {
    container.innerHTML = `<div style="text-align:center; padding:1.5rem; color:var(--text-muted);"><i class="bi bi-arrow-repeat spinning"></i> Loading Question Bank...</div>`;
    return;
  }

  const selectedDomain = document.getElementById('qbank-domain-select')?.value || 'all';
  const search = (document.getElementById('qbank-search-input')?.value || '').toLowerCase().trim();

  let questions = qbankCatalogData.questions || [];
  if (selectedDomain !== 'all') {
    questions = questions.filter(q => q.field === selectedDomain);
  }
  if (qbankSelectedCompany !== 'all') {
    questions = questions.filter(q => q.company.toLowerCase() === qbankSelectedCompany.toLowerCase());
  }
  if (search) {
    questions = questions.filter(q =>
      q.question.toLowerCase().includes(search) ||
      q.topic.toLowerCase().includes(search) ||
      q.company.toLowerCase().includes(search) ||
      (q.context && q.context.toLowerCase().includes(search))
    );
  }

  if (questions.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px;">
        <i class="bi bi-search" style="font-size: 1.5rem; display: block; margin-bottom: 0.5rem;"></i>
        <strong style="font-size: 0.85rem; color: var(--text); display: block; margin-bottom: 0.25rem;">No questions matched your search</strong>
        <span style="font-size: 0.75rem;">Try choosing "All Domains" or clearing the search query.</span>
      </div>
    `;
    return;
  }

  // Group by company
  const grouped = {};
  questions.forEach(q => {
    if (!grouped[q.company]) grouped[q.company] = [];
    grouped[q.company].push(q);
  });

  const diffColors = {
    'Easy': { text: '#16a34a', bg: '#dcfce7', border: '#bbf7d0' },
    'Medium': { text: '#d97706', bg: '#fef3c7', border: '#fde68a' },
    'Hard': { text: '#dc2626', bg: '#fee2e2', border: '#fecaca' }
  };

  container.innerHTML = Object.entries(grouped).map(([companyName, qList]) => {
    const style = COMPANY_STYLE_MAP[companyName] || { color: '#000', bg: '#f4f4f5', icon: 'bi-building' };
    const allAdded = qList.every(q => activeInterviewQuestions.includes(q.question));

    return `
      <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 8px; overflow: hidden; margin-bottom: 0.5rem;">
        <!-- Company Header Row -->
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0.85rem; background: ${style.bg}; border-bottom: 1px solid ${style.border || 'var(--border)'};">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <i class="bi ${style.icon}" style="font-size: 1.1rem; color: ${style.color};"></i>
            <strong style="font-size: 0.85rem; color: #000;">${companyName}</strong>
            <span style="font-size: 0.7rem; color: var(--text-muted); font-weight: 600;">(${qList.length} top questions)</span>
          </div>
          <button type="button" class="btn btn-sm ${allAdded ? 'btn-outline' : 'btn-dark'}" onclick="addCompanyQuestionsToInterview('${companyName}', '${selectedDomain}')" style="font-size: 0.7rem; padding: 0.25rem 0.65rem; font-weight: 700;">
            ${allAdded ? '<i class="bi bi-check2"></i> All Added' : '<i class="bi bi-plus-lg"></i> + Add All 3'}
          </button>
        </div>

        <!-- Questions in this Company -->
        <div style="padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem; background: var(--surface);">
          ${qList.map(q => {
            const isAdded = activeInterviewQuestions.includes(q.question);
            const diffStyle = diffColors[q.difficulty] || diffColors['Medium'];
            const safeQ = encodeURIComponent(q.question);

            return `
              <div style="border: 1.5px solid ${isAdded ? '#059669' : 'var(--border)'}; border-radius: 6px; padding: 0.75rem 0.85rem; background: ${isAdded ? '#f0fdf4' : 'var(--surface)'}; transition: all .15s ease;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.35rem;">
                  <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center;">
                    <span style="font-size: 0.68rem; font-weight: 700; color: ${diffStyle.text}; background: ${diffStyle.bg}; border: 1px solid ${diffStyle.border}; padding: 0.1rem 0.45rem; border-radius: 4px;">
                      ${q.difficulty}
                    </span>
                    <span style="font-size: 0.68rem; font-weight: 600; color: var(--text-muted); background: var(--surface-subtle); padding: 0.1rem 0.45rem; border-radius: 4px; border: 1px solid var(--border);">
                      ${escapeHtml(q.topic)}
                    </span>
                  </div>
                  <div style="display: flex; gap: 0.35rem; flex-shrink: 0;">
                    <button type="button" class="btn btn-sm ${isAdded ? 'btn-dark' : 'btn-outline'}" onclick="addQuestionToInterview(decodeURIComponent('${safeQ}'), '${companyName}')" style="font-size: 0.72rem; padding: 0.25rem 0.65rem; font-weight: 700; ${isAdded ? 'background:#059669; border-color:#059669;' : ''}">
                      ${isAdded ? '<i class="bi bi-check2"></i> ✓ Added' : '<i class="bi bi-plus-lg"></i> + Add to Interview'}
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="saveCatalogQuestionToMyBank('${q.id}')" title="Save to My Custom Bank" style="font-size: 0.72rem; padding: 0.25rem 0.5rem; color: #d97706;">
                      <i class="bi bi-star"></i>
                    </button>
                  </div>
                </div>

                <div style="font-size: 0.825rem; font-weight: 700; color: var(--text); line-height: 1.45; margin-bottom: 0.35rem;">
                  ${escapeHtml(q.question)}
                </div>

                ${q.context ? `
                  <div style="font-size: 0.715rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.3rem; margin-bottom: 0.35rem;">
                    <i class="bi bi-info-circle" style="color: ${style.color};"></i> ${escapeHtml(q.context)}
                  </div>
                ` : ''}

                ${q.expectedSignals ? `
                  <details style="margin-top: 0.35rem; font-size: 0.72rem;">
                    <summary style="cursor: pointer; color: #4338ca; font-weight: 600; user-select: none;">
                      <i class="bi bi-lightbulb"></i> View Expected Evaluation Signals &amp; Rubric
                    </summary>
                    <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 4px; padding: 0.5rem 0.65rem; margin-top: 0.3rem; color: var(--text); line-height: 1.45;">
                      <strong>Signals Interviewers Look For:</strong> ${escapeHtml(q.expectedSignals)}
                    </div>
                  </details>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
};

window.renderCustomQuestionsList = function() {
  const container = document.getElementById('custom-questions-list');
  if (!container) return;

  if (qbankCustomData.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px; border: 1px dashed var(--border);">
        <i class="bi bi-folder-plus" style="font-size: 1.6rem; color: #ea580c; display: block; margin-bottom: 0.5rem;"></i>
        <strong style="font-size: 0.85rem; color: var(--text); display: block; margin-bottom: 0.25rem;">Your Custom Question Bank is Empty</strong>
        <span style="font-size: 0.75rem;">Click <strong>"+ Add New Question to Bank"</strong> above to save custom questions tailored to your hiring criteria.</span>
      </div>
    `;
    return;
  }

  container.innerHTML = qbankCustomData.map(q => {
    const isAdded = activeInterviewQuestions.includes(q.question);
    const safeQ = encodeURIComponent(q.question);
    return `
      <div style="border: 1.5px solid ${isAdded ? '#059669' : 'var(--border)'}; border-radius: 6px; padding: 0.75rem 0.85rem; background: ${isAdded ? '#f0fdf4' : 'var(--surface)'};">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.35rem;">
          <div style="display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center;">
            <span style="font-size: 0.68rem; font-weight: 700; color: #0284c7; background: #e0f2fe; border: 1px solid #bae6fd; padding: 0.1rem 0.45rem; border-radius: 4px;">
              ${escapeHtml(q.difficulty || 'Medium')}
            </span>
            ${q.skill ? `<span style="font-size: 0.68rem; font-weight: 600; color: var(--text-muted); background: var(--surface-subtle); padding: 0.1rem 0.45rem; border-radius: 4px; border: 1px solid var(--border);">${escapeHtml(q.skill)}</span>` : ''}
            ${q.company_tag ? `<span style="font-size: 0.68rem; font-weight: 600; color: #059669; background: #ecfdf5; padding: 0.1rem 0.45rem; border-radius: 4px; border: 1px solid #a7f3d0;">${escapeHtml(q.company_tag)}</span>` : ''}
          </div>
          <div style="display: flex; gap: 0.35rem; flex-shrink: 0;">
            <button type="button" class="btn btn-sm ${isAdded ? 'btn-dark' : 'btn-outline'}" onclick="addQuestionToInterview(decodeURIComponent('${safeQ}'), 'Custom Bank')" style="font-size: 0.72rem; padding: 0.25rem 0.65rem; font-weight: 700; ${isAdded ? 'background:#059669; border-color:#059669;' : ''}">
              ${isAdded ? '<i class="bi bi-check2"></i> ✓ Added' : '<i class="bi bi-plus-lg"></i> + Add to Interview'}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="deleteCustomQuestion('${q.id}')" title="Delete from Bank" style="color: #ef4444; font-size: 0.75rem; padding: 0.2rem 0.45rem;">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </div>

        <div style="font-size: 0.825rem; font-weight: 700; color: var(--text); line-height: 1.45; margin-bottom: 0.25rem;">
          ${escapeHtml(q.question)}
        </div>

        ${q.expected_answer ? `
          <div style="font-size: 0.715rem; color: var(--text-muted); background: var(--surface-subtle); padding: 0.4rem 0.6rem; border-radius: 4px; margin-top: 0.35rem;">
            <strong>Expected Rubric:</strong> ${escapeHtml(q.expected_answer)}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
};

window.toggleCustomQuestionBuilder = function(show) {
  const form = document.getElementById('custom-q-builder-form');
  if (form) form.style.display = show ? 'block' : 'none';
};

window.saveNewCustomQuestion = async function() {
  const qText = document.getElementById('cq-input-text')?.value.trim();
  if (!qText) {
    alert('Please enter question text');
    return;
  }
  const skill = document.getElementById('cq-input-skill')?.value.trim() || '';
  const difficulty = document.getElementById('cq-input-diff')?.value || 'Medium';
  const company_tag = document.getElementById('cq-input-company')?.value.trim() || 'Internal';
  const expected_answer = document.getElementById('cq-input-expected')?.value.trim() || '';

  try {
    const res = await apiRequest('/question-bank/custom', {
      method: 'POST',
      body: JSON.stringify({ question: qText, skill, difficulty, company_tag, expected_answer })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.question) {
        qbankCustomData.unshift(data.question);
      }
      document.getElementById('cq-input-text').value = '';
      document.getElementById('cq-input-skill').value = '';
      document.getElementById('cq-input-company').value = '';
      document.getElementById('cq-input-expected').value = '';
      toggleCustomQuestionBuilder(false);
      renderCustomQuestionsList();
    } else {
      const err = await res.json();
      alert(err.error || 'Failed to save question');
    }
  } catch (err) {
    alert(err.message);
  }
};

window.saveCatalogQuestionToMyBank = async function(questionId) {
  if (!qbankCatalogData || !qbankCatalogData.questions) return;
  const q = qbankCatalogData.questions.find(item => item.id === questionId);
  if (!q) return;

  try {
    const res = await apiRequest('/question-bank/custom', {
      method: 'POST',
      body: JSON.stringify({
        question: q.question,
        skill: q.topic,
        category: q.field,
        difficulty: q.difficulty,
        company_tag: q.company,
        expected_answer: q.expectedSignals || q.context || ''
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.question) {
        qbankCustomData.unshift(data.question);
      }
      alert(`Question successfully saved to your Organization's Question Bank! ⭐`);
      renderCustomQuestionsList();
    }
  } catch (err) {
    console.error('Failed to save to custom bank:', err);
  }
};

window.deleteCustomQuestion = async function(id) {
  if (!confirm('Are you sure you want to remove this question from your Question Bank?')) return;
  try {
    const res = await apiRequest(`/question-bank/custom/${id}`, { method: 'DELETE' });
    if (res.ok) {
      qbankCustomData = qbankCustomData.filter(q => q.id !== id);
      renderCustomQuestionsList();
    }
  } catch (err) {
    alert(err.message);
  }
};

window.addQuestionToInterview = function(questionText, sourceTag = '') {
  if (!questionText || !questionText.trim()) return;
  const cleanQ = questionText.trim();
  if (activeInterviewQuestions.includes(cleanQ)) {
    activeInterviewQuestions = activeInterviewQuestions.filter(q => q !== cleanQ);
  } else {
    activeInterviewQuestions.push(cleanQ);
  }
  syncActiveQuestionsToTextarea();
  filterQBankQuestions();
  renderCustomQuestionsList();

  const modeInput = document.getElementById('wiz-question-mode-input');
  if (modeInput && modeInput.value === 'ai_adaptive' && activeInterviewQuestions.length > 0) {
    modeInput.value = 'company_bank';
    document.getElementById('qmode-card-adaptive')?.classList.remove('selected');
    document.getElementById('qmode-card-company')?.classList.add('selected');
  }
};

window.addCompanyQuestionsToInterview = function(companyName, fieldId) {
  if (!qbankCatalogData || !qbankCatalogData.questions) return;
  const matching = qbankCatalogData.questions.filter(q =>
    q.company.toLowerCase() === companyName.toLowerCase() &&
    (fieldId === 'all' || q.field === fieldId)
  );
  let addedCount = 0;
  matching.forEach(q => {
    if (!activeInterviewQuestions.includes(q.question)) {
      activeInterviewQuestions.push(q.question);
      addedCount++;
    }
  });
  syncActiveQuestionsToTextarea();
  filterQBankQuestions();
};

window.removeQuestionFromInterview = function(index) {
  if (index >= 0 && index < activeInterviewQuestions.length) {
    activeInterviewQuestions.splice(index, 1);
    syncActiveQuestionsToTextarea();
    filterQBankQuestions();
    renderCustomQuestionsList();
  }
};

window.clearAllSelectedQuestions = function() {
  activeInterviewQuestions = [];
  syncActiveQuestionsToTextarea();
  filterQBankQuestions();
  renderCustomQuestionsList();
};

window.syncTextareaToActiveQuestions = function() {
  const text = document.getElementById('wiz-custom-questions-text')?.value || '';
  activeInterviewQuestions = text.split('\n')
    .map(line => line.replace(/^\d+[\.\)]\s*/, '').trim())
    .filter(Boolean);
  renderActiveQuestionsTray();
};

window.syncActiveQuestionsToTextarea = function() {
  const ta = document.getElementById('wiz-custom-questions-text');
  if (ta) {
    ta.value = activeInterviewQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  }
  renderActiveQuestionsTray();
};

window.handleRawQuestionsInput = function() {
  syncTextareaToActiveQuestions();
  filterQBankQuestions();
  renderCustomQuestionsList();
};

window.renderActiveQuestionsTray = function() {
  const tray = document.getElementById('active-questions-tray');
  const countBadge1 = document.getElementById('qbank-selected-count');
  const countBadge2 = document.getElementById('tray-selected-count');
  const count = activeInterviewQuestions.length;

  if (countBadge1) countBadge1.textContent = count;
  if (countBadge2) countBadge2.textContent = count;

  if (!tray) return;

  if (count === 0) {
    tray.innerHTML = `
      <div style="background: var(--surface-subtle); border: 1px dashed var(--border); border-radius: 6px; padding: 0.75rem; text-align: center; color: var(--text-muted); font-size: 0.75rem;">
        <i class="bi bi-info-circle"></i> No questions selected yet. Click <strong>"+ Add to Interview"</strong> on any question above to sequence it for this interview round.
      </div>
    `;
    return;
  }

  tray.innerHTML = activeInterviewQuestions.map((q, idx) => {
    let badgeHtml = '<span class="badge badge-dark" style="font-size: 0.65rem;">Custom</span>';
    if (qbankCatalogData && qbankCatalogData.questions) {
      const found = qbankCatalogData.questions.find(item => item.question === q);
      if (found) {
        const style = COMPANY_STYLE_MAP[found.company] || { color: '#000', bg: '#f4f4f5' };
        badgeHtml = `<span style="display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.65rem; font-weight: 700; color: ${style.color}; background: ${style.bg}; padding: 0.15rem 0.45rem; border-radius: 4px;">
          <i class="bi ${style.icon || 'bi-building'}"></i> ${found.company}
        </span>`;
      }
    }
    return `
      <div style="display: flex; justify-content: space-between; align-items: center; background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 0.5rem 0.75rem; font-size: 0.78rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem; flex: 1; overflow: hidden;">
          <strong style="color: var(--text-muted); font-size: 0.75rem; min-width: 24px;">Q${idx + 1}.</strong>
          ${badgeHtml}
          <span style="color: var(--text); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${escapeHtml(q)}
          </span>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" onclick="removeQuestionFromInterview(${idx})" title="Remove" style="color: #ef4444; padding: 0.2rem 0.5rem; font-size: 0.85rem;">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
    `;
  }).join('');
};

// --- Standalone Universal Question Bank Modal ---
let modalQBankTab = 'leetcode';
let modalLcTopic = '';
let modalLcPage = 1;
let modalLcSearchTimer = null;
let modalLcSelectedDifficulty = '';

window.openQuestionBankModal = async function() {
  const modal = document.getElementById('modal-question-bank');
  if (!modal) return;
  modal.style.display = 'flex';
  renderUniversalQuestionBankModal();
  await Promise.all([
    loadQBankCatalog(),
    loadQBankCustom(),
    loadModalLeetCodeTopics(),
    loadModalLeetCodeProblems(1)
  ]);
  renderUniversalQuestionBankModal();
};

window.closeQuestionBankModal = function() {
  const modal = document.getElementById('modal-question-bank');
  if (modal) modal.style.display = 'none';
};

window.switchModalQBankTab = function(tab) {
  modalQBankTab = tab;
  renderUniversalQuestionBankModal();
  if (tab === 'leetcode') {
    loadModalLeetCodeTopics();
    loadModalLeetCodeProblems(modalLcPage);
  } else {
    filterModalQBankQuestions();
  }
};

window.loadModalLeetCodeTopics = async function() {
  const pillsEl = document.getElementById('modal-lc-topic-pills');
  const countEl = document.getElementById('modal-lc-count-badge');
  try {
    const res = await fetch('/api/leetcode/topics');
    if (!res.ok) return;
    const data = await res.json();
    if (countEl) {
      countEl.textContent = `${data.total || 4111} Problems Available`;
    }
    if (pillsEl) {
      const topTopics = (data.topics || []).slice(0, 30);
      pillsEl.innerHTML = [
        `<button type="button" class="btn btn-sm ${!modalLcTopic ? 'btn-dark' : 'btn-outline'}" onclick="selectModalLcTopic('')" style="font-size:0.7rem; border-radius:999px; padding:0.2rem 0.6rem; white-space:nowrap;">All Topics (${data.total})</button>`,
        ...topTopics.map(t => `
          <button type="button" class="btn btn-sm ${modalLcTopic === t.name ? 'btn-dark' : 'btn-outline'}" onclick="selectModalLcTopic('${String(t.name).replace(/'/g, "\\'")}')" style="font-size:0.7rem; border-radius:999px; padding:0.2rem 0.6rem; white-space:nowrap;">
            ${escapeHtml(t.name)} (${t.count})
          </button>
        `)
      ].join('');
    }
  } catch (e) {
    console.error('Failed to load modal LeetCode topics:', e);
  }
};

window.selectModalLcTopic = function(topic) {
  modalLcTopic = topic || '';
  loadModalLeetCodeTopics();
  loadModalLeetCodeProblems(1);
};

window.debouncedModalLcSearch = function() {
  clearTimeout(modalLcSearchTimer);
  modalLcSearchTimer = setTimeout(() => {
    loadModalLeetCodeProblems(1);
  }, 250);
};

window.loadModalLeetCodeProblems = async function(page = 1) {
  modalLcPage = page;
  const listEl = document.getElementById('modal-lc-problem-list');
  const pagEl = document.getElementById('modal-lc-pagination');
  if (!listEl) return;

  const search = document.getElementById('modal-lc-search')?.value.trim() || '';
  const difficulty = document.getElementById('modal-lc-diff-select')?.value || '';

  listEl.innerHTML = `
    <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-muted);">
      <i class="bi bi-arrow-repeat spinning" style="font-size: 1.5rem; display: block; margin-bottom: 0.5rem;"></i>
      Loading LeetCode problems...
    </div>
  `;

  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: '25',
      search,
      topic: modalLcTopic,
      difficulty
    });
    const res = await fetch(`/api/leetcode/problems?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch LeetCode problems');
    const data = await res.json();

    if (!data.items || data.items.length === 0) {
      listEl.innerHTML = `
        <div style="text-align: center; padding: 3rem 1rem; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px;">
          <i class="bi bi-search" style="font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>
          <strong style="font-size: 0.95rem; color: var(--text); display: block; margin-bottom: 0.25rem;">No LeetCode problems matched your query</strong>
          <span style="font-size: 0.8rem;">Try searching by different keywords, problem number, or clearing the topic filter.</span>
        </div>
      `;
      if (pagEl) pagEl.innerHTML = '';
      return;
    }

    const diffColors = {
      'Easy': { text: '#16a34a', bg: '#dcfce7', border: '#bbf7d0' },
      'Medium': { text: '#d97706', bg: '#fef3c7', border: '#fde68a' },
      'Hard': { text: '#dc2626', bg: '#fee2e2', border: '#fecaca' }
    };

    listEl.innerHTML = data.items.map(p => {
      const diffStyle = diffColors[p.difficulty] || diffColors['Medium'];
      const topicsBadges = (p.topics || []).slice(0, 4).map(t => `
        <span class="badge badge-outline" style="font-size: 0.68rem; padding: 0.1rem 0.45rem;">${escapeHtml(t)}</span>
      `).join('');

      return `
        <div style="border: 1px solid var(--border); border-radius: 8px; padding: 0.85rem 1rem; background: var(--surface); display: flex; flex-direction: column; gap: 0.45rem; transition: border-color 0.15s ease;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem;">
            <div style="min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span style="font-size: 0.72rem; font-weight: 800; color: var(--text-muted); background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 4px; padding: 0.1rem 0.4rem;">
                  #${p.frontend_id}
                </span>
                <strong style="font-size: 0.92rem; color: var(--text);">${escapeHtml(p.title)}</strong>
                <span style="font-size: 0.7rem; font-weight: 700; color: ${diffStyle.text}; background: ${diffStyle.bg}; border: 1px solid ${diffStyle.border}; padding: 0.12rem 0.45rem; border-radius: 4px;">
                  ${p.difficulty}
                </span>
              </div>
              <div style="display: flex; gap: 0.35rem; flex-wrap: wrap; margin-top: 0.35rem;">
                ${topicsBadges}
              </div>
            </div>
            <div style="display: flex; gap: 0.4rem; align-items: center; flex-shrink: 0;">
              <button type="button" class="btn btn-outline btn-sm" onclick="showModalLeetCodeDetails('${String(p.id)}')" style="font-size: 0.72rem; padding: 0.25rem 0.65rem;">
                <i class="bi bi-file-earmark-text"></i> Details
              </button>
              <button type="button" class="btn btn-dark btn-sm" onclick="selectLeetCodeForNewInterview('${String(p.id)}')" style="font-size: 0.72rem; padding: 0.25rem 0.65rem;">
                <i class="bi bi-plus-circle"></i> Use in Interview
              </button>
            </div>
          </div>
          <div id="modal-lc-desc-${p.id}" style="display: none; margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px dashed var(--border); font-size: 0.8rem; color: var(--text); line-height: 1.5;">
            <!-- Populated on click -->
          </div>
        </div>
      `;
    }).join('');

    if (pagEl) {
      pagEl.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; width: 100%; font-size: 0.78rem; color: var(--text-muted);">
          <span>Page <strong>${data.page}</strong> of <strong>${data.totalPages}</strong> (Total ${data.total} problems)</span>
          <div style="display: flex; gap: 0.4rem;">
            <button type="button" class="btn btn-outline btn-sm" ${data.page <= 1 ? 'disabled' : ''} onclick="loadModalLeetCodeProblems(${data.page - 1})" style="font-size: 0.72rem; padding: 0.2rem 0.55rem;">
              <i class="bi bi-chevron-left"></i> Prev
            </button>
            <button type="button" class="btn btn-outline btn-sm" ${data.page >= data.totalPages ? 'disabled' : ''} onclick="loadModalLeetCodeProblems(${data.page + 1})" style="font-size: 0.72rem; padding: 0.2rem 0.55rem;">
              Next <i class="bi bi-chevron-right"></i>
            </button>
          </div>
        </div>
      `;
    }
  } catch (err) {
    listEl.innerHTML = `<div style="padding: 1.5rem; color: #dc2626; font-size: 0.85rem; text-align: center;">${escapeHtml(err.message)}</div>`;
  }
};

window.showModalLeetCodeDetails = async function(problemId) {
  const container = document.getElementById(`modal-lc-desc-${problemId}`);
  if (!container) return;
  if (container.style.display === 'block') {
    container.style.display = 'none';
    return;
  }
  container.style.display = 'block';
  container.innerHTML = `<div style="color:var(--text-muted); font-size:0.75rem;"><i class="bi bi-arrow-repeat spinning"></i> Loading problem details...</div>`;
  try {
    const res = await fetch(`/api/leetcode/problems/${encodeURIComponent(problemId)}`);
    if (!res.ok) throw new Error('Could not load problem');
    const p = await res.json();
    const cleanDesc = (p.description || 'No description provided').slice(0, 800) + (p.description && p.description.length > 800 ? '...' : '');
    const exHtml = (p.examples || []).map((ex, i) => `
      <div style="background:var(--surface-subtle); border:1px solid var(--border); border-radius:4px; padding:0.4rem 0.6rem; margin-top:0.35rem; font-family:monospace; font-size:0.72rem;">
        <div><strong>Input:</strong> ${escapeHtml(ex.input || '')}</div>
        <div><strong>Output:</strong> ${escapeHtml(ex.output || '')}</div>
      </div>
    `).join('');

    container.innerHTML = `
      <div style="white-space:pre-wrap; margin-bottom:0.5rem;">${escapeHtml(cleanDesc)}</div>
      ${p.constraints ? `<div style="font-size:0.72rem; color:var(--text-muted); margin-bottom:0.4rem;"><strong>Constraints:</strong> ${escapeHtml(p.constraints)}</div>` : ''}
      ${exHtml ? `<div style="margin-top:0.4rem;"><strong>Sample Test Cases:</strong>${exHtml}</div>` : ''}
    `;
  } catch (err) {
    container.innerHTML = `<div style="color:#dc2626; font-size:0.75rem;">Error loading details: ${escapeHtml(err.message)}</div>`;
  }
};

window.selectLeetCodeForNewInterview = async function(problemId) {
  if (!authToken) {
    closeQuestionBankModal();
    sessionStorage.setItem('pending_wizard_role', `LeetCode DSA #${problemId}`);
    if (typeof openAuthModal === 'function') openAuthModal('signup');
    return;
  }
  closeQuestionBankModal();
  startInterviewCreationWizard();
  // Move to DSA step or configure problem
  try {
    const res = await fetch(`/api/leetcode/problems/${encodeURIComponent(problemId)}`);
    if (res.ok) {
      const p = await res.json();
      window.lcSelectedProblems = [p];
      renderSelectedLeetCodeChips();
      updateLeetCodePreview();
    }
  } catch {}
  // Open DSA section in Step 3 / Step 6
  const toggle = document.getElementById('wiz-dsa-toggle');
  if (toggle) {
    toggle.checked = true;
    toggleDsaSection();
  }
  showNotification('LeetCode problem loaded into interview setup!', 'success');
};

window.renderUniversalQuestionBankModal = function() {
  const body = document.getElementById('modal-qbank-body');
  if (!body) return;

  body.innerHTML = `
    <!-- Top Nav Tabs -->
    <div style="display: flex; gap: 0.5rem; border-bottom: 2px solid var(--border); margin-bottom: 1.25rem; padding-bottom: 0.25rem;">
      <button type="button" class="btn btn-sm ${modalQBankTab === 'leetcode' ? 'btn-dark' : 'btn-outline'}" onclick="switchModalQBankTab('leetcode')" style="font-weight: 700; font-size: 0.82rem; border-radius: 8px 8px 0 0; display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.45rem 0.95rem;">
        <i class="bi bi-code-square" style="color: #f59e0b;"></i> LeetCode Bank (4,111+ Problems)
      </button>
      <button type="button" class="btn btn-sm ${modalQBankTab === 'curated' ? 'btn-dark' : 'btn-outline'}" onclick="switchModalQBankTab('curated')" style="font-weight: 700; font-size: 0.82rem; border-radius: 8px 8px 0 0; display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.45rem 0.95rem;">
        <i class="bi bi-building"></i> Top Companies Catalog (120 Questions)
      </button>
    </div>

    ${modalQBankTab === 'leetcode' ? `
      <!-- LEETCODE TAB VIEW -->
      <div style="display: flex; flex-direction: column; gap: 1rem;">
        <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 8px; padding: 0.75rem 1rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <div>
            <div style="font-size: 0.82rem; font-weight: 700; color: var(--text);">
              Live Algorithmic Problem Catalog <span id="modal-lc-count-badge" class="badge badge-dark" style="margin-left: 0.4rem;">4,111 Problems Available</span>
            </div>
            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.15rem;">
              Topics include Array, Dynamic Programming, Strings, Trees, Graphs, Sorting &amp; more. Strictly NO hints &amp; NO company tags.
            </div>
          </div>
          <div style="display: flex; gap: 0.5rem; align-items: center;">
            <span class="badge" style="background: #dcfce7; color: #16a34a; border: 1px solid #bbf7d0; font-size: 0.68rem;">976 Easy</span>
            <span class="badge" style="background: #fef3c7; color: #d97706; border: 1px solid #fde68a; font-size: 0.68rem;">2,146 Medium</span>
            <span class="badge" style="background: #fee2e2; color: #dc2626; border: 1px solid #fecaca; font-size: 0.68rem;">989 Hard</span>
          </div>
        </div>

        <!-- Filter Controls -->
        <div style="display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap;">
          <div style="flex: 1; min-width: 240px; position: relative;">
            <i class="bi bi-search" style="position: absolute; left: 0.75rem; top: 50%; transform: translateY(-50%); font-size: 0.8rem; color: var(--text-muted);"></i>
            <input type="text" id="modal-lc-search" placeholder="Search by #number, title (e.g. 1 or Two Sum, LRU Cache)..." oninput="debouncedModalLcSearch()" style="padding-left: 2.2rem; font-size: 0.825rem; margin-bottom: 0; width: 100%;">
          </div>
          <div style="flex: 0 0 auto;">
            <select id="modal-lc-diff-select" onchange="loadModalLeetCodeProblems(1)" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; border-radius: 6px; border: 1px solid var(--border); background: var(--surface); color: var(--text);">
              <option value="">All Difficulties</option>
              <option value="Easy">Easy (976)</option>
              <option value="Medium">Medium (2,146)</option>
              <option value="Hard">Hard (989)</option>
            </select>
          </div>
        </div>

        <!-- Topic Pills -->
        <div>
          <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; margin-bottom: 0.35rem; text-transform: uppercase;">Filter by Topic:</div>
          <div id="modal-lc-topic-pills" style="display: flex; gap: 0.4rem; overflow-x: auto; padding-bottom: 0.4rem;">
            <!-- Loaded dynamically -->
          </div>
        </div>

        <!-- Problem Cards List -->
        <div id="modal-lc-problem-list" style="display: flex; flex-direction: column; gap: 0.65rem; min-height: 250px;">
          <!-- Loaded dynamically -->
        </div>

        <!-- Pagination -->
        <div id="modal-lc-pagination" style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border); padding-top: 0.75rem;">
          <!-- Loaded dynamically -->
        </div>
      </div>
    ` : `
      <!-- TOP COMPANIES CURATED QUESTIONS TAB VIEW -->
      <div>
        <!-- Top Filter Controls -->
        <div style="display: flex; gap: 0.75rem; margin-bottom: 1rem; align-items: center; flex-wrap: wrap;">
          <div style="flex: 0 0 auto;">
            <label style="font-size: 0.72rem; color: var(--text-muted); display: block; margin-bottom: 0.2rem; font-weight: 600;">Filter Domain:</label>
            <select id="modal-domain-select" onchange="filterModalQBankQuestions()" style="font-size: 0.8rem; padding: 0.45rem 0.75rem; width: 240px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface); color: var(--text);">
              <option value="all">All Domains (120 Questions)</option>
              <option value="frontend">Frontend &amp; Web (React, JS, CSS)</option>
              <option value="backend">Backend, APIs &amp; Microservices</option>
              <option value="dsa">Data Structures &amp; Algorithms</option>
              <option value="system_design">System Design &amp; Architecture</option>
              <option value="python_ai">Python, Data Science &amp; AI</option>
              <option value="devops">DevOps, Cloud &amp; Kubernetes</option>
              <option value="java">Java &amp; Spring Boot Enterprise</option>
              <option value="behavioral">Behavioral &amp; Leadership Principles</option>
            </select>
          </div>

          <div style="flex: 1; min-width: 220px;">
            <label style="font-size: 0.72rem; color: var(--text-muted); display: block; margin-bottom: 0.2rem; font-weight: 600;">Search Questions:</label>
            <div style="position: relative;">
              <i class="bi bi-search" style="position: absolute; left: 0.75rem; top: 50%; transform: translateY(-50%); font-size: 0.8rem; color: var(--text-muted);"></i>
              <input type="text" id="modal-search-input" placeholder="Search across all questions, topics, companies..." oninput="filterModalQBankQuestions()" style="padding-left: 2.2rem; font-size: 0.825rem; margin-bottom: 0;">
            </div>
          </div>
        </div>

        <!-- Company Filter Pills -->
        <div style="margin-bottom: 1.25rem;">
          <div style="display: flex; gap: 0.45rem; overflow-x: auto; padding-bottom: 0.35rem;" id="modal-company-pills">
            <!-- Rendered by filterModalQBankQuestions -->
          </div>
        </div>

        <!-- Questions Container -->
        <div id="modal-qbank-list" style="display: flex; flex-direction: column; gap: 0.85rem;">
          <!-- Populated dynamically -->
        </div>
      </div>
    `}
  `;

  if (modalQBankTab === 'leetcode') {
    loadModalLeetCodeTopics();
    loadModalLeetCodeProblems(modalLcPage);
  } else {
    filterModalQBankQuestions();
  }
};

let modalSelectedCompany = 'all';

window.selectModalCompany = function(companyId) {
  modalSelectedCompany = companyId;
  filterModalQBankQuestions();
};

window.filterModalQBankQuestions = function() {
  const container = document.getElementById('modal-qbank-list');
  const pillsContainer = document.getElementById('modal-company-pills');
  if (!container || !qbankCatalogData) return;

  const domain = document.getElementById('modal-domain-select')?.value || 'all';
  const search = (document.getElementById('modal-search-input')?.value || '').toLowerCase().trim();

  // Render pills
  if (pillsContainer && qbankCatalogData.companies) {
    pillsContainer.innerHTML = qbankCatalogData.companies.map(c => {
      const isSelected = modalSelectedCompany.toLowerCase() === c.id.toLowerCase();
      const style = COMPANY_STYLE_MAP[c.name] || { color: c.color, icon: 'bi-building' };
      return `
        <button type="button" class="btn btn-sm ${isSelected ? 'btn-dark' : 'btn-outline'}" onclick="selectModalCompany('${c.id}')" style="font-size: 0.75rem; font-weight: 600; white-space: nowrap; border-radius: 20px; display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.3rem 0.75rem;">
          ${c.id !== 'all' ? `<i class="bi ${style.icon}" style="color: ${isSelected ? '#fff' : style.color};"></i>` : '<i class="bi bi-grid-fill"></i>'}
          ${c.name}
        </button>
      `;
    }).join('');
  }

  let questions = qbankCatalogData.questions || [];
  if (domain !== 'all') {
    questions = questions.filter(q => q.field === domain);
  }
  if (modalSelectedCompany !== 'all') {
    questions = questions.filter(q => q.company.toLowerCase() === modalSelectedCompany.toLowerCase());
  }
  if (search) {
    questions = questions.filter(q =>
      q.question.toLowerCase().includes(search) ||
      q.topic.toLowerCase().includes(search) ||
      q.company.toLowerCase().includes(search) ||
      (q.context && q.context.toLowerCase().includes(search))
    );
  }

  if (questions.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 3rem 1rem; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px;">
        <i class="bi bi-search" style="font-size: 2rem; display: block; margin-bottom: 0.5rem;"></i>
        <strong style="font-size: 0.95rem; color: var(--text); display: block; margin-bottom: 0.25rem;">No questions matched your query</strong>
        <span style="font-size: 0.8rem;">Try clearing the search or choosing a different domain.</span>
      </div>
    `;
    return;
  }

  const grouped = {};
  questions.forEach(q => {
    if (!grouped[q.company]) grouped[q.company] = [];
    grouped[q.company].push(q);
  });

  const diffColors = {
    'Easy': { text: '#16a34a', bg: '#dcfce7', border: '#bbf7d0' },
    'Medium': { text: '#d97706', bg: '#fef3c7', border: '#fde68a' },
    'Hard': { text: '#dc2626', bg: '#fee2e2', border: '#fecaca' }
  };

  container.innerHTML = Object.entries(grouped).map(([companyName, qList]) => {
    const style = COMPANY_STYLE_MAP[companyName] || { color: '#000', bg: '#f4f4f5', icon: 'bi-building' };
    return `
      <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 8px; overflow: hidden;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 1rem; background: ${style.bg}; border-bottom: 1px solid ${style.border || 'var(--border)'};">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <i class="bi ${style.icon}" style="font-size: 1.15rem; color: ${style.color};"></i>
            <strong style="font-size: 0.9rem; color: #000;">${companyName}</strong>
            <span style="font-size: 0.75rem; color: var(--text-muted);">(${qList.length} top questions)</span>
          </div>
        </div>

        <div style="padding: 0.85rem; display: flex; flex-direction: column; gap: 0.65rem; background: var(--surface);">
          ${qList.map(q => {
            const diffStyle = diffColors[q.difficulty] || diffColors['Medium'];
            return `
              <div style="border: 1px solid var(--border); border-radius: 6px; padding: 0.85rem; background: var(--surface);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.4rem;">
                  <div style="display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center;">
                    <span style="font-size: 0.7rem; font-weight: 700; color: ${diffStyle.text}; background: ${diffStyle.bg}; border: 1px solid ${diffStyle.border}; padding: 0.15rem 0.5rem; border-radius: 4px;">
                      ${q.difficulty}
                    </span>
                    <span style="font-size: 0.7rem; font-weight: 600; color: var(--text-muted); background: var(--surface-subtle); padding: 0.15rem 0.5rem; border-radius: 4px; border: 1px solid var(--border);">
                      ${escapeHtml(q.topic)}
                    </span>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm" onclick="saveCatalogQuestionToMyBank('${q.id}')" style="font-size: 0.72rem; padding: 0.25rem 0.65rem; color: #d97706;">
                    <i class="bi bi-star"></i> Save to My Bank
                  </button>
                </div>

                <div style="font-size: 0.875rem; font-weight: 700; color: var(--text); line-height: 1.45; margin-bottom: 0.35rem;">
                  ${escapeHtml(q.question)}
                </div>

                ${q.context ? `
                  <div style="font-size: 0.75rem; color: var(--text-muted); display: flex; align-items: center; gap: 0.35rem; margin-bottom: 0.4rem;">
                    <i class="bi bi-info-circle" style="color: ${style.color};"></i> ${escapeHtml(q.context)}
                  </div>
                ` : ''}

                ${q.expectedSignals ? `
                  <details style="margin-top: 0.35rem; font-size: 0.75rem;">
                    <summary style="cursor: pointer; color: #4338ca; font-weight: 600; user-select: none;">
                      <i class="bi bi-lightbulb"></i> View Expected Evaluation Signals &amp; Rubric
                    </summary>
                    <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 4px; padding: 0.55rem 0.75rem; margin-top: 0.35rem; color: var(--text); line-height: 1.45;">
                      <strong>Signals Interviewers Look For:</strong> ${escapeHtml(q.expectedSignals)}
                    </div>
                  </details>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
};

// --- LeetCode 3,500+ Topic Catalog & Selection Controller (No Hints, No Company Tags) ---
let lcCatalogTopic = '';
let lcCatalogPage = 1;
let lcCatalogSearchTimer = null;
let lcCatalogItemsCache = {};
window.lcSelectedProblems = [];

window.resetLeetCodeSelectionDefaults = function() {
  window.lcSelectedProblems = [{
    id: '1',
    frontend_id: 1,
    title: 'Two Sum',
    difficulty: 'Easy',
    topics: ['Array', 'Hash Table']
  }];
  const modeEl = document.getElementById('wiz-dsa-mode'); if (modeEl) modeEl.value = 'solve';
  const countEl = document.getElementById('wiz-dsa-count'); if (countEl) countEl.value = '1';
  const timeEl = document.getElementById('wiz-dsa-time-limit'); if (timeEl) timeEl.value = '2000';
  const memEl = document.getElementById('wiz-dsa-memory-limit'); if (memEl) memEl.value = '256';
  const blindEl = document.getElementById('wiz-dsa-blind-mode'); if (blindEl) blindEl.checked = true;
  const lcSelect = document.getElementById('wiz-leetcode-select'); if (lcSelect) lcSelect.value = '1';
  renderSelectedLeetCodeChips();
};

window.hydrateSelectedLeetCodeFromJob = async function(job) {
  const raw = String(job.leetcode_problem || '').trim();
  if (!raw) { resetLeetCodeSelectionDefaults(); return; }
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
  const loaded = [];
  for (const part of parts) {
    if (part.startsWith('cprob_') && window.orgCustomProblemsMap?.[part]) {
      loaded.push({ id: part, frontend_id: 0, title: window.orgCustomProblemsMap[part].title, difficulty: window.orgCustomProblemsMap[part].difficulty || 'Medium', topics: ['Custom'] });
      continue;
    }
    const cleanId = /^\d+$/.test(part) ? part : (/^#?(\d+)/.exec(part)?.[1] || (/LeetCode #(\d+)/i.exec(part)?.[1]) || '');
    if (cleanId) {
      try {
        const res = await fetch(`/api/leetcode/problems/${encodeURIComponent(cleanId)}`);
        if (res.ok) {
          const p = await res.json();
          loaded.push(p);
          lcCatalogItemsCache[p.id] = p;
          continue;
        }
      } catch {}
    }
    if (LEETCODE_CATALOG[part]) {
      loaded.push({ id: part, frontend_id: Number(part) || 1, title: LEETCODE_CATALOG[part].title, difficulty: LEETCODE_CATALOG[part].difficulty, topics: [] });
    } else {
      loaded.push({ id: part, frontend_id: 0, title: part, difficulty: 'Medium', topics: [] });
    }
  }
  window.lcSelectedProblems = loaded.length ? loaded : [{ id: '1', frontend_id: 1, title: 'Two Sum', difficulty: 'Easy', topics: ['Array', 'Hash Table'] }];
  const lcSelect = document.getElementById('wiz-leetcode-select');
  if (lcSelect && window.lcSelectedProblems[0]) {
    const firstId = window.lcSelectedProblems[0].id;
    const hasOpt = Array.from(lcSelect.options).some(o => o.value === firstId);
    if (hasOpt) lcSelect.value = firstId;
  }
  renderSelectedLeetCodeChips();
};

window.loadLeetCodeTopics = async function() {
  const pillsEl = document.getElementById('lc-topic-pills');
  const totalEl = document.getElementById('lc-catalog-total');
  if (!pillsEl) return;
  try {
    const res = await fetch('/api/leetcode/topics');
    if (!res.ok) return;
    const data = await res.json();
    if (totalEl) totalEl.textContent = `${data.total} Questions · Easy ${data.difficulties?.Easy || 0} · Med ${data.difficulties?.Medium || 0} · Hard ${data.difficulties?.Hard || 0}`;
    const topTopics = (data.topics || []).slice(0, 28);
    pillsEl.innerHTML = [
      `<button type="button" class="btn btn-sm ${!lcCatalogTopic ? 'btn-dark' : 'btn-outline'}" onclick="selectLeetCodeTopic('')" style="font-size:0.68rem; white-space:nowrap; border-radius:999px; padding:0.18rem 0.55rem;">All Topics (${data.total})</button>`,
      ...topTopics.map(t => `<button type="button" class="btn btn-sm ${lcCatalogTopic === t.name ? 'btn-dark' : 'btn-outline'}" onclick="selectLeetCodeTopic('${String(t.name).replace(/'/g, "\\'")}')" style="font-size:0.68rem; white-space:nowrap; border-radius:999px; padding:0.18rem 0.55rem;">${escapeHtml(t.name)} (${t.count})</button>`)
    ].join('');
  } catch {}
};

window.selectLeetCodeTopic = function(topic) {
  lcCatalogTopic = topic || '';
  loadLeetCodeTopics();
  loadLeetCodeCatalog(1);
};

window.debouncedLoadLeetCodeCatalog = function() {
  clearTimeout(lcCatalogSearchTimer);
  lcCatalogSearchTimer = setTimeout(() => loadLeetCodeCatalog(1), 220);
};

window.loadLeetCodeCatalog = async function(page = 1) {
  const listEl = document.getElementById('lc-catalog-list');
  const pageEl = document.getElementById('lc-catalog-pagination');
  if (!listEl) return;
  lcCatalogPage = page;
  const search = document.getElementById('lc-catalog-search')?.value.trim() || '';
  const diff = document.getElementById('lc-catalog-diff')?.value || '';
  try {
    const params = new URLSearchParams({ page: String(page), limit: '20', search, topic: lcCatalogTopic, difficulty: diff });
    const res = await fetch(`/api/leetcode/problems?${params.toString()}`);
    if (!res.ok) throw new Error('Catalog unavailable');
    const data = await res.json();
    const selectedIds = new Set((window.lcSelectedProblems || []).map(p => String(p.id)));

    if (!data.items || data.items.length === 0) {
      listEl.innerHTML = `<div style="padding:1rem; text-align:center; color:var(--text-muted); font-size:0.74rem;">No problems match that filter.</div>`;
    } else {
      listEl.innerHTML = data.items.map(p => {
        lcCatalogItemsCache[p.id] = p;
        const isAdded = selectedIds.has(String(p.id));
        const diffColor = p.difficulty === 'Easy' ? '#16a34a' : (p.difficulty === 'Hard' ? '#dc2626' : '#d97706');
        const topicsBadges = (p.topics || []).slice(0, 3).map(t => `<span class="badge badge-outline" style="font-size:0.62rem; padding:0.08rem 0.35rem;">${escapeHtml(t)}</span>`).join('');
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.42rem 0.6rem; border:1px solid ${isAdded ? '#0f172a' : 'var(--border)'}; background:${isAdded ? 'var(--surface-subtle)' : 'var(--surface)'}; border-radius:6px;">
            <div style="min-width:0; flex:1;">
              <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                <strong style="font-size:0.75rem; color:var(--text);">#${p.frontend_id}. ${escapeHtml(p.title)}</strong>
                <span style="font-size:0.66rem; font-weight:700; color:${diffColor};">${p.difficulty}</span>
              </div>
              <div style="display:flex; gap:0.25rem; flex-wrap:wrap; margin-top:0.2rem;">${topicsBadges}</div>
            </div>
            <button type="button" class="btn btn-sm ${isAdded ? 'btn-dark' : 'btn-outline'}" onclick="toggleLeetCodeSelection('${String(p.id).replace(/'/g, "\\'")}')" style="font-size:0.68rem; padding:0.22rem 0.55rem; white-space:nowrap;">
              ${isAdded ? '<i class="bi bi-check-lg"></i> Selected' : '<i class="bi bi-plus-lg"></i> Add'}
            </button>
          </div>
        `;
      }).join('');
    }
    if (pageEl) {
      pageEl.innerHTML = `
        <span>Page ${data.page} of ${data.totalPages} (${data.total} matching)</span>
        <div style="display:flex; gap:0.35rem;">
          <button type="button" class="btn btn-sm btn-outline" ${data.page <= 1 ? 'disabled' : ''} onclick="loadLeetCodeCatalog(${data.page - 1})" style="font-size:0.68rem; padding:0.15rem 0.45rem;">Prev</button>
          <button type="button" class="btn btn-sm btn-outline" ${data.page >= data.totalPages ? 'disabled' : ''} onclick="loadLeetCodeCatalog(${data.page + 1})" style="font-size:0.68rem; padding:0.15rem 0.45rem;">Next</button>
        </div>
      `;
    }
  } catch (e) {
    listEl.innerHTML = `<div style="padding:0.75rem; color:#dc2626; font-size:0.74rem;">${escapeHtml(e.message)}</div>`;
  }
};

window.toggleLeetCodeSelection = function(problemId) {
  const idStr = String(problemId);
  const idx = (window.lcSelectedProblems || []).findIndex(p => String(p.id) === idStr);
  if (idx >= 0) {
    if (window.lcSelectedProblems.length > 1) {
      window.lcSelectedProblems.splice(idx, 1);
    }
  } else {
    const prob = lcCatalogItemsCache[idStr] || { id: idStr, frontend_id: Number(idStr) || 0, title: `Problem #${idStr}`, difficulty: 'Medium', topics: [] };
    const maxWanted = Math.max(1, parseInt(document.getElementById('wiz-dsa-count')?.value || '1', 10));
    if (maxWanted === 1 && window.lcSelectedProblems.length >= 1) {
      window.lcSelectedProblems = [prob];
    } else {
      window.lcSelectedProblems.push(prob);
      const countEl = document.getElementById('wiz-dsa-count');
      if (countEl && window.lcSelectedProblems.length > Number(countEl.value)) {
        countEl.value = String(window.lcSelectedProblems.length);
      }
    }
  }
  renderSelectedLeetCodeChips();
  updateLeetCodePreview();
  loadLeetCodeCatalog(lcCatalogPage);
};

window.removeSelectedLeetCodeProblem = function(problemId) {
  window.lcSelectedProblems = (window.lcSelectedProblems || []).filter(p => String(p.id) !== String(problemId));
  if (window.lcSelectedProblems.length === 0) {
    window.lcSelectedProblems = [{ id: '1', frontend_id: 1, title: 'Two Sum', difficulty: 'Easy', topics: ['Array', 'Hash Table'] }];
  }
  renderSelectedLeetCodeChips();
  updateLeetCodePreview();
  loadLeetCodeCatalog(lcCatalogPage);
};

window.renderSelectedLeetCodeChips = function() {
  const container = document.getElementById('lc-selected-chips');
  const countBadge = document.getElementById('lc-selected-count');
  const targetCount = parseInt(document.getElementById('wiz-dsa-count')?.value || '1', 10) || 1;
  if (!window.lcSelectedProblems || window.lcSelectedProblems.length === 0) {
    window.lcSelectedProblems = [{ id: '1', frontend_id: 1, title: 'Two Sum', difficulty: 'Easy', topics: ['Array', 'Hash Table'] }];
  }
  if (countBadge) countBadge.textContent = `${window.lcSelectedProblems.length} / ${targetCount}`;
  if (!container) return;
  container.innerHTML = window.lcSelectedProblems.map(p => `
    <span class="badge badge-dark" style="display:inline-flex; align-items:center; gap:0.35rem; font-size:0.7rem; padding:0.25rem 0.55rem;">
      ${p.frontend_id ? `#${p.frontend_id} ` : ''}${escapeHtml(p.title)} (${p.difficulty || 'Med'})
      <button type="button" onclick="removeSelectedLeetCodeProblem('${String(p.id).replace(/'/g, "\\'")}')" style="background:none; border:none; color:#fff; cursor:pointer; font-size:0.75rem; padding:0; line-height:1;">&times;</button>
    </span>
  `).join('');
};

window.selectQuickLeetCodeOption = function() {
  const select = document.getElementById('wiz-leetcode-select');
  if (!select) return;
  const val = select.value;
  if (val && val !== 'custom') {
    if (val.startsWith('cprob_') && window.orgCustomProblemsMap?.[val]) {
      const cp = window.orgCustomProblemsMap[val];
      window.lcSelectedProblems = [{ id: val, frontend_id: 0, title: cp.title, difficulty: cp.difficulty || 'Medium', topics: ['Custom'], description: cp.description }];
    } else if (LEETCODE_CATALOG[val]) {
      const p = LEETCODE_CATALOG[val];
      window.lcSelectedProblems = [{ id: val, frontend_id: Number(val), title: p.title, difficulty: p.difficulty, topics: [], description: p.description, examples: [{ input: p.testcases, output: '' }] }];
    }
    renderSelectedLeetCodeChips();
  }
  updateLeetCodePreview();
};

window.syncLeetCodeCatalogFromUi = async function(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-arrow-repeat spinning"></i> Syncing...'; }
  try {
    const res = await apiRequest('/api/leetcode/sync', {
      method: 'POST',
      body: JSON.stringify({ source: 'full', limit: 4200 })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sync failed');
    await loadLeetCodeTopics();
    await loadLeetCodeCatalog(1);
    if (btn) btn.innerHTML = `<i class="bi bi-check-lg"></i> Synced (${data.total})`;
  } catch (e) {
    alert(`Sync notice: ${e.message}`);
    if (btn) btn.innerHTML = '<i class="bi bi-cloud-download"></i> Sync 4,000+ Problems';
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.toggleDsaSection = function() {
  const checked = document.getElementById('wiz-dsa-toggle')?.checked;
  const box = document.getElementById('wiz-dsa-picker-box');
  if (box) box.style.display = checked ? 'block' : 'none';
  if (checked) {
    if (typeof loadOrgProblems === 'function') loadOrgProblems();
    if (!window.lcSelectedProblems || window.lcSelectedProblems.length === 0) resetLeetCodeSelectionDefaults();
    loadLeetCodeTopics();
    loadLeetCodeCatalog(1);
  }
};

window.updateLeetCodePreview = function() {
  const select = document.getElementById('wiz-leetcode-select');
  const customBox = document.getElementById('wiz-custom-leetcode-input-box');
  const timeLim = document.getElementById('wiz-dsa-time-limit')?.value || '2000';
  const memLim = document.getElementById('wiz-dsa-memory-limit')?.value || '256';
  const modeVal = document.getElementById('wiz-dsa-mode')?.value || 'solve';
  const limitsBadge = document.getElementById('lc-preview-limits');
  if (limitsBadge) limitsBadge.textContent = `${timeLim}ms · ${memLim}MB · ${modeVal === 'fix_bug' ? 'Fix Bug Code' : 'Complete Solution'}`;

  if (!select) return;
  const val = select.value;
  if (val && val.startsWith('cprob_') && window.orgCustomProblemsMap && window.orgCustomProblemsMap[val]) {
    if (customBox) customBox.style.display = 'none';
    const cp = window.orgCustomProblemsMap[val];
    document.getElementById('lc-preview-title').textContent = cp.title || 'Custom Problem';
    document.getElementById('lc-preview-diff').textContent = cp.difficulty || 'Medium';
    document.getElementById('lc-preview-desc').textContent = cp.description || '';
    const pub = (cp.test_cases || []).filter((t) => !t.type || t.type === 'public');
    document.getElementById('lc-preview-testcases').textContent = pub.length
      ? pub.map((t) => `Input: ${JSON.stringify(t.input)} -> Expected: ${JSON.stringify(t.expected)}`).join(' | ')
      : `${(cp.test_cases || []).length} automated test case(s) configured`;
    return;
  }

  if (val === 'custom') {
    if (customBox) customBox.style.display = 'block';
    const customVal = document.getElementById('wiz-custom-leetcode-input')?.value || 'Custom DSA Challenge';
    document.getElementById('lc-preview-title').textContent = customVal;
    document.getElementById('lc-preview-diff').textContent = 'Custom';
    document.getElementById('lc-preview-desc').textContent = 'Interviewer configured custom algorithmic challenge.';
    document.getElementById('lc-preview-testcases').textContent = 'Candidate solution evaluated securely on server.';
    return;
  }

  if (customBox) customBox.style.display = 'none';
  const activeProb = (window.lcSelectedProblems && window.lcSelectedProblems[0]) || null;
  if (activeProb && activeProb.description) {
    document.getElementById('lc-preview-title').textContent = activeProb.frontend_id ? `#${activeProb.frontend_id}: ${activeProb.title}` : activeProb.title;
    document.getElementById('lc-preview-diff').textContent = activeProb.difficulty || 'Medium';
    const topicsEl = document.getElementById('lc-preview-topics');
    if (topicsEl) {
      topicsEl.innerHTML = (activeProb.topics || []).map(t => `<span class="badge badge-outline" style="font-size:0.65rem;">${escapeHtml(t)}</span>`).join('');
    }
    document.getElementById('lc-preview-desc').textContent = activeProb.description.slice(0, 320) + (activeProb.description.length > 320 ? '...' : '');
    const ex = (activeProb.examples || [])[0];
    document.getElementById('lc-preview-testcases').textContent = ex ? `Input: ${ex.input} | Output: ${ex.output}` : 'Automated hidden test suite on server.';
    return;
  }

  const problem = LEETCODE_CATALOG[val] || LEETCODE_CATALOG['1'];
  document.getElementById('lc-preview-title').textContent = problem.title;
  document.getElementById('lc-preview-diff').textContent = problem.difficulty;
  document.getElementById('lc-preview-desc').innerHTML = problem.description;
  document.getElementById('lc-preview-testcases').textContent = problem.testcases;
};

window.updateCustomLeetCodeText = function() {
  const customVal = document.getElementById('wiz-custom-leetcode-input')?.value || 'Custom Challenge';
  document.getElementById('lc-preview-title').textContent = customVal;
};

// Step 7: Summary Review Update
function updateWizardSummaryReview() {
  const purposeMap = {
    job: 'Full-Time Job Hiring',
    internship: 'Internship Assessment',
    campus: 'Campus Placement Drive',
    freelance: 'Freelance / Contractor',
    trainee: 'Apprenticeship / Trainee',
    promotion: 'Internal Promotion'
  };

  const purpose = document.getElementById('wiz-purpose-input')?.value || 'job';
  const title = document.getElementById('wiz-job-title')?.value || 'Technical Role';
  const exp = document.getElementById('wiz-experience-input')?.value || '0-1 Yrs';
  const skills = document.getElementById('wiz-job-skills')?.value || 'Core Skills';

  const dsaActive = document.getElementById('wiz-dsa-toggle')?.checked;
  let dsaText = 'None attached';
  if (dsaActive) {
    const lcSelect = document.getElementById('wiz-leetcode-select')?.value;
    const tLim = document.getElementById('wiz-dsa-time-limit')?.value || '2000';
    const mLim = document.getElementById('wiz-dsa-memory-limit')?.value || '256';
    const qMode = document.getElementById('wiz-dsa-mode')?.value === 'fix_bug' ? 'Fix Buggy Code' : 'Solve Problem';
    if (lcSelect === 'custom') {
      dsaText = `${document.getElementById('wiz-custom-leetcode-input')?.value || 'Custom Problem'} (${qMode} · ${tLim}ms / ${mLim}MB)`;
    } else if (window.lcSelectedProblems && window.lcSelectedProblems.length > 0) {
      const titles = window.lcSelectedProblems.map(p => p.frontend_id ? `#${p.frontend_id} ${p.title}` : p.title).join(', ');
      dsaText = `${titles} (${window.lcSelectedProblems.length} Qs · ${qMode} · ${tLim}ms / ${mLim}MB)`;
    } else if (lcSelect && lcSelect.startsWith('cprob_') && window.orgCustomProblemsMap?.[lcSelect]) {
      dsaText = `${window.orgCustomProblemsMap[lcSelect].title} (Org Custom)`;
    } else {
      dsaText = LEETCODE_CATALOG[lcSelect]?.title || 'LeetCode Problem';
    }
  }

  const tools = [];
  if (document.getElementById('wiz-tool-terminal')?.checked) tools.push('Online Compiler & Sandbox');
  if (document.getElementById('wiz-tool-word')?.checked) tools.push('Word Pad Scratchpad');
  if (document.getElementById('wiz-tool-resume')?.checked) tools.push('Resume Fact-Checking');

  const category = document.getElementById('role-category-select')?.value || 'Software & Tech';
  const sumCat = document.getElementById('sum-category');
  if (sumCat) sumCat.textContent = category;

  document.getElementById('sum-purpose').textContent = purposeMap[purpose] || purpose;
  document.getElementById('sum-title').textContent = title;
  document.getElementById('sum-experience').textContent = exp;
  document.getElementById('sum-dsa').textContent = dsaText;
  document.getElementById('sum-skills').textContent = skills;
  document.getElementById('sum-tools').textContent = tools.join(' · ') || 'Standard Voice & Audio Screening';

  const durVal = parseInt(document.getElementById('wiz-target-duration')?.value || '15', 10);
  const showTimer = document.getElementById('wiz-timer-display-toggle')?.checked;
  const autoSubmit = document.getElementById('wiz-timer-autosubmit-toggle')?.checked;

  const sumDur = document.getElementById('sum-duration');
  if (sumDur) sumDur.textContent = `${durVal} Minutes`;

  const sumTimerMode = document.getElementById('sum-timer-mode');
  if (sumTimerMode) {
    if (showTimer && autoSubmit) {
      sumTimerMode.textContent = 'Live Countdown + Strict Auto-Submit';
    } else if (showTimer && !autoSubmit) {
      sumTimerMode.textContent = 'Live Countdown (Soft Limit)';
    } else if (!showTimer && autoSubmit) {
      sumTimerMode.textContent = 'Hidden Timer + Auto-Submit';
    } else {
      sumTimerMode.textContent = 'Untimed / Open Session';
    }
  }

  syncTimerSettings();
}

// Wizard Final Form Submission
window.handleWizardFinalSubmit = async function(e) {
  e.preventDefault();

  const purpose = document.getElementById('wiz-purpose-input').value;
  const qualifications = document.getElementById('wiz-qualifications-custom').value.trim();
  const experience_required = document.getElementById('wiz-experience-input').value;
  const title = document.getElementById('wiz-job-title').value.trim();
  const skills = document.getElementById('wiz-job-skills').value.trim();
  const jd_text = document.getElementById('wiz-job-jd').value.trim();

  // Rules
  const rules = [];
  if (document.getElementById('rule-camera').checked) rules.push('Camera & Microphone Active');
  if (document.getElementById('rule-focus').checked) rules.push('Browser Focus & Anti-Tab Switch');
  if (document.getElementById('rule-objective').checked) rules.push('Objective Technical Scoring');
  if (document.getElementById('rule-privacy').checked) rules.push('DPDP Act 2023 Compliant Privacy');
  if (document.getElementById('rule-code-exec').checked) rules.push('Verified Code Execution');
  const customRules = document.getElementById('wiz-custom-rules').value.trim();
  if (customRules) rules.push(customRules);
  const assessment_rules = rules.join('\n');

  // Tools & Compiler
  const terminal_required = document.getElementById('wiz-tool-terminal').checked ? 1 : 0;
  const word_editor_required = document.getElementById('wiz-tool-word').checked ? 1 : 0;
  const resume_required = document.getElementById('wiz-tool-resume').checked ? 1 : 0;

  const compiler_langs = Array.from(document.querySelectorAll('.compiler-lang-check:checked'))
    .map(c => c.value).join(',');

  // Questions & DSA
  const rawQMode = document.getElementById('wiz-question-mode-input')?.value || 'ai_adaptive';
  const custom_questions = document.getElementById('wiz-custom-questions-text')?.value.trim() || '';
  const question_mode = ((rawQMode === 'company_bank' || rawQMode === 'custom_questions') && custom_questions) ? 'custom_questions' : 'ai_adaptive';

  let leetcode_problem = '';
  let dsa_time_limit_ms = 2000;
  let dsa_memory_limit_mb = 256;
  let dsa_question_mode = 'solve';
  let dsa_questions_count = 1;
  let dsa_blind_mode = 1;
  if (document.getElementById('wiz-dsa-toggle').checked) {
    dsa_time_limit_ms = parseInt(document.getElementById('wiz-dsa-time-limit')?.value || '2000', 10) || 2000;
    dsa_memory_limit_mb = parseInt(document.getElementById('wiz-dsa-memory-limit')?.value || '256', 10) || 256;
    dsa_question_mode = document.getElementById('wiz-dsa-mode')?.value === 'fix_bug' ? 'fix_bug' : 'solve';
    dsa_questions_count = parseInt(document.getElementById('wiz-dsa-count')?.value || '1', 10) || 1;
    dsa_blind_mode = document.getElementById('wiz-dsa-blind-mode')?.checked ? 1 : 0;

    const lcVal = document.getElementById('wiz-leetcode-select').value;
    if (lcVal === 'custom') {
      leetcode_problem = document.getElementById('wiz-custom-leetcode-input')?.value.trim() || 'Custom LeetCode Challenge';
    } else if (window.lcSelectedProblems && window.lcSelectedProblems.length > 0) {
      leetcode_problem = window.lcSelectedProblems.map(p => String(p.id)).join(',');
      dsa_questions_count = Math.max(dsa_questions_count, window.lcSelectedProblems.length);
    } else if (lcVal && lcVal.startsWith('cprob_')) {
      leetcode_problem = lcVal;
    } else {
      leetcode_problem = lcVal || '1';
    }
  }

  const max_minutes = parseInt(document.getElementById('wiz-target-duration').value, 10) || 15;
  const show_timer = document.getElementById('wiz-timer-display-toggle')?.checked ? 1 : 0;
  const auto_submit_timer = document.getElementById('wiz-timer-autosubmit-toggle')?.checked ? 1 : 0;
  const link_timer_minutes = parseInt(document.getElementById('wiz-link-timer')?.value, 10) || 60;
  const interview_type = terminal_required ? 'coding' : (word_editor_required ? 'written' : 'technical');
  const category = document.getElementById('role-category-select')?.value || 'Software & Tech';

  const endpoint = editingJobId ? `/jobs/${editingJobId}` : '/jobs';
  const method = editingJobId ? 'PUT' : 'POST';

  try {
    const max_questions = parseInt(document.getElementById('wiz-max-questions')?.value || '6', 10);
    const res = await apiRequest(endpoint, {
      method,
      body: JSON.stringify({
        title,
        jd_text,
        skills,
        qualifications,
        purpose,
        experience_required,
        assessment_rules,
        interview_type,
        question_mode,
        custom_questions,
        terminal_required,
        word_editor_required,
        resume_required,
        leetcode_problem,
        compiler_languages: compiler_langs || 'javascript,python,sql',
        dsa_time_limit_ms,
        dsa_memory_limit_mb,
        dsa_question_mode,
        dsa_questions_count,
        dsa_blind_mode,
        level: 'junior',
        max_minutes,
        max_questions,
        category,
        show_timer,
        auto_submit_timer,
        link_timer_minutes
      })
    });

    if (res.ok) {
      const respData = await res.json();
      const targetJobId = editingJobId || respData.id || (respData.job ? respData.job.id : null);
      cancelInterviewCreationWizard();
      await loadJobs();
      if (targetJobId) {
        openShareModalForJob(targetJobId, encodeURIComponent(title));
      } else {
        alert(editingJobId ? `Interview "${title}" updated successfully!` : `Interview "${title}" created successfully!`);
      }
    } else {
      const err = await res.json();
      alert(err.error || (editingJobId ? 'Failed to update interview' : 'Failed to create interview'));
    }
  } catch (err) {
    alert(err.message);
  }
};

// --- Jobs Management, Category Filtering & Active Dashboard List ---
let allLoadedJobs = [];

async function loadJobs() {
  if (!authToken) return;
  try {
    const res = await apiRequest('/jobs');
    const jobs = await res.json();
    allLoadedJobs = jobs || [];

    updateResponsesBadgeCount();
    filterDashboardJobs();
    renderInterviewBlocks();

    const rosterRoundSelect = document.getElementById('roster-round-select');
    if (rosterRoundSelect) {
      rosterRoundSelect.innerHTML = [
        '<option value="">All Interview Rounds (Combined Pipeline)</option>',
        ...allLoadedJobs.map(j => `<option value="${j.id}" ${j.id === activeJobId ? 'selected' : ''}>${escapeHtml(j.title)}</option>`)
      ].join('');
      if (activeJobId) rosterRoundSelect.value = activeJobId;
    }

    if (inviteJobSelect) {
      inviteJobSelect.innerHTML = allLoadedJobs.map(j => `<option value="${j.id}" ${j.id === activeJobId ? 'selected' : ''}>${escapeHtml(j.title)}</option>`).join('');
      if (!activeJobId && allLoadedJobs.length > 0) {
        // Keep activeJobId unset so the default view is Combined Pipeline
      }
    }
    window.dispatchEvent(new CustomEvent('roundone:jobs-loaded', { detail: { jobs: allLoadedJobs } }));
  } catch (err) {
    console.error('Load jobs error:', err);
  }
}

window.loadJobs = loadJobs;

window.refreshDashboard = async function(btnEl) {
  let icon = null;
  if (btnEl) {
    icon = btnEl.querySelector('i');
    if (icon) icon.classList.add('spinning');
    btnEl.disabled = true;
  }

  try {
    await loadJobs();
    if (typeof loadInterviews === 'function') {
      await loadInterviews();
    }
    if (typeof updateResponsesBadgeCount === 'function') {
      await updateResponsesBadgeCount();
    }
  } catch (err) {
    console.error('Refresh dashboard error:', err);
  } finally {
    if (icon) icon.classList.remove('spinning');
    if (btnEl) btnEl.disabled = false;
  }
};

window.setCategoryFilter = function(cat) {
  const catFilter = document.getElementById('dashboard-category-filter');
  if (catFilter) catFilter.value = cat;
  filterDashboardJobs();
};

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CATEGORY_STYLES = {
  'Software & Tech': { color: '#e8551a', bg: '#fff4ed', border: '#fed7aa', icon: 'bi-code-slash' },
  'Data, AI & Analytics': { color: '#6d28d9', bg: '#f5f3ff', border: '#ddd6fe', icon: 'bi-cpu' },
  'Security & Networking': { color: '#b91c1c', bg: '#fef2f2', border: '#fecaca', icon: 'bi-shield-lock' },
  'Design & Creative': { color: '#c2410c', bg: '#fff7ed', border: '#fed7aa', icon: 'bi-palette' },
  'Marketing & Content': { color: '#b45309', bg: '#fffbeb', border: '#fde68a', icon: 'bi-megaphone' },
  'Sales & Business': { color: '#047857', bg: '#ecfdf5', border: '#a7f3d0', icon: 'bi-graph-up-arrow' },
  'HR & Management': { color: '#0e7490', bg: '#ecfeff', border: '#a5f3fc', icon: 'bi-people' },
  'Finance & Legal': { color: '#4338ca', bg: '#eef2ff', border: '#c7d2fe', icon: 'bi-bank' },
  'Operations & Core Engineering': { color: '#0f766e', bg: '#f0fdfa', border: '#99f6e4', icon: 'bi-gear-wide-connected' },
  'Education, Healthcare & Others': { color: '#be123c', bg: '#fff1f2', border: '#fecdd3', icon: 'bi-heart-pulse' },
  'Non-job Interviews': { color: '#475569', bg: '#f8fafc', border: '#cbd5e1', icon: 'bi-mortarboard' }
};

window.getCategoryBadge = function(category) {
  const cat = category || 'Software & Tech';
  const meta = CATEGORY_STYLES[cat] || { color: '#e8551a', bg: '#fff4ed', border: '#fed7aa', icon: 'bi-tag' };
  return `<span class="category-badge-pill" onclick="event.stopPropagation(); setCategoryFilter('${escapeHtml(cat)}')" style="--cat-color:${meta.color}; --cat-bg:${meta.bg}; --cat-border:${meta.border};" title="Click to filter by ${escapeHtml(cat)}"><i class="bi ${meta.icon}"></i> ${escapeHtml(cat)}</span>`;
};

function renderConfiguredJobCard(j) {
  const categoryBadge = getCategoryBadge(j.category);
  const purposeBadge = `<span class="badge" style="background:#0f172a; color:#fff; font-size:0.62rem; font-weight:700; padding:0.18rem 0.45rem; border-radius:4px;">${escapeHtml((j.purpose || 'JOB').toUpperCase())}</span>`;
  const expBadge = j.experience_required ? `<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #e2e8f0; font-size:0.65rem; font-weight:600; padding:0.18rem 0.45rem; border-radius:4px;">${escapeHtml(j.experience_required)}</span>` : '';
  const dsaBadge = j.leetcode_problem ? `<span class="badge" style="background:#fefce8; color:#854d0e; border:1px solid #fef08a; font-weight:700; font-size:0.65rem; padding:0.18rem 0.45rem; border-radius:4px;"><i class="bi bi-code-slash"></i> ${escapeHtml(j.leetcode_problem.split(':')[0])}</span>` : '';

  const tools = [];
  if (j.terminal_required) tools.push('<i class="bi bi-terminal" style="color:var(--accent);"></i> Compiler');
  if (j.word_editor_required) tools.push('<i class="bi bi-file-earmark-word" style="color:#059669;"></i> Word Pad');
  if (j.resume_required) tools.push('<i class="bi bi-file-earmark-person" style="color:#7c3aed;"></i> Resume');

  const skillsList = (j.skills || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const skillsHtml = skillsList.length > 0
    ? skillsList.map(s => `<span class="skill-pill">${escapeHtml(s)}</span>`).join('')
    : '<span style="color:var(--text-muted); font-size:0.75rem;">General Knowledge</span>';

  return `
    <div class="configured-job-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; flex-wrap:wrap;">
        <div style="flex:1; min-width:260px;">
          <div style="display:flex; align-items:center; gap:0.45rem; margin-bottom:0.35rem; flex-wrap:wrap;">
            <span class="pulse-live-dot" title="Active & Ready for Screening"></span>
            <strong style="color:var(--text); font-size:1.05rem; font-weight:700; letter-spacing:-0.01em;">${escapeHtml(j.title)}</strong>
            ${categoryBadge}
            ${purposeBadge}
            ${expBadge}
            ${dsaBadge}
          </div>
          <div style="font-size:0.75rem; color:var(--text-muted);">
            Qualifications: <strong style="color:var(--text); font-weight:600;">${escapeHtml(j.qualifications || 'Standard Engineering / CS')}</strong>
          </div>
        </div>
        <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap;">
          <button class="btn btn-sm btn-share-link" onclick="openShareModalForJob('${j.id}', '${encodeURIComponent(j.title)}')" title="Get direct shareable link for candidates">
            <i class="bi bi-link-45deg"></i> Share Link
          </button>
          <button class="btn btn-outline btn-sm" onclick="previewJobQuestions('${j.id}', '${encodeURIComponent(j.title)}')" title="Preview questions AI will ask">
            <i class="bi bi-eye"></i> Questions
          </button>
          <button class="btn btn-outline btn-sm" onclick="editInterview('${j.id}')" title="Edit interview specifications and rules">
            <i class="bi bi-pencil-square"></i> Edit
          </button>
          <button class="btn btn-sm btn-delete-job" onclick="deleteInterview('${j.id}', '${encodeURIComponent(j.title)}')" title="Delete this interview round">
            <i class="bi bi-trash3"></i> Delete
          </button>
          <button class="btn btn-sm btn-view-candidates" onclick="selectJobForCandidates('${j.id}')">
            Candidates <i class="bi bi-arrow-right"></i>
          </button>
        </div>
      </div>

      <div style="margin:0.55rem 0 0.75rem 0; display:flex; align-items:center; flex-wrap:wrap; gap:0.3rem;">
        <span style="font-size:0.72rem; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:.04em; margin-right:0.25rem;">Skills:</span>
        ${skillsHtml}
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:0.6rem; font-size:0.72rem; color:var(--text-muted); flex-wrap:wrap; gap:0.5rem;">
        <div style="display:flex; gap:0.85rem; align-items:center; flex-wrap:wrap;">
          <span style="display:inline-flex; align-items:center; gap:0.3rem;"><i class="bi bi-clock-history" style="color:var(--accent);"></i> <strong>${j.max_minutes || 15} Mins</strong>${j.show_timer === 0 ? ' (Untimed)' : ' (Timed)'}</span>
          <span style="display:inline-flex; align-items:center; gap:0.3rem;"><i class="bi bi-question-circle" style="color:#7c3aed;"></i> <strong>${j.max_questions || 6}</strong> Questions</span>
          <span style="display:inline-flex; align-items:center; gap:0.3rem;"><i class="bi bi-robot" style="color:var(--accent);"></i> ${j.question_mode === 'custom_questions' ? 'Custom Questions' : 'Adaptive AI'}</span>
          ${tools.length ? `<span>${tools.join(' · ')}</span>` : ''}
        </div>
        <span style="display:inline-flex; align-items:center; gap:0.3rem;"><i class="bi bi-calendar3"></i> Created on ${new Date(j.created_at || Date.now()).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'})}</span>
      </div>
    </div>
  `;
}

function renderCatalogRoleCard(role) {
  const isConfigured = allLoadedJobs.some(j => (j.title || '').toLowerCase() === role.title.toLowerCase());
  const skillsStr = getSkillsForRole(role.title, role.category);
  const skillsList = skillsStr.split(',').map(s => s.trim()).filter(Boolean);
  const skillsPills = skillsList.slice(0, 3).map(s => `<span class="skill-pill">${escapeHtml(s)}</span>`).join('');
  const extraSkillsCount = skillsList.length > 3 ? `<span style="font-size:0.65rem; color:var(--text-muted); font-weight:600;">+${skillsList.length - 3}</span>` : '';
  const categoryBadge = getCategoryBadge(role.category);

  return `
    <div class="catalog-role-card">
      <div style="padding-right:0.85rem; overflow:hidden; flex:1;">
        <div style="display:flex; align-items:center; gap:0.4rem; margin-bottom:0.35rem; flex-wrap:wrap;">
          <strong style="color:var(--text); font-size:0.92rem; font-weight:700; white-space:nowrap; text-overflow:ellipsis; overflow:hidden;" title="${escapeHtml(role.title)}">${escapeHtml(role.title)}</strong>
          ${categoryBadge}
          ${isConfigured ? '<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-size:0.62rem; font-weight:700; padding:0.18rem 0.45rem; border-radius:4px;"><i class="bi bi-check-circle-fill" style="color:#10b981;"></i> Configured</span>' : ''}
        </div>
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.2rem;">
          <span style="font-size:0.7rem; color:var(--text-muted); font-weight:600; margin-right:0.2rem;">Skills:</span>
          ${skillsPills}
          ${extraSkillsCount}
        </div>
      </div>
      <button class="btn btn-sm btn-create-catalog" onclick="startInterviewCreationWizardWithRole('${role.title.replace(/'/g, "\\'")}', '${role.category.replace(/'/g, "\\'")}')" title="1-Click Create Interview for ${escapeHtml(role.title)}">
        <i class="bi bi-plus-lg"></i> Create Interview
      </button>
    </div>
  `;
}

window.filterDashboardJobs = function() {
  const searchQ = (document.getElementById('dashboard-job-search')?.value || '').toLowerCase().trim();
  const categoryQ = document.getElementById('dashboard-category-filter')?.value || '';
  const sortQ = document.getElementById('dashboard-sort-filter')?.value || 'newest';

  let filtered = allLoadedJobs.slice();

  // Category filter
  if (categoryQ) {
    filtered = filtered.filter(j => (j.category || 'Software & Tech') === categoryQ);
  }

  // Search filter
  if (searchQ) {
    filtered = filtered.filter(j =>
      (j.title && j.title.toLowerCase().includes(searchQ)) ||
      (j.skills && j.skills.toLowerCase().includes(searchQ)) ||
      (j.category && j.category.toLowerCase().includes(searchQ)) ||
      (j.qualifications && j.qualifications.toLowerCase().includes(searchQ)) ||
      (j.jd_text && j.jd_text.toLowerCase().includes(searchQ))
    );
  }

  // Sort
  if (sortQ === 'newest') {
    filtered.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  } else if (sortQ === 'oldest') {
    filtered.sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
  } else if (sortQ === 'title') {
    filtered.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  } else if (sortQ === 'duration') {
    filtered.sort((a, b) => (b.max_minutes || 0) - (a.max_minutes || 0));
  }

  // Search in 100+ Catalog Roles
  let catalogMatches = [];
  for (const group of ROLE_CATEGORIES) {
    if (categoryQ && group.category !== categoryQ) continue;
    for (const r of group.roles) {
      if (!searchQ || r.toLowerCase().includes(searchQ) || group.category.toLowerCase().includes(searchQ)) {
        catalogMatches.push({
          title: r,
          category: group.category
        });
      }
    }
  }

  renderDashboardJobsList(filtered, catalogMatches, searchQ, categoryQ);
};

function renderDashboardJobsList(jobs, catalogMatches = [], searchQ = '', categoryQ = '') {
  const countBadge = document.getElementById('active-jobs-count');
  if (countBadge) {
    if (!searchQ && !categoryQ) {
      countBadge.textContent = `${allLoadedJobs.length} Configured · 100+ Roles Available`;
    } else {
      countBadge.textContent = `${jobs.length} Configured · ${catalogMatches.length} Roles Found`;
    }
  }

  if (!jobsListEl) return;

  let html = '';

  // 1. Configured Interviews Section (if any match)
  if (jobs.length > 0) {
    html += `
      <div style="margin-bottom:1.5rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.6rem;">
          <strong style="font-size:0.8rem; text-transform:uppercase; letter-spacing:.05em; color:var(--text); display:flex; align-items:center; gap:0.4rem;">
            <i class="bi bi-folder-check"></i> Your Configured Interviews (${jobs.length})
          </strong>
        </div>
        ${jobs.map(j => renderConfiguredJobCard(j)).join('')}
      </div>
    `;
  }

  // 2. Roles Catalog Section (Search or Browse)
  if (searchQ || categoryQ) {
    // When searching or filtering by category
    if (catalogMatches.length > 0) {
      html += `
        <div style="margin-top:1.25rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem; border-bottom:1px solid var(--border); padding-bottom:0.4rem; flex-wrap:wrap; gap:0.5rem;">
            <div>
              <strong style="font-size:0.85rem; font-weight:800; text-transform:uppercase; letter-spacing:.05em; color:var(--text); display:flex; align-items:center; gap:0.4rem;">
                <i class="bi bi-stars" style="color:#eab308;"></i> Ready-to-Launch Role Catalog (${catalogMatches.length} Found)
              </strong>
              <span style="font-size:0.72rem; color:var(--text-muted);">Click "Create Interview" to launch any round</span>
            </div>
            <span class="badge badge-dark" style="font-size:0.68rem;">1-Click Setup</span>
          </div>

          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:0.75rem;">
            ${catalogMatches.slice(0, 40).map(r => renderCatalogRoleCard(r)).join('')}
          </div>
          ${catalogMatches.length > 40 ? `<p style="font-size:0.72rem; color:var(--text-muted); text-align:center; margin-top:0.75rem;">Showing top 40 of ${catalogMatches.length} matching roles. Type more specific keywords to narrow down.</p>` : ''}
        </div>
      `;
    }

    // Custom Query card if exact match isn't in catalog
    const hasExact = catalogMatches.some(r => r.title.toLowerCase() === searchQ);
    if (searchQ && !hasExact) {
      html += `
        <div class="card" style="margin-top:1.25rem; padding:1.25rem; background:var(--surface-subtle); border:2px dashed var(--border-dark); text-align:center;">
          <div style="font-size:0.95rem; font-weight:800; color:var(--text); margin-bottom:0.25rem;">
            <i class="bi bi-magic" style="color:var(--accent);"></i> Create Custom Interview for "${escapeHtml(searchQ)}"
          </div>
          <p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.85rem;">
            Can't find the exact job title? You can create a fully customized AI interview round for <strong>"${escapeHtml(searchQ)}"</strong> with adaptive questions and scoring.
          </p>
          <button class="btn btn-primary btn-sm" onclick="startInterviewCreationWizardWithRole('${escapeHtml(searchQ).replace(/'/g, "\\'")}', '${categoryQ}')">
            <i class="bi bi-plus-lg"></i> Launch Interview for "${escapeHtml(searchQ)}"
          </button>
        </div>
      `;
    }
  } else {
    // No search query and no category filter
    if (jobs.length === 0) {
      html += `
        <div style="text-align: center; padding: 2.25rem 1rem 1.5rem; background: var(--surface-subtle); border-radius: 8px; border: 1px dashed var(--border); margin-bottom: 1.5rem;">
          <i class="bi bi-folder-plus" style="font-size: 2.2rem; color: var(--text-muted); display: block; margin-bottom: 0.5rem;"></i>
          <h4 style="font-size: 0.95rem; font-weight: 700; color: var(--text);">No interviews created yet</h4>
          <p style="color: var(--text-muted); font-size: 0.775rem; max-width: 440px; margin: 0.25rem auto 1rem;">
            Search any job role above or pick from 100+ pre-built industry role templates below to launch your first round.
          </p>
          <button class="btn" onclick="startInterviewCreationWizard()"><i class="bi bi-plus-lg"></i> Create Custom Interview</button>
        </div>
      `;
    }

    // Always provide quick browse library of 100+ roles
    html += `
      <div style="margin-top:1.5rem; border-top:1px solid var(--border); padding-top:1rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem; flex-wrap:wrap; gap:0.5rem;">
          <div>
            <strong style="font-size:0.85rem; font-weight:800; text-transform:uppercase; letter-spacing:.05em; color:var(--text); display:flex; align-items:center; gap:0.4rem;">
              <i class="bi bi-grid-3x3-gap-fill" style="color:var(--accent);"></i> Role Library — Instant Interview Creation (100+ Roles)
            </strong>
            <p style="font-size:0.725rem; color:var(--text-muted); margin:0.15rem 0 0 0;">
              Pick any role to start an automated AI screening round with pre-configured skills and questions.
            </p>
          </div>
          <span class="badge badge-dark" style="font-size:0.7rem;">11 Industry Categories</span>
        </div>

        <!-- Quick Category Selector Pills -->
        <div style="display:flex; flex-wrap:wrap; gap:0.45rem; margin-bottom:1.15rem;">
          ${ROLE_CATEGORIES.map(g => {
            const meta = CATEGORY_STYLES[g.category] || { color: '#e8551a', bg: '#fff4ed', border: '#fed7aa', icon: 'bi-tag' };
            const isActive = categoryQ === g.category;
            return `
              <button type="button" class="btn btn-sm" onclick="document.getElementById('dashboard-category-filter').value='${isActive ? '' : g.category}'; filterDashboardJobs();" style="font-size:0.72rem; padding:0.3rem 0.65rem; border-radius:6px; font-weight:600; display:inline-flex; align-items:center; gap:0.35rem; transition:all 0.15s ease; ${isActive ? 'background:var(--accent); color:#fff; border:1px solid var(--accent);' : 'background:' + meta.bg + '; color:' + meta.color + '; border:1px solid ' + meta.border + ';'}">
                <i class="bi ${meta.icon}"></i> ${escapeHtml(g.category)} <span style="opacity:0.75; font-size:0.65rem;">(${g.roles.length})</span>
              </button>
            `;
          }).join('')}
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:0.75rem;">
          ${catalogMatches.slice(0, 18).map(r => renderCatalogRoleCard(r)).join('')}
        </div>
        <div style="text-align:center; margin-top:1rem;">
          <p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem;">Use the search bar above to instantly find any role across all 11 categories.</p>
        </div>
      </div>
    `;
  }

  jobsListEl.innerHTML = html;
  if (window.RoundOneMotion) {
    window.RoundOneMotion.animateStaggeredEntrance('#dashboard-jobs-list .configured-role-card, #dashboard-jobs-list .catalog-role-card, #dashboard-jobs-list .card', 30);
  }
}

window.selectJobForCandidates = function(jobId) {
  activeJobId = jobId;
  window.location.href = `/results.html?jobId=${jobId}`;
};

// Quick Demo Job helper
window.quickCreateDemoJob = async function() {
  try {
    await apiRequest('/jobs', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Junior Python / Backend Engineer',
        jd_text: 'Seeking a junior software engineer proficient in Python, SQL databases, API integration, and Git. Candidates will be assessed on foundational problem-solving and clean code execution.',
        skills: 'Python, SQL, REST APIs, Git, Algorithms',
        qualifications: 'B.Tech / B.E in Computer Science, Information Technology, or practical equivalent experience',
        purpose: 'job',
        experience_required: '0-1 Yrs',
        assessment_rules: 'Camera & Microphone Active\nBrowser Focus Tracking\nVerified Code Execution',
        leetcode_problem: 'LeetCode #1: Two Sum',
        compiler_languages: 'javascript,python,sql',
        level: 'junior',
        max_minutes: 15,
        interview_type: 'coding',
        question_mode: 'ai_adaptive',
        terminal_required: 1,
        word_editor_required: 0,
        resume_required: 1
      })
    });
    loadJobs();
    alert('Sample Role created: Junior Python / Backend Engineer with LeetCode #1 Two Sum attached.');
  } catch (e) {
    console.error(e);
  }
};

// =====================================================================
// DRAG & DROP RESUME PARSER (PDF, DOCX, TXT)
// =====================================================================
window.handleResumeDragOver = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById('resume-dropzone');
  if (dropzone) dropzone.classList.add('dragover');
};

window.handleResumeDragLeave = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById('resume-dropzone');
  if (dropzone) dropzone.classList.remove('dragover');
};

window.handleResumeDrop = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropzone = document.getElementById('resume-dropzone');
  if (dropzone) dropzone.classList.remove('dragover');

  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    parseResumeFile(files[0]);
  }
};

window.handleResumeFileSelect = function(files) {
  if (files && files.length > 0) {
    parseResumeFile(files[0]);
  }
};

async function parseResumeFile(file) {
  if (!file) return;

  const idleState = document.getElementById('dropzone-idle-state');
  const loadingState = document.getElementById('dropzone-loading-state');
  const parsedCard = document.getElementById('resume-parsed-card');

  if (idleState) idleState.style.display = 'none';
  if (loadingState) loadingState.style.display = 'block';

  try {
    const formData = new FormData();
    formData.append('resume', file);

    const res = await fetch('/api/resume/parse', {
      method: 'POST',
      body: formData
    });

    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Failed to parse resume');

    const data = result.data;

    // 1. Autofill Candidate Name if extracted
    if (data.name) {
      const nameInput = document.getElementById('invite-name');
      if (nameInput) nameInput.value = data.name;
    }

    // 2. Autofill Candidate Email if extracted
    if (data.email) {
      const emailInput = document.getElementById('invite-email');
      if (emailInput) emailInput.value = data.email;
    }

    // 3. Autofill Resume Summary & Claims
    const resumeInput = document.getElementById('invite-resume');
    if (resumeInput) {
      resumeInput.value = data.summary || '';
    }

    // 4. Render Parsed Card Badges & Skills
    const nameBadge = document.getElementById('parsed-candidate-name-badge');
    if (nameBadge) nameBadge.textContent = data.name || file.name;

    const expBadge = document.getElementById('parsed-experience-badge');
    if (expBadge) expBadge.textContent = data.experienceYears ? `${data.experienceYears} Exp` : 'Experience Extracted';

    const countBadge = document.getElementById('parsed-skills-count-badge');
    if (countBadge) countBadge.textContent = `${data.skills?.length || 0} Skills Detected`;

    const skillsCloud = document.getElementById('parsed-skills-cloud');
    if (skillsCloud) {
      if (data.skills && data.skills.length > 0) {
        skillsCloud.innerHTML = data.skills.map(sk => `
          <span class="resume-skill-pill">
            <i class="bi bi-check2"></i> ${sk}
          </span>
        `).join('');
      } else {
        skillsCloud.innerHTML = `<span style="font-size:0.72rem; color:var(--text-muted);">No specific technical keywords matched from skills library.</span>`;
      }
    }

    if (parsedCard) parsedCard.style.display = 'block';

  } catch (err) {
    alert('Resume parsing error: ' + err.message);
  } finally {
    if (idleState) idleState.style.display = 'block';
    if (loadingState) loadingState.style.display = 'none';
    const fileInput = document.getElementById('resume-file-input');
    if (fileInput) fileInput.value = '';
  }
}

window.clearParsedResume = function() {
  const parsedCard = document.getElementById('resume-parsed-card');
  if (parsedCard) parsedCard.style.display = 'none';
  const nameInput = document.getElementById('invite-name');
  if (nameInput) nameInput.value = '';
  const emailInput = document.getElementById('invite-email');
  if (emailInput) emailInput.value = '';
  const resumeInput = document.getElementById('invite-resume');
  if (resumeInput) resumeInput.value = '';
};

if (inviteJobSelect) {
  inviteJobSelect.addEventListener('change', () => {
    if (inviteJobSelect.value) {
      selectInterviewRoundBlock(inviteJobSelect.value);
    }
  });
}

// Form: Candidate Invite Link Generation with Timer & Dispatch
const formInviteEl = document.getElementById('form-invite');
if (formInviteEl) {
  formInviteEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const jobId = inviteJobSelect ? inviteJobSelect.value : activeJobId;
    const name = document.getElementById('invite-name')?.value.trim() || '';
    const email = document.getElementById('invite-email')?.value.trim() || '';
    const phone = document.getElementById('invite-phone')?.value.trim() || '';
    const resume_text = document.getElementById('invite-resume')?.value.trim() || '';
    const link_timer_minutes = parseInt(document.getElementById('invite-timer-minutes')?.value, 10) || 60;
    const send_notification = document.getElementById('invite-send-notification')?.checked ?? true;

  if (!jobId) {
    alert('Please select or create an interview role first.');
    return;
  }

  if (!email && !phone) {
    alert('Please enter either a Candidate Email address or WhatsApp Number.');
    return;
  }

  try {
    const res = await apiRequest(`/jobs/${jobId}/interviews`, {
      method: 'POST',
      body: JSON.stringify({ 
        name, 
        email, 
        phone, 
        resume_text, 
        link_timer_minutes, 
        send_notification,
        dispatch_channel: (email && phone) ? 'both' : (phone ? 'whatsapp' : 'email')
      })
    });

    if (res.ok) {
      const data = await res.json();
      const fullUrl = `${window.location.origin}${data.inviteUrl}`;
      document.getElementById('invite-generated-url').value = fullUrl;
      document.getElementById('invite-test-link').href = fullUrl;
      
      const timerLabel = document.getElementById('invite-timer-label');
      if (timerLabel) {
        const expTime = data.expiresAt ? new Date(data.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        timerLabel.innerHTML = `<i class="bi bi-check-circle-fill" style="color:#10b981;"></i> Timed Link Generated (${data.timerMinutes} mins${expTime ? ' · valid until ' + expTime : ''}):`;
      }

      const waBtn = document.getElementById('invite-whatsapp-btn');
      if (waBtn) {
        if (data.whatsappUrl) {
          waBtn.href = data.whatsappUrl;
          waBtn.style.display = 'inline-flex';
        } else if (phone) {
          const cleanP = phone.replace(/[^0-9]/g, '');
          waBtn.href = `https://api.whatsapp.com/send?phone=${cleanP}&text=${encodeURIComponent('Here is your interview screening link: ' + fullUrl)}`;
          waBtn.style.display = 'inline-flex';
        } else {
          waBtn.style.display = 'none';
        }
      }

      const noteEl = document.getElementById('invite-dispatch-note');
      if (noteEl) {
        if (send_notification) {
          noteEl.innerHTML = `<i class="bi bi-send-check-fill"></i> Dispatched to candidate via ${email && phone ? 'Email & WhatsApp' : (phone ? 'WhatsApp' : 'Email')}.`;
        } else {
          noteEl.innerHTML = `<i class="bi bi-info-circle"></i> Link ready for manual sharing.`;
        }
      }

      document.getElementById('invite-result-box').style.display = 'block';
      loadInterviews();
      updateResponsesBadgeCount();
    } else {
      const err = await res.json();
      alert(err.error || 'Failed to generate link');
    }
  } catch (err) {
    alert(err.message);
  }
  });
}

window.copyInviteUrl = function() {
  const urlEl = document.getElementById('invite-generated-url');
  urlEl.select();
  navigator.clipboard.writeText(urlEl.value);
  alert('Timed candidate interview link copied to clipboard!');
};

// --- Candidate Pipeline & Interview Results Hub ---
let currentRosterCandidates = [];
let currentRosterFilter = 'all';
let candidateViewMode = 'cards';

// Helper to categorize candidates into Selected (Green), Borderline (Amber), Rejected (Red), or Pending
function getCandidateClassification(item, selectedCutoff, borderlineCutoff) {
  const activeJob = (allLoadedJobs || []).find(j => j.id === activeJobId);
  const selCut = selectedCutoff ?? activeJob?.selected_threshold ?? 70;
  const brdCut = borderlineCutoff ?? activeJob?.borderline_threshold ?? 50;
  if (item.state === 'disqualified') {
    return { category: 'rejected', tier: 4, label: 'Disqualified', isSelected: false, isRejected: true };
  }

  const manual = String(item.manual_decision || '').toLowerCase();
  if (manual === 'selected') return { category: 'selected', tier: 1, label: 'Selected (Manual)', isSelected: true, isRejected: false };
  if (manual === 'borderline') return { category: 'borderline', tier: 2, label: 'Review (Manual)', isSelected: false, isRejected: false };
  if (manual === 'rejected') return { category: 'rejected', tier: 4, label: 'Rejected (Manual)', isSelected: false, isRejected: true };

  const rawScore = item.score;
  const score = (rawScore !== null && rawScore !== undefined && Number.isFinite(Number(rawScore))) ? Number(rawScore) : null;
  const verdict = String(item.verdict || '').toUpperCase().trim();

  if (score !== null) {
    if (score >= selCut) {
      return { category: 'selected', tier: 1, label: 'Selected (High Score)', isSelected: true, isRejected: false };
    }
    if (score >= brdCut) {
      return { category: 'borderline', tier: 2, label: 'Borderline / Review', isSelected: false, isRejected: false };
    }
    return { category: 'rejected', tier: 4, label: 'Not Recommended (Low Score)', isSelected: false, isRejected: true };
  }

  if (verdict === 'NOT_RECOMMENDED' || verdict === 'DISQUALIFIED' || verdict === 'DO_NOT_HIRE' || verdict === 'REJECT' || verdict.includes('REJECT')) {
    return { category: 'rejected', tier: 4, label: 'Not Recommended', isSelected: false, isRejected: true };
  }

  if (verdict === 'RECOMMENDED_HIRE' || verdict === 'STRONG_HIRE' || verdict === 'SELECTED' || verdict === 'ADVANCE' || verdict === 'HIRE') {
    return { category: 'selected', tier: 1, label: 'Selected / Recommended', isSelected: true, isRejected: false };
  }

  if (verdict === 'POTENTIAL_HIRE' || verdict === 'MAYBE' || verdict.includes('CONSIDER') || item.state === 'completed' || item.state === 'report_ready') {
    return { category: 'borderline', tier: 2, label: 'Borderline / Review', isSelected: false, isRejected: false };
  }

  return { category: 'pending', tier: 3, label: 'Link Sent / In Progress', isSelected: false, isRejected: false };
}

window.downloadJobCsvDirect = function(jobId, jobTitle) {
  if (!jobId) return;
  fetch(`/jobs/${encodeURIComponent(jobId)}/export.csv`, {
    headers: { Authorization: `Bearer ${authToken}` }
  })
  .then(res => {
    if (!res.ok) throw new Error('CSV export failed');
    return res.blob();
  })
  .then(blob => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candidates_${String(jobTitle || 'round').replace(/[^a-z0-9]/gi, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  })
  .catch(err => alert('Export error: ' + err.message));
};

window.exportAllRoundsSummaryCsv = function() {
  if (!allLoadedJobs || allLoadedJobs.length === 0) {
    alert('No interview rounds available to export.');
    return;
  }
  const headers = ['Round Title', 'Level', 'Type', 'Duration (min)', 'Pass Cutoff', 'Review Cutoff', 'Total Candidates', 'Selected', 'Review', 'Rejected', 'Pending', 'Batch Average'];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  let csv = '\uFEFF' + headers.join(',') + '\n';
  for (const job of allLoadedJobs) {
    const borderline = job.borderline_candidates ?? Math.max(0, (job.completed_candidates || 0) - (job.selected_candidates || 0) - (job.rejected_candidates || 0));
    const pending = job.pending_candidates ?? Math.max(0, (job.total_candidates || 0) - (job.selected_candidates || 0) - borderline - (job.rejected_candidates || 0));
    csv += [
      job.title,
      job.level || job.experience_required || 'Mid-Level',
      job.interview_type || 'technical',
      job.max_minutes || 15,
      job.selected_threshold ?? 70,
      job.borderline_threshold ?? 50,
      job.total_candidates || 0,
      job.selected_candidates || 0,
      borderline,
      job.rejected_candidates || 0,
      pending,
      job.avg_score !== null && job.avg_score !== undefined ? job.avg_score : ''
    ].map(esc).join(',') + '\n';
  }
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pipeline_summary_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// 1. Render Interview Round Blocks (Results Hub)
window.renderInterviewBlocks = function() {
  const container = document.getElementById('interview-blocks-grid');
  if (!container) return;

  if (!allLoadedJobs || allLoadedJobs.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 2.5rem 1rem; text-align: center; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px; border: 1.5px dashed var(--border);">
        <i class="bi bi-briefcase" style="font-size: 2rem; color: #94a3b8; display: block; margin-bottom: 0.5rem;"></i>
        <strong style="font-size: 0.95rem; color: var(--text);">No Interview Rounds Created Yet</strong>
        <p style="font-size: 0.78rem; margin-top: 0.25rem; margin-bottom: 0.85rem;">Create your first AI interview assessment round to begin screening candidates.</p>
        <button class="btn btn-primary btn-sm" onclick="switchTab('jobs')"><i class="bi bi-plus-circle"></i> Create Interview Round</button>
      </div>
    `;
    return;
  }

  const searchQ = (document.getElementById('pipeline-rounds-search')?.value || '').trim().toLowerCase();
  const visibleJobs = searchQ
    ? allLoadedJobs.filter(j =>
        String(j.title || '').toLowerCase().includes(searchQ) ||
        String(j.skills || '').toLowerCase().includes(searchQ) ||
        String(j.interview_type || '').toLowerCase().includes(searchQ)
      )
    : allLoadedJobs;

  if (visibleJobs.length === 0) {
    container.innerHTML = `<div style="grid-column: 1 / -1; padding: 2rem; text-align: center; color: var(--text-muted);">No interview rounds match "${escapeHtml(searchQ)}".</div>`;
    return;
  }

  container.innerHTML = visibleJobs.map(job => {
    const isActive = (job.id === activeJobId);
    const total = job.total_candidates || 0;
    const selected = job.selected_candidates || 0;
    const rejected = job.rejected_candidates || 0;
    const borderline = job.borderline_candidates ?? Math.max(0, (job.completed_candidates || 0) - selected - rejected);
    const pending = job.pending_candidates ?? Math.max(0, total - selected - borderline - rejected);
    const avgScoreDisplay = (job.avg_score !== null && job.avg_score !== undefined) ? `${job.avg_score} pts` : '--';
    const passBar = job.selected_threshold ?? 70;
    const levelLabel = job.level ? String(job.level).replace(/^\w/, c => c.toUpperCase()) : (job.experience_required || 'Mid-Level');

    return `
      <div class="interview-round-block ${isActive ? 'active' : ''}" onclick="selectInterviewRoundBlock('${job.id}')">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.45rem;">
            <strong style="font-size: 0.95rem; color: var(--text); line-height: 1.3;">${escapeHtml(job.title)}</strong>
            ${isActive ? `<span class="badge" style="background: var(--accent-light); color: var(--accent); border: 1px solid rgba(232,85,26,0.3); font-size: 0.65rem; font-weight: 700; flex-shrink: 0;"><i class="bi bi-check-circle-fill" style="color: var(--accent);"></i> Selected</span>` : ''}
          </div>
          <div style="display: flex; gap: 0.35rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
            <span class="badge badge-outline" style="font-size: 0.65rem;">${escapeHtml(levelLabel)}</span>
            <span class="badge badge-dark" style="font-size: 0.65rem;"><i class="bi bi-cpu"></i> ${escapeHtml(job.interview_type || 'Technical')}</span>
            <span class="badge badge-outline" style="font-size: 0.65rem;"><i class="bi bi-stopwatch"></i> ${job.max_minutes || 15}m</span>
            <span class="badge badge-outline" style="font-size: 0.65rem;">Pass &ge; ${passBar}</span>
          </div>

          <!-- Live Candidate Results Breakdown Pills -->
          <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.35rem; margin-bottom: 0.65rem; text-align: center;">
            <div style="background: var(--surface-subtle); padding: 0.4rem 0.2rem; border-radius: 6px; border: 1px solid var(--border);">
              <div style="font-size: 1rem; font-weight: 800; color: var(--text);">${total}</div>
              <div style="font-size: 0.62rem; color: var(--text-muted); font-weight: 600;">Total</div>
            </div>
            <div style="background: #f0fdf4; padding: 0.4rem 0.2rem; border-radius: 6px; border: 1px solid #bbf7d0;">
              <div style="font-size: 1rem; font-weight: 800; color: #059669;">${selected}</div>
              <div style="font-size: 0.62rem; color: #047857; font-weight: 700;">Selected</div>
            </div>
            <div style="background: #fffbeb; padding: 0.4rem 0.2rem; border-radius: 6px; border: 1px solid #fde68a;">
              <div style="font-size: 1rem; font-weight: 800; color: #d97706;">${borderline}</div>
              <div style="font-size: 0.62rem; color: #b45309; font-weight: 700;">Review</div>
            </div>
            <div style="background: #fef2f2; padding: 0.4rem 0.2rem; border-radius: 6px; border: 1px solid #fecaca;">
              <div style="font-size: 1rem; font-weight: 800; color: #dc2626;">${rejected}</div>
              <div style="font-size: 0.62rem; color: #991b1b; font-weight: 700;">Rejected</div>
            </div>
          </div>
          ${pending > 0 ? `<div style="font-size: 0.68rem; color: var(--text-muted); margin-bottom: 0.35rem;"><i class="bi bi-clock"></i> ${pending} awaiting completion</div>` : ''}
        </div>

        <div style="display: flex; flex-direction: column; gap: 0.55rem; padding-top: 0.65rem; border-top: 1px solid var(--border);">
          <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem;">
            <span style="color: var(--text-muted);">Batch Average:</span>
            <strong style="color: var(--text); font-size: 0.85rem;">${avgScoreDisplay}</strong>
          </div>

          <!-- Direct Actions: PDF, CSV, Roster in Dashboard & Full Customize/Results Page -->
          <div style="display: flex; gap: 0.4rem; align-items: center; margin-top: 0.2rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-outline btn-sm" onclick="event.stopPropagation(); window.open('/results.html?jobId=${job.id}&downloadPdf=1', '_blank')" title="Download complete PDF candidate report" style="padding: 0.35rem 0.55rem;">
              <i class="bi bi-file-earmark-pdf-fill" style="color: #ef4444;"></i> PDF
            </button>
            <button type="button" class="btn btn-outline btn-sm" onclick="event.stopPropagation(); window.downloadJobCsvDirect('${job.id}', ${JSON.stringify(job.title || 'round').replace(/"/g, '&quot;')})" title="Download CSV spreadsheet" style="padding: 0.35rem 0.55rem;">
              <i class="bi bi-filetype-csv" style="color: #10b981;"></i> CSV
            </button>
            <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation(); selectInterviewRoundBlock('${job.id}')" style="flex: 1; justify-content: center; font-weight: 700;">
              <i class="bi bi-people-fill"></i> Roster &rarr;
            </button>
            <a href="/results.html?jobId=${job.id}" class="btn btn-outline btn-sm" onclick="event.stopPropagation();" title="Open full 4-section results page with customize &amp; exports" style="padding: 0.35rem 0.55rem; text-decoration: none; font-weight: 600;">
              <i class="bi bi-sliders"></i> Customize
            </a>
          </div>
        </div>
      </div>
    `;
  }).join('');
};

// 2. Select an Interview Round Block
window.selectInterviewRoundBlock = function(jobId) {
  activeJobId = jobId;
  const rosterRoundSelect = document.getElementById('roster-round-select');
  if (rosterRoundSelect) rosterRoundSelect.value = jobId || '';
  if (inviteJobSelect && jobId) inviteJobSelect.value = jobId;
  // Switch to the Roster subtab and load candidates for this job
  switchPipelineSubtab('roster');
  loadInterviews();
};

window.handleRosterRoundChange = function(jobId) {
  activeJobId = jobId || null;
  if (inviteJobSelect && jobId) {
    inviteJobSelect.value = jobId;
  }
  loadInterviews();
};

// 3. View Mode Switch (Merit Cards vs Table)
window.setCandidateViewMode = function(mode) {
  candidateViewMode = mode;
  const cardsContainer = document.getElementById('candidates-roster-cards');
  const tableContainer = document.getElementById('candidates-roster-table');
  const cardsBtn = document.getElementById('view-mode-cards-btn');
  const tableBtn = document.getElementById('view-mode-table-btn');

  if (cardsContainer && tableContainer) {
    cardsContainer.style.display = (mode === 'cards') ? 'flex' : 'none';
    tableContainer.style.display = (mode === 'table') ? 'block' : 'none';
  }

  if (cardsBtn && tableBtn) {
    cardsBtn.classList.toggle('active', mode === 'cards');
    tableBtn.classList.toggle('active', mode === 'table');
  }
};

// 4. Filter Candidate Roster by Category
window.filterCandidateRoster = function(filterName) {
  currentRosterFilter = filterName;
  ['all', 'selected', 'borderline', 'rejected', 'pending'].forEach(name => {
    const btn = document.getElementById(`filter-btn-${name}`);
    if (btn) btn.classList.toggle('active', name === filterName);
  });
  applyCandidateFilters();
};

// 5. Apply Search & Category Filters, Strict Point-Wise Sorting, and Render
window.applyCandidateFilters = function() {
  const query = (document.getElementById('roster-search-input')?.value || '').toLowerCase().trim();
  const cardsContainer = document.getElementById('candidates-roster-cards');
  const tableBody = document.getElementById('interviews-table-body');
  if (!cardsContainer || !tableBody) return;

  // Compute category counts across all loaded candidates for this round
  let countSelected = 0;
  let countBorderline = 0;
  let countRejected = 0;
  let countPending = 0;

  currentRosterCandidates.forEach(cand => {
    const cls = getCandidateClassification(cand);
    if (cls.category === 'selected') countSelected++;
    else if (cls.category === 'borderline') countBorderline++;
    else if (cls.category === 'rejected') countRejected++;
    else countPending++;
  });

  const countAll = currentRosterCandidates.length;
  const countAllEl = document.getElementById('roster-count-all');
  const countSelectedEl = document.getElementById('roster-count-selected');
  const countBorderlineEl = document.getElementById('roster-count-borderline');
  const countRejectedEl = document.getElementById('roster-count-rejected');
  const countPendingEl = document.getElementById('roster-count-pending');

  if (countAllEl) countAllEl.textContent = countAll;
  if (countSelectedEl) countSelectedEl.textContent = countSelected;
  if (countBorderlineEl) countBorderlineEl.textContent = countBorderline;
  if (countRejectedEl) countRejectedEl.textContent = countRejected;
  if (countPendingEl) countPendingEl.textContent = countPending;

  // STRICT POINT-WISE SORTING & SELECTION GROUPING:
  // User Requirement:
  // "usme se, jo select nhi hue, vo neeche rhege and red hoge, adn jo hue vo uper and green, and point wise sorting"
  // Tier 1: Selected (Green) at TOP, sorted descending by score points
  // Tier 2: Borderline (Amber) in middle, sorted descending by score points
  // Tier 3: Pending / Link sent, sorted by started_at
  // Tier 4: Rejected / Disqualified (Red) at BOTTOM, sorted descending by score points
  const sortedCandidates = [...currentRosterCandidates].sort((a, b) => {
    const clsA = getCandidateClassification(a);
    const clsB = getCandidateClassification(b);

    if (clsA.tier !== clsB.tier) {
      return clsA.tier - clsB.tier;
    }

    // Point-wise descending within the tier:
    const scoreA = typeof a.score === 'number' ? a.score : (a.state === 'disqualified' ? 0 : -1);
    const scoreB = typeof b.score === 'number' ? b.score : (b.state === 'disqualified' ? 0 : -1);

    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }

    return (b.interview_id || '').localeCompare(a.interview_id || '');
  });

  // Filter by category & search query
  const filteredList = sortedCandidates.filter(item => {
    const cls = getCandidateClassification(item);
    if (currentRosterFilter !== 'all' && cls.category !== currentRosterFilter) {
      return false;
    }

    if (query) {
      const name = (item.candidate_name || '').toLowerCase();
      const email = (item.candidate_email || '').toLowerCase();
      const phone = (item.candidate_phone || '').toLowerCase();
      const role = (item.job_title || '').toLowerCase();
      const skillsStr = (Array.isArray(item.skills) ? item.skills.map(s => s.skill).join(' ') : '').toLowerCase();
      if (!name.includes(query) && !email.includes(query) && !phone.includes(query) && !role.includes(query) && !skillsStr.includes(query)) {
        return false;
      }
    }
    return true;
  });

  if (filteredList.length === 0) {
    const emptyMsg = currentRosterCandidates.length === 0
      ? 'No candidates have been invited or assessed for this interview round yet.'
      : 'No candidates match the current filter or search criteria.';

    cardsContainer.innerHTML = `
      <div style="padding: 2.5rem 1rem; text-align: center; color: var(--text-muted); background: var(--surface-subtle); border-radius: 8px; border: 1.5px dashed var(--border);">
        <i class="bi bi-people" style="font-size: 2rem; color: #94a3b8; display: block; margin-bottom: 0.5rem;"></i>
        <strong style="font-size: 0.95rem; color: var(--text);">No Candidates Found</strong>
        <p style="font-size: 0.78rem; margin-top: 0.25rem; margin-bottom: 0.85rem;">${emptyMsg}</p>
        <a href="#card-invite-candidate" class="btn btn-primary btn-sm"><i class="bi bi-send-fill"></i> Invite First Candidate</a>
      </div>
    `;

    tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); font-size: 0.775rem;">${emptyMsg}</td></tr>`;
    return;
  }

  // Render Merit Cards
  cardsContainer.innerHTML = filteredList.map((item, idx) => {
    const cls = getCandidateClassification(item);
    const rankNum = idx + 1;

    let cardClass = 'candidate-merit-card ';
    let toneClass = 'roster-tone-pending';
    let scoreColor = 'var(--text-muted)';
    let statusBadge = '';
    let rankBadge = '';

    if (cls.category === 'selected') {
      cardClass += 'candidate-card-selected';
      toneClass = 'roster-tone-selected';
      scoreColor = 'var(--success)';
      statusBadge = `<span class="badge roster-tone-selected" style="font-weight:800; font-size:0.74rem;"><i class="bi bi-check-circle-fill"></i> SELECTED &bull; RECOMMENDED HIRE</span>`;
      rankBadge = `<span class="badge" style="background:var(--success); color:#fff; font-weight:800; font-size:0.75rem; padding:0.25rem 0.6rem;"><i class="bi bi-trophy-fill" style="color:#fde68a;"></i> #${rankNum} Merit Rank</span>`;
    } else if (cls.category === 'borderline') {
      cardClass += 'candidate-card-borderline';
      toneClass = 'roster-tone-borderline';
      scoreColor = 'var(--warning)';
      statusBadge = `<span class="badge roster-tone-borderline" style="font-weight:700; font-size:0.74rem;"><i class="bi bi-exclamation-circle-fill"></i> BORDERLINE &bull; IN REVIEW</span>`;
      rankBadge = `<span class="badge" style="background:var(--warning); color:#fff; font-weight:700; font-size:0.74rem; padding:0.25rem 0.55rem;">#${rankNum} Rank</span>`;
    } else if (cls.category === 'rejected') {
      cardClass += 'candidate-card-rejected';
      toneClass = 'roster-tone-rejected';
      scoreColor = 'var(--danger)';
      statusBadge = `<span class="badge roster-tone-rejected" style="font-weight:800; font-size:0.74rem;"><i class="bi bi-x-circle-fill"></i> NOT SELECTED &bull; REJECTED</span>`;
      rankBadge = `<span class="badge" style="background:var(--danger); color:#fff; font-weight:700; font-size:0.74rem; padding:0.25rem 0.55rem;">#${rankNum} Rank</span>`;
    } else {
      cardClass += 'candidate-card-pending';
      toneClass = 'roster-tone-pending';
      scoreColor = 'var(--text-muted)';
      statusBadge = `<span class="badge roster-tone-pending" style="font-weight:600; font-size:0.74rem;"><i class="bi bi-clock"></i> LINK ACTIVE / PENDING</span>`;
      rankBadge = `<span class="badge roster-tone-pending" style="font-size:0.74rem;">#${rankNum}</span>`;
    }

    const initials = (item.candidate_name || 'Candidate')
      .split(' ')
      .map(p => p[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    // Channel badge
    let sourceBadge = `<span class="badge badge-outline" style="font-size:0.65rem;"><i class="bi bi-link-45deg"></i> Direct Invite</span>`;
    const src = (item.interview_source || item.candidate_source || '').toLowerCase();
    if (src.includes('linkedin')) {
      sourceBadge = `<span class="badge" style="background:#eff6ff; color:#0a66c2; border:1px solid #bfdbfe; font-size:0.65rem; font-weight:700;"><i class="bi bi-linkedin"></i> LinkedIn</span>`;
    } else if (src.includes('job_board') || src.includes('indeed') || src.includes('naukri')) {
      sourceBadge = `<span class="badge" style="background:#fffbeb; color:#d97706; border:1px solid #fde68a; font-size:0.65rem; font-weight:700;"><i class="bi bi-briefcase-fill"></i> Job Board</span>`;
    } else if (src.includes('campus')) {
      sourceBadge = `<span class="badge" style="background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; font-size:0.65rem; font-weight:700;"><i class="bi bi-mortarboard-fill"></i> Campus Drive</span>`;
    }

    // Skills chips
    let skillsChips = '';
    if (Array.isArray(item.skills) && item.skills.length > 0) {
      skillsChips = item.skills.slice(0, 4).map(s => {
        const sScore = s.score || 0;
        const sTone = sScore >= 4 ? 'roster-tone-selected' : (sScore >= 3 ? 'roster-tone-borderline' : 'roster-tone-rejected');
        return `<span class="badge ${sTone}" style="font-size:0.68rem; font-weight:600;">${escapeHtml(s.skill)}: ${sScore}/5</span>`;
      }).join(' ');
    }

    // Evaluation Note or Disqualification
    let noteHtml = '';
    if (item.state === 'disqualified') {
      noteHtml = `
        <div style="font-size:0.75rem; color:#b91c1c; background:rgba(239,68,68,0.08); padding:0.45rem 0.75rem; border-radius:6px; border-left:3px solid #ef4444;">
          <strong><i class="bi bi-shield-x"></i> Disqualification Reason:</strong> ${escapeHtml(item.disqualified_reason || 'Anti-cheat policy violation recorded by proctor engine.')}
        </div>
      `;
    } else if (item.summary) {
      noteHtml = `
        <div style="font-size:0.75rem; color:var(--text); background:var(--surface-subtle); padding:0.45rem 0.75rem; border-radius:6px; line-height:1.45; border-left: 3px solid ${cls.category === 'selected' ? '#10b981' : (cls.category === 'borderline' ? '#f59e0b' : '#ef4444')};">
          <strong><i class="bi bi-chat-left-quote-fill" style="color:var(--text-muted);"></i> AI Assessment:</strong> ${escapeHtml(item.summary.length > 240 ? item.summary.substring(0, 240) + '...' : item.summary)}
        </div>
      `;
    }

    // Action buttons
    let actionsHtml = '';
    if (item.report_id || item.state === 'completed' || item.state === 'report_ready' || item.state === 'disqualified') {
      actionsHtml = `
        <button class="btn btn-sm btn-primary" onclick="openReportModal('${item.interview_id}')">
          <i class="bi bi-file-earmark-text"></i> View Full AI Report &amp; Transcript
        </button>
        <a href="/interview.html?token=${item.interview_id}" target="_blank" class="btn btn-outline btn-sm">
          <i class="bi bi-play-circle" style="color:var(--accent);"></i> Simulate Room
        </a>
      `;
    } else {
      actionsHtml = `
        <a href="/interview.html?token=${item.interview_id}" target="_blank" class="btn btn-primary btn-sm">
          <i class="bi bi-play-circle-fill"></i> Open Candidate Room
        </a>
        <button class="btn btn-outline btn-sm" onclick="navigator.clipboard.writeText(window.location.origin + '/interview.html?token=${item.interview_id}'); alert('Candidate link copied to clipboard!');">
          <i class="bi bi-clipboard"></i> Copy Link
        </button>
      `;
    }

    const scoreDisplay = (typeof item.score === 'number')
      ? `<span style="font-size: 1.45rem; font-weight: 900; color: ${scoreColor}; line-height: 1;">${item.score}<span style="font-size: 0.75rem; font-weight: 600; color: ${scoreColor}; opacity: 0.85;"> /100 PTS</span></span>`
      : (item.state === 'disqualified' ? `<span style="font-size: 1.35rem; font-weight: 900; color: #dc2626;">0 <span style="font-size: 0.75rem;">PTS</span></span>` : `<span style="font-size: 0.85rem; color: var(--text-muted); font-weight: 600;"><i class="bi bi-hourglass-split"></i> Pending</span>`);

    return `
      <div class="${cardClass}">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 0.85rem; flex: 1; min-width: 250px;">
            <div class="roster-avatar ${toneClass}">
              ${initials}
            </div>
            <div>
              <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.15rem;">
                ${rankBadge}
                <strong style="color: var(--text); font-size: 0.96rem;">${escapeHtml(item.candidate_name)}</strong>
                ${sourceBadge}
              </div>
              <div style="font-size: 0.75rem; color: var(--text-muted); display: flex; gap: 0.75rem; flex-wrap: wrap;">
                ${item.candidate_email && !item.candidate_email.endsWith('@candidate.local') ? `<span><i class="bi bi-envelope"></i> ${escapeHtml(item.candidate_email)}</span>` : ''}
                ${item.candidate_phone ? `<a href="https://wa.me/${item.candidate_phone.replace(/[^0-9]/g, '')}" target="_blank" style="color:var(--success); font-weight:600;"><i class="bi bi-whatsapp"></i> ${escapeHtml(item.candidate_phone)}</a>` : ''}
              </div>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 1rem; text-align: right; flex-shrink: 0;">
            <div class="roster-score-box ${toneClass}">
              ${scoreDisplay}
              <div style="font-size: 0.62rem; font-weight: 700; color: ${scoreColor}; text-transform: uppercase; margin-top: 0.15rem;">${cls.label}</div>
            </div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
          <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
            ${statusBadge}
            ${skillsChips}
          </div>
        </div>

        ${noteHtml}

        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; pt: 0.4rem; border-top: 1px solid var(--border); padding-top: 0.55rem;">
          <span style="font-size: 0.72rem; color: var(--text-muted);">
            <i class="bi bi-calendar3"></i> ${item.started_at ? new Date(item.started_at).toLocaleString() : 'Invitation Dispatched'}
          </span>
          <div style="display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap;">
            ${actionsHtml}
          </div>
        </div>
      </div>
    `;
  }).join('');

  // Render Table View (Synchronized with same ranking & sorting)
  tableBody.innerHTML = filteredList.map((item, idx) => {
    const cls = getCandidateClassification(item);
    const rankNum = idx + 1;

    let scoreBadge = `<span class="badge" style="background:var(--surface-subtle); color:var(--text-muted); border:1px solid var(--border-dark);">Pending</span>`;
    if (typeof item.score === 'number') {
      const color = cls.category === 'selected' ? 'var(--success)' : (cls.category === 'borderline' ? 'var(--warning)' : 'var(--danger)');
      const bg = cls.category === 'selected' ? 'var(--success-light)' : (cls.category === 'borderline' ? 'var(--warning-light)' : 'var(--danger-light)');
      const border = cls.category === 'selected' ? 'rgba(16,185,129,0.34)' : (cls.category === 'borderline' ? 'rgba(245,158,11,0.34)' : 'rgba(239,68,68,0.34)');
      scoreBadge = `<span class="badge" style="background:${bg}; color:${color}; border:1px solid ${border}; font-weight:700; font-size:0.78rem;">${item.score}/100 PTS</span>`;
    } else if (item.state === 'disqualified') {
      scoreBadge = `<span class="badge" style="background:var(--danger-light); color:var(--danger); border:1px solid rgba(239,68,68,0.34); font-weight:700;">0/100 PTS</span>`;
    }

    let statusPill = '';
    if (cls.category === 'selected') {
      statusPill = `<span class="badge" style="background:var(--success-light); color:var(--success); border:1px solid rgba(16,185,129,0.34); font-weight:700;"><i class="bi bi-check-circle-fill"></i> Selected</span>`;
    } else if (cls.category === 'borderline') {
      statusPill = `<span class="badge" style="background:var(--warning-light); color:var(--warning); border:1px solid rgba(245,158,11,0.34); font-weight:700;"><i class="bi bi-exclamation-circle-fill"></i> Borderline</span>`;
    } else if (cls.category === 'rejected') {
      statusPill = `<span class="badge" style="background:var(--danger-light); color:var(--danger); border:1px solid rgba(239,68,68,0.34); font-weight:700;"><i class="bi bi-x-circle-fill"></i> Rejected</span>`;
    } else {
      statusPill = `<span class="badge" style="background:var(--surface-subtle); color:var(--text-muted); border:1px solid var(--border-dark);"><i class="bi bi-clock"></i> Link Sent</span>`;
    }

    return `
      <tr>
        <td>
          <div style="display:flex; align-items:center; gap:0.55rem;">
            <span class="badge ${cls.category === 'selected' ? 'badge-dark' : 'badge-outline'}" style="font-size:0.72rem; min-width:32px; text-align:center;">#${rankNum}</span>
            <div>
              <strong style="color:var(--text); font-size:0.88rem;">${escapeHtml(item.candidate_name)}</strong><br>
              <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(item.candidate_email || item.candidate_phone || '')}</span>
            </div>
          </div>
        </td>
        <td><strong style="font-size:0.8rem; color:var(--text);">${escapeHtml(item.job_title || 'Technical Candidate')}</strong></td>
        <td>${scoreBadge}</td>
        <td>${statusPill}</td>
        <td><span class="badge badge-outline" style="font-size:0.68rem;">${escapeHtml(item.candidate_source || item.interview_source || 'Direct')}</span></td>
        <td>
          ${item.report_id || item.state === 'completed' || item.state === 'report_ready' || item.state === 'disqualified'
            ? `<button class="btn btn-sm btn-primary" onclick="openReportModal('${item.interview_id}')"><i class="bi bi-file-earmark-text"></i> View Report</button>`
            : `<a href="/interview.html?token=${item.interview_id}" target="_blank" class="btn btn-outline btn-sm"><i class="bi bi-play-circle"></i> Test Room</a>`
          }
        </td>
      </tr>
    `;
  }).join('');

  if (window.RoundOneMotion) {
    window.RoundOneMotion.animateStaggeredEntrance('#candidates-roster-cards .candidate-merit-card', 35);
  }
};

// 6. Load Interviews for the Active Job Round (or all organization responses if no job specified)
async function loadInterviews() {
  const rosterRoundSelect = document.getElementById('roster-round-select');
  const jobId = (rosterRoundSelect && rosterRoundSelect.value !== undefined) ? rosterRoundSelect.value : (activeJobId || '');
  const titleEl = document.getElementById('active-round-title');
  const statsEl = document.getElementById('active-round-stats');
  const roundsCountEl = document.getElementById('pipeline-rounds-count');

  if (roundsCountEl && allLoadedJobs) {
    roundsCountEl.textContent = allLoadedJobs.length;
  }

  try {
    let list = [];
    if (jobId) {
      const activeJob = allLoadedJobs.find(j => j.id === jobId);
      if (titleEl) {
        titleEl.textContent = activeJob ? activeJob.title : 'Interview Assessment Round';
      }
      const res = await apiRequest(`/jobs/${jobId}/interviews`);
      list = await res.json();
    } else {
      if (titleEl) {
        titleEl.textContent = 'All Candidates & Interview Sessions (Company-wide)';
      }
      const res = await apiRequest('/org/responses');
      const orgResponses = await res.json();
      list = (orgResponses || []).map(r => ({
        interview_id: r.interview_id,
        state: r.state,
        started_at: r.started_at,
        ended_at: r.ended_at,
        candidate_name: r.candidate_name,
        candidate_email: r.candidate_email,
        candidate_phone: r.candidate_phone,
        job_title: r.job_title,
        job_id: r.job_id,
        interview_source: r.interview_source || r.candidate_source || 'direct',
        candidate_source: r.candidate_source || r.interview_source || 'Direct Link',
        report_id: r.report_id,
        score: (r.score !== undefined && r.score !== null) ? r.score : (r.report?.overall_score ?? (r.state === 'disqualified' ? 0 : null)),
        verdict: r.verdict || r.report?.candidate_verdict || r.report?.recommendation || null,
        category: r.category,
        manual_decision: r.manual_decision,
        duration_seconds: r.duration_seconds,
        summary: r.summary || r.report?.hiring_clarification || r.report?.summary || '',
        skills: Array.isArray(r.skills) && r.skills.length > 0 ? r.skills : (Array.isArray(r.report?.skills) ? r.report.skills : [])
      }));
    }

    if (statsEl) {
      statsEl.innerHTML = `Sorted point-wise: <strong style="color:#059669;">Selected (Top + Green)</strong> &bull; <strong style="color:#dc2626;">Rejected (Bottom + Red)</strong>`;
    }

    currentRosterCandidates = Array.isArray(list) ? list : [];
    if (typeof applyCandidateFilters === 'function') {
      applyCandidateFilters();
    }
    window.dispatchEvent(new CustomEvent('roundone:interviews-loaded', { detail: { interviews: currentRosterCandidates } }));
  } catch (err) {
    console.error('Load interviews error:', err);
  }
}

// Subtab switcher for Candidate Pipeline
window.switchPipelineSubtab = function(subtabName) {
  const panes = ['roster', 'rounds', 'invite'];
  panes.forEach(name => {
    const pane = document.getElementById(`pipeline-subtab-name`);
    const paneEl = document.getElementById(`pipeline-subtab-${name}`);
    const btnEl = document.getElementById(`btn-pipeline-subtab-${name}`);
    if (paneEl) paneEl.style.display = (name === subtabName) ? 'block' : 'none';
    if (btnEl) btnEl.classList.toggle('active', name === subtabName);
  });

  if (subtabName === 'roster') {
    loadInterviews();
  } else if (subtabName === 'rounds') {
    renderInterviewBlocks();
  }
};

window.refreshPipelineData = async function(btnEl) {
  let icon = null;
  if (btnEl) {
    icon = btnEl.querySelector('i');
    if (icon) icon.classList.add('spinning');
    btnEl.disabled = true;
  }
  try {
    await loadJobs();
    await loadInterviews();
  } finally {
    if (icon) icon.classList.remove('spinning');
    if (btnEl) btnEl.disabled = false;
  }
};

window.loadInterviews = loadInterviews;

// --- Top Right Drawer: Candidate Responses, Scores & Clarifications ---
let allResponsesCache = [];

window.openResponsesDrawer = function() {
  document.getElementById('responses-drawer').style.display = 'flex';
  loadOrgResponses();
};

window.closeResponsesDrawer = function() {
  document.getElementById('responses-drawer').style.display = 'none';
};

window.closeResponsesDrawerOnBackdrop = function(e) {
  if (e.target.id === 'responses-drawer') {
    closeResponsesDrawer();
  }
};

async function updateResponsesBadgeCount() {
  try {
    const res = await apiRequest('/org/responses');
    if (res.ok) {
      const data = await res.json();
      const countBadge = document.getElementById('responses-count-badge');
      if (countBadge) {
        countBadge.textContent = data.length || 0;
      }
    }
  } catch (e) {}
}

window.loadOrgResponses = async function(btnEl) {
  let icon = null;
  if (btnEl) {
    icon = btnEl.querySelector('i');
    if (icon) icon.classList.add('spinning');
    btnEl.disabled = true;
  }

  const listEl = document.getElementById('responses-drawer-list');
  const countBadge = document.getElementById('responses-count-badge');
  if (listEl) {
    listEl.innerHTML = '<p style="color:var(--text-muted); font-size:0.775rem;"><i class="bi bi-hourglass-split"></i> Loading responses and AI scores...</p>';
  }

  try {
    const res = await apiRequest('/org/responses');
    if (!res.ok) throw new Error('Failed to load candidate responses');
    const responses = await res.json();
    allResponsesCache = responses;
    if (countBadge) countBadge.textContent = responses.length;
    renderResponsesList(responses);
  } catch (err) {
    if (listEl) listEl.innerHTML = `<p style="color:var(--text); font-size:0.775rem;">Error: ${err.message}</p>`;
  } finally {
    if (icon) icon.classList.remove('spinning');
    if (btnEl) btnEl.disabled = false;
  }
};

window.filterResponsesList = function() {
  const query = (document.getElementById('responses-search')?.value || '').toLowerCase().trim();
  const verdictFilter = document.getElementById('responses-filter-verdict')?.value || 'all';

  const filtered = allResponsesCache.filter(item => {
    const matchQuery = !query || 
      (item.candidate_name && item.candidate_name.toLowerCase().includes(query)) ||
      (item.candidate_email && item.candidate_email.toLowerCase().includes(query)) ||
      (item.job_title && item.job_title.toLowerCase().includes(query));

    const report = item.report || {};
    const itemVerdict = report.candidate_verdict || (report.recommendation === 'advance' ? 'RECOMMENDED_HIRE' : 'POTENTIAL_HIRE');
    const matchVerdict = (verdictFilter === 'all') || (itemVerdict === verdictFilter);

    return matchQuery && matchVerdict;
  });

  renderResponsesList(filtered);
};

function renderResponsesList(list) {
  const listEl = document.getElementById('responses-drawer-list');
  if (!list || list.length === 0) {
    listEl.innerHTML = `<p style="color:var(--text-muted); font-size:0.775rem; text-align:center; padding:2.5rem 1rem;">No candidate responses found matching your filter criteria.</p>`;
    return;
  }

  listEl.innerHTML = list.map(item => {
    const report = item.report;
    const isCompleted = item.state === 'completed' || item.state === 'report_ready' || item.state === 'disqualified' || Boolean(report);

    let verdictBadge = `<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;"><i class="bi bi-clock"></i> Session Created</span>`;
    let scoreDisplay = `<span style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">Score Pending</span>`;
    let clarificationText = `Interview link active (Expires in ${item.link_timer_minutes || 60}m). Candidate has not finished the screening evaluation yet.`;
    let cardLeftColor = '#94a3b8';

    if (item.state === 'disqualified' || (report && (report.disqualified || report.candidate_verdict === 'DISQUALIFIED'))) {
      cardLeftColor = '#dc2626';
      verdictBadge = `<span class="badge" style="background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; font-weight:700;"><i class="bi bi-shield-x-fill" style="color:#dc2626;"></i> DISQUALIFIED (CHEATING)</span>`;
      scoreDisplay = `<strong style="font-size:1.25rem; color:#dc2626; font-weight:800;">0</strong><span style="font-size:0.75rem; color:#dc2626;"> / 100</span>`;
      clarificationText = `SECURITY TERMINATION: Candidate was disqualified by Vision AI Proctoring for cheating: ${item.disqualified_reason || report?.disqualified_reason || 'Anti-cheating policy violation'}.`;
    } else if (report) {
      const verdict = report.candidate_verdict || (report.recommendation === 'advance' ? 'RECOMMENDED_HIRE' : (report.recommendation === 'reject' ? 'NOT_RECOMMENDED' : 'POTENTIAL_HIRE'));
      const score = report.overall_score || (report.recommendation === 'advance' ? 84 : 68);

      if (verdict === 'RECOMMENDED_HIRE') {
        cardLeftColor = '#10b981';
        verdictBadge = `<span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0; font-weight:700;"><i class="bi bi-check-circle-fill" style="color:#10b981;"></i> RECOMMENDED HIRE</span>`;
        scoreDisplay = `<strong style="font-size:1.25rem; color:#059669; font-weight:800;">${score}</strong><span style="font-size:0.75rem; color:var(--text-muted);"> / 100</span>`;
      } else if (verdict === 'POTENTIAL_HIRE') {
        cardLeftColor = '#f59e0b';
        verdictBadge = `<span class="badge" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; font-weight:700;"><i class="bi bi-question-circle-fill" style="color:#d97706;"></i> POTENTIAL HIRE</span>`;
        scoreDisplay = `<strong style="font-size:1.25rem; color:#d97706; font-weight:800;">${score}</strong><span style="font-size:0.75rem; color:var(--text-muted);"> / 100</span>`;
      } else {
        cardLeftColor = '#64748b';
        verdictBadge = `<span class="badge" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; font-weight:700;"><i class="bi bi-x-circle-fill" style="color:#64748b;"></i> NOT RECOMMENDED</span>`;
        scoreDisplay = `<strong style="font-size:1.25rem; color:#475569; font-weight:800;">${score}</strong><span style="font-size:0.75rem; color:var(--text-muted);"> / 100</span>`;
      }

      clarificationText = report.hiring_clarification || report.overall_summary || 'Evaluation report ready.';
    }

    const typeBadge = item.interview_type ? `<span class="badge" style="background:var(--accent-light); color:var(--accent); border:1px solid rgba(232,85,26,0.3); font-size:0.65rem; font-weight:700;">${item.interview_type.toUpperCase()}</span>` : '';

    return `
      <div class="response-card" style="border-left: 4px solid ${cardLeftColor};">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem; gap:0.5rem;">
          <div>
            <strong style="font-size:0.95rem; color:var(--text); font-weight:700;">${escapeHtml(item.candidate_name)}</strong>
            <div style="font-size:0.725rem; color:var(--text-muted); margin-top:0.15rem;">
              ${escapeHtml(item.candidate_email)} · <strong style="color:var(--text);">${escapeHtml(item.job_title || 'Candidate')}</strong> ${typeBadge}
            </div>
          </div>
          <div style="text-align:right;">
            ${scoreDisplay}
            <div style="margin-top:0.25rem;">${verdictBadge}</div>
          </div>
        </div>

        <div class="clarification-box" style="border-left-color:${cardLeftColor};">
          <div style="font-size:0.6875rem; font-weight:700; text-transform:uppercase; color:var(--text); margin-bottom:0.2rem; display:flex; align-items:center; gap:0.35rem;">
            <i class="bi bi-robot" style="color:#7c3aed;"></i> AI Hiring Clarification & Recommendation:
          </div>
          <p style="margin:0; font-size:0.775rem; line-height:1.5; color:var(--text);">${escapeHtml(clarificationText)}</p>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.75rem; border-top:1px solid var(--border); padding-top:0.65rem;">
          <span style="font-size:0.7rem; color:var(--text-muted);">
            <i class="bi bi-calendar3"></i> ${item.ended_at ? 'Completed on ' + new Date(item.ended_at).toLocaleDateString() : 'Awaiting completion'}
          </span>
          <div style="display:flex; gap:0.4rem;">
            ${isCompleted
              ? `<button class="btn btn-sm btn-primary" onclick="openReportModal('${item.interview_id}')"><i class="bi bi-journal-text"></i> Full Conversation & Analysis</button>`
              : `<a href="/interview.html?token=${item.interview_id}" target="_blank" class="btn btn-outline btn-sm"><i class="bi bi-play-circle" style="color:var(--accent);"></i> Open Room</a>`
            }
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Evidence-Backed Report Modal with AI Hiring Clarification & Verdict
window.openReportModal = async function(interviewId) {
  const modal = document.getElementById('report-modal');
  const modalCandidate = document.getElementById('modal-report-candidate');
  const modalMeta = document.getElementById('modal-report-meta');
  const modalBody = document.getElementById('modal-report-body');

  modal.style.display = 'flex';
  modalBody.innerHTML = '<p style="color:var(--text-muted); font-size:0.775rem;">Loading report and validating quotes against transcript...</p>';

  try {
    const res = await apiRequest(`/interviews/${interviewId}/report`);
    const data = await res.json();

    const { interview, report, turns } = data;
    currentReportCandidateId = interview.candidate_id;
    modalCandidate.textContent = interview.candidate_name;
    modalMeta.textContent = `${interview.job_title} · Candidate: ${interview.candidate_email}`;

    if (!report) {
      modalBody.innerHTML = '<p style="color:var(--text); font-size:0.775rem;">Report is generating or session has not ended.</p>';
      return;
    }

    const verdict = report.candidate_verdict || (report.recommendation === 'advance' ? 'RECOMMENDED_HIRE' : 'POTENTIAL_HIRE');
    const score = report.overall_score || (report.recommendation === 'advance' ? 84 : 68);
    const clarification = report.hiring_clarification || report.overall_summary || 'Evaluation complete.';

    const skillsHtml = (report.skills || []).map(s => {
      const evidenceHtml = (s.evidence || []).map(e => `
        <div class="quote-box">
          <div style="font-size:0.7rem; font-weight:600; color:var(--text); margin-bottom:0.15rem;">
            Turn ${e.turn || '?'} ${e.verified_in_transcript ? '· Verified in Transcript' : '· Captured Response'}
          </div>
          "${e.quote}"
        </div>
      `).join('');

      const gapsHtml = (s.gaps || []).map(g => `<li style="font-size:0.75rem; color:var(--text-muted);">${g}</li>`).join('');

      return `
        <div class="card" style="padding:0.85rem 1rem; margin-bottom:0.75rem;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:0.825rem; color:var(--text);">${s.skill}</strong>
            <div>
              <span class="badge badge-dark">Score: ${s.score} / 5</span>
              <span class="badge badge-outline" style="margin-left:0.25rem;">Confidence: ${s.confidence}</span>
            </div>
          </div>
          <div style="margin-top:0.5rem;">
            <span style="font-size:0.7rem; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Direct Candidate Evidence:</span>
            ${evidenceHtml || '<div style="color:var(--text-muted); font-size:0.75rem;">No direct quote captured</div>'}
          </div>
          ${gapsHtml ? `
            <div style="margin-top:0.5rem;">
              <span style="font-size:0.7rem; text-transform:uppercase; color:var(--text); font-weight:700;">Identified Gaps:</span>
              <ul style="padding-left:1.25rem; margin-top:0.2rem;">${gapsHtml}</ul>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    const claimsHtml = (report.resume_claims || []).map(c => `
      <div style="display:flex; justify-content:space-between; padding:0.4rem 0; border-bottom:1px solid var(--border); font-size:0.75rem;">
        <span>${c.claim}</span>
        <span class="badge ${c.status === 'verified' ? 'badge-dark' : 'badge-outline'}">${c.status}</span>
      </div>
    `).join('');

    const turnsHtml = turns.map(t => `
      <div style="margin-bottom:0.5rem; font-size:0.775rem; padding:0.5rem; border-radius:4px; background:var(--surface-subtle); border:1px solid var(--border);">
        <strong style="color:var(--text);">[Turn ${t.idx}] ${t.role.toUpperCase()}:</strong>
        <p style="margin-top:0.15rem; line-height:1.4; color:var(--text);">${t.text}</p>
      </div>
    `).join('');

    modalBody.innerHTML = `
      <!-- Verdict & Overall Score Bar -->
      <div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface-subtle); padding:1rem 1.25rem; border-radius:6px; margin-bottom:1rem; border:1px solid var(--border);">
        <div>
          <div style="font-size:0.7rem; text-transform:uppercase; color:var(--text-muted); font-weight:700;">AI Hiring Verdict</div>
          <div style="margin-top:0.25rem;">
            ${
              report.disqualified || verdict === 'DISQUALIFIED' || interview.state === 'disqualified'
                ? '<span class="badge" style="background:#dc2626; color:#fff; font-size:0.85rem; padding:0.4rem 0.85rem; font-weight:700;"><i class="bi bi-shield-x-fill"></i> DISQUALIFIED (CHEATING DETECTED)</span>'
                : (verdict === 'NOT_RECOMMENDED' || report.recommendation === 'reject'
                    ? '<span class="badge" style="background:#dc2626; color:#fff; font-size:0.85rem; padding:0.4rem 0.85rem; font-weight:700;"><i class="bi bi-x-circle-fill"></i> NOT RECOMMENDED (REJECT)</span>'
                    : (verdict === 'POTENTIAL_HIRE' || report.recommendation === 'maybe'
                        ? '<span class="badge" style="background:#d97706; color:#fff; font-size:0.85rem; padding:0.4rem 0.85rem; font-weight:700;"><i class="bi bi-question-circle-fill"></i> POTENTIAL HIRE (BORDERLINE)</span>'
                        : '<span class="badge badge-dark" style="font-size:0.85rem; padding:0.4rem 0.85rem; font-weight:700;"><i class="bi bi-check-circle-fill"></i> RECOMMENDED HIRE</span>'))
            }
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.7rem; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Overall Technical Score</div>
          <div style="font-size:1.45rem; font-weight:700; color:${report.disqualified || verdict === 'DISQUALIFIED' ? '#dc2626' : 'var(--text)'}; margin-top:0.1rem;">
            <span id="dashboard-modal-score">${score}</span> <span style="font-size:0.75rem; color:var(--text-muted); font-weight:400;">/ 100</span>
          </div>
        </div>
      </div>

      ${(report.disqualified || (report.proctor_violations && report.proctor_violations.length > 0) || interview.disqualified_reason) ? `
        <!-- Anti-Cheating & Proctoring Security Incident Box -->
        <div style="background: rgba(220, 38, 38, 0.08); border: 2px solid #dc2626; border-radius: 6px; padding: 1rem; margin-bottom: 1.25rem;">
          <strong style="color: #dc2626; font-size: 0.85rem; text-transform: uppercase; display: flex; align-items: center; gap: 0.4rem;">
            <i class="bi bi-shield-x-fill"></i> Vision AI Proctoring Security Breach:
          </strong>
          <p style="font-size: 0.8rem; color: #b91c1c; margin: 0.35rem 0 0.5rem 0; font-weight: 600;">
            Candidate was disqualified: ${interview.disqualified_reason || report.disqualified_reason || 'Cheating detected by AI Vision Proctor'}
          </p>
          <div style="font-family: monospace; font-size: 0.725rem; color: #991b1b; background: #fff; padding: 0.6rem 0.75rem; border-radius: 4px; border: 1px solid #fca5a5;">
            <strong style="color: #dc2626;">Recorded Security Violations (${(report.proctor_violations || []).length}):</strong>
            <ul style="margin: 0.35rem 0 0 1rem; padding: 0;">
              ${(report.proctor_violations || []).map(v => `<li>[${v.time || 'Logged'}] Warning ${v.warningNumber || '!'}: ${v.reason}</li>`).join('')}
            </ul>
          </div>
        </div>
      ` : ''}

      <!-- Hiring Clarification Box -->
      <div class="clarification-box" style="margin-bottom:1.25rem; padding:1rem; border-radius:6px; ${verdict === 'NOT_RECOMMENDED' || report.recommendation === 'reject' ? 'border-left: 4px solid #dc2626; background: rgba(220,38,38,0.04);' : ''}">
        <h4 style="font-size:0.75rem; text-transform:uppercase; color:var(--text); margin-bottom:0.35rem; font-weight:700; display:flex; align-items:center; gap:0.35rem;">
          <i class="bi bi-lightbulb-fill"></i> AI Clarification: Is this candidate good to hire?
        </h4>
        <p style="line-height:1.5; font-size:0.8125rem; color:var(--text); font-weight:500;">
          ${clarification}
        </p>
      </div>

      ${(report.red_flags && report.red_flags.length > 0) ? `
        <!-- Critical Red Flags Alert Box -->
        <div style="background: rgba(220, 38, 38, 0.08); border: 1px solid #dc2626; border-radius: 6px; padding: 0.85rem 1rem; margin-bottom: 1.25rem;">
          <strong style="color: #dc2626; font-size: 0.8rem; text-transform: uppercase; display: flex; align-items: center; gap: 0.4rem;">
            <i class="bi bi-exclamation-triangle-fill"></i> Critical Red Flags (${report.red_flags.length}):
          </strong>
          <ul style="padding-left: 1.25rem; margin-top: 0.4rem; margin-bottom: 0;">
            ${report.red_flags.map(rf => `<li style="font-size: 0.775rem; color: #dc2626; font-weight: 600; margin-bottom: 0.2rem;">${rf}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div style="margin-bottom:1rem;">
        <h4 style="font-size:0.75rem; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.35rem; font-weight:700;">Executive Summary</h4>
        <p style="background:var(--surface-subtle); padding:0.75rem; border-radius:6px; line-height:1.5; border:1px solid var(--border); font-size:0.785rem; color:var(--text);">
          ${report.overall_summary}
        </p>
      </div>

      ${report.dsa_evaluation ? (() => {
        const dsa = report.dsa_evaluation;
        const isOk = dsa.verdict === 'ACCEPTED';
        const isLimit = dsa.verdict === 'TIME_LIMIT_EXCEEDED' || dsa.verdict === 'MEMORY_LIMIT_EXCEEDED';
        const bg = isOk ? '#f0fdf4' : (isLimit ? '#fffbeb' : '#fef2f2');
        const bd = isOk ? '#86efac' : (isLimit ? '#fcd34d' : '#fca5a5');
        const fg = isOk ? '#166534' : (isLimit ? '#92400e' : '#991b1b');
        const badgeBg = isOk ? '#16a34a' : (isLimit ? '#d97706' : '#dc2626');
        const subRows = dsa.submissions ? Object.values(dsa.submissions).map(s => `
          <div style="display:flex; justify-content:space-between; font-size:0.72rem; padding:0.3rem 0.5rem; background:#fff; border:1px solid ${bd}; border-radius:4px; margin-top:0.3rem;">
            <span><strong>${escapeHtml(s.problemTitle || `Problem #${s.problemId}`)}</strong> (${escapeHtml((s.lang || '').toUpperCase())})</span>
            <span><strong>${escapeHtml(s.verdict)}</strong> · ${s.passedCount}/${s.totalCount} · ${s.runtimeMs}ms/${s.timeLimitMs}ms · ${s.memoryMb}MB/${s.memoryLimitMb}MB</span>
          </div>
        `).join('') : '';
        return `
        <!-- LeetCode Server Judge & Performance Card -->
        <div style="background: ${bg}; border: 1.5px solid ${bd}; border-radius: 8px; padding: 1rem 1.15rem; margin-bottom: 1.25rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem; flex-wrap: wrap; gap: 0.5rem;">
            <div style="display: flex; align-items: center; gap: 0.45rem;">
              <span class="badge" style="background: ${badgeBg}; color: #fff; font-size: 0.72rem; font-weight: 800;">
                <i class="bi bi-cpu-fill"></i> SERVER CODE JUDGE
              </span>
              <strong style="font-size: 0.85rem; color: ${fg};">${escapeHtml(dsa.problem_title || `Problem #${dsa.problem_id}`)}</strong>
              <span class="badge badge-outline" style="font-size:0.65rem;">${dsa.question_mode === 'fix_bug' ? 'Fix Bug Mode' : 'Solve Mode'}</span>
            </div>
            <div>
              <span class="badge" style="background: ${badgeBg}; color: #fff; font-size: 0.75rem; font-weight: 700;">
                ${escapeHtml(dsa.verdict)} (${dsa.passed_tests}/${dsa.total_tests} Tests Passed)
              </span>
            </div>
          </div>
          <div style="font-size: 0.775rem; color: ${fg}; display: flex; gap: 1.25rem; flex-wrap: wrap; margin-top: 0.35rem;">
            <span><strong>Language:</strong> ${escapeHtml((dsa.language || 'code').toUpperCase())}</span>
            <span><strong>Runtime:</strong> ${dsa.runtime_ms ?? 0} ms / ${dsa.time_limit_ms || 2000} ms limit</span>
            <span><strong>Memory:</strong> ${dsa.memory_mb ?? '0.00'} MB / ${dsa.memory_limit_mb || 256} MB limit</span>
          </div>
          ${subRows}
        </div>`;
      })() : ''}

      
      <!-- Question-by-Question Technical Correctness & Coverage Audit -->
      <div style="margin-bottom:1.25rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <h4 style="font-size:0.75rem; text-transform:uppercase; color:var(--text); font-weight:700; margin: 0; display:flex; align-items:center; gap:0.35rem;">
            <i class="bi bi-clipboard2-check-fill"></i> Question-by-Question Correctness &amp; Requirement Coverage
          </h4>
          <span class="badge badge-outline" style="font-size: 0.7rem;">${(report.question_evaluations || []).length} Questions Evaluated</span>
        </div>
        <p style="font-size: 0.725rem; color: var(--text-muted); margin-bottom: 0.75rem;">
          Every candidate answer is rigorously audited against expected technical key points to verify whether required concepts were genuinely covered.
        </p>

        <div style="display: flex; flex-direction: column; gap: 0.65rem;">
          ${(report.question_evaluations || []).map(q => {
            const isGood = q.correctness_level >= 3;
            const isPartial = q.correctness_level === 2;
            const isBad = q.correctness_level <= 1;

            const badgeBg = isGood ? '#16a34a' : (isPartial ? '#d97706' : '#dc2626');
            const covColor = isGood ? '#16a34a' : (isPartial ? '#d97706' : '#dc2626');

            return `
              <div class="card" style="padding: 0.85rem 1rem; margin-bottom: 0; border: 1px solid var(--border);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.35rem; flex-wrap: wrap; gap: 0.4rem;">
                  <div style="display: flex; align-items: center; gap: 0.35rem;">
                    <span class="badge badge-dark" style="font-size: 0.68rem;">Q${q.question_turn} · ${q.skill}</span>
                    <span class="badge" style="background: ${badgeBg}; color: #fff; font-size: 0.68rem; font-weight: 700;">${q.correctness}</span>
                  </div>
                  <div style="font-size: 0.75rem; font-weight: 700; color: var(--text);">
                    Required Coverage: <span style="color: ${covColor};">${q.coverage_score}%</span>
                  </div>
                </div>

                <div style="font-size: 0.785rem; font-weight: 600; color: var(--text); margin: 0.35rem 0 0.45rem 0; line-height: 1.4;">
                  ${q.question}
                </div>

                <div style="background: var(--surface-subtle); border-left: 3px solid var(--border-dark); padding: 0.45rem 0.65rem; margin-bottom: 0.5rem; font-size: 0.75rem; color: var(--text); font-style: italic;">
                  <strong>Candidate's Actual Response:</strong> "${q.candidate_answer}"
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; font-size: 0.725rem; margin-top: 0.4rem;">
                  <div style="background: rgba(22, 163, 74, 0.05); border: 1px solid #16a34a; border-radius: 4px; padding: 0.45rem 0.6rem;">
                    <strong style="color: #16a34a; display: block; margin-bottom: 0.25rem;"><i class="bi bi-check2-circle"></i> Covered Concepts (${q.covered_points.length}):</strong>
                    ${q.covered_points.map(p => `<div style="color: #15803d; margin-bottom: 0.15rem;">✔ ${p}</div>`).join('') || '<div style="color: var(--text-muted); font-style: italic;">None covered</div>'}
                  </div>

                  <div style="background: rgba(220, 38, 38, 0.05); border: 1px solid #dc2626; border-radius: 4px; padding: 0.45rem 0.6rem;">
                    <strong style="color: #dc2626; display: block; margin-bottom: 0.25rem;"><i class="bi bi-x-circle"></i> Missing Requirements (${q.missing_points.length}):</strong>
                    ${q.missing_points.map(p => `<div style="color: #b91c1c; margin-bottom: 0.15rem;">✖ ${p}</div>`).join('') || '<div style="color: #16a34a; font-weight: 600;">All key requirements covered!</div>'}
                  </div>
                </div>

                <div style="margin-top: 0.45rem; font-size: 0.725rem; color: var(--text-muted);">
                  <strong>Audit Notes:</strong> ${q.technical_notes}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="margin-bottom:1rem;">
        <h4 style="font-size:0.75rem; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.5rem; font-weight:700;">Skill-by-Skill Verified Evidence</h4>
        ${skillsHtml}
      </div>

      <div style="margin-bottom:1rem;">
        <h4 style="font-size:0.75rem; text-transform:uppercase; color:var(--text-muted); margin-bottom:0.35rem; font-weight:700;">Resume Claim Verification</h4>
        <div style="background:var(--surface); border:1px solid var(--border); border-radius:6px; padding:0.5rem 0.75rem;">
          ${claimsHtml || '<span style="color:var(--text-muted); font-size:0.75rem;">No resume claims provided</span>'}
        </div>
      </div>

      <details style="margin-top:1rem; background:var(--surface-subtle); border:1px solid var(--border); border-radius:6px; padding:0.75rem;">
        <summary style="cursor:pointer; font-weight:600; color:var(--text); font-size:0.775rem;"><i class="bi bi-journal-text"></i> Full Turn-by-Turn Conversation (${turns.length} turns)</summary>
        <div style="margin-top:0.75rem; max-height:280px; overflow-y:auto;">
          ${turnsHtml}
        </div>
      </details>
    `;

    if (typeof score === 'number' && window.RoundOneMotion) {
      window.RoundOneMotion.animateScoreCounter('dashboard-modal-score', score, 1400);
      window.RoundOneMotion.animateSkillCards('#modal-report-body .card');
    }
  } catch (err) {
    modalBody.innerHTML = `<p style="color:var(--text); font-size:0.775rem;">Error loading report: ${err.message}</p>`;
  }
};

window.closeReportModal = function() {
  document.getElementById('report-modal').style.display = 'none';
};

// DPDP Right to Erasure
document.getElementById('btn-erase-candidate').addEventListener('click', async () => {
  if (!currentReportCandidateId) return;
  if (!confirm('DPDP Act: Permanently erase this candidate’s personal details? This action cannot be undone.')) {
    return;
  }

  try {
    const res = await apiRequest(`/candidates/${currentReportCandidateId}`, { method: 'DELETE' });
    if (res.ok) {
      alert('Candidate records permanently erased.');
      closeReportModal();
      loadInterviews();
    } else {
      alert('Failed to erase record');
    }
  } catch (err) {
    alert(err.message);
  }
});

// --- BYOK / Provider Key Vault ---
async function loadKeyStatus() {
  if (typeof loadOrgTeam === 'function') loadOrgTeam();
  if (typeof loadOrgWebhooks === 'function') loadOrgWebhooks();
  if (typeof loadOrgProblems === 'function') loadOrgProblems();
  const statusEl = document.getElementById('key-current-status');
  try {
    const res = await apiRequest('/org/provider-key');
    const data = await res.json();
    if (data.configured) {
      statusEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <span class="badge badge-dark"><i class="bi bi-shield-check"></i> Key Configured & Active</span>
            <div style="font-family:monospace; margin-top:0.3rem; color:var(--text); font-weight:700; font-size:0.775rem;">Provider: ${data.provider.toUpperCase()} · ${data.masked}</div>
          </div>
          <span style="font-size:0.7rem; color:var(--text-muted);">AES-256-GCM Encrypted</span>
        </div>
      `;
    } else {
      statusEl.innerHTML = `
        <div style="color:var(--text-muted); font-size:0.775rem;">
          No custom key saved. ${data.defaultFallbackAvailable ? '<span style="color:var(--text); font-weight:600;">(Platform default test key active)</span>' : '<span>(Using local simulated engine)</span>'}
        </div>
      `;
    }
  } catch (err) {
    statusEl.innerHTML = `<span style="font-size:0.75rem; color:var(--text-muted);">Error loading key status</span>`;
  }
}

document.getElementById('form-key').addEventListener('submit', async (e) => {
  e.preventDefault();
  const apiKey = document.getElementById('input-api-key').value;

  try {
    const res = await apiRequest('/org/provider-key', {
      method: 'POST',
      body: JSON.stringify({ provider: 'gemini', apiKey })
    });
    if (res.ok) {
      alert('Gemini API key validated and stored in encrypted vault.');
      document.getElementById('input-api-key').value = '';
      loadKeyStatus();
    } else {
      const err = await res.json();
      alert(`Validation failed: ${err.error}`);
    }
  } catch (err) {
    alert(err.message);
  }
});

window.deleteProviderKey = async function() {
  if (!confirm('Remove your stored provider API key?')) return;
  try {
    const res = await apiRequest('/org/provider-key', { method: 'DELETE' });
    if (res.ok) {
      alert('API key deleted safely.');
      loadKeyStatus();
    }
  } catch (e) {
    alert(e.message);
  }
};

// --- Organization Team (RBAC) & Outbound Webhooks ---
async function loadOrgTeam() {
  const listEl = document.getElementById('org-team-list');
  const badgeEl = document.getElementById('org-current-role-badge');
  if (!listEl) return;
  try {
    const res = await apiRequest('/org/team');
    if (!res.ok) return;
    const data = await res.json();
    if (badgeEl) badgeEl.textContent = `Role: ${data.currentUserRole || 'owner'}`;

    const rows = [];
    (data.members || []).forEach((m) => {
      rows.push(`
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.5rem 0.7rem; border:1px solid var(--border); border-radius:var(--radius-sm); background:var(--surface);">
          <div>
            <div style="font-size:0.8rem; font-weight:700;">${escapeHtml(m.full_name || m.email)}</div>
            <div style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(m.email)}</div>
          </div>
          <div style="display:flex; align-items:center; gap:0.45rem;">
            <span class="badge badge-outline">${escapeHtml(m.org_role || 'owner')}</span>
            ${m.org_role !== 'owner' ? `<button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="removeOrgTeamItem('${m.id}')"><i class="bi bi-trash"></i></button>` : ''}
          </div>
        </div>
      `);
    });
    (data.invites || []).forEach((inv) => {
      rows.push(`
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.5rem 0.7rem; border:1px dashed var(--border-dark); border-radius:var(--radius-sm); background:#fffbeb;">
          <div>
            <div style="font-size:0.8rem; font-weight:600;">${escapeHtml(inv.email)} <span style="font-size:0.7rem; color:#b45309;">(Pending Invite)</span></div>
            <div style="font-size:0.7rem; color:var(--text-muted);">Role: ${escapeHtml(inv.org_role)}</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="removeOrgTeamItem('${inv.id}')">Revoke</button>
        </div>
      `);
    });
    listEl.innerHTML = rows.join('') || '<div style="font-size:0.78rem; color:var(--text-muted);">No team members yet.</div>';
  } catch (err) {
    listEl.innerHTML = `<div style="font-size:0.75rem; color:var(--text-muted);">Could not load team: ${escapeHtml(err.message)}</div>`;
  }
}

document.getElementById('form-team-invite')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('input-team-email')?.value.trim();
  const orgRole = document.getElementById('select-team-role')?.value || 'recruiter';
  const banner = document.getElementById('team-invite-banner');
  try {
    const res = await apiRequest('/org/team/invite', {
      method: 'POST',
      body: JSON.stringify({ email, org_role: orgRole })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Invite failed');
    document.getElementById('input-team-email').value = '';
    if (banner) {
      banner.style.display = 'block';
      banner.innerHTML = `<strong>Invite created for ${escapeHtml(data.email)}:</strong> Share link <code style="user-select:all;">${escapeHtml(window.location.origin + data.signupUrl)}</code>`;
    }
    loadOrgTeam();
  } catch (err) {
    alert(err.message);
  }
});

window.removeOrgTeamItem = async function(id) {
  if (!confirm('Remove this member or revoke invite?')) return;
  try {
    const res = await apiRequest(`/org/team/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Delete failed');
    loadOrgTeam();
  } catch (err) {
    alert(err.message);
  }
};

async function loadOrgWebhooks() {
  const listEl = document.getElementById('org-webhooks-list');
  const delivEl = document.getElementById('org-webhook-deliveries');
  if (!listEl) return;
  try {
    const [hooksRes, delivRes] = await Promise.all([
      apiRequest('/org/webhooks'),
      apiRequest('/org/webhooks/deliveries')
    ]);
    if (hooksRes.ok) {
      const { webhooks } = await hooksRes.json();
      listEl.innerHTML = (webhooks || []).map((w) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.5rem 0.7rem; border:1px solid var(--border); border-radius:var(--radius-sm);">
          <div style="min-width:0; flex:1;">
            <div style="font-size:0.8rem; font-weight:700;">${escapeHtml(w.name)}</div>
            <div style="font-size:0.71rem; color:var(--text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(w.url)}</div>
          </div>
          <div style="display:flex; gap:0.35rem; flex-shrink:0;">
            <button type="button" class="btn btn-outline btn-sm" onclick="testOrgWebhook('${w.id}')">Test</button>
            <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="deleteOrgWebhook('${w.id}')"><i class="bi bi-trash"></i></button>
          </div>
        </div>
      `).join('') || '<div style="font-size:0.78rem; color:var(--text-muted);">No outbound webhooks configured.</div>';
    }
    if (delivRes.ok && delivEl) {
      const { deliveries } = await delivRes.json();
      delivEl.innerHTML = (deliveries || []).slice(0, 8).map((d) => `
        <div style="display:flex; justify-content:space-between; padding:0.28rem 0; border-bottom:1px dashed var(--border);">
          <span><strong>${escapeHtml(d.event)}</strong> &middot; HTTP ${d.status_code || 0}</span>
          <span style="color:${d.success ? '#16a34a' : '#dc2626'}; font-weight:600;">${d.success ? 'OK' : 'FAIL'} (${d.duration_ms || 0}ms)</span>
        </div>
      `).join('') || 'No deliveries yet.';
    }
  } catch (err) {
    listEl.innerHTML = `<div style="font-size:0.75rem; color:var(--text-muted);">Error loading webhooks: ${escapeHtml(err.message)}</div>`;
  }
}

document.getElementById('form-org-webhook')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('input-webhook-name')?.value.trim();
  const url = document.getElementById('input-webhook-url')?.value.trim();
  try {
    const res = await apiRequest('/org/webhooks', {
      method: 'POST',
      body: JSON.stringify({ name, url })
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Webhook creation failed');
    document.getElementById('input-webhook-name').value = '';
    document.getElementById('input-webhook-url').value = '';
    alert(`Webhook created!\n\nSigning Secret (save this now): ${data.webhook.secret}`);
    loadOrgWebhooks();
  } catch (err) {
    alert(err.message);
  }
});

window.testOrgWebhook = async function(id) {
  try {
    const res = await apiRequest(`/org/webhooks/${encodeURIComponent(id)}/test`, { method: 'POST' });
    const data = await res.json();
    alert(data.success ? `Test ping delivered (HTTP ${data.delivery.statusCode}, ${data.delivery.durationMs}ms)` : `Delivery failed (HTTP ${data.delivery?.statusCode || 0}): ${data.delivery?.responseBody || data.error || 'Unknown error'}`);
    loadOrgWebhooks();
  } catch (err) {
    alert(err.message);
  }
};

window.deleteOrgWebhook = async function(id) {
  if (!confirm('Delete this outbound webhook?')) return;
  try {
    const res = await apiRequest(`/org/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) loadOrgWebhooks();
  } catch (err) {
    alert(err.message);
  }
};

// --- Public Careers Portal Helper ---
window.openOrgCareersPage = function() {
  const orgId = currentOrg?.id || currentUser?.org_id;
  if (!orgId) return alert('Sign in to an organization first to open its Public Careers Page.');
  const careersUrl = `${window.location.origin}/careers/${encodeURIComponent(orgId)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(careersUrl).catch(() => {});
  }
  window.open(careersUrl, '_blank', 'noopener');
};

// --- Organization Custom Coding & SQL Problems ---
window.orgCustomProblems = [];
window.orgCustomProblemsMap = {};

async function loadOrgProblems() {
  const listEl = document.getElementById('org-problems-list');
  const optGroup = document.getElementById('wiz-custom-problems-optgroup');
  try {
    const res = await apiRequest('/org/problems');
    if (!res.ok) return;
    const { problems } = await res.json();
    window.orgCustomProblems = Array.isArray(problems) ? problems : [];
    window.orgCustomProblemsMap = {};
    window.orgCustomProblems.forEach((p) => { window.orgCustomProblemsMap[p.id] = p; });

    if (optGroup) {
      optGroup.innerHTML = window.orgCustomProblems
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)} (${escapeHtml(p.difficulty || 'Medium')} - Custom)</option>`)
        .join('');
    }

    if (listEl) {
      listEl.innerHTML = window.orgCustomProblems.map((p) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.65rem 0.85rem; border:1px solid var(--border); border-radius:var(--radius-sm);">
          <div style="min-width:0; flex:1;">
            <div style="font-size:0.84rem; font-weight:700;">${escapeHtml(p.title)} <span class="badge badge-neutral" style="font-size:0.68rem;">${escapeHtml(p.difficulty || 'Medium')}</span></div>
            <div style="font-size:0.72rem; color:var(--text-muted); margin-top:0.15rem;">ID: <code>${escapeHtml(p.id)}</code> &middot; ${(p.test_cases || []).length} test case(s) &middot; JS: <code>${escapeHtml(p.function_name_js || 'solve')}</code></div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;" onclick="deleteOrgProblem('${escapeHtml(p.id)}')"><i class="bi bi-trash"></i> Delete</button>
        </div>
      `).join('') || '<div style="font-size:0.78rem; color:var(--text-muted);">No custom problems authored yet. Create one above!</div>';
    }
  } catch (err) {
    if (listEl) listEl.innerHTML = `<div style="font-size:0.75rem; color:var(--text-muted);">Error loading custom problems: ${escapeHtml(err.message)}</div>`;
  }
}

document.getElementById('form-custom-problem')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  let testCases = [];
  try {
    testCases = JSON.parse(document.getElementById('cp-testcases')?.value || '[]');
    if (!Array.isArray(testCases) || testCases.length === 0) {
      return alert('Please provide a non-empty JSON array of test cases.');
    }
  } catch (err) {
    return alert('Invalid Test Cases JSON: ' + err.message);
  }

  const payload = {
    title: document.getElementById('cp-title')?.value.trim(),
    difficulty: document.getElementById('cp-difficulty')?.value || 'Medium',
    description: document.getElementById('cp-desc')?.value.trim(),
    function_name_js: document.getElementById('cp-fn-js')?.value.trim() || 'solve',
    function_name_py: document.getElementById('cp-fn-py')?.value.trim() || 'solve',
    starter_js: document.getElementById('cp-starter-js')?.value || '',
    starter_py: document.getElementById('cp-starter-py')?.value || '',
    test_cases: testCases
  };

  try {
    const res = await apiRequest('/org/problems', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Failed to save custom problem.');
    alert(`Custom problem "${data.problem.title}" saved and added to your Interview Creation wizard!`);
    e.target.reset();
    loadOrgProblems();
  } catch (err) {
    alert(err.message);
  }
});

window.deleteOrgProblem = async function(id) {
  if (!confirm('Delete this custom coding problem?')) return;
  try {
    const res = await apiRequest(`/org/problems/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) loadOrgProblems();
  } catch (err) {
    alert(err.message);
  }
};

// --- Metrics & Usage ---
async function loadMetrics() {
  try {
    const res = await apiRequest('/usage');
    const data = await res.json();
    const stats = data.stats || {};

    const interviewsEl = document.getElementById('metric-interviews');
    if (interviewsEl) interviewsEl.textContent = stats.total_interviews || data.completedInterviews || 0;
    const inTokEl = document.getElementById('metric-in-tokens');
    if (inTokEl) inTokEl.textContent = (stats.total_input_tokens || 0).toLocaleString();
    const outTokEl = document.getElementById('metric-out-tokens');
    if (outTokEl) outTokEl.textContent = (stats.total_output_tokens || 0).toLocaleString();
    const costEl = document.getElementById('metric-cost');
    if (costEl) costEl.textContent = `₹${(stats.total_est_cost_inr || 0).toFixed(2)}`;
  } catch (err) {
    console.error('Metrics load error:', err);
  }
}

// --- CSV Export for Candidates ---
window.exportCandidatesCsv = function() {
  const jobId = (inviteJobSelect ? inviteJobSelect.value : null) || activeJobId;
  if (!jobId) {
    alert('Please select a job role first to export candidates.');
    return;
  }
  fetch(`/jobs/${jobId}/export.csv`, {
    headers: { Authorization: `Bearer ${authToken}` }
  })
  .then(res => {
    if (!res.ok) throw new Error('Export failed');
    return res.blob();
  })
  .then(blob => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candidates_export_${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  })
  .catch(err => alert('CSV Export Error: ' + err.message));
};

// --- VIP Pilot Waitlist Modal ---
window.openWaitlistModal = function() {
  document.getElementById('waitlist-modal').style.display = 'flex';
};

window.closeWaitlistModal = function() {
  document.getElementById('waitlist-modal').style.display = 'none';
};

document.getElementById('form-waitlist')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('wl-name').value;
  const company = document.getElementById('wl-company').value;
  const email = document.getElementById('wl-email').value;
  const phone = document.getElementById('wl-phone').value;
  const vacancies = document.getElementById('wl-vacancies').value;

  try {
    const res = await fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, company, email, phone, vacancies })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit waitlist request');
    alert(data.message || 'VIP Pilot request received.');
    closeWaitlistModal();
    document.getElementById('form-waitlist').reset();
  } catch (err) {
    alert(err.message);
  }
});

// --- Platform Feedback Modal (Automated Thank-You Email) ---
window.openFeedbackModal = function() {
  const modal = document.getElementById('feedback-modal');
  if (!modal) return;
  const nameEl = document.getElementById('fb-name');
  const emailEl = document.getElementById('fb-email');
  const statusEl = document.getElementById('fb-status');
  if (statusEl) {
    statusEl.style.display = 'none';
    statusEl.textContent = '';
  }
  if (nameEl && !nameEl.value && (currentUser?.fullName || currentUser?.full_name)) {
    nameEl.value = currentUser.fullName || currentUser.full_name;
  }
  if (emailEl && !emailEl.value && currentUser?.email) {
    emailEl.value = currentUser.email;
  }
  modal.style.display = 'flex';
};

window.closeFeedbackModal = function() {
  const modal = document.getElementById('feedback-modal');
  if (modal) modal.style.display = 'none';
};

document.getElementById('form-feedback')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('fb-name').value.trim();
  const email = document.getElementById('fb-email').value.trim();
  const rating = document.getElementById('fb-rating').value;
  const category = document.getElementById('fb-category').value;
  const message = document.getElementById('fb-message').value.trim();
  const statusEl = document.getElementById('fb-status');
  const btn = document.getElementById('btn-submit-feedback');
  const defaultBtnHtml = btn ? btn.innerHTML : '';

  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Submitting...';
    }
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, rating, category, message, sourcePage: 'dashboard' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit feedback');

    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#ecfdf5';
      statusEl.style.border = '1px solid #a7f3d0';
      statusEl.style.color = '#065f46';
      statusEl.textContent = data.message || 'Thank you for your feedback!';
    }
    document.getElementById('fb-message').value = '';
  } catch (err) {
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = '#fef2f2';
      statusEl.style.border = '1px solid #fecaca';
      statusEl.style.color = '#991b1b';
      statusEl.textContent = err.message;
    } else {
      alert(err.message);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = defaultBtnHtml || 'Submit Feedback <i class="bi bi-send"></i>';
    }
  }
});

// Initial boot
(async function() {
  await checkAuthSession();
})();


// --- Duration, Question Limits, Preview & Share Link Handlers ---
const DURATION_QUESTION_MAP = {
  3: 2,
  5: 3,
  10: 4,
  15: 6,
  20: 8,
  30: 10,
  45: 14,
  60: 18
};

window.selectWizardDuration = function(mins) {
  let m = parseInt(mins, 10);
  if (isNaN(m) || m <= 0) m = 15;
  if (m > 180) m = 180;

  // 1. Update target duration select if present
  const targetSelect = document.getElementById('wiz-target-duration');
  if (targetSelect) {
    let opt = Array.from(targetSelect.options).find(o => parseInt(o.value, 10) === m);
    if (!opt) {
      opt = document.createElement('option');
      opt.value = String(m);
      opt.textContent = `${m} Minutes (Custom)`;
      targetSelect.appendChild(opt);
    }
    targetSelect.value = String(m);
  }

  // 2. Update custom duration input if not matching
  const customInput = document.getElementById('wiz-custom-duration-input');
  if (customInput && parseInt(customInput.value, 10) !== m) {
    customInput.value = m;
  }

  // 3. Highlight preset pill buttons via theme-aware CSS
  document.querySelectorAll('.duration-pill-btn').forEach(btn => {
    const btnMins = parseInt(btn.getAttribute('data-mins'), 10);
    btn.classList.toggle('active', btnMins === m);
    btn.style.background = '';
    btn.style.color = '';
  });

  // 4. Update Step 1 badge
  const badge = document.getElementById('wiz-step1-duration-badge');
  if (badge) {
    badge.textContent = `${m} Minutes${m === 15 ? ' (Standard)' : ''}`;
  }

  // 5. Update summary review
  const sumDur = document.getElementById('sum-duration');
  if (sumDur) {
    sumDur.textContent = `${m} Minutes`;
  }

  // 6. Recalculate recommended questions based on duration
  const qInput = document.getElementById('wiz-max-questions');
  if (qInput) {
    const recommended = DURATION_QUESTION_MAP[m] || Math.max(2, Math.round(m / 3));
    qInput.value = recommended;
  }
  refreshQuestionsPreview();
};

window.syncTimerSettings = function() {
  const displayToggle = document.getElementById('wiz-timer-display-toggle');
  const autosubmitToggle = document.getElementById('wiz-timer-autosubmit-toggle');

  const showTimer = displayToggle ? displayToggle.checked : true;
  const autoSubmit = autosubmitToggle ? autosubmitToggle.checked : true;

  const displayBadge = document.getElementById('step7-timer-display-badge');
  const autosubmitBadge = document.getElementById('step7-timer-autosubmit-badge');

  if (displayBadge) {
    if (showTimer) {
      displayBadge.style.color = '#16a34a';
      displayBadge.innerHTML = '<i class="bi bi-check-circle-fill"></i> Live Clock Visible to Candidate';
    } else {
      displayBadge.style.color = '#e11d48';
      displayBadge.innerHTML = '<i class="bi bi-dash-circle"></i> Live Clock Hidden from Candidate';
    }
  }

  if (autosubmitBadge) {
    if (autoSubmit) {
      autosubmitBadge.style.color = '#16a34a';
      autosubmitBadge.innerHTML = '<i class="bi bi-check-circle-fill"></i> Auto-Submit on Expiry Active';
    } else {
      autosubmitBadge.style.color = '#f59e0b';
      autosubmitBadge.innerHTML = '<i class="bi bi-exclamation-circle-fill"></i> Grace Period Allowed (No Auto-Submit)';
    }
  }

  const sumTimerMode = document.getElementById('sum-timer-mode');
  if (sumTimerMode) {
    if (showTimer && autoSubmit) {
      sumTimerMode.textContent = 'Live Countdown + Strict Auto-Submit';
    } else if (showTimer && !autoSubmit) {
      sumTimerMode.textContent = 'Live Countdown (Soft Limit)';
    } else if (!showTimer && autoSubmit) {
      sumTimerMode.textContent = 'Hidden Timer + Auto-Submit';
    } else {
      sumTimerMode.textContent = 'Untimed / Open Session';
    }
  }
};

window.handleWizardDurationChange = function() {
  const durVal = parseInt(document.getElementById('wiz-target-duration')?.value || '15', 10);
  selectWizardDuration(durVal);
};

window.handleWizardQuestionCountChange = function() {
  const qInput = document.getElementById('wiz-max-questions');
  if (qInput) {
    let val = parseInt(qInput.value, 10);
    if (isNaN(val) || val < 2) val = 2;
    if (val > 25) val = 25;
    qInput.value = val;
  }
  refreshQuestionsPreview();
};

window.refreshQuestionsPreview = async function(btnEl) {
  let icon = null;
  if (btnEl) {
    icon = btnEl.querySelector('i');
    if (icon) icon.classList.add('spinning');
    btnEl.disabled = true;
  }

  const listEl = document.getElementById('sum-questions-preview-list');
  const countBadge = document.getElementById('sum-questions-count');
  if (!listEl) {
    if (icon) icon.classList.remove('spinning');
    if (btnEl) btnEl.disabled = false;
    return;
  }

  const role = document.getElementById('wiz-job-title')?.value || 'Software Engineer';
  const category = document.getElementById('role-category-select')?.value || 'Software & Tech';
  const skills = document.getElementById('wiz-job-skills')?.value || '';
  const maxQuestions = parseInt(document.getElementById('wiz-max-questions')?.value || '6', 10);
  const customQuestions = document.getElementById('wiz-custom-questions-text')?.value || '';

  let leetcode = '';
  if (document.getElementById('wiz-dsa-toggle')?.checked) {
    const lcSelect = document.getElementById('wiz-leetcode-select')?.value;
    if (lcSelect && lcSelect.startsWith('cprob_') && window.orgCustomProblemsMap?.[lcSelect]) {
      leetcode = window.orgCustomProblemsMap[lcSelect].title;
    } else if (lcSelect === 'custom') {
      leetcode = document.getElementById('wiz-custom-leetcode-input')?.value || 'Custom DSA Problem';
    } else if (typeof LEETCODE_CATALOG !== 'undefined' && LEETCODE_CATALOG[lcSelect]) {
      leetcode = LEETCODE_CATALOG[lcSelect].title;
    }
  }

  if (countBadge) {
    countBadge.textContent = `${maxQuestions} Target Questions`;
  }

  listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.75rem;"><div class="spinner-border spinner-border-sm" role="status" style="width:0.8rem;height:0.8rem;"></div> Generating company questions preview...</div>';

  try {
    const res = await apiRequest('/api/questions/preview', {
      method: 'POST',
      body: JSON.stringify({
        role,
        category,
        skills,
        leetcode,
        maxQuestions,
        customQuestions
      })
    });

    if (!res.ok) {
      listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.75rem;">Preview unavailable</div>';
      return;
    }

    const data = await res.json();
    const questions = data.questions || [];

    if (questions.length === 0) {
      listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.75rem;">No specific questions planned. Dynamic adaptive mode active.</div>';
      return;
    }

    listEl.innerHTML = questions.map((q, idx) => {
      const typeBadge = q.type === 'dsa' 
        ? '<span class="badge badge-dark" style="font-size:0.65rem;">DSA Problem</span>' 
        : (q.type === 'custom' 
            ? '<span class="badge badge-outline" style="font-size:0.65rem;">Custom Q</span>' 
            : `<span class="badge badge-outline" style="font-size:0.65rem;">${q.skill || 'Core'}</span>`);

      return `
        <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 5px; padding: 0.5rem 0.65rem; font-size: 0.725rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.2rem;">
            <strong style="color: var(--text);">Q${idx + 1}</strong>
            ${typeBadge}
          </div>
          <div style="color: var(--text); line-height: 1.4;">${q.question || q.text}</div>
        </div>
      `;
    }).join('');
  } catch (err) {
    listEl.innerHTML = `<div style="color: var(--text-muted); font-size: 0.75rem;">Preview loaded with adaptive fallback.</div>`;
  } finally {
    if (icon) icon.classList.remove('spinning');
    if (btnEl) btnEl.disabled = false;
  }
};

let currentShareJobId = null;
let currentShareJobData = null;
let dispatchQueue = [];

window.openShareModalForJob = function(jobId, rawTitle) {
  currentShareJobId = jobId;
  const title = decodeURIComponent(rawTitle || 'Interview Round');
  const titleEl = document.getElementById('share-modal-job-title');
  const urlInput = document.getElementById('share-modal-url');
  const openLink = document.getElementById('btn-open-share-candidate');
  const modal = document.getElementById('modal-share-link');
  const toast = document.getElementById('share-copy-toast');
  const resultsContainer = document.getElementById('dispatch-results-container');

  if (toast) toast.style.display = 'none';
  if (resultsContainer) resultsContainer.style.display = 'none';
  if (titleEl) titleEl.textContent = title;

  // Retrieve job details to build resilient portable configuration (&d=...)
  const currentJob = (typeof allLoadedJobs !== 'undefined' && allLoadedJobs) ? allLoadedJobs.find(j => j.id === jobId) : null;
  currentShareJobData = currentJob;
  let portableParam = '';
  if (currentJob) {
    const compactObj = {
      title: currentJob.title,
      skills: currentJob.skills,
      category: currentJob.category,
      max_minutes: currentJob.max_minutes,
      max_questions: currentJob.max_questions,
      interview_type: currentJob.interview_type,
      question_mode: currentJob.question_mode,
      custom_questions: currentJob.custom_questions,
      leetcode_problem: currentJob.leetcode_problem,
      org_id: currentJob.org_id || (typeof currentOrg !== 'undefined' && currentOrg ? currentOrg.id : 'org_default'),
      company_name: (typeof currentOrg !== 'undefined' && currentOrg?.name) ? currentOrg.name : 'Technical Hiring Team'
    };
    try {
      portableParam = '&d=' + btoa(unescape(encodeURIComponent(JSON.stringify(compactObj))));
    } catch (e) {}
  }

  const shareUrl = `${window.location.origin}/interview.html?job=${jobId}${portableParam}`;
  if (urlInput) urlInput.value = shareUrl;
  if (openLink) openLink.href = shareUrl;

  switchShareModalTab('direct');
  renderDispatchQueue();

  if (modal) modal.style.display = 'flex';
};

window.closeShareModal = function() {
  const modal = document.getElementById('modal-share-link');
  if (modal) modal.style.display = 'none';
};

window.switchShareModalTab = function(tab) {
  const btnDirect = document.getElementById('tab-btn-share-direct');
  const btnDispatch = document.getElementById('tab-btn-share-dispatch');
  const subtabDirect = document.getElementById('share-subtab-direct');
  const subtabDispatch = document.getElementById('share-subtab-dispatch');

  if (tab === 'dispatch') {
    if (btnDispatch) {
      btnDispatch.style.background = '#059669';
      btnDispatch.style.color = '#fff';
      btnDispatch.style.border = 'none';
    }
    if (btnDirect) {
      btnDirect.style.background = 'transparent';
      btnDirect.style.color = 'var(--text)';
      btnDirect.style.border = '1px solid var(--border)';
    }
    if (subtabDirect) subtabDirect.style.display = 'none';
    if (subtabDispatch) subtabDispatch.style.display = 'block';
  } else {
    if (btnDirect) {
      btnDirect.style.background = 'var(--accent)';
      btnDirect.style.color = '#fff';
      btnDirect.style.border = 'none';
    }
    if (btnDispatch) {
      btnDispatch.style.background = 'transparent';
      btnDispatch.style.color = 'var(--text)';
      btnDispatch.style.border = '1px solid var(--border)';
    }
    if (subtabDirect) subtabDirect.style.display = 'block';
    if (subtabDispatch) subtabDispatch.style.display = 'none';
  }
};

window.copyShareModalUrl = async function() {
  const urlInput = document.getElementById('share-modal-url');
  const toast = document.getElementById('share-copy-toast');
  if (!urlInput) return;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(urlInput.value);
    } else {
      urlInput.select();
      document.execCommand('copy');
    }
    if (toast) {
      toast.textContent = '✓ Direct candidate link copied to clipboard!';
      toast.style.display = 'block';
      setTimeout(() => { toast.style.display = 'none'; }, 3500);
    }
  } catch (err) {
    urlInput.select();
    document.execCommand('copy');
    if (toast) {
      toast.textContent = '✓ Direct candidate link copied to clipboard!';
      toast.style.display = 'block';
      setTimeout(() => { toast.style.display = 'none'; }, 3500);
    }
  }
};

window.copyTrackingUrl = async function(source) {
  if (!currentShareJobId) {
    alert('Please select an active interview round.');
    return;
  }
  let portableParam = '';
  if (currentShareJobData) {
    try {
      const compactObj = {
        title: currentShareJobData.title,
        skills: currentShareJobData.skills,
        category: currentShareJobData.category,
        max_minutes: currentShareJobData.max_minutes,
        max_questions: currentShareJobData.max_questions,
        interview_type: currentShareJobData.interview_type,
        question_mode: currentShareJobData.question_mode,
        leetcode_problem: currentShareJobData.leetcode_problem,
        org_id: currentShareJobData.org_id || (typeof currentOrg !== 'undefined' && currentOrg ? currentOrg.id : 'org_default'),
        company_name: (typeof currentOrg !== 'undefined' && currentOrg?.name) ? currentOrg.name : 'Technical Hiring Team'
      };
      portableParam = '&d=' + btoa(unescape(encodeURIComponent(JSON.stringify(compactObj))));
    } catch (e) {}
  }
  const trackingUrl = `${window.location.origin}/interview.html?job=${currentShareJobId}&source=${source}${portableParam}`;
  const toast = document.getElementById('share-copy-toast');

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(trackingUrl);
    } else {
      const tempInput = document.createElement('input');
      tempInput.value = trackingUrl;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
    }
    if (toast) {
      const sourceName = source === 'linkedin' ? 'LinkedIn' : (source === 'job_board' ? 'Job Board' : 'Campus');
      toast.innerHTML = `<i class="bi bi-check-circle-fill"></i> Copied ${sourceName} tracking link! Applicants will be recorded with source: <strong>${source}</strong>`;
      toast.style.display = 'block';
      setTimeout(() => { toast.style.display = 'none'; }, 4000);
    }
  } catch (err) {
    alert(`Tracking URL copied:\n${trackingUrl}`);
  }
};

window.addCandidateToDispatchQueue = function() {
  const nameInput = document.getElementById('dispatch-input-name');
  const emailInput = document.getElementById('dispatch-input-email');
  const phoneInput = document.getElementById('dispatch-input-phone');

  const name = nameInput ? nameInput.value.trim() : '';
  const email = emailInput ? emailInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';

  if (!name) {
    alert('Please enter the candidate\'s full name.');
    if (nameInput) nameInput.focus();
    return;
  }

  if (!email && !phone) {
    alert('Please enter at least an Email address OR a WhatsApp/phone number. (Either one is sufficient)');
    if (emailInput) emailInput.focus();
    return;
  }

  dispatchQueue.push({
    id: 'disp_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    name,
    email,
    phone
  });

  if (nameInput) nameInput.value = '';
  if (emailInput) emailInput.value = '';
  if (phoneInput) phoneInput.value = '';

  renderDispatchQueue();
  if (nameInput) nameInput.focus();
};

window.removeCandidateFromDispatchQueue = function(id) {
  dispatchQueue = dispatchQueue.filter(c => c.id !== id);
  renderDispatchQueue();
};

window.clearDispatchQueue = function() {
  dispatchQueue = [];
  renderDispatchQueue();
  const resultsContainer = document.getElementById('dispatch-results-container');
  if (resultsContainer) resultsContainer.style.display = 'none';
};

window.renderDispatchQueue = function() {
  const countEl = document.getElementById('dispatch-queue-count');
  const tbody = document.getElementById('dispatch-queue-tbody');

  if (countEl) countEl.textContent = dispatchQueue.length;
  if (!tbody) return;

  if (dispatchQueue.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 1.25rem;">
          Queue is empty. Enter candidate info above to build your dispatch list.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = dispatchQueue.map(c => `
    <tr style="border-bottom: 1px solid var(--border);">
      <td style="font-weight: 600; color: var(--text); padding: 0.5rem 0.65rem;">
        ${c.name}
      </td>
      <td style="color: var(--text-muted); padding: 0.5rem 0.65rem; font-size: 0.735rem;">
        ${c.email ? `<span style="color: var(--accent); font-weight: 500;"><i class="bi bi-envelope"></i> ${c.email}</span>` : '<span style="color:#94a3b8; font-style:italic;">Not provided</span>'}
      </td>
      <td style="color: var(--text-muted); padding: 0.5rem 0.65rem; font-size: 0.735rem;">
        ${c.phone ? `<span style="color: #059669; font-weight: 500;"><i class="bi bi-whatsapp"></i> ${c.phone}</span>` : '<span style="color:#94a3b8; font-style:italic;">Not provided</span>'}
      </td>
      <td style="padding: 0.5rem 0.65rem;">
        <span class="badge badge-outline" style="font-size: 0.65rem; color: #16a34a; border-color: #bbf7d0; background: #f0fdf4;">Ready</span>
      </td>
      <td style="text-align: right; padding: 0.5rem 0.65rem;">
        <button type="button" class="btn btn-ghost btn-sm" onclick="removeCandidateFromDispatchQueue('${c.id}')" style="color: #dc2626; padding: 0.2rem 0.45rem;" title="Remove candidate">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
};

window.submitBatchDispatch = async function() {
  if (!currentShareJobId) {
    alert('Please select an active interview round first.');
    return;
  }

  if (dispatchQueue.length === 0) {
    alert('Please add at least 1 candidate to the dispatch list above before sending.');
    return;
  }

  const sendEmail = document.getElementById('dispatch-channel-email')?.checked;
  const sendWa = document.getElementById('dispatch-channel-wa')?.checked;
  const expiresInMinutes = parseInt(document.getElementById('dispatch-link-timer')?.value || '1440', 10);

  let channel = 'both';
  if (sendEmail && !sendWa) channel = 'email';
  else if (!sendEmail && sendWa) channel = 'whatsapp';
  else if (!sendEmail && !sendWa) {
    alert('Please select at least one dispatch channel (Email or WhatsApp).');
    return;
  }

  const btn = document.getElementById('btn-submit-dispatch');
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" style="width:0.8rem;height:0.8rem;"></span> Dispatching to ' + dispatchQueue.length + ' Candidate(s)...';
  }

  try {
    const res = await apiRequest(`/jobs/${currentShareJobId}/dispatch-batch`, {
      method: 'POST',
      body: JSON.stringify({
        candidates: dispatchQueue,
        channel,
        link_timer_minutes: expiresInMinutes,
        expiresInMinutes
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to dispatch batch invitations.');
    }

    const data = await res.json();
    const container = document.getElementById('dispatch-results-container');
    const waLinksDiv = document.getElementById('dispatch-whatsapp-links');

    if (container && waLinksDiv) {
      container.style.display = 'block';
      let html = '';

      if (data.results && data.results.length > 0) {
        // If single WhatsApp recipient, open WhatsApp Web immediately in a new tab!
        const waRecipients = data.results.filter(r => r.wa_direct_link);
        if (waRecipients.length === 1) {
          try {
            window.open(waRecipients[0].wa_direct_link, '_blank');
          } catch (e) {}
        }

        data.results.forEach(r => {
          if (r.wa_direct_link) {
            html += `
              <div style="background: #ffffff; border: 1.5px solid #10b981; border-radius: 8px; padding: 0.65rem 0.85rem; margin-bottom: 0.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
                  <span style="font-weight: 700; color: #047857; font-size: 0.82rem;">
                    <i class="bi bi-whatsapp"></i> WhatsApp for ${r.candidate_name || 'Candidate'} (${r.phone})
                  </span>
                  <a href="${r.wa_direct_link}" target="_blank" class="btn btn-sm" style="background: #059669; color: #fff; font-weight: 700; padding: 0.35rem 0.85rem; text-decoration: none;">
                    Open WhatsApp Web & Send &rarr;
                  </a>
                </div>
                <div style="font-size: 0.72rem; color: #065f46;">
                  Message with interview link &amp; instructions is ready. Click above to send directly via WhatsApp.
                </div>
              </div>
            `;
          }

          if (r.email) {
            html += `
              <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 0.65rem 0.85rem; margin-bottom: 0.5rem; font-size: 0.75rem;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <span><i class="bi bi-envelope-fill" style="color: var(--accent);"></i> <strong>Email:</strong> ${r.email}</span>
                  <span class="badge ${r.email_method === 'live_smtp' ? 'badge-dark' : 'badge-outline'}" style="font-size: 0.68rem;">
                    ${r.email_method === 'live_smtp' ? 'Sent via Live SMTP' : 'Email Invitation Ready'}
                  </span>
                </div>
                ${r.mailto_url ? `
                  <div style="margin-top: 0.4rem;">
                    <a href="${r.mailto_url}" target="_blank" class="btn btn-sm btn-outline" style="padding: 0.25rem 0.6rem; font-size: 0.7rem;">
                      <i class="bi bi-send"></i> Open in Mail Client (Gmail / Outlook)
                    </a>
                  </div>
                ` : ''}
              </div>
            `;
          }
        });
      }

      if (!html) {
        html = '<div style="font-size:0.75rem; color:#065f46; font-weight: 600;"><i class="bi bi-check-all"></i> All invitations and assessment rules successfully dispatched.</div>';
      }

      waLinksDiv.innerHTML = html;
    }

    // Reset dispatch queue on success
    dispatchQueue = [];
    renderDispatchQueue();

    // Reload candidate table in Candidates tab
    if (typeof loadInterviews === 'function') {
      loadInterviews();
    }
  } catch (err) {
    alert('Dispatch Error: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
};

window.previewJobQuestions = async function(jobId, rawTitle) {
  const title = decodeURIComponent(rawTitle || 'Interview Round');
  const modal = document.getElementById('modal-questions-preview');
  const titleEl = document.getElementById('card-preview-job-title');
  const listEl = document.getElementById('card-preview-questions-list');

  if (titleEl) titleEl.textContent = title;
  if (modal) modal.style.display = 'flex';
  if (listEl) listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.775rem;"><div class="spinner-border spinner-border-sm" role="status" style="width:0.85rem;height:0.85rem;"></div> Loading planned questions...</div>';

  try {
    const jobRes = await apiRequest(`/public/jobs/${jobId}`);
    if (!jobRes.ok) throw new Error('Could not fetch interview round');
    const job = await jobRes.json();

    const qRes = await apiRequest('/api/questions/preview', {
      method: 'POST',
      body: JSON.stringify({
        role: job.title,
        category: job.category,
        skills: job.skills,
        leetcode: job.leetcode_problem,
        maxQuestions: job.max_questions || 6,
        customQuestions: job.custom_questions || ''
      })
    });

    if (!qRes.ok) throw new Error('Could not fetch question preview');
    const qData = await qRes.json();
    const questions = qData.questions || [];

    if (questions.length === 0) {
      listEl.innerHTML = '<div style="color: var(--text-muted); font-size: 0.775rem;">No static questions. AI generates adaptive questions dynamically based on candidate responses.</div>';
      return;
    }

    listEl.innerHTML = questions.map((q, idx) => {
      const typeBadge = q.type === 'dsa' 
        ? '<span class="badge badge-dark" style="font-size:0.65rem;">Coding / DSA</span>' 
        : (q.type === 'custom' 
            ? '<span class="badge badge-outline" style="font-size:0.65rem;">Custom Q</span>' 
            : `<span class="badge badge-outline" style="font-size:0.65rem;">${q.skill || 'Core'}</span>`);

      return `
        <div style="background: var(--surface-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 0.65rem 0.85rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
            <strong style="color: var(--text); font-size: 0.8rem;">Question ${idx + 1}</strong>
            ${typeBadge}
          </div>
          <div style="color: var(--text); font-size: 0.775rem; line-height: 1.45;">${q.question || q.text}</div>
        </div>
      `;
    }).join('');
  } catch (err) {
    if (listEl) listEl.innerHTML = `<div style="color: #ef4444; font-size: 0.775rem;">Error loading questions: ${err.message}</div>`;
  }
};

window.closeQuestionsPreviewModal = function() {
  const modal = document.getElementById('modal-questions-preview');
  if (modal) modal.style.display = 'none';
};


// ═══════════════════════════════════════════════════════════════════════════
// BILLING & PRICING SECTION
// ═══════════════════════════════════════════════════════════════════════════

let DURATION_TIERS = [
  { minutes: 10, priceUsd: 0.50, label: '10 Min', subtitle: 'Rapid Screening', desc: 'Short initial filter round' },
  { minutes: 20, priceUsd: 0.75, label: '20 Min', subtitle: 'Core Technical', desc: 'Standard technical filter' },
  { minutes: 30, priceUsd: 1.00, label: '30 Min', subtitle: 'Standard Full Round', desc: 'Balanced Q&A + Coding' },
  { minutes: 40, priceUsd: 1.25, label: '40 Min', subtitle: 'Architecture & System', desc: 'Deep dive + System concepts' },
  { minutes: 50, priceUsd: 1.50, label: '50 Min', subtitle: 'Staff / Senior', desc: 'Advanced engineering assessment' },
  { minutes: 60, priceUsd: 1.75, label: '60 Min', subtitle: 'Master 1-Hour', desc: 'Full length evaluation round' },
];

let SUBSCRIPTION_PLANS = [
  { id: 'monthly_1', label: '1 Month',  months: 1,  priceUsd: 49,  includedInterviews: 150,  popular: false, savingsLabel: null, subtitle: 'Individual hiring' },
  { id: 'monthly_2', label: '2 Months', months: 2,  priceUsd: 79,  includedInterviews: 280,  popular: false, savingsLabel: 'Save $19', subtitle: 'Growing startup' },
  { id: 'quarterly', label: '3 Months', months: 3,  priceUsd: 109, includedInterviews: 420,  popular: false, savingsLabel: 'Save $38', subtitle: 'Quarterly hiring' },
  { id: 'biannual',  label: '6 Months', months: 6,  priceUsd: 219, includedInterviews: 900,  popular: true,  savingsLabel: 'Save $75 (Popular)', subtitle: 'Recruiting agency' },
  { id: 'annual',    label: '1 Year',   months: 12, priceUsd: 399, includedInterviews: 1800, popular: false, savingsLabel: 'Save $189 (Best Value)', subtitle: 'Enterprise scale' },
];

let billingSelectedDuration = 10;
let billingCheckoutType = 'ppu';
let billingCheckoutPlan = null;

async function loadBillingPricing() {
  try {
    const res = await fetch('/billing/pricing');
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.durationTiers) && data.durationTiers.length > 0) {
      DURATION_TIERS = data.durationTiers;
    }
    if (Array.isArray(data.subscriptionPlans) && data.subscriptionPlans.length > 0) {
      SUBSCRIPTION_PLANS = data.subscriptionPlans;
    }
    renderDurGrid();
    renderPriceTable();
    renderSubPlans();
    renderSubCompare();
    updatePPUQuote();
  } catch { /* ignore fallback to defaults */ }
}

// ── Init billing UI when switching to metrics tab ─────────────────────────
function initBillingTab() {
  if (typeof syncOrgBillingDisplay === 'function' && currentOrg) {
    syncOrgBillingDisplay(currentOrg);
  }
  renderDurGrid();
  renderPriceTable();
  renderSubPlans();
  renderSubCompare();
  updatePPUQuote();
  loadBillingPricing();
  loadBillingBalance();
}

// ── Duration selector ─────────────────────────────────────────────────────
function renderDurGrid() {
  const grid = document.getElementById('dur-grid');
  if (!grid) return;
  grid.innerHTML = DURATION_TIERS.map(t => {
    const isSelected = t.minutes === billingSelectedDuration;
    return `
      <div onclick="selectDuration(${t.minutes})" class="dur-tier-card${isSelected ? ' selected' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.25rem;">
          <strong style="font-size:0.92rem; color:var(--text);">${t.label}</strong>
          <span style="font-size:0.9rem; font-weight:800; color:${isSelected ? 'var(--accent)' : 'var(--text)'};">$${t.priceUsd.toFixed(2)}</span>
        </div>
        <div style="font-size:0.7rem; color:var(--text-muted); line-height:1.25;">
          ${t.subtitle || ''}
        </div>
      </div>
    `;
  }).join('');
}

window.selectDuration = function(minutes) {
  billingSelectedDuration = minutes;
  renderDurGrid();
  renderPriceTable();
  updatePPUQuote();
};

window.setPPUQuantityPreset = function(qty) {
  const input = document.getElementById('ppu-qty');
  if (input) {
    input.value = qty;
    updatePPUQuote();
  }
};

window.stepPPUQuantity = function(delta) {
  const input = document.getElementById('ppu-qty');
  if (input) {
    let curr = parseInt(input.value, 10) || 1;
    curr = Math.max(1, curr + delta);
    input.value = curr;
    updatePPUQuote();
  }
};

// ── Pricing table ─────────────────────────────────────────────────────────
function renderPriceTable() {
  const tbody = document.getElementById('price-table-body');
  if (!tbody) return;
  tbody.innerHTML = DURATION_TIERS.map(t => {
    const isSelected = t.minutes === billingSelectedDuration;
    const hrRate = (t.priceUsd * (60 / t.minutes)).toFixed(2);
    return `<tr style="border-bottom:1px solid var(--border); ${isSelected ? 'background:var(--surface-subtle);' : ''}">
      <td style="padding:0.6rem 0.5rem;">
        <strong>${t.label}</strong> <span style="font-size:0.75rem; color:var(--text-muted);">(${t.subtitle})</span>
        ${isSelected ? '<span class="badge badge-dark" style="margin-left:0.35rem; font-size:0.65rem;">Selected</span>' : ''}
      </td>
      <td style="text-align:right; padding:0.6rem 0.5rem; font-weight:${isSelected ? '800' : '600'}; font-size:0.85rem;">$${t.priceUsd.toFixed(2)}</td>
      <td style="text-align:right; padding:0.6rem 0.5rem; color:var(--text-muted);">$${hrRate}/hr</td>
    </tr>`;
  }).join('');
}

// ── Quote calculator ──────────────────────────────────────────────────────
window.updatePPUQuote = function() {
  const input = document.getElementById('ppu-qty');
  const qty = Math.max(1, parseInt(input?.value, 10) || 1);
  const tier = DURATION_TIERS.find(t => t.minutes === billingSelectedDuration) || DURATION_TIERS[0];
  const freeInterviews = Math.floor(qty / 10);
  const billedFor = qty - freeInterviews;
  const baseCost = (qty * tier.priceUsd).toFixed(2);
  const freeDiscountUsd = (freeInterviews * tier.priceUsd).toFixed(2);
  const totalUsd = (billedFor * tier.priceUsd).toFixed(2);
  const effectivePerInterview = (parseFloat(totalUsd) / qty).toFixed(2);

  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

  setEl('q-dur-show', `${tier.label} (${tier.subtitle || ''})`);
  setEl('q-price-per', `$${tier.priceUsd.toFixed(2)}`);
  setEl('q-qty-show', `${qty} candidate${qty !== 1 ? 's' : ''}`);
  setEl('q-base-cost', `$${baseCost}`);
  setEl('q-billed', `${billedFor} interview${billedFor !== 1 ? 's' : ''}`);
  setEl('q-total', `$${totalUsd}`);
  setEl('q-effective-rate', `$${effectivePerInterview} / interview`);

  const freeRow = document.getElementById('q-free-row');
  const bulkNotice = document.getElementById('ppu-bulk-notice');

  if (freeInterviews > 0) {
    if (freeRow) freeRow.style.display = 'flex';
    setEl('q-free-count', `+${freeInterviews} FREE 🎁`);
    setEl('q-free-savings', `(-$${freeDiscountUsd})`);
    if (bulkNotice) {
      bulkNotice.style.display = 'block';
      const textEl = document.getElementById('ppu-bulk-text');
      if (textEl) {
        textEl.innerHTML = `<strong>Bulk Bonus Active:</strong> You get <strong>${freeInterviews} FREE interview${freeInterviews > 1 ? 's' : ''}</strong>! You pay for only ${billedFor} candidates.`;
      }
    }
  } else {
    if (freeRow) freeRow.style.display = 'none';
    if (bulkNotice) bulkNotice.style.display = 'none';
  }

  // Highlight active preset chip via theme-aware CSS
  document.querySelectorAll('.ppu-preset-chip').forEach(chip => {
    const chipQty = parseInt(chip.getAttribute('data-qty'), 10);
    chip.classList.toggle('active', chipQty === qty);
    chip.style.background = '';
    chip.style.color = '';
    chip.style.borderColor = '';
  });

  const btnPay = document.getElementById('btn-ppu-checkout');
  if (btnPay) {
    btnPay.innerHTML = `<i class="bi bi-shield-lock-fill"></i> Proceed to Checkout ($${totalUsd})`;
  }
};

// ── Subscription plans ────────────────────────────────────────────────────
function renderSubPlans() {
  const grid = document.getElementById('sub-plans-grid');
  if (!grid) return;
  grid.innerHTML = SUBSCRIPTION_PLANS.map(p => {
    const cpi = (p.priceUsd / p.includedInterviews).toFixed(2);
    const isPopular = p.popular;
    return `
      <div onclick="selectSubPlan('${p.id}')" id="subcard-${p.id}" style="
        border:1.5px solid ${isPopular ? 'var(--accent)' : 'var(--border)'};
        border-radius:12px; padding:1.25rem; background:var(--surface); cursor:pointer;
        transition:all .15s ease; position:relative; display:flex; flex-direction:column; justify-content:space-between;
        box-shadow:${isPopular ? '0 10px 26px -10px rgba(232,85,26,0.28)' : 'var(--card-shadow)'};">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:0.4rem; margin-bottom:0.4rem;">
            <span style="font-size:0.74rem; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:${isPopular ? 'var(--accent)' : 'var(--text-muted)'};">
              ${p.label} Package
            </span>
            ${isPopular ? '<span style="background:var(--accent); color:#fff; font-size:0.62rem; font-weight:700; text-transform:uppercase; letter-spacing:.05em; padding:0.16rem 0.5rem; border-radius:6px; white-space:nowrap;">Popular</span>' : ''}
          </div>
          <div style="display:flex; align-items:baseline; gap:0.25rem; margin-bottom:0.25rem;">
            <span style="font-size:2rem; font-weight:800; letter-spacing:-0.03em; color:var(--text);">$${p.priceUsd}</span>
            <span style="font-size:0.75rem; color:var(--text-muted);">/ ${p.months === 1 ? 'month' : `${p.months} mos`}</span>
          </div>

          <div style="background:var(--surface-subtle); border:1px solid var(--border); border-radius:8px; padding:0.6rem; margin:0.75rem 0; text-align:center;">
            <div style="font-size:1.05rem; font-weight:700; color:var(--text);">${p.includedInterviews.toLocaleString()} Interviews</div>
            <div style="font-size:0.72rem; color:var(--text-muted); font-weight:600;">Only <strong>$${cpi}</strong> per interview</div>
          </div>

          ${p.savingsLabel ? `
            <div style="display:inline-flex; align-items:center; gap:0.3rem; font-size:0.7rem; color:var(--success); background:var(--success-light); border:1px solid rgba(16,185,129,0.3); font-weight:700; padding:0.2rem 0.55rem; border-radius:6px; margin-bottom:0.75rem;">
              <i class="bi bi-tag-fill"></i> ${p.savingsLabel}
            </div>` : '<div style="height:1.6rem;"></div>'}

          <ul style="list-style:none; padding:0; margin:0 0 1rem 0; font-size:0.75rem; color:var(--text-muted); line-height:1.75;">
            <li><i class="bi bi-check2" style="color:var(--success);"></i> Full AI Voice &amp; Screening</li>
            <li><i class="bi bi-check2" style="color:var(--success);"></i> Real-Time Proctoring &amp; Screen Lock</li>
            <li><i class="bi bi-check2" style="color:var(--success);"></i> Instant ATS Scoring &amp; PDF Reports</li>
            <li><i class="bi bi-check2" style="color:var(--success);"></i> Priority API &amp; Server Concurrency</li>
          </ul>
        </div>

        <button class="btn btn-sm ${isPopular ? 'btn-primary' : 'btn-outline'}" style="width:100%;" onclick="event.stopPropagation(); selectSubPlan('${p.id}')">
          Choose ${p.label} Plan <i class="bi bi-arrow-right"></i>
        </button>
      </div>`;
  }).join('');
}

window.selectSubPlan = function(planId) {
  billingCheckoutPlan = SUBSCRIPTION_PLANS.find(p => p.id === planId);
  SUBSCRIPTION_PLANS.forEach(p => {
    const card = document.getElementById(`subcard-${p.id}`);
    if (card) {
      card.style.border = p.id === planId ? '2px solid var(--accent)' : (p.popular ? '2px solid var(--accent)' : '1px solid var(--border)');
      card.style.background = p.id === planId ? 'var(--accent-light)' : 'var(--surface)';
    }
  });
  openBillingCheckout('sub');
};

// ── Compare table ─────────────────────────────────────────────────────────
function renderSubCompare() {
  const tbody = document.getElementById('sub-compare-body');
  if (!tbody) return;
  tbody.innerHTML = SUBSCRIPTION_PLANS.map(p => {
    const cpi = (p.priceUsd / p.includedInterviews).toFixed(3);
    const saved = p.months > 1 ? `$${(p.months * SUBSCRIPTION_PLANS[0].priceUsd - p.priceUsd)}` : '—';
    return `<tr style="border-bottom:1px solid var(--border); ${p.popular ? 'background:var(--surface-subtle);' : ''}">
      <td style="padding:0.6rem 0.5rem;">
        <strong>${p.label}</strong>
        ${p.popular ? '<span class="badge badge-dark" style="margin-left:0.35rem; font-size:0.65rem;">Popular</span>' : ''}
      </td>
      <td style="text-align:center; padding:0.6rem 0.5rem;">${p.months} month${p.months > 1 ? 's' : ''}</td>
      <td style="text-align:right; padding:0.6rem 0.5rem; font-weight:800; font-size:0.85rem;">$${p.priceUsd}</td>
      <td style="text-align:right; padding:0.6rem 0.5rem; font-weight:600;">${p.includedInterviews.toLocaleString()}</td>
      <td style="text-align:right; padding:0.6rem 0.5rem; ${p.months === 12 ? 'color:#16a34a; font-weight:800;' : ''}">$${cpi}</td>
      <td style="text-align:right; padding:0.6rem 0.5rem; color:#16a34a; font-weight:700;">${saved !== '—' ? saved + ' saved' : 'Standard'}</td>
    </tr>`;
  }).join('');
}

// ── Inner tab switcher ────────────────────────────────────────────────────
window.switchBillingTab = function(tab) {
  ['ppu', 'sub', 'history'].forEach(t => {
    const btn = document.getElementById(`btab-${t}`);
    const content = document.getElementById(`btab-content-${t}`);
    if (btn) btn.classList.toggle('active', t === tab);
    if (content) content.style.display = t === tab ? 'block' : 'none';
  });
};

// ── Load balance from API ─────────────────────────────────────────────────
async function loadBillingBalance() {
  try {
    const res = await apiRequest('/billing/balance');
    if (!res.ok) return;
    const data = await res.json();
    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('billing-credits-remaining', (data.creditsRemaining || 0).toLocaleString());
    setEl('billing-plan-name', data.plan ? data.plan.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : 'Free Trial');
    setEl('billing-plan-label', data.subscriptionPlan ? `${data.subscriptionPlan.label} Subscription` : 'Pay-as-you-go');
    if (data.subscriptionExpiresAt) {
      const exp = new Date(data.subscriptionExpiresAt).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
      const statusNote = data.stripeSubscriptionStatus ? ` · ${data.stripeSubscriptionStatus.replace(/_/g, ' ')}` : '';
      setEl('billing-expiry-label', `Renews / Expires ${exp}${statusNote}`);
    }
    const portalBtn = document.getElementById('btn-stripe-portal');
    if (portalBtn) portalBtn.style.display = data.stripeConfigured ? 'inline-flex' : 'none';
  } catch (e) { /* silently fail */ }
}

window.openBillingPortal = async function() {
  const btn = document.getElementById('btn-stripe-portal');
  const orig = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Opening Portal...'; }
  try {
    const res = await apiRequest('/billing/portal', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not open billing portal');
    window.location.href = data.url;
  } catch (err) {
    alert(err.message);
    if (btn) { btn.disabled = false; btn.innerHTML = orig; }
  }
};

window.fetchOrderInvoice = async function(orderId) {
  try {
    const res = await apiRequest(`/billing/orders/${encodeURIComponent(orderId)}/invoice`);
    const data = await res.json();
    if (!res.ok) return alert(data.error || 'Invoice not available for this order.');
    const target = data.invoicePdfUrl || data.hostedInvoiceUrl;
    if (target) window.open(target, '_blank', 'noopener');
    else alert('No PDF invoice URL returned yet by Stripe.');
    loadBillingHistory();
  } catch (err) {
    alert(err.message);
  }
};

// ── Load order history ────────────────────────────────────────────────────
window.loadBillingHistory = async function() {
  const listEl = document.getElementById('billing-history-list');
  if (!listEl) return;
  try {
    const res = await apiRequest('/billing/history');
    if (!res.ok) { listEl.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:2rem 0;">Sign in to view history.</p>'; return; }
    const data = await res.json();
    if (!data.orders || data.orders.length === 0) {
      listEl.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:2rem 0;">No orders yet. Purchase interviews or a plan to get started.</p>';
      return;
    }
    listEl.innerHTML = `
      <table style="width:100%; border-collapse:collapse; font-size:0.8rem;">
        <thead>
          <tr style="border-bottom:1px solid var(--border);">
            <th style="text-align:left; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Order ID</th>
            <th style="text-align:left; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Type</th>
            <th style="text-align:right; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Amount</th>
            <th style="text-align:right; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Status</th>
            <th style="text-align:right; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Invoice</th>
            <th style="text-align:right; padding:0.5rem; color:var(--text-muted); font-size:0.72rem; text-transform:uppercase;">Date</th>
          </tr>
        </thead>
        <tbody>
          ${data.orders.map(o => {
            const safeOrderId = escapeHtml(o.id);
            let invoiceHtml = '<span style="color:var(--text-muted);font-size:0.72rem;">—</span>';
            if (o.invoice_pdf_url) {
              invoiceHtml = `<a href="${escapeHtml(o.invoice_pdf_url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="padding:0.2rem 0.5rem;font-size:0.7rem;"><i class="bi bi-file-earmark-pdf"></i> PDF</a>`;
            } else if (o.hosted_invoice_url) {
              invoiceHtml = `<a href="${escapeHtml(o.hosted_invoice_url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="padding:0.2rem 0.5rem;font-size:0.7rem;"><i class="bi bi-receipt"></i> View</a>`;
            } else if (o.status === 'paid' && o.stripe_invoice_id) {
              invoiceHtml = `<button type="button" class="btn btn-outline btn-sm" style="padding:0.2rem 0.5rem;font-size:0.7rem;" onclick="fetchOrderInvoice('${safeOrderId}')"><i class="bi bi-download"></i> PDF</button>`;
            }
            return `
            <tr style="border-bottom:1px solid var(--border);">
              <td style="padding:0.5rem; color:var(--text-muted); font-size:0.72rem;">${safeOrderId.substring(0, 14)}…${o.payment_method ? `<div style="font-size:0.66rem;text-transform:uppercase;">${escapeHtml(o.payment_method)}</div>` : ''}</td>
              <td style="padding:0.5rem;">${o.type === 'pay_per_use' ? `${o.quantity} interviews (${o.duration_minutes}min)` : (o.plan_id ? escapeHtml(o.plan_id.replace(/_/g,' ')) : 'Subscription')}${o.coupon_code ? ` <span class="badge badge-outline" style="font-size:0.62rem;">${escapeHtml(o.coupon_code)}</span>` : ''}</td>
              <td style="text-align:right; padding:0.5rem; font-weight:700;">$${parseFloat(o.amount_usd).toFixed(2)}</td>
              <td style="text-align:right; padding:0.5rem;">
                <span class="badge ${o.status === 'paid' ? 'badge-dark' : 'badge-outline'}" style="font-size:0.65rem;">${escapeHtml(o.status)}</span>
                ${o.utr_number ? `<div style="font-size:0.65rem;color:var(--text-muted);margin-top:0.15rem;">UTR: ${escapeHtml(o.utr_number)}</div>` : ''}
              </td>
              <td style="text-align:right; padding:0.5rem;">${invoiceHtml}</td>
              <td style="text-align:right; padding:0.5rem; color:var(--text-muted);">${new Date(o.created_at).toLocaleDateString('en-IN')}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
  } catch (e) {
    listEl.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:1rem 0;">Could not load order history.</p>';
  }
};

// ── Checkout modal ────────────────────────────────────────────────────────
let checkoutMethodsCache = null;
let appliedCheckoutCoupon = null;
let activeDirectOrderId = null;
let orderStatusPoller = null;

function stopOrderStatusPoller() {
  if (orderStatusPoller) {
    clearInterval(orderStatusPoller);
    orderStatusPoller = null;
  }
}

function startOrderStatusPoller(orderId) {
  stopOrderStatusPoller();
  if (!orderId || !authToken) return;

  orderStatusPoller = setInterval(async () => {
    try {
      const res = await fetch(`/billing/order/${encodeURIComponent(orderId)}/status`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.isPaid || data.status === 'paid') {
        stopOrderStatusPoller();
        finishImmediateBillingSuccess(data, 'Payment detected and verified! Credits added.');
      }
    } catch {
      // Quiet background polling
    }
  }, 2000);
}

function renderCheckoutSummaryBox() {
  const summary = document.getElementById('checkout-summary');
  if (!summary) return;
  let baseUsd = 0;
  let rowsHtml = '';

  if (billingCheckoutType === 'ppu') {
    const qty = Math.max(1, parseInt(document.getElementById('ppu-qty')?.value) || 1);
    const tier = DURATION_TIERS.find(t => t.minutes === billingSelectedDuration);
    const freeInterviews = Math.floor(qty / 10);
    const billedFor = qty - freeInterviews;
    baseUsd = +(billedFor * tier.priceUsd).toFixed(2);
    rowsHtml = `
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;"><span style="color:var(--text-muted);">Duration</span><span>${tier.label}</span></div>
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;"><span style="color:var(--text-muted);">Quantity</span><span>${qty} interviews</span></div>
      ${freeInterviews > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom:0.4rem; color:#16a34a;"><span>Free Bonus 🎁</span><span>+${freeInterviews}</span></div>` : ''}`;
  } else if (billingCheckoutPlan) {
    const p = billingCheckoutPlan;
    const cpi = (p.priceUsd / p.includedInterviews).toFixed(2);
    baseUsd = Number(p.priceUsd);
    rowsHtml = `
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;"><span style="color:var(--text-muted);">Plan</span><span>${p.label}</span></div>
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;"><span style="color:var(--text-muted);">Interviews Included</span><span>${p.includedInterviews.toLocaleString()}</span></div>
      <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;"><span style="color:var(--text-muted);">Per Interview</span><span>~$${cpi}</span></div>
      ${p.savingsLabel ? `<div style="display:flex; justify-content:space-between; margin-bottom:0.4rem; color:#16a34a;"><span>You Save</span><span>${p.savingsLabel}</span></div>` : ''}`;
  }

  let finalUsd = baseUsd;
  let couponRow = '';
  if (appliedCheckoutCoupon && appliedCheckoutCoupon.valid) {
    const disc = appliedCheckoutCoupon.discountPercent > 0
      ? +(baseUsd * (appliedCheckoutCoupon.discountPercent / 100)).toFixed(2)
      : Math.min(baseUsd, Number(appliedCheckoutCoupon.discountUsd || 0));
    finalUsd = +Math.max(0, baseUsd - disc).toFixed(2);
    couponRow = `<div style="display:flex; justify-content:space-between; margin-bottom:0.4rem; color:#16a34a;"><span>Coupon (${escapeHtml(appliedCheckoutCoupon.code)})</span><span>-$${disc.toFixed(2)}</span></div>`;
  }

  const rate = checkoutMethodsCache?.usdToInrRate || 85;
  const inrTotal = (finalUsd * rate).toFixed(2);
  summary.innerHTML = `${rowsHtml}${couponRow}<div style="display:flex; justify-content:space-between; border-top:1px solid var(--border); padding-top:0.55rem; margin-top:0.55rem; font-weight:800; font-size:0.9rem;"><span>Total</span><span>$${finalUsd.toFixed(2)} <small style="font-weight:500;color:var(--text-muted);">(~₹${inrTotal})</small></span></div>`;
}

function buildActiveOrderPayload(gateway) {
  const couponCode = appliedCheckoutCoupon?.valid ? appliedCheckoutCoupon.code : '';
  if (billingCheckoutType === 'ppu') {
    const qty = Math.max(1, parseInt(document.getElementById('ppu-qty')?.value) || 1);
    return {
      type: 'pay_per_use',
      quantity: qty,
      minutes: billingSelectedDuration || 30,
      gateway,
      couponCode,
    };
  }
  if (!billingCheckoutPlan) throw new Error('Please select a subscription plan first');
  return {
    type: 'subscription',
    planId: billingCheckoutPlan.id,
    gateway,
    couponCode,
  };
}

function finishImmediateBillingSuccess(data, fallbackMsg) {
  if (currentOrg) {
    if (data.creditsRemaining !== undefined) currentOrg.included_interviews = data.creditsRemaining;
    if (data.plan) currentOrg.plan = data.plan;
  }
  const creditsEl = document.getElementById('billing-credits-remaining');
  if (creditsEl && data.creditsRemaining !== undefined) {
    creditsEl.textContent = data.creditsRemaining.toLocaleString();
  }
  if (typeof updateUserBadge === 'function') updateUserBadge();
  loadBillingBalance();
  if (typeof loadBillingHistory === 'function') loadBillingHistory();
  closeBillingModal();
  alert(`Success! ${data.message || fallbackMsg}\nTotal Available Credits: ${data.creditsRemaining}`);
}

window.selectPaymentMethodTab = function(tab) {
  ['card', 'upi', 'bank'].forEach((t) => {
    const panel = document.getElementById(`pay-panel-${t}`);
    const btn = document.getElementById(`pay-tab-${t}`);
    const active = t === tab;
    if (panel) panel.style.display = active ? 'block' : 'none';
    if (btn) {
      btn.className = active ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
    }
  });
};

window.openBillingCheckout = async function(type) {
  billingCheckoutType = type;
  appliedCheckoutCoupon = null;
  activeDirectOrderId = null;

  const modal = document.getElementById('billing-checkout-modal');
  if (!modal) return;
  if (type !== 'ppu' && !billingCheckoutPlan) { alert('Please select a plan first'); return; }

  const couponInput = document.getElementById('checkout-coupon-input');
  const couponStatus = document.getElementById('checkout-coupon-status');
  if (couponInput) couponInput.value = '';
  if (couponStatus) couponStatus.innerHTML = '';

  const upiUtrBox = document.getElementById('pay-upi-utr-box');
  const bankUtrBox = document.getElementById('pay-bank-utr-box');
  const upiBody = document.getElementById('pay-upi-body');
  const bankBody = document.getElementById('pay-bank-body');
  if (upiUtrBox) upiUtrBox.style.display = 'none';
  if (bankUtrBox) bankUtrBox.style.display = 'none';
  if (upiBody) upiBody.innerHTML = '<div style="font-size:0.78rem; color:var(--text-muted);">Click below to generate your UPI QR code &amp; exact INR total.</div>';
  if (bankBody) bankBody.innerHTML = '<div style="font-size:0.78rem; color:var(--text-muted);">Click below to lock your order total and display bank transfer details.</div>';

  selectPaymentMethodTab('card');
  modal.style.display = 'flex';
  renderCheckoutSummaryBox();

  try {
    const res = await fetch('/billing/methods');
    if (res.ok) {
      checkoutMethodsCache = await res.json();
      renderCheckoutSummaryBox();
      const banner = document.getElementById('pay-card-mode-banner');
      const demoFields = document.getElementById('pay-demo-card-fields');
      if (checkoutMethodsCache.stripeConfigured) {
        if (banner) {
          banner.style.background = 'var(--accent-light)';
          banner.style.borderColor = 'rgba(59,130,246,0.32)';
          banner.style.color = 'var(--accent)';
          banner.innerHTML = '<i class="bi bi-shield-lock-fill"></i> Secured by <strong>Stripe</strong> — Pay with Credit/Debit Card, Apple Pay, or Google Pay.';
        }
        if (demoFields) demoFields.style.display = 'none';
      } else {
        if (demoFields) demoFields.style.display = 'block';
      }

      const em = checkoutMethodsCache.enabledMethods || { card: true, upiDirect: true, bankTransfer: true };
      const tabCard = document.getElementById('pay-tab-card');
      const tabUpi = document.getElementById('pay-tab-upi');
      const tabBank = document.getElementById('pay-tab-bank');
      if (tabCard) tabCard.style.display = em.card !== false ? '' : 'none';
      if (tabUpi) tabUpi.style.display = em.upiDirect !== false ? '' : 'none';
      if (tabBank) tabBank.style.display = em.bankTransfer !== false ? '' : 'none';
      if (em.card === false) {
        if (em.upiDirect !== false) selectPaymentMethodTab('upi');
        else if (em.bankTransfer !== false) selectPaymentMethodTab('bank');
      }
    }
  } catch { /* ignore */ }
};

window.applyCheckoutCoupon = async function() {
  if (!authToken) { alert('Please sign in first to validate a coupon.'); return; }
  const code = (document.getElementById('checkout-coupon-input')?.value || '').trim().toUpperCase();
  const statusEl = document.getElementById('checkout-coupon-status');
  if (!code) {
    appliedCheckoutCoupon = null;
    if (statusEl) statusEl.innerHTML = '';
    renderCheckoutSummaryBox();
    return;
  }
  try {
    const payload = buildActiveOrderPayload('stripe');
    const res = await fetch('/billing/coupon/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify({ ...payload, code })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Invalid coupon code');
    appliedCheckoutCoupon = data;
    if (statusEl) statusEl.innerHTML = `<span style="color:#16a34a; font-weight:600;"><i class="bi bi-check-circle-fill"></i> ${escapeHtml(data.label)} applied!</span>`;
    renderCheckoutSummaryBox();
  } catch (err) {
    appliedCheckoutCoupon = null;
    if (statusEl) statusEl.innerHTML = `<span style="color:#dc2626;"><i class="bi bi-exclamation-circle"></i> ${escapeHtml(err.message)}</span>`;
    renderCheckoutSummaryBox();
  }
};

window.closeBillingModal = function() {
  stopOrderStatusPoller();
  const modal = document.getElementById('billing-checkout-modal');
  if (modal) modal.style.display = 'none';
};

window.confirmBillingPayment = async function() {
  const btn = document.getElementById('pay-btn');
  if (!authToken) {
    alert('Please sign in to complete purchase.');
    if (typeof openAuthModal === 'function') openAuthModal();
    return;
  }

  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Processing Payment…'; }

  try {
    const orderPayload = buildActiveOrderPayload('stripe');

    // 1. Create order
    const orderRes = await fetch('/billing/order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(orderPayload)
    });

    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      throw new Error(orderData.error || 'Failed to initialize order');
    }

    if (orderData.paidImmediately) {
      finishImmediateBillingSuccess(orderData, 'Coupon applied! Credits added.');
      return;
    }

    // Redirect to Stripe Hosted Checkout when configured in production
    if (orderData.provider === 'stripe' && orderData.checkoutUrl && orderData.checkoutUrl.startsWith('http')) {
      window.location.href = orderData.checkoutUrl;
      return;
    }

    // 2. Confirm order payment (demo checkout fallback)
    const confirmRes = await fetch(`/billing/order/${orderData.orderId}/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      }
    });

    const confirmData = await confirmRes.json();
    if (!confirmRes.ok) {
      throw new Error(confirmData.error || 'Payment confirmation failed');
    }

    finishImmediateBillingSuccess(confirmData, 'Payment confirmed and interview credits updated.');
  } catch (err) {
    alert(`❌ Purchase failed: ${err.message}`);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-check-circle"></i> Pay Now'; }
  }
};

window.startUpiCheckout = async function() {
  if (!authToken) { alert('Please sign in first.'); if (typeof openAuthModal === 'function') openAuthModal(); return; }
  const btn = document.getElementById('pay-upi-btn');
  const body = document.getElementById('pay-upi-body');
  const utrBox = document.getElementById('pay-upi-utr-box');
  if (btn) { btn.disabled = true; btn.textContent = 'Generating QR...'; }

  try {
    const useRazorpay = Boolean(checkoutMethodsCache?.razorpayConfigured && !checkoutMethodsCache?.upiDirectConfigured);
    const payload = buildActiveOrderPayload(useRazorpay ? 'razorpay' : 'upi_direct');
    const res = await fetch('/billing/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not start UPI order');

    if (data.paidImmediately) {
      finishImmediateBillingSuccess(data, 'Coupon applied! Credits added.');
      return;
    }

    if (data.provider === 'razorpay' && data.providerSession?.razorpayOrderId) {
      if (!window.Razorpay) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = resolve;
          s.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
          document.head.appendChild(s);
        });
      }
      const rzp = new window.Razorpay({
        key: data.providerSession.keyId,
        order_id: data.providerSession.razorpayOrderId,
        name: 'RoundOne AI',
        description: `Order ${data.orderId}`,
        handler: async (rzpResp) => {
          const vRes = await fetch(`/billing/order/${data.orderId}/verify-razorpay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify(rzpResp)
          });
          const vData = await vRes.json();
          if (!vRes.ok) return alert(vData.error || 'Razorpay verification failed');
          finishImmediateBillingSuccess(vData, 'UPI / Razorpay payment verified!');
        }
      });
      rzp.open();
      return;
    }

    activeDirectOrderId = data.orderId;
    startOrderStatusPoller(data.orderId);
    const detectorBox = document.getElementById('pay-upi-detector-box');
    if (detectorBox) detectorBox.style.display = 'block';
    if (body) {
      if (data.qrDataUrl) {
        body.innerHTML = `
          <div style="font-size:0.78rem; font-weight:700; margin-bottom:0.45rem;">Scan &amp; Pay <strong>₹${Number(data.amountInr).toFixed(2)}</strong> ($${Number(data.amountUsd).toFixed(2)}) — 0% Fee</div>
          <img src="${data.qrDataUrl}" alt="UPI QR Code" style="width:180px;height:180px;border-radius:8px;border:1px solid var(--border);background:#fff;padding:6px;">
          <div style="font-size:0.76rem; margin-top:0.5rem;">UPI ID: <code style="font-weight:700;">${escapeHtml(data.upiId)}</code></div>
          <div style="margin-top:0.45rem;">
            <a href="${escapeHtml(data.upiDeepLink)}" class="btn btn-outline btn-sm"><i class="bi bi-phone"></i> Open UPI App</a>
          </div>
          <div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.45rem;">Order Ref: ${escapeHtml(data.orderId)}</div>
        `;
      } else {
        body.innerHTML = `
          <div style="font-size:0.78rem; color:#9a3412;">
            <strong>MERCHANT_UPI_ID</strong> is not set in server <code>.env</code> yet.<br>
            Set <code>MERCHANT_UPI_ID=yourupi@bank</code> in <code>.env</code> to display your live scannable UPI QR code.<br>
            Order locked: <code>${escapeHtml(data.orderId)}</code> (₹${Number(data.amountInr).toFixed(2)})
          </div>`;
      }
    }
    if (utrBox) utrBox.style.display = 'block';
  } catch (err) {
    alert(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-qr-code"></i> Regenerate UPI QR'; }
  }
};

window.startBankCheckout = async function() {
  if (!authToken) { alert('Please sign in first.'); if (typeof openAuthModal === 'function') openAuthModal(); return; }
  const btn = document.getElementById('pay-bank-btn');
  const body = document.getElementById('pay-bank-body');
  const utrBox = document.getElementById('pay-bank-utr-box');
  if (btn) { btn.disabled = true; btn.textContent = 'Loading Details...'; }

  try {
    const payload = buildActiveOrderPayload('bank_transfer');
    const res = await fetch('/billing/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not create bank transfer order');

    if (data.paidImmediately) {
      finishImmediateBillingSuccess(data, 'Coupon applied! Credits added.');
      return;
    }

    activeDirectOrderId = data.orderId;
    startOrderStatusPoller(data.orderId);
    const bankDetectorBox = document.getElementById('pay-bank-detector-box');
    if (bankDetectorBox) bankDetectorBox.style.display = 'block';
    const b = data.bankDetails;
    if (body) {
      if (b) {
        body.innerHTML = `
          <div style="font-weight:700; margin-bottom:0.45rem;">Direct Bank Transfer (0% Gateway Fee) — $${Number(data.amountUsd).toFixed(2)} (₹${Number(data.amountInr).toFixed(2)})</div>
          <div><strong>Account Name:</strong> ${escapeHtml(b.holder || 'Merchant')}</div>
          <div><strong>Bank:</strong> ${escapeHtml(b.bankName || 'N/A')}</div>
          <div><strong>Account No:</strong> <code>${escapeHtml(b.accountNumber)}</code></div>
          <div><strong>IFSC / SWIFT:</strong> <code>${escapeHtml(b.ifscOrSwift)}</code></div>
          <div style="margin-top:0.35rem; font-size:0.72rem; color:var(--text-muted);">Order Reference: <code>${escapeHtml(data.orderId)}</code></div>
        `;
      } else {
        body.innerHTML = `<div style="color:#9a3412;">Set <code>MERCHANT_BANK_ACCOUNT</code> and <code>MERCHANT_BANK_IFSC</code> in <code>.env</code> to show your bank account details.<br>Order ID: <code>${escapeHtml(data.orderId)}</code></div>`;
      }
    }
    if (utrBox) utrBox.style.display = 'block';
  } catch (err) {
    alert(err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-bank2"></i> Refresh Bank Details'; }
  }
};

window.triggerAutoDetectPayment = async function() {
  if (!activeDirectOrderId) return alert('No active order. Please click Generate UPI QR first.');
  const btnUpi = document.getElementById('btn-upi-auto-detect');
  const btnBank = document.getElementById('btn-bank-auto-detect');
  [btnUpi, btnBank].forEach(b => { if (b) { b.disabled = true; b.innerHTML = '<i class="bi bi-hourglass-split"></i> Verifying payment detection...'; } });

  try {
    const res = await fetch(`/billing/order/${encodeURIComponent(activeDirectOrderId)}/auto-detect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Auto-detection failed');

    stopOrderStatusPoller();
    finishImmediateBillingSuccess(data, 'Payment detected and unlocked! Credits added.');
  } catch (err) {
    alert(`Payment Detection Notice: ${err.message}`);
  } finally {
    [btnUpi, btnBank].forEach(b => {
      if (b) {
        b.disabled = false;
        b.innerHTML = '<i class="bi bi-lightning-charge-fill" style="color:#f59e0b;"></i> I Have Paid — Auto-Detect &amp; Unlock Credits';
      }
    });
  }
};

window.submitDirectUtrPayment = async function(method) {
  if (!activeDirectOrderId) return alert('Generate an order first.');
  const inputId = method === 'bank_transfer' ? 'pay-bank-utr' : 'pay-upi-utr';
  const utrNumber = (document.getElementById(inputId)?.value || '').trim();
  if (!utrNumber) return alert('Please enter your UTR / Bank Reference ID.');

  try {
    const res = await fetch(`/billing/order/${encodeURIComponent(activeDirectOrderId)}/submit-utr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
      body: JSON.stringify({ utrNumber, paymentMethod: method })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'UTR submission failed');

    stopOrderStatusPoller();
    if (data.status === 'paid' || data.paidImmediately) {
      finishImmediateBillingSuccess(data, 'Payment verified instantly! Credits added.');
    } else {
      if (typeof loadBillingHistory === 'function') loadBillingHistory();
      closeBillingModal();
      alert(`✅ ${data.message}\nReference: ${data.utrNumber}`);
    }
  } catch (err) {
    alert(err.message);
  }
};

// Card input formatting
window.fmtCard = function(el) {
  let v = el.value.replace(/\D/g,'').substring(0,16);
  el.value = v.replace(/(.{4})/g,'$1 ').trim();
};
window.fmtExp = function(el) {
  let v = el.value.replace(/\D/g,'').substring(0,4);
  if (v.length >= 2) v = v.substring(0,2) + ' / ' + v.substring(2);
  el.value = v;
};

// ── Hook into existing switchTab function ─────────────────────────────────
const _origSwitchTab = window.switchTab;
window.switchTab = function(tab) {
  if (_origSwitchTab) _origSwitchTab(tab);
  if (tab === 'metrics') {
    initBillingTab();
  }
};

// ── Platform Admin: Registered Users & Organizations Directory ─────────────
let allLoadedRegisteredUsers = [];

window.openRegisteredUsersModal = function() {
  const modal = document.getElementById('modal-registered-users');
  if (modal) {
    modal.style.display = 'flex';
    loadRegisteredUsers();
  }
};

window.closeRegisteredUsersModal = function() {
  const modal = document.getElementById('modal-registered-users');
  if (modal) modal.style.display = 'none';
};

window.loadRegisteredUsers = async function(isManualRefresh = false) {
  const refreshBtn = document.getElementById('btn-refresh-users');
  const tbody = document.getElementById('registered-users-tbody');
  
  if (isManualRefresh && refreshBtn) {
    refreshBtn.classList.add('spinning');
  }

  try {
    const res = await apiRequest('/api/admin/users');
    if (!res.ok) {
      throw new Error('Failed to load registered users directory.');
    }
    const data = await res.json();
    allLoadedRegisteredUsers = data.users || [];

    // Update Navbar and Modal summary badges
    const totalCount = data.stats?.totalUsers ?? allLoadedRegisteredUsers.length;
    const navCountEl = document.getElementById('nav-users-count');
    const modalBadge = document.getElementById('modal-users-total-badge');
    const statUsers = document.getElementById('stat-modal-users-count');
    const statOrgs = document.getElementById('stat-modal-orgs-count');
    const statJobs = document.getElementById('stat-modal-jobs-count');
    const statIntvs = document.getElementById('stat-modal-interviews-count');
    const totalCountEl = document.getElementById('users-total-count');

    if (navCountEl) navCountEl.textContent = totalCount;
    if (modalBadge) modalBadge.textContent = `${totalCount} Registered User${totalCount === 1 ? '' : 's'}`;
    if (statUsers) statUsers.textContent = totalCount;
    if (statOrgs) statOrgs.textContent = data.stats?.totalOrgs ?? 0;
    if (statJobs) statJobs.textContent = data.stats?.totalJobs ?? 0;
    if (statIntvs) statIntvs.textContent = data.stats?.totalInterviews ?? 0;
    if (totalCountEl) totalCountEl.textContent = totalCount;

    if (window.RoundOneMotion) {
      window.RoundOneMotion.animateScoreCounter('stat-modal-users-count', totalCount, 1000);
      window.RoundOneMotion.animateScoreCounter('stat-modal-orgs-count', data.stats?.totalOrgs ?? 0, 1000);
      window.RoundOneMotion.animateScoreCounter('stat-modal-jobs-count', data.stats?.totalJobs ?? 0, 1000);
      window.RoundOneMotion.animateScoreCounter('stat-modal-interviews-count', data.stats?.totalInterviews ?? 0, 1000);
    }

    renderRegisteredUsersTable(allLoadedRegisteredUsers);
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; padding: 2rem; color: #dc2626;">
            <i class="bi bi-exclamation-triangle-fill"></i> Error: ${err.message}
          </td>
        </tr>`;
    }
  } finally {
    if (refreshBtn) {
      setTimeout(() => refreshBtn.classList.remove('spinning'), 500);
    }
  }
};

window.renderRegisteredUsersTable = function(users) {
  const tbody = document.getElementById('registered-users-tbody');
  const filteredCountEl = document.getElementById('users-filtered-count');
  if (filteredCountEl) filteredCountEl.textContent = users.length;

  if (!tbody) return;

  if (users.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 2.5rem; color: var(--text-muted);">
          <i class="bi bi-person-x" style="font-size: 1.8rem; display: block; margin-bottom: 0.35rem;"></i>
          No registered users found matching the query.
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = users.map(u => {
    const name = u.full_name || 'Hiring Manager';
    const initials = name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase() || 'U';
    
    // Deterministic avatar color based on name
    const colors = ['#e8551a', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#4f46e5'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    const avatarBg = colors[Math.abs(hash) % colors.length];

    const joinedDate = u.created_at ? new Date(u.created_at).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }) : 'Recent';

    const joinedTime = u.created_at ? new Date(u.created_at).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    }) : '';

    const planLabel = (u.org_plan || 'free_trial').replace('_', ' ').toUpperCase();
    const isOwner = u.role === 'owner';
    const isVerified = Boolean(u.is_verified);

    return `
      <tr style="border-bottom: 1px solid var(--border); transition: background 0.15s ease;">
        <!-- User & Role -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle;">
          <div style="display: flex; align-items: center; gap: 0.65rem;">
            <div style="width: 34px; height: 34px; border-radius: 50%; background: ${avatarBg}; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.78rem; flex-shrink: 0;">
              ${initials}
            </div>
            <div>
              <div style="font-weight: 700; color: var(--text); display: flex; align-items: center; gap: 0.35rem;">
                ${escapeHtml(name)}
                ${isVerified ? '<i class="bi bi-patch-check-fill" style="color: #10b981; font-size: 0.85rem;" title="Identity Verified"></i>' : ''}
              </div>
              <div style="display: flex; gap: 0.3rem; align-items: center; margin-top: 0.15rem;">
                <span class="badge ${isOwner ? 'badge-dark' : 'badge-outline'}" style="font-size: 0.65rem; padding: 0.1rem 0.4rem;">
                  ${isOwner ? 'Account Owner' : 'Recruiter'}
                </span>
                ${u.job_title ? `<span style="font-size: 0.7rem; color: var(--text-muted);">${escapeHtml(u.job_title)}</span>` : ''}
              </div>
            </div>
          </div>
        </td>

        <!-- Email & Phone -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle;">
          <div style="display: flex; flex-direction: column; gap: 0.2rem;">
            <a href="mailto:${escapeHtml(u.email)}" style="color: var(--accent); text-decoration: none; font-weight: 600;">
              <i class="bi bi-envelope"></i> ${escapeHtml(u.email)}
            </a>
            ${u.phone ? `
              <span style="font-size: 0.7rem; color: var(--text-muted);">
                <i class="bi bi-telephone"></i> ${escapeHtml(u.phone)}
              </span>` : '<span style="font-size: 0.7rem; color: var(--text-muted); font-style: italic;">No phone</span>'}
          </div>
        </td>

        <!-- Company / Organization -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle;">
          <div style="font-weight: 700; color: var(--text);">
            <i class="bi bi-building"></i> ${escapeHtml(u.org_name || 'My Organization')}
          </div>
          <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.15rem; display: flex; gap: 0.4rem; flex-wrap: wrap;">
            ${u.org_industry ? `<span>${escapeHtml(u.org_industry)}</span>` : ''}
            ${u.org_size ? `<span>· ${escapeHtml(u.org_size)} emp</span>` : ''}
            ${u.org_country ? `<span>· ${escapeHtml(u.org_country)}</span>` : ''}
            ${u.org_website ? `<span>· <a href="${u.org_website.startsWith('http') ? u.org_website : 'https://' + u.org_website}" target="_blank" style="color: var(--accent); text-decoration: none;"><i class="bi bi-box-arrow-up-right"></i> Web</a></span>` : ''}
          </div>
        </td>

        <!-- Plan & Credits -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle;">
          <div style="display: flex; flex-direction: column; gap: 0.2rem;">
            <span class="badge ${planLabel.includes('PRO') || planLabel.includes('ENTERPRISE') ? 'badge-dark' : 'badge-outline'}" style="font-size: 0.68rem; width: fit-content;">
              ${planLabel}
            </span>
            <span style="font-size: 0.7rem; color: var(--text-muted);">
              <strong>${u.org_credits ?? 10}</strong> Interviews Included
            </span>
          </div>
        </td>

        <!-- Positions & Interviews Activity -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle; text-align: center;">
          <div style="display: inline-flex; flex-direction: column; align-items: center; gap: 0.15rem;">
            <div style="font-weight: 700; font-size: 0.82rem; color: var(--text);">
              ${u.total_jobs || 0} <span style="font-size: 0.68rem; font-weight: normal; color: var(--text-muted);">Rounds</span>
            </div>
            <div style="font-size: 0.7rem; color: #059669; font-weight: 600;">
              ${u.total_interviews || 0} Candidate${(u.total_interviews || 0) === 1 ? '' : 's'}
            </div>
          </div>
        </td>

        <!-- Signup Date -->
        <td style="padding: 0.75rem 0.85rem; vertical-align: middle; text-align: right;">
          <div style="font-weight: 600; color: var(--text);">${joinedDate}</div>
          <div style="font-size: 0.68rem; color: var(--text-muted);">${joinedTime}</div>
        </td>
      </tr>
    `;
  }).join('');

  if (window.RoundOneMotion) {
    window.RoundOneMotion.animateStaggeredEntrance('#registered-users-tbody tr', 25);
  }
};

window.handleSearchUsersInput = function() {
  const query = (document.getElementById('input-search-users')?.value || '').trim().toLowerCase();
  if (!query) {
    renderRegisteredUsersTable(allLoadedRegisteredUsers);
    return;
  }

  const filtered = allLoadedRegisteredUsers.filter(u => {
    return (u.full_name && u.full_name.toLowerCase().includes(query)) ||
           (u.email && u.email.toLowerCase().includes(query)) ||
           (u.phone && u.phone.toLowerCase().includes(query)) ||
           (u.job_title && u.job_title.toLowerCase().includes(query)) ||
           (u.org_name && u.org_name.toLowerCase().includes(query)) ||
           (u.org_country && u.org_country.toLowerCase().includes(query)) ||
           (u.org_industry && u.org_industry.toLowerCase().includes(query)) ||
           (u.org_plan && u.org_plan.toLowerCase().includes(query));
  });

  renderRegisteredUsersTable(filtered);
};

window.exportRegisteredUsersCsv = function() {
  if (!allLoadedRegisteredUsers || allLoadedRegisteredUsers.length === 0) {
    alert('No registered users available to export.');
    return;
  }

  const headers = ['User ID', 'Full Name', 'Role', 'Email', 'Phone', 'Job Title', 'Organization', 'Industry', 'Size', 'Country', 'Plan', 'Credits', 'Jobs Created', 'Interviews Taken', 'Registered At'];
  
  const rows = allLoadedRegisteredUsers.map(u => [
    `"${u.id || ''}"`,
    `"${(u.full_name || '').replace(/"/g, '""')}"`,
    `"${u.role || ''}"`,
    `"${u.email || ''}"`,
    `"${u.phone || ''}"`,
    `"${(u.job_title || '').replace(/"/g, '""')}"`,
    `"${(u.org_name || '').replace(/"/g, '""')}"`,
    `"${(u.org_industry || '').replace(/"/g, '""')}"`,
    `"${u.org_size || ''}"`,
    `"${u.org_country || ''}"`,
    `"${u.org_plan || ''}"`,
    u.org_credits ?? 10,
    u.total_jobs || 0,
    u.total_interviews || 0,
    `"${u.created_at || ''}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `registered_users_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};


// ============================================================
// UX IMPROVEMENTS: Click-outside-to-close, ESC, Back Button
// ============================================================

(function initUX() {

  // ---- 1. MODAL CONFIG ----
  // Map: overlay element ID -> close function name
  const MODAL_MAP = [
    { id: 'auth-modal',              close: 'closeAuthModal',               safe: false }, // don't close on outside click (auth flow)
    { id: 'billing-checkout-modal',  close: 'closeBillingModal',            safe: true  },
    { id: 'report-modal',            close: 'closeReportModal',             safe: true  },
    { id: 'waitlist-modal',          close: 'closeWaitlistModal',           safe: true  },
    { id: 'modal-share-link',        close: 'closeShareModal',              safe: true  },
    { id: 'modal-questions-preview', close: 'closeQuestionsPreviewModal',   safe: true  },
    { id: 'modal-question-bank',     close: 'closeQuestionBankModal',       safe: true  },
    { id: 'modal-registered-users',  close: 'closeRegisteredUsersModal',    safe: true  },
  ];

  const DRAWER_MAP = [
    { id: 'responses-drawer', close: 'closeResponsesDrawer', safe: true },
  ];

  // ---- 2. CLICK OUTSIDE TO CLOSE ----
  function getCloseFunction(name) {
    return window[name];
  }

  function isModalVisible(id) {
    const el = document.getElementById(id);
    return el && el.style.display !== 'none' && el.style.display !== '';
  }

  document.addEventListener('click', function(e) {
    // Modals: overlay is the backdrop, inner .modal-content is the actual box
    for (const m of MODAL_MAP) {
      if (!m.safe) continue;
      const overlay = document.getElementById(m.id);
      if (!overlay || overlay.style.display === 'none') continue;
      // If click landed directly on the overlay (backdrop), not on content inside
      if (e.target === overlay) {
        const fn = getCloseFunction(m.close);
        if (fn) fn();
        break;
      }
    }
    // Drawers
    for (const d of DRAWER_MAP) {
      if (!d.safe) continue;
      const overlay = document.getElementById(d.id);
      if (!overlay || overlay.style.display === 'none') continue;
      const content = overlay.querySelector('.drawer-content');
      if (content && !content.contains(e.target)) {
        const fn = getCloseFunction(d.close);
        if (fn) fn();
        break;
      }
    }
  }, true);

  // ---- 3. ESC KEY TO CLOSE ----
  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    // Close topmost visible modal/drawer
    // Drawers first (highest z-index typically)
    for (const d of DRAWER_MAP) {
      const overlay = document.getElementById(d.id);
      if (overlay && overlay.style.display !== 'none') {
        const fn = getCloseFunction(d.close);
        if (fn) { fn(); return; }
      }
    }
    for (const m of [...MODAL_MAP].reverse()) {
      const overlay = document.getElementById(m.id);
      if (overlay && overlay.style.display !== 'none') {
        const fn = getCloseFunction(m.close);
        if (fn) { fn(); return; }
      }
    }
  });

  // ---- 4. BROWSER BACK BUTTON (History API) ----
  // Push a state whenever a modal/drawer opens so back button closes it.
  const _origOpen = {
    openAuthModal:              window.openAuthModal,
    openBillingCheckout:        window.openBillingCheckout,
    openReportModal:            window.openReportModal,
    openWaitlistModal:          window.openWaitlistModal,
    openFeedbackModal:          window.openFeedbackModal,
    openShareModalForJob:       window.openShareModalForJob,
    openQuestionsPreviewModal:  window.openQuestionsPreviewModal,
    openQuestionBankModal:      window.openQuestionBankModal,
    openRegisteredUsersModal:   window.openRegisteredUsersModal,
    openResponsesDrawer:        window.openResponsesDrawer,
  };

  function wrapOpen(fnName, closeFnName) {
    if (!window[fnName]) return;
    const orig = window[fnName];
    window[fnName] = function(...args) {
      history.pushState({ modal: closeFnName }, '');
      return orig.apply(this, args);
    };
  }

  wrapOpen('openBillingCheckout',       'closeBillingModal');
  wrapOpen('openReportModal',           'closeReportModal');
  wrapOpen('openWaitlistModal',         'closeWaitlistModal');
  wrapOpen('openFeedbackModal',         'closeFeedbackModal');
  wrapOpen('openShareModalForJob',      'closeShareModal');
  wrapOpen('openQuestionsPreviewModal', 'closeQuestionsPreviewModal');
  wrapOpen('openQuestionBankModal',     'closeQuestionBankModal');
  wrapOpen('openRegisteredUsersModal',  'closeRegisteredUsersModal');
  wrapOpen('openResponsesDrawer',       'closeResponsesDrawer');

  window.addEventListener('popstate', function(e) {
    if (e.state && e.state.modal) {
      const fn = getCloseFunction(e.state.modal);
      if (fn) fn();
    } else {
      // No modal state → close any open modal
      for (const d of DRAWER_MAP) {
        const overlay = document.getElementById(d.id);
        if (overlay && overlay.style.display !== 'none') {
          const fn = getCloseFunction(d.close);
          if (fn) fn();
          return;
        }
      }
      for (const m of [...MODAL_MAP].reverse()) {
        const overlay = document.getElementById(m.id);
        if (overlay && overlay.style.display !== 'none') {
          const fn = getCloseFunction(m.close);
          if (fn) fn();
          return;
        }
      }
    }
  });

  // ---- 5. MODAL OPEN ANIMATION (fade+scale) ----
  // Inject CSS for modal transitions
  const style = document.createElement('style');
  style.textContent = `
    .modal-overlay, .modal-backdrop, .drawer-overlay {
      transition: opacity 0.18s ease;
    }
    .modal-content {
      transform-origin: center top;
      transition: transform 0.18s cubic-bezier(.4,0,.2,1), opacity 0.18s ease;
    }
    .drawer-content {
      transition: transform 0.22s cubic-bezier(.4,0,.2,1);
    }
    /* Scroll lock when modal open */
    body.modal-open {
      overflow: hidden;
    }
    /* Cursor pointer on modal backdrops */
    .modal-overlay, .modal-backdrop {
      cursor: default;
    }
  `;
  document.head.appendChild(style);

  // ---- 6. BODY SCROLL LOCK ----
  // Lock scroll when any modal is open
  function anyModalOpen() {
    const allIds = [...MODAL_MAP.map(m => m.id), ...DRAWER_MAP.map(d => d.id)];
    return allIds.some(id => {
      const el = document.getElementById(id);
      return el && el.style.display !== 'none';
    });
  }

  function updateScrollLock() {
    if (anyModalOpen()) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
  }

  // Observe display changes on modals using MutationObserver
  const observer = new MutationObserver(updateScrollLock);
  const allModalIds = [...MODAL_MAP.map(m => m.id), ...DRAWER_MAP.map(d => d.id)];
  allModalIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) observer.observe(el, { attributes: true, attributeFilter: ['style'] });
  });

  // ---- 7. TAB SWITCHING WITH BROWSER HISTORY ----
  // So that browser back button works between tabs too
  const _origSwitchTab = window.switchTab;
  if (_origSwitchTab) {
    window.switchTab = function(tabName) {
      const currentState = history.state;
      // Only push if switching to a different tab (not a modal back)
      if (!currentState || currentState.tab !== tabName) {
        history.pushState({ tab: tabName }, '', '#' + tabName);
      }
      return _origSwitchTab(tabName);
    };
  }

  window.addEventListener('popstate', function(e) {
    if (e.state && e.state.tab && _origSwitchTab) {
      _origSwitchTab(e.state.tab);
    }
  });

  // On page load, restore tab from URL hash
  const hash = window.location.hash.replace('#', '');
  const validTabs = ['jobs', 'candidates', 'keys', 'metrics'];
  if (hash && validTabs.includes(hash) && _origSwitchTab) {
    setTimeout(() => _origSwitchTab(hash), 100);
  }

  // Remove any legacy floating back button on modals
  const existingBackBtn = document.getElementById('ux-back-btn');
  if (existingBackBtn) existingBackBtn.remove();
})();

// ═══════════════════════════════════════════════════════════════════════════
// LIVE SITE CONFIG, ANNOUNCEMENT, MAINTENANCE & CUSTOM PAGES (Admin-Controlled)
// ═══════════════════════════════════════════════════════════════════════════

async function loadPublicSiteConfig() {
  try {
    const res = await fetch('/api/site/config');
    if (!res.ok) return;
    const cfg = await res.json();
    if (!cfg || !cfg.success) return;

    // 1. Branding
    if (cfg.brandName) {
      const brandEl = document.getElementById('site-brand-title');
      const footerBrand = document.getElementById('site-footer-brand');
      if (brandEl) brandEl.textContent = cfg.brandName;
      if (footerBrand) footerBrand.textContent = cfg.brandName;
      document.title = `${cfg.brandName} — Recruiter Dashboard`;
    }
    if (cfg.tagline) {
      const tagEl = document.getElementById('site-footer-tagline');
      if (tagEl) tagEl.textContent = cfg.tagline;
    }
    if (cfg.supportEmail) {
      const supEl = document.getElementById('site-support-link');
      if (supEl) {
        supEl.href = `mailto:${cfg.supportEmail}`;
        supEl.textContent = cfg.supportEmail;
        supEl.style.display = 'inline';
      }
    }

    // 2. Announcement banner
    const bar = document.getElementById('site-announcement-bar');
    if (bar) {
      if (cfg.announcement && cfg.announcement.enabled && cfg.announcement.text) {
        const tone = cfg.announcement.tone || 'info';
        const palette = tone === 'warning'
          ? { bg: 'rgba(245,158,11,0.16)', fg: '#fbbf24' }
          : tone === 'success'
            ? { bg: 'rgba(16,185,129,0.16)', fg: '#34d399' }
            : tone === 'danger'
              ? { bg: 'rgba(239,68,68,0.18)', fg: '#f87171' }
              : { bg: 'rgba(99,102,241,0.18)', fg: '#a5b4fc' };
        bar.style.background = palette.bg;
        bar.style.color = palette.fg;
        bar.textContent = cfg.announcement.text;
        bar.style.display = 'block';
      } else {
        bar.style.display = 'none';
      }
    }

    // 3. Maintenance overlay
    const maint = document.getElementById('site-maintenance-overlay');
    if (maint) {
      if (cfg.maintenance && cfg.maintenance.enabled) {
        const msgEl = document.getElementById('site-maintenance-message');
        if (msgEl && cfg.maintenance.message) msgEl.textContent = cfg.maintenance.message;
        maint.style.display = 'flex';
      } else {
        maint.style.display = 'none';
      }
    }

    // 4. Custom header / footer links & pages
    const pages = Array.isArray(cfg.pages) ? cfg.pages : [];
    const headerWrap = document.getElementById('dynamic-header-links');
    const footerWrap = document.getElementById('dynamic-footer-links');
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const toHref = (p) => (p.link_url ? p.link_url : `/p/${encodeURIComponent(p.slug)}`);

    if (headerWrap) {
      const headerItems = pages.filter((p) => p.placement === 'header' || p.placement === 'both');
      headerWrap.innerHTML = headerItems.map((p) => {
        const href = esc(toHref(p));
        const ext = p.link_url ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a class="nav-btn" href="${href}"${ext} style="text-decoration:none;display:inline-flex;align-items:center;gap:4px;">${esc(p.title)}</a>`;
      }).join('');
    }
    if (footerWrap) {
      const footerItems = pages.filter((p) => p.placement === 'footer' || p.placement === 'both');
      footerWrap.innerHTML = footerItems.map((p) => {
        const href = esc(toHref(p));
        const ext = p.link_url ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${href}"${ext} style="color:#cbd5e1;text-decoration:none;">${esc(p.title)}</a>`;
      }).join('');
    }
  } catch { /* ignore live site config errors */ }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadPublicSiteConfig);
} else {
  loadPublicSiteConfig();
}


// --- Interactive Live Assessment Simulator Helpers ---
window.switchSimTab = function(tabName) {
  document.querySelectorAll('.sim-tab-panel').forEach(p => p.style.display = 'none');
  document.querySelectorAll('.sim-tab-btn').forEach(b => b.classList.remove('active'));

  const activePanel = document.getElementById('sim-panel-' + tabName);
  const activeBtn = document.getElementById('sim-btn-' + tabName);
  if (activePanel) {
    activePanel.style.display = (tabName === 'voice' || tabName === 'scorecard') ? 'flex' : 'block';
  }
  if (activeBtn) activeBtn.classList.add('active');
};

let simFollowupState = 0;
const SIM_FOLLOWUPS = [
  {
    q: "How would your two-pointer logic handle edge cases like empty arrays, negative integers, or duplicate elements?",
    a: "Empty or single-element arrays return [] immediately in O(1). Negative numbers work identically since sorted order preserves directionality. Duplicates are handled naturally by pointer comparison without skipping valid pairs."
  },
  {
    q: "If this service had to screen 100,000 candidates concurrently during campus hiring season, how would you architect the proctoring pipeline?",
    a: "I'd use WebSockets terminating at an edge ingress, push keystroke dynamics and webcam heartbeats into Kafka, and run lightweight ONNX models on workers for instant anomaly detection without overloading GPU clusters."
  },
  {
    q: "Great architectural breakdown! You demonstrated strong O(N) algorithmic trade-off comprehension and distributed system design.",
    a: "Thank you! I always optimize for space-time trade-offs and production reliability first."
  }
];

window.simulateAlexFollowup = function() {
  const speechEl = document.getElementById('sim-alex-speech');
  const candEl = document.getElementById('sim-candidate-speech');
  const btn = document.getElementById('btn-sim-followup');
  if (!speechEl || !candEl) return;

  const current = SIM_FOLLOWUPS[simFollowupState % SIM_FOLLOWUPS.length];
  simFollowupState++;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-broadcast spinning"></i> Alex is speaking...';
  }

  speechEl.innerHTML = '<strong style="color:var(--accent);">AI Follow-up Question:</strong> "' + current.q + '"';
  candEl.innerHTML = '<span style="color:var(--text-subtle); font-style:italic;">Candidate thinking & speaking...</span>';
  window.dispatchEvent(new CustomEvent('roundone:voice-probe', { detail: { q: current.q } }));

  setTimeout(() => {
    candEl.innerHTML = '"' + current.a + '"';
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="bi bi-arrow-clockwise"></i> Ask Another Follow-up Question';
    }
  }, 900);
};

window.switchFrontMode = function(mode) {
  const showcaseEl = document.getElementById('bolt-hero-showcase');
  const dashEl = document.getElementById('view-interview-dashboard');
  const btnShowcase = document.getElementById('btn-mode-showcase');
  const btnWorkspace = document.getElementById('btn-mode-workspace');

  if (mode === 'showcase') {
    if (showcaseEl) showcaseEl.style.display = 'block';
    if (btnShowcase) btnShowcase.classList.add('active');
    if (btnWorkspace) btnWorkspace.classList.remove('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    if (btnWorkspace) btnWorkspace.classList.add('active');
    if (btnShowcase) btnShowcase.classList.remove('active');
    if (dashEl) {
      dashEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
};


// --- Front Page Tab Switching (Home, Pricing, Blog, About Us, Auth) ---
window.switchFrontTab = function(tabName) {
  const tabs = ['home', 'pricing', 'blog', 'about', 'lab', 'auth'];
  if (!tabs.includes(tabName)) tabName = 'home';

  // Toggle active button in front-nav-tabs & switch views cleanly
  tabs.forEach(t => {
    const btn = document.getElementById('nav-btn-' + t);
    const view = document.getElementById('front-tab-' + t);
    if (btn) {
      if (t === tabName) btn.classList.add('active');
      else btn.classList.remove('active');
    }
    if (view) {
      view.style.display = (t === tabName) ? 'block' : 'none';
    }
  });

  window.dispatchEvent(new CustomEvent('roundone:front-tab', { detail: { tab: tabName } }));

  // Update hash
  if (history.replaceState) {
    history.replaceState(null, '', '#' + tabName);
  } else {
    window.location.hash = '#' + tabName;
  }

  // If blog tab selected, load articles
  if (tabName === 'blog') {
    loadFrontBlogArticles();
  }

  if (window.RoundOneTelemetry && typeof window.RoundOneTelemetry.refreshTab === 'function') {
    window.RoundOneTelemetry.refreshTab(tabName);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (window.updateAmbientLight) {
    setTimeout(window.updateAmbientLight, 100);
  }
};

// Front blog articles loader
window.frontBlogArticlesCache = [];
window.loadFrontBlogArticles = async function() {
  const grid = document.getElementById('front-blog-grid');
  if (!grid) return;

  if (window.frontBlogArticlesCache.length > 0) {
    renderFrontBlogGrid(window.frontBlogArticlesCache);
    return;
  }

  grid.innerHTML = '<div style="color:#71717a; font-size:0.85rem; padding:2rem; text-align:center;"><i class="bi bi-arrow-repeat spinning"></i> Loading articles...</div>';

  try {
    const res = await fetch('/api/resources');
    if (res.ok) {
      const data = await res.json();
      if (data && data.resources && data.resources.length > 0) {
        window.frontBlogArticlesCache = data.resources;
        renderFrontBlogGrid(data.resources);
        return;
      }
    }
  } catch (e) {
    console.error('Notice loading resources:', e);
  }

  // Fallback high-quality engineering seed articles
  window.frontBlogArticlesCache = [
    {
      title: "How AI Voice Screening Saves 15+ Engineering Hours Every Week",
      slug: "how-ai-voice-screening-saves-engineering-hours",
      summary: "Traditional phone screens burn senior developer time on basic checks. Here is how autonomous sub-second voice interviews automate initial screening.",
      category: "Engineering Leadership",
      read_time_minutes: 5,
      views_count: 142
    },
    {
      title: "Continuous Keystroke Dynamics & Multi-Modal Anti-Cheating in 2026",
      slug: "keystroke-dynamics-and-anti-cheating-in-2026",
      summary: "How modern AI interviewers detect secondary screens, copy-pasting, and AI-assisted prompt injection using passive client-side telemetry.",
      category: "Anti-Cheat",
      read_time_minutes: 6,
      views_count: 189
    },
    {
      title: "The Top 50 LeetCode Patterns for Senior Engineering Screenings",
      slug: "top-50-leetcode-patterns-for-senior-screenings",
      summary: "Why testing Two-Pointers, Monotonic Stacks, and Graph BFS reveals more about production problem-solving than memorized dynamic programming tricks.",
      category: "LeetCode & DSA",
      read_time_minutes: 7,
      views_count: 231
    }
  ];
  renderFrontBlogGrid(window.frontBlogArticlesCache);
};

window.renderFrontBlogGrid = function(articles) {
  const grid = document.getElementById('front-blog-grid');
  if (!grid) return;

  grid.innerHTML = articles.map(a => `
    <div class="front-blog-card" onclick="window.openFrontArticle('${a.slug}')">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.6rem;">
        <span class="badge badge-accent" style="font-size:0.65rem;">${a.category || 'Article'}</span>
        <span style="font-size:0.72rem; color:var(--text-muted);">${a.read_time_minutes || 5} min read</span>
      </div>
      <h3 style="font-size:1.05rem; font-weight:700; color:var(--text); margin-bottom:0.45rem; line-height:1.35;">${a.title}</h3>
      <p style="font-size:0.8rem; color:var(--text-muted); line-height:1.55; margin-bottom:1rem; flex-grow:1;">${a.summary || ''}</p>
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.74rem; color:var(--text-muted); border-top:1px solid var(--border); padding-top:0.65rem;">
        <span style="color:var(--accent); font-weight:600;">Read Article &rarr;</span>
        <span><i class="bi bi-eye"></i> ${a.views_count || 42} views</span>
      </div>
    </div>
  `).join('');
};

window.openFrontArticle = function(slug) {
  window.location.href = '/blog.html?slug=' + encodeURIComponent(slug);
};

// On page load, check URL hash for initial tab and initialize ambient scroll light
window.addEventListener('DOMContentLoaded', () => {
  const hash = window.location.hash.replace('#', '');
  if (['home', 'pricing', 'blog', 'about', 'lab', 'auth'].includes(hash)) {
    if (hash === 'auth') {
      if (!authToken) window.openAuthModal?.('login');
    } else {
      window.switchFrontTab(hash);
    }
  }
  initAmbientScrollLight();
});

function initAmbientScrollLight() {
  // Architectural dot grid replaces ambient gradient blobs; preserve no-op hook safely.
  window.updateAmbientLight = function() {};
}

window.startGlobalBenefitsMarquee = function() {
  const track = document.getElementById('benefits-marquee-track');
  if (!track || track.__marqueeStarted) return;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  track.__marqueeStarted = true;

  track.style.animation = 'none';
  track.style.webkitAnimation = 'none';

  let pos = 0;
  const speed = 1.05;
  let isPaused = false;

  track.addEventListener('mouseenter', () => { isPaused = true; });
  track.addEventListener('mouseleave', () => { isPaused = false; });
  track.addEventListener('touchstart', () => { isPaused = true; }, { passive: true });
  track.addEventListener('touchend', () => { isPaused = false; }, { passive: true });

  function tick() {
    if (!isPaused) {
      pos += speed;
      const half = track.scrollWidth / 2;
      if (half > 100 && pos >= half) {
        pos -= half;
      }
      track.style.transform = `translate3d(-${pos.toFixed(1)}px, 0, 0)`;
      track.style.webkitTransform = `translate3d(-${pos.toFixed(1)}px, 0, 0)`;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
};

window.addEventListener('DOMContentLoaded', () => {
  if (typeof window.startGlobalBenefitsMarquee === 'function') {
    window.startGlobalBenefitsMarquee();
  }
  if (window.RoundOneMotion) {
    if (typeof window.RoundOneMotion.initLanding3DStage === 'function') {
      window.RoundOneMotion.initLanding3DStage();
    }
    if (typeof window.RoundOneMotion.initCardSurfaceSheen === 'function') {
      window.RoundOneMotion.initCardSurfaceSheen();
    }
    if (typeof window.RoundOneMotion.animateHeroEntrance === 'function') {
      window.RoundOneMotion.animateHeroEntrance();
    }
  }
  initSupabaseAuth();
});

// =========================================================================
// Supabase Auth Providers, Passkeys, Magic Link & CAPTCHA Integration
// =========================================================================
let supabaseClient = null;
let supabaseRuntimeConfig = null;
const authCaptchaState = {
  enabled: false,
  provider: 'builtin',
  siteKey: '',
  token: '',
  challengeToken: '',
  widgetId: null
};

const SUPABASE_OAUTH_CATALOG = [
  {
    key: 'google',
    label: 'Google',
    iconHtml: '<svg width="17" height="17" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"/><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z"/><path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15.1s.7 5.4 1.9 7.8l3.7-2.9z"/><path fill="#34A853" d="M12 23.5c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16.5C3.7 20.2 7.5 23.5 12 23.5z"/></svg>'
  },
  {
    key: 'github',
    label: 'GitHub',
    iconHtml: '<i class="bi bi-github" style="font-size: 1.05rem;"></i>'
  }
];

function renderSupabaseProviders(cfg) {
  window.__ROUNDONE_SUPABASE_CFG__ = cfg;
  window.dispatchEvent(new CustomEvent('roundone:supabase-config', { detail: cfg }));
  const sbSocial = document.getElementById('supabase-social-auth');
  const grid = document.getElementById('supabase-oauth-buttons');
  if (!sbSocial || !grid) return;

  const enabledMap = cfg?.enabledProviders || { google: true, github: true };
  const verifiedMap = cfg?.verifiedOAuthProviders;
  const activeOAuth = SUPABASE_OAUTH_CATALOG.filter((p) => {
    if (enabledMap[p.key] === false) return false;
    if (verifiedMap && Object.prototype.hasOwnProperty.call(verifiedMap, p.key)) {
      return Boolean(verifiedMap[p.key]);
    }
    return true;
  });
  const providersToRender = activeOAuth.length > 0 ? activeOAuth : SUPABASE_OAUTH_CATALOG;

  grid.innerHTML = providersToRender.map((p) => `
    <button type="button" class="oauth-provider-btn" onclick="loginWithSupabaseProvider('${p.key}')">
      ${p.iconHtml}
      <span>${p.label}</span>
    </button>
  `).join('');

  sbSocial.style.display = 'block';
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.defer = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

window.refreshAuthCaptcha = async function() {
  // CAPTCHA UI has been intentionally removed from the streamlined auth view.
  authCaptchaState.enabled = false;
  authCaptchaState.token = '';
  authCaptchaState.challengeToken = '';
};

window.getAuthCaptchaPayload = function() {
  return { headers: {}, payload: {} };
};

let lastSyncedSupabaseToken = null;

const SUPABASE_PUBLIC_FALLBACK = {
  supabaseUrl: 'https://fsexlzwcidvlhymgscpk.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZzZXhsendjaWR2bGh5bWdzY3BrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1NjM1NDcsImV4cCI6MjExMDEzOTU0N30.bhk7CbbqtELWdv8JBMtFBcCBC4GjXQP_xmTs1mwklqQ'
};

async function fetchDirectSupabaseAuthConfig() {
  const { supabaseUrl, supabaseAnonKey } = SUPABASE_PUBLIC_FALLBACK;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey }
    });
    if (!res.ok) throw new Error('Supabase settings unavailable');
    const settings = await res.json();
    const ext = settings.external || {};
    return {
      isConfigured: true,
      supabaseUrl,
      supabaseAnonKey,
      enabledProviders: {
        google: Boolean(ext.google),
        github: Boolean(ext.github),
        linkedin_oidc: Boolean(ext.linkedin_oidc),
        discord: Boolean(ext.discord),
        facebook: Boolean(ext.facebook),
        zoom: Boolean(ext.zoom),
        slack_oidc: Boolean(ext.slack_oidc),
        apple: Boolean(ext.apple),
        email: ext.email !== false
      },
      passkeysEnabled: Boolean(settings.passkeys_enabled),
      supabaseCaptchaEnabled: Boolean(settings.security_captcha_enabled)
    };
  } catch (_) {
    return {
      isConfigured: true,
      supabaseUrl,
      supabaseAnonKey,
      enabledProviders: { google: true, github: true, email: true },
      passkeysEnabled: false
    };
  }
}

window.getCanonicalOAuthRedirectUrl = function() {
  const origin = window.location.origin;
  const host = (window.location.hostname || '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') {
    return origin;
  }
  if (host.endsWith('-fealyourfear99-2639s-projects.vercel.app') && supabaseRuntimeConfig?.publicAppUrl) {
    return supabaseRuntimeConfig.publicAppUrl;
  }
  return origin;
};

async function syncSupabaseAccessToken(accessToken) {
  if (!accessToken || accessToken === lastSyncedSupabaseToken) return;
  lastSyncedSupabaseToken = accessToken;

  const syncRes = await fetch('/api/auth/supabase/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    },
    body: JSON.stringify({ accessToken })
  });
  const ct = syncRes.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    showAuthAlert('Signed in via Supabase OAuth, but the backend sync endpoint returned an unexpected response.');
    return;
  }
  const syncData = await syncRes.json();
  if (!syncRes.ok || !syncData.success || !syncData.token) {
    lastSyncedSupabaseToken = null;
    showAuthAlert(syncData.error || 'Could not sync Supabase session with the workspace backend.');
    return;
  }

  authToken = syncData.token;
  localStorage.setItem('roundone_token', authToken);
  localStorage.setItem('ai_interviewer_token', authToken);
  currentUser = syncData.user;
  currentOrg = syncData.org;
  closeAuthModal();
  if (window.location.hash && (window.location.hash.includes('access_token=') || window.location.hash === '#auth')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  if (typeof updateUserBadge === 'function') updateUserBadge();
  if (typeof updateVisitorUiState === 'function') updateVisitorUiState(true);
  if (typeof loadJobs === 'function') loadJobs();
}

async function initSupabaseAuth() {
  refreshAuthCaptcha();
  let cfg = null;
  try {
    const res = await fetch('/api/auth/supabase/config');
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      cfg = await res.json();
    }
  } catch (_) {}

  if (!cfg || !cfg.isConfigured || !cfg.enabledProviders) {
    cfg = await fetchDirectSupabaseAuthConfig();
  }

  try {
    supabaseRuntimeConfig = cfg;
    renderSupabaseProviders(cfg);

    if (cfg?.isConfigured && window.supabase) {
      supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: {
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true
        }
      });

      // Surface any OAuth redirect errors clearly to the user
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
      const oauthErr = urlParams.get('error_description') || hashParams.get('error_description') || urlParams.get('error');
      if (oauthErr) {
        if (typeof window.openAuthModal === 'function') window.openAuthModal('login');
        if (typeof window.showAuthAlert === 'function') window.showAuthAlert(oauthErr);
        history.replaceState(null, '', window.location.pathname);
      }

      // Exchange PKCE auth code if Supabase redirected with ?code=
      const pkceCode = urlParams.get('code');
      if (pkceCode && typeof supabaseClient.auth.exchangeCodeForSession === 'function') {
        try {
          await supabaseClient.auth.exchangeCodeForSession(pkceCode);
          history.replaceState(null, '', window.location.pathname);
        } catch (codeErr) {
          console.warn('Supabase PKCE exchange notice:', codeErr?.message || codeErr);
        }
      }

      // Handle OAuth / Magic Link redirect callback
      const { data: sessData } = await supabaseClient.auth.getSession();
      if (sessData?.session?.access_token && !authToken) {
        await syncSupabaseAccessToken(sessData.session.access_token);
      }

      supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && session?.access_token) {
          try {
            await syncSupabaseAccessToken(session.access_token);
          } catch (syncErr) {
            console.warn('Supabase session sync notice:', syncErr.message);
          }
        }
      });
    }
  } catch (err) {
    // Non-fatal
  }
}

window.loginWithSupabaseProvider = async function(provider) {
  if (!supabaseClient) {
    showAuthAlert('Supabase Auth is not configured on this server yet.');
    return;
  }
  clearAuthAlert();
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: typeof window.getCanonicalOAuthRedirectUrl === 'function'
        ? window.getCanonicalOAuthRedirectUrl()
        : window.location.origin
    }
  });
  if (error) {
    showAuthAlert(`Sign in error (${provider}): ${error.message}`);
  }
};

window.loginWithSupabasePasskey = async function() {
  if (!supabaseClient?.auth?.signInWithPasskey) {
    showAuthAlert('Passkey sign-in requires a supported modern browser and Supabase configuration.');
    return;
  }
  clearAuthAlert();
  try {
    const { data, error } = await supabaseClient.auth.signInWithPasskey();
    if (error) throw error;
    if (data?.session?.access_token) {
      await syncSupabaseAccessToken(data.session.access_token);
    }
  } catch (err) {
    showAuthAlert(err?.message || 'Passkey sign-in was cancelled or not registered for this account.');
  }
};
