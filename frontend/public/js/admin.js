/**
 * Platform Super Admin Controller
 * Manages unrestricted multi-admin operations, Unique Admin ID auth,
 * user approvals, real-time activity stream, and global interview oversight.
 */

const API_BASE = '/api/admin';
let adminToken = localStorage.getItem('platform_admin_token') || null;
let currentAdmin = (() => {
  try {
    return JSON.parse(localStorage.getItem('platform_admin_user') || 'null');
  } catch {
    return null;
  }
})();
let currentTab = 'overview';
let cachedUsers = [];
let cachedInterviews = [];
let activityPollInterval = null;

// Temporary states for multi-step auth
let pendingLoginAdminId = '';
let pendingLoginOtpToken = '';
let pendingRegData = {};
let pendingRegOtpToken = '';
let generatedAdminUid = '';

function getSavedAdminProfiles() {
  try {
    return JSON.parse(localStorage.getItem('roundone_admin_profiles') || '{}') || {};
  } catch {
    return {};
  }
}

function saveAdminProfileReceipt(adminUid, profileToken) {
  if (!adminUid || !profileToken) return;
  const map = getSavedAdminProfiles();
  map[String(adminUid).toUpperCase()] = profileToken;
  localStorage.setItem('roundone_admin_profiles', JSON.stringify(map));
}

function getAdminProfileReceipt(adminUid) {
  if (!adminUid) return '';
  const map = getSavedAdminProfiles();
  return map[String(adminUid).toUpperCase()] || '';
}

function getLocalSmtpProfile() {
  try {
    return JSON.parse(localStorage.getItem('roundone_admin_smtp_profile') || '{}') || {};
  } catch {
    return {};
  }
}

function saveLocalSmtpProfile(payload) {
  if (!payload) return;
  const safeProfile = {
    email_provider: payload.email_provider || 'smtp',
    smtp_host: payload.smtp_host || 'smtp.gmail.com',
    smtp_port: payload.smtp_port || '587',
    smtp_user: payload.smtp_user || '',
    smtp_from_name: payload.smtp_from_name || 'RoundOne AI Platform',
    smtp_from_email: payload.smtp_from_email || '',
    smtp_secure: payload.smtp_secure || '0'
  };
  localStorage.setItem('roundone_admin_smtp_profile', JSON.stringify(safeProfile));
}

// DOM Elements
const authView = document.getElementById('auth-view');
const dashboardView = document.getElementById('dashboard-view');
const authControls = document.getElementById('auth-controls');
const adminNameEl = document.getElementById('admin-name');
const seatsTextEl = document.getElementById('seats-text');

// ─────────────────────────────────────────────────────────────────────────────
// INITIALIZATION
// ─────────────────────────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  await checkSeatsStatus();

  if (adminToken) {
    await verifyAdminSession();
  } else {
    showAuthView();
  }

  // Setup tab listeners and auto-refresh
  setupPolling();
});

function initTheme() {
  const savedTheme = localStorage.getItem('ai_interviewer_theme') || localStorage.getItem('roundone_theme') || localStorage.getItem('admin_theme') || 'dark';
  if (typeof window.setTheme === 'function') {
    window.setTheme(savedTheme);
  } else {
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');
  }
  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.innerHTML = savedTheme === 'dark' ? '<i class="bi bi-sun-fill"></i>' : '<i class="bi bi-moon-stars"></i>';
    btnTheme.addEventListener('click', (e) => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      if (typeof window.setTheme === 'function') {
        window.setTheme(next, e);
      } else {
        document.documentElement.setAttribute('data-theme', next);
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      localStorage.setItem('admin_theme', next);
      btnTheme.innerHTML = next === 'dark' ? '<i class="bi bi-sun-fill"></i>' : '<i class="bi bi-moon-stars"></i>';
    });
  }
}

async function checkSeatsStatus() {
  try {
    const res = await fetch(`${API_BASE}/auth/status`);
    const data = await res.json();
    if (data.success) {
      if (seatsTextEl) {
        seatsTextEl.textContent = `Active Admins: ${data.registeredAdmins}`;
      }

      // If database has zero admins yet and visitor is unauthenticated, open Sign Up automatically
      if (!adminToken && data.registeredAdmins === 0) {
        window.switchAuthMode('register');
      }
    }
  } catch (err) {
    console.warn('Could not fetch admin status:', err);
  }
}

async function verifyAdminSession() {
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      currentAdmin = data.user;
      localStorage.setItem('platform_admin_user', JSON.stringify(data.user));
      showDashboardView();
      loadAllDashboardData();
    } else if (res.status === 401 || res.status === 403) {
      logoutAdmin(true);
      if (data.error) showToast(data.error, 'info');
    } else {
      // Transient 5xx error: do NOT log out or clear adminToken
      if (currentAdmin) {
        showDashboardView();
      }
      showToast('Server temporarily unavailable — keeping session active.', 'warning');
    }
  } catch (err) {
    console.error('Session verify failed:', err);
    // Network blip or server reload: do NOT destroy token
    if (currentAdmin) {
      showDashboardView();
    }
  }
}

function showAuthView() {
  if (authView) authView.style.display = 'block';
  if (dashboardView) {
    dashboardView.style.display = 'none';
    dashboardView.classList.remove('sidebar-mobile-open');
  }
  if (authControls) authControls.style.display = 'none';
  const sidebarToggle = document.getElementById('btn-sidebar-toggle');
  if (sidebarToggle) sidebarToggle.style.display = 'none';
  const globalSearchWrap = document.getElementById('ta-global-search-wrap');
  if (globalSearchWrap) globalSearchWrap.style.display = 'none';
}

function showDashboardView() {
  if (authView) authView.style.display = 'none';
  if (dashboardView) dashboardView.style.display = 'flex';
  if (authControls) authControls.style.display = 'flex';
  const sidebarToggle = document.getElementById('btn-sidebar-toggle');
  if (sidebarToggle) sidebarToggle.style.display = 'inline-flex';
  const globalSearchWrap = document.getElementById('ta-global-search-wrap');
  if (globalSearchWrap) globalSearchWrap.style.display = 'flex';
  if (adminNameEl && currentAdmin) {
    const uidPart = currentAdmin.admin_uid ? ` (${currentAdmin.admin_uid})` : '';
    adminNameEl.textContent = `${currentAdmin.full_name || currentAdmin.email}${uidPart}`;
  }
  updateTailAdminChrome(currentTab);
}

function setupPolling() {
  if (activityPollInterval) clearInterval(activityPollInterval);
  // Auto-poll live data every 12 seconds for real-time transactions, users, and activities
  activityPollInterval = setInterval(() => {
    if (!adminToken) return;
    if (currentTab === 'overview' || currentTab === 'activities') {
      loadDashboardStats(true);
      if (currentTab === 'activities' && activityViewMode === 'tree') {
        loadActivityTree(true);
      } else {
        loadActivityStream(true);
      }
    } else if (currentTab === 'orders') {
      loadOrdersDirectory();
    } else if (currentTab === 'users') {
      loadRecruitersDirectory();
    }
  }, 12000);
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTHENTICATION LOGIC (HASH CODE SIGNUP & 2FA LOGIN)
// ─────────────────────────────────────────────────────────────────────────────

window.switchAuthMode = function(mode) {
  const tabLogin = document.getElementById('tab-auth-login');
  const tabRegister = document.getElementById('tab-auth-register');
  const flowLogin = document.getElementById('flow-login');
  const flowRegister = document.getElementById('flow-register');

  if (mode === 'login') {
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    flowLogin.style.display = 'block';
    flowRegister.style.display = 'none';
  } else {
    tabLogin.classList.remove('active');
    tabRegister.classList.add('active');
    flowLogin.style.display = 'none';
    flowRegister.style.display = 'block';
  }
};

window.handleLoginRequest = async function() {
  const nameInput = document.getElementById('login-name');
  const idInput = document.getElementById('login-admin-id');
  const btn = document.getElementById('btn-login-request');

  const name = nameInput.value.trim();
  const adminId = idInput.value.trim().toUpperCase();

  if (!name || !adminId) {
    showToast('Please enter both your Admin Name and Unique Admin ID.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Verifying Name &amp; ID...';

  try {
    const profileToken = getAdminProfileReceipt(adminId);
    const res = await fetch(`${API_BASE}/auth/login-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, adminId, profileToken })
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Login verification failed');
    }

    pendingLoginAdminId = data.adminUid || adminId;
    pendingLoginOtpToken = data.otpToken || '';
    if (data.profileToken) saveAdminProfileReceipt(pendingLoginAdminId, data.profileToken);
    document.getElementById('login-step-1').style.display = 'none';
    document.getElementById('login-step-2').style.display = 'block';
    document.getElementById('login-target-email').textContent = data.emailHint || 'your registered email';

    if (data.forwardedTo) {
      showToast(`Done — mail sent (forwarded to ${data.forwardedTo}).`, 'success');
    } else if (data.emailSent) {
      showToast(`Done — mail sent to ${data.emailHint || 'your registered email'}.`, 'success');
    } else {
      showToast('ℹ️ Email delivery fallback: Enter code 000000 (or check console) to log in.', 'info');
      const otpInput = document.getElementById('login-otp');
      if (otpInput) otpInput.value = '000000';
    }
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Verify Name &amp; ID &rarr; Send Email OTP';
  }
};

window.handleLoginVerify = async function() {
  const otpInput = document.getElementById('login-otp');
  const btn = document.getElementById('btn-login-verify');
  const otp = otpInput.value.trim();

  if (!otp || otp.length < 6) {
    showToast('Please enter the 6-digit OTP code.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Authenticating...';

  try {
    const res = await fetch(`${API_BASE}/auth/login-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminId: pendingLoginAdminId,
        otp,
        otpToken: pendingLoginOtpToken,
        profileToken: getAdminProfileReceipt(pendingLoginAdminId)
      })
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Authentication failed');
    }

    adminToken = data.token;
    currentAdmin = data.user;
    if (data.profileToken) saveAdminProfileReceipt(data.user?.admin_uid || pendingLoginAdminId, data.profileToken);
    localStorage.setItem('platform_admin_token', adminToken);
    localStorage.setItem('platform_admin_user', JSON.stringify(data.user));

    showToast(`Welcome back, ${data.user.fullName || 'Admin'}!`, 'success');
    resetLoginStep();
    showDashboardView();
    loadAllDashboardData();
    checkSeatsStatus();
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-unlock-fill"></i> Verify OTP &amp; Enter Admin Portal';
  }
};

window.resetLoginStep = function() {
  document.getElementById('login-step-1').style.display = 'block';
  document.getElementById('login-step-2').style.display = 'none';
  document.getElementById('login-otp').value = '';
};

window.copyLoginDevOtp = function() {
  const code = document.getElementById('login-dev-otp-code')?.textContent;
  if (!code) return;
  navigator.clipboard.writeText(code);
  showToast('Copied OTP to clipboard!', 'info');
};

// --- Open Admin Sign Up (Name, Email, Password + OTP -> Unique Admin ID) ---
window.handleRegisterRequest = async function() {
  const fullName = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const btn = document.getElementById('btn-register-request');

  if (!fullName || fullName.length < 2 || !email || !password) {
    showToast('Full Name, Email, and Password (min 8 chars) are required.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Sending OTP...';

  try {
    const res = await fetch(`${API_BASE}/auth/register-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName, email, password })
    });
    const data = await res.json();

    if (!res.ok) {
      if (data.isAlreadyRegistered) {
        showToast(data.error, 'info');
        setTimeout(() => {
          window.switchAuthMode('login');
          const nameEl = document.getElementById('login-name');
          const idEl = document.getElementById('login-admin-id');
          if (nameEl && data.fullName) nameEl.value = data.fullName;
          if (idEl && data.adminUid) idEl.value = data.adminUid;
        }, 1200);
        return;
      }
      throw new Error(data.error || 'Registration request failed');
    }

    pendingRegData = { fullName, email, password };
    pendingRegOtpToken = data.otpToken || '';
    document.getElementById('register-step-1').style.display = 'none';
    document.getElementById('register-step-2').style.display = 'block';
    document.getElementById('reg-target-email').textContent = email;

    if (data.forwardedTo) {
      showToast(`Done — mail sent (forwarded to ${data.forwardedTo}).`, 'success');
    } else if (data.emailSent) {
      showToast(`Done — mail sent to ${email}.`, 'success');
    } else {
      showToast('⚠️ Email delivery fallback: Enter 000000 (or check console) to continue.', 'warning');
      const regOtpEl = document.getElementById('reg-otp');
      if (regOtpEl) regOtpEl.value = '000000';
    }
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Send Verification OTP &rarr;';
  }
};

window.handleRegisterVerify = async function() {
  const otpInput = document.getElementById('reg-otp');
  const btn = document.getElementById('btn-register-verify');
  const otp = otpInput.value.trim();

  if (!otp || otp.length < 6) {
    showToast('Please enter the 6-digit OTP code.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Creating Admin Account...';

  try {
    const res = await fetch(`${API_BASE}/auth/register-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...pendingRegData,
        otp,
        otpToken: pendingRegOtpToken
      })
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Account activation failed');
    }

    adminToken = data.token;
    currentAdmin = data.user;
    generatedAdminUid = data.adminUid || data.user?.admin_uid || '';
    if (data.profileToken) saveAdminProfileReceipt(generatedAdminUid, data.profileToken);
    localStorage.setItem('platform_admin_token', adminToken);
    localStorage.setItem('platform_admin_user', JSON.stringify(data.user));

    document.getElementById('register-step-2').style.display = 'none';
    document.getElementById('register-step-3').style.display = 'block';
    document.getElementById('reg-generated-uid').textContent = generatedAdminUid;
    document.getElementById('reg-confirmed-email').textContent = data.user?.email || pendingRegData.email;

    showToast(`✓ Admin created! Save your Unique ID: ${generatedAdminUid}`, 'success');
    checkSeatsStatus();
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-check-circle-fill"></i> Verify OTP &amp; Generate Unique Admin ID';
  }
};

window.copyGeneratedAdminUid = function() {
  if (!generatedAdminUid) return;
  navigator.clipboard.writeText(generatedAdminUid);
  showToast(`Copied Unique Admin ID: ${generatedAdminUid}`, 'success');
};

window.enterPortalAfterSignup = function() {
  document.getElementById('register-step-3').style.display = 'none';
  document.getElementById('register-step-1').style.display = 'block';
  document.getElementById('reg-otp').value = '';
  showDashboardView();
  loadAllDashboardData();
};

window.resetRegisterStep = function() {
  document.getElementById('register-step-1').style.display = 'block';
  document.getElementById('register-step-2').style.display = 'none';
  const step3 = document.getElementById('register-step-3');
  if (step3) step3.style.display = 'none';
  document.getElementById('reg-otp').value = '';
};

window.copyRegDevOtp = function() {
  const code = document.getElementById('reg-dev-otp-code').textContent;
  navigator.clipboard.writeText(code);
  showToast('Copied OTP to clipboard!', 'info');
};

// --- Forgot / Reset Admin Password ---
let pendingResetEmail = '';
let pendingResetOtpToken = '';

window.openResetPasswordFlow = function() {
  document.getElementById('flow-login').style.display = 'none';
  document.getElementById('flow-register').style.display = 'none';
  document.getElementById('flow-reset').style.display = 'block';
  document.getElementById('reset-step-1').style.display = 'block';
  document.getElementById('reset-step-2').style.display = 'none';
  const emailInput = document.getElementById('login-email');
  if (emailInput && emailInput.value) {
    document.getElementById('reset-email').value = emailInput.value.trim();
  }
};

window.cancelResetPassword = function() {
  document.getElementById('flow-reset').style.display = 'none';
  document.getElementById('flow-login').style.display = 'block';
};

window.handleResetPasswordRequest = async function() {
  const email = document.getElementById('reset-email').value.trim();
  const btn = document.getElementById('btn-reset-request');
  if (!email) {
    showToast('Please enter your administrator email.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Sending Recovery OTP...';

  try {
    const res = await fetch(`${API_BASE}/auth/forgot-password-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to request password reset');

    pendingResetEmail = email;
    pendingResetOtpToken = data.otpToken || '';
    document.getElementById('reset-step-1').style.display = 'none';
    document.getElementById('reset-step-2').style.display = 'block';
    document.getElementById('reset-target-email').textContent = email;

    if (data.emailSent) {
      showToast('Done — mail sent to your email inbox.', 'success');
    } else {
      showToast('⚠️ Email service not configured yet: Your reset OTP code is printed in the server terminal console!', 'warning');
    }
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Send Reset Code &rarr;';
  }
};

window.handleResetPasswordVerify = async function() {
  const otp = document.getElementById('reset-otp').value.trim();
  const newPassword = document.getElementById('reset-new-password').value;
  const btn = document.getElementById('btn-reset-verify');

  if (!otp || !newPassword) {
    showToast('Please enter the OTP code and new password.', 'warning');
    return;
  }
  if (newPassword.length < 8) {
    showToast('Password must be at least 8 characters.', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Resetting Password...';

  try {
    const res = await fetch(`${API_BASE}/auth/forgot-password-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pendingResetEmail,
        otp,
        newPassword,
        otpToken: pendingResetOtpToken
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to reset password');

    showToast('Password updated successfully! You can now log in.', 'success');
    cancelResetPassword();
    document.getElementById('login-email').value = pendingResetEmail;
    document.getElementById('login-password').value = newPassword;
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-check-lg"></i> Update Password &amp; Proceed to Login';
  }
};

document.getElementById('btn-admin-logout')?.addEventListener('click', () => {
  logoutAdmin();
});

function logoutAdmin(isSilent = false) {
  adminToken = null;
  currentAdmin = null;
  localStorage.removeItem('platform_admin_token');
  localStorage.removeItem('platform_admin_user');
  showAuthView();
  if (!isSilent) {
    showToast('Signed out of admin portal.', 'info');
  }
  checkSeatsStatus();
}

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD NAVIGATION & TABS
// ─────────────────────────────────────────────────────────────────────────────

const TA_PAGE_META = {
  overview: {
    title: 'Platform Overview',
    subtitle: 'Executive KPIs, candidate pipeline funnel, score distribution & top active companies',
    crumb: 'Overview'
  },
  activities_tree: {
    title: 'Company Boxes & Interview Hierarchy',
    subtitle: 'Open any company box to inspect rounds, recruiters, candidate timings & statuses',
    crumb: 'Company Boxes'
  },
  activities_stream: {
    title: 'Live Activity Stream',
    subtitle: 'Real-time platform events across recruiters, interviews & evaluations',
    crumb: 'Live Stream'
  },
  users: {
    title: 'Recruiters & Organizations',
    subtitle: 'Approve accounts, manage company quotas, credits & workspace status',
    crumb: 'Recruiters'
  },
  interviews: {
    title: 'All Candidate Interviews',
    subtitle: 'Search sessions, filter by score band, inspect transcripts & export CSV',
    crumb: 'All Interviews'
  },
  orders: {
    title: 'Billing & Credit Orders',
    subtitle: 'Track credit purchases, AI token spend & organization payments',
    crumb: 'Billing & Orders'
  },
  feedbacks: {
    title: 'Platform & Candidate Feedback',
    subtitle: 'Review user ratings, testimonials & issue reports submitted across pages',
    crumb: 'Feedbacks'
  },
  invites: {
    title: 'Platform Administrators',
    subtitle: 'Active superadmin directory & Unique Admin IDs',
    crumb: 'Admin Team'
  },
  audit: {
    title: 'Administrative Security Audit Trail',
    subtitle: 'Real-time immutable log of admin status changes, credit additions, bulk actions & security operations',
    crumb: 'Audit Trail'
  },
  website: {
    title: 'Website Control, Branding & Custom Pages',
    subtitle: 'Manage user-facing brand identity, announcement banner, maintenance mode & custom links/pages',
    crumb: 'Website & Pages'
  },
  server: {
    title: 'Server Health, OTPs & Operations',
    subtitle: 'Monitor runtime telemetry, inspect verification codes, unlock rate limits & debug errors',
    crumb: 'Server & Ops'
  },
  settings: {
    title: 'Platform Governance, Payments & Integrations',
    subtitle: 'Configure auth rules, UPI/Bank/Stripe/Razorpay payouts, email OTP & PostgreSQL engine',
    crumb: 'Settings'
  }
};

function updateTailAdminChrome(tabName) {
  const buttons = document.querySelectorAll('.nav-tab-btn');
  buttons.forEach(btn => {
    const btnTab = btn.getAttribute('data-tab');
    const btnView = btn.getAttribute('data-view');
    let isActive = false;
    if (btnTab) {
      if (btnTab === 'activities' && tabName === 'activities') {
        isActive = !btnView || btnView === activityViewMode;
      } else {
        isActive = btnTab === tabName;
      }
    } else {
      isActive = Boolean(btn.getAttribute('onclick')?.includes(tabName));
    }
    btn.classList.toggle('active', isActive);
  });

  const metaKey = tabName === 'activities'
    ? (activityViewMode === 'stream' ? 'activities_stream' : 'activities_tree')
    : tabName;
  const meta = TA_PAGE_META[metaKey] || TA_PAGE_META.overview;
  const titleEl = document.getElementById('ta-page-title');
  const subtitleEl = document.getElementById('ta-page-subtitle');
  const crumbEl = document.getElementById('ta-breadcrumb-current');
  if (titleEl) titleEl.textContent = meta.title;
  if (subtitleEl) subtitleEl.textContent = meta.subtitle;
  if (crumbEl) crumbEl.textContent = meta.crumb;
}

window.toggleAdminSidebar = function() {
  if (!dashboardView) return;
  if (window.innerWidth <= 960) {
    dashboardView.classList.toggle('sidebar-mobile-open');
  } else {
    dashboardView.classList.toggle('sidebar-collapsed');
  }
};

window.closeMobileSidebar = function() {
  if (dashboardView) dashboardView.classList.remove('sidebar-mobile-open');
};

window.switchDashboardTab = function(tabName) {
  currentTab = tabName;
  const tabs = ['overview', 'activities', 'users', 'interviews', 'orders', 'feedbacks', 'invites', 'audit', 'website', 'resources', 'server', 'settings'];

  tabs.forEach(t => {
    const content = document.getElementById(`tab-content-${t}`);
    if (content) content.style.display = (t === tabName) ? 'block' : 'none';
  });

  updateTailAdminChrome(tabName);
  closeMobileSidebar();

  if (tabName === 'overview') { loadDashboardStats(); loadInterviewsList(); }
  if (tabName === 'activities') refreshActiveActivitiesView();
  if (tabName === 'users') loadRecruitersDirectory();
  if (tabName === 'interviews') loadInterviewsList();
  if (tabName === 'orders') { loadOrdersDirectory(); loadAdminSubscriptionPlans(); }
  if (tabName === 'feedbacks') loadFeedbacksInbox();
  if (tabName === 'invites') loadAdminInvites();
  if (tabName === 'audit') loadAdminAuditLogs();
  if (tabName === 'website') { loadPlatformSettings(); loadAdminPages(); }
  if (tabName === 'resources') loadAdminResourcesList();
  if (tabName === 'server') loadServerDiagnostics();
  if (tabName === 'settings') loadPlatformSettings();
};

function updateLastSyncBadge() {
  const el = document.getElementById('admin-sync-time');
  if (!el) return;
  el.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
}

window.syncAllAdminData = async function() {
  loadAllDashboardData();
  updateLastSyncBadge();
  showToast('Dashboard data synced.', 'info');
};

window.resetActivityTreeFilters = function() {
  const searchEl = document.getElementById('tree-search-input');
  const stateEl = document.getElementById('tree-state-filter');
  if (searchEl) searchEl.value = '';
  if (stateEl) stateEl.value = '';
  renderActivityTree();
};

window.runGlobalAdminSearch = function() {
  const input = document.getElementById('ta-global-search');
  const box = document.getElementById('ta-global-results');
  if (!input || !box) return;
  const q = input.value.trim().toLowerCase();
  if (!q) {
    box.classList.remove('show');
    box.innerHTML = '';
    return;
  }

  const hits = [];
  if (cachedActivityTree && Array.isArray(cachedActivityTree.organizations)) {
    for (const org of cachedActivityTree.organizations) {
      if ((org.name || '').toLowerCase().includes(q) || (org.industry || '').toLowerCase().includes(q)) {
        hits.push({
          kind: 'Company',
          icon: 'bi-building',
          title: org.name || 'Organization',
          sub: `${(org.jobs || []).length} rounds · ${org.summary?.totalInterviews || 0} candidates`,
          action: () => openCompanyBoxFromOverview(org.id)
        });
      }
      for (const job of org.jobs || []) {
        if ((job.title || '').toLowerCase().includes(q) || (job.skills || '').toLowerCase().includes(q)) {
          hits.push({
            kind: 'Round',
            icon: 'bi-briefcase-fill',
            title: job.title || 'Interview Round',
            sub: `${org.name || 'Company'} · ${(job.interviews || []).length} candidates`,
            action: () => {
              expandedFolderIds.add(sanitizeFolderKey(`org_${org.id}`));
              expandedFolderIds.add(sanitizeFolderKey(`job_${job.id}`));
              switchDashboardTab('activities');
              setActivityViewMode('tree');
            }
          });
        }
      }
    }
  }

  for (const u of cachedUsers || []) {
    if ((u.full_name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q) || (u.org_name || '').toLowerCase().includes(q)) {
      hits.push({
        kind: 'Recruiter',
        icon: 'bi-person-badge',
        title: u.full_name || u.email,
        sub: `${u.org_name || 'Organization'} · ${u.approval_status || 'pending'}`,
        action: () => {
          switchDashboardTab('users');
          const su = document.getElementById('search-users-input');
          if (su) { su.value = u.email || u.full_name || ''; renderUsersTable(); }
        }
      });
    }
  }

  for (const intv of cachedInterviews || []) {
    if ((intv.candidate_name || '').toLowerCase().includes(q) || (intv.candidate_email || '').toLowerCase().includes(q) || (intv.job_title || '').toLowerCase().includes(q)) {
      hits.push({
        kind: 'Session',
        icon: 'bi-camera-video',
        title: intv.candidate_name || intv.candidate_email || 'Candidate',
        sub: `${intv.job_title || 'Role'} (${intv.org_name || 'Company'}) · ${intv.state}`,
        action: () => inspectInterview(intv.id)
      });
    }
  }

  const top = hits.slice(0, 10);
  if (top.length === 0) {
    box.innerHTML = '<div style="padding:0.75rem; font-size:0.78rem; color:var(--text-muted); text-align:center;">No matching companies, recruiters, rounds, or candidates.</div>';
  } else {
    window._globalSearchActions = top.map(h => h.action);
    box.innerHTML = top.map((h, idx) => `
      <div class="ta-search-item" onclick="executeGlobalSearchAction(${idx})">
        <div style="display:flex; align-items:center; gap:0.65rem; min-width:0;">
          <i class="bi ${h.icon}" style="color:var(--primary); font-size:0.95rem; flex-shrink:0;"></i>
          <div style="min-width:0;">
            <div style="font-size:0.8rem; font-weight:700; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(h.title)}</div>
            <div style="font-size:0.71rem; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(h.sub)}</div>
          </div>
        </div>
        <span class="badge badge-neutral" style="font-size:0.65rem; flex-shrink:0;">${h.kind}</span>
      </div>
    `).join('');
  }
  box.classList.add('show');
};

window.executeGlobalSearchAction = function(idx) {
  const fn = (window._globalSearchActions || [])[idx];
  const box = document.getElementById('ta-global-results');
  if (box) box.classList.remove('show');
  if (typeof fn === 'function') fn();
};

// Close modals / command dropdown on ESC or backdrop click; support Ctrl+K & '/' shortcuts
document.addEventListener('click', (e) => {
  const wrap = document.getElementById('ta-global-search-wrap');
  const box = document.getElementById('ta-global-results');
  if (wrap && box && !wrap.contains(e.target)) {
    box.classList.remove('show');
  }
  if (e.target && e.target.classList?.contains('modal-backdrop')) {
    e.target.classList.remove('show');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.show').forEach(m => m.classList.remove('show'));
    const box = document.getElementById('ta-global-results');
    if (box) box.classList.remove('show');
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    const gs = document.getElementById('ta-global-search');
    if (gs && adminToken) {
      e.preventDefault();
      gs.focus();
      gs.select();
    }
    return;
  }
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  const searchMap = {
    activities: 'tree-search-input',
    users: 'search-users-input',
    interviews: 'interviews-search-input',
    orders: 'orders-search-input',
    feedbacks: 'feedbacks-search-input'
  };
  const targetId = searchMap[currentTab] || 'ta-global-search';
  const target = targetId ? document.getElementById(targetId) : null;
  if (target) {
    e.preventDefault();
    target.focus();
  }
});

function loadAllDashboardData() {
  // Prioritize visible overview + activity folders/stream + live sessions first
  Promise.allSettled([
    loadDashboardStats(),
    loadActivityTree(),
    loadActivityStream(),
    loadRecruitersDirectory(),
    loadInterviewsList()
  ]);

  // Defer secondary tabs slightly so initial render and API responses stay fast
  setTimeout(() => {
    if (!adminToken) return;
    loadOrdersDirectory();
    loadFeedbacksInbox();
    loadAdminInvites();
    loadPlatformSettings();
  }, 180);
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 1: DASHBOARD STATS & METRICS
// ─────────────────────────────────────────────────────────────────────────────

function renderQuickActionsStrip(actions) {
  const el = document.getElementById('overview-quick-actions');
  if (!el) return;
  if (!Array.isArray(actions) || actions.length === 0) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'flex';
  el.innerHTML = actions.map(a => `
    <button type="button" class="quick-action-pill tone-${escapeHtml(a.tone || 'info')}" onclick="handleQuickAction('${escapeHtml(a.type || '')}')">
      <i class="bi bi-${escapeHtml(a.icon || 'lightning-fill')}"></i>
      <span>${escapeHtml(a.label || '')}</span>
      <i class="bi bi-arrow-right-short"></i>
    </button>
  `).join('');
}

window.handleQuickAction = function(type) {
  if (type === 'approval') {
    switchDashboardTab('users');
    setUsersStatusFilter('pending_approval');
  } else if (type === 'live') {
    switchDashboardTab('interviews');
    const f = document.getElementById('interviews-state-filter');
    if (f) { f.value = 'live'; renderInterviewsTable(); }
  } else if (type === 'expiring') {
    switchDashboardTab('interviews');
  } else if (type === 'feedback') {
    switchDashboardTab('feedbacks');
  } else {
    switchDashboardTab('activities');
  }
};

window.openCompanyBoxFromOverview = function(orgId) {
  if (!orgId) return;
  expandedFolderIds.add(sanitizeFolderKey(`org_${orgId}`));
  switchDashboardTab('activities');
  setActivityViewMode('tree');
};

function renderOverviewFunnel(funnel, completionRate) {
  const el = document.getElementById('overview-funnel-chart');
  const badge = document.getElementById('funnel-health-badge');
  if (!el) return;
  const f = funnel || {};
  const invited = Number(f.invited || 0);
  const attempted = Number(f.attempted || 0);
  const completed = Number(f.completed || 0);
  const live = Number(f.live || 0);
  const disqualified = Number(f.disqualified || 0);
  const pending = Number(f.pending || 0);

  if (badge) {
    badge.textContent = `${completionRate || 0}% Completion`;
    badge.className = `badge ${completionRate >= 65 ? 'badge-success' : (completionRate >= 35 ? 'badge-warning' : 'badge-info')}`;
  }

  if (invited === 0) {
    el.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem;">No candidate invitations recorded yet.</p>';
    return;
  }

  const pct = (val) => Math.max(0, Math.min(100, Math.round((val / invited) * 100)));
  const stages = [
    { label: 'Invited / Link Generated', val: invited, pct: 100, color: '#6366f1' },
    { label: 'Started / Attempted', val: attempted, pct: pct(attempted), color: '#0ea5e9' },
    { label: 'Completed & Evaluated', val: completed, pct: pct(completed), color: '#10b981' },
    { label: 'Disqualified (Integrity)', val: disqualified, pct: pct(disqualified), color: '#ef4444' }
  ];

  el.innerHTML = `
    <div class="funnel-stage-list">
      ${stages.map(st => `
        <div>
          <div class="funnel-stage-head">
            <span><strong>${escapeHtml(st.label)}</strong></span>
            <span style="color:var(--text-muted);">${st.val} <span style="font-size:0.72rem;">(${st.pct}%)</span></span>
          </div>
          <div class="funnel-bar-track">
            <div class="funnel-bar-fill" style="width:${st.pct}%; background:${st.color};"></div>
          </div>
        </div>
      `).join('')}
      <div class="timing-strip" style="margin-top:0.25rem;">
        <span class="timing-chip"><i class="bi bi-clock"></i> Pending Invite: <strong>${pending}</strong></span>
        <span class="timing-chip"><i class="bi bi-record-circle" style="color:#fbbf24;"></i> Live Now: <strong>${live}</strong></span>
      </div>
    </div>
  `;
}

function renderOverviewScoreChart(buckets) {
  const el = document.getElementById('overview-score-chart');
  if (!el) return;
  const allRanges = ['0-9', '10-19', '20-29', '30-39', '40-49', '50-59', '60-69', '70-79', '80-89', '90-100'];
  const countMap = new Map((buckets || []).map(b => [b.range, Number(b.count || 0)]));
  const values = allRanges.map(r => ({ range: r, count: countMap.get(r) || 0 }));
  const maxCount = Math.max(1, ...values.map(v => v.count));
  const totalScored = values.reduce((acc, v) => acc + v.count, 0);

  if (totalScored === 0) {
    el.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem;">No scored interviews yet. Score histogram appears once candidates complete evaluations.</p>';
    return;
  }

  el.innerHTML = `
    <div class="score-hist-chart">
      ${values.map(v => {
        const startScore = parseInt(v.range.split('-')[0], 10);
        const color = startScore >= 70 ? '#10b981' : (startScore >= 50 ? '#f59e0b' : '#ef4444');
        const barHeight = v.count > 0 ? Math.max(14, Math.round((v.count / maxCount) * 100)) : 3;
        return `
          <div class="score-hist-col" title="${v.range} score: ${v.count} candidate(s)">
            <span class="score-hist-count">${v.count > 0 ? v.count : ''}</span>
            <div class="score-hist-bar" style="height:${barHeight}%; background:${v.count > 0 ? color : 'rgba(148,163,184,0.18)'};"></div>
            <span class="score-hist-label">${escapeHtml(v.range)}</span>
          </div>
        `;
      }).join('')}
    </div>
    <div class="timing-strip" style="margin-top:0.65rem;">
      <span class="timing-chip"><span style="width:8px;height:8px;border-radius:50%;background:#10b981;display:inline-block;"></span> Top Band (&ge;70)</span>
      <span class="timing-chip"><span style="width:8px;height:8px;border-radius:50%;background:#f59e0b;display:inline-block;"></span> Review (50&ndash;69)</span>
      <span class="timing-chip"><span style="width:8px;height:8px;border-radius:50%;background:#ef4444;display:inline-block;"></span> Below 50</span>
      <span class="timing-chip">Evaluated: <strong>${totalScored}</strong></span>
    </div>
  `;
}

function renderOverviewTopCompanies(companies) {
  const el = document.getElementById('overview-top-companies');
  if (!el) return;
  if (!Array.isArray(companies) || companies.length === 0) {
    el.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem;">No active organizations recorded yet.</p>';
    return;
  }
  el.innerHTML = companies.map((c, idx) => `
    <div class="top-company-row">
      <div style="display:flex; align-items:center; gap:0.65rem; min-width:200px; flex:1;">
        <span class="badge badge-neutral" style="font-weight:700;">#${idx + 1}</span>
        <div>
          <div style="font-weight:700; font-size:0.86rem; color:var(--text);">
            ${escapeHtml(c.name || 'Company')} <span class="badge badge-primary">${escapeHtml(c.plan || 'free_trial')}</span>
            ${(c.live_count || 0) > 0 ? `<span class="badge badge-warning">${c.live_count} Live</span>` : ''}
          </div>
          <div style="font-size:0.73rem; color:var(--text-muted);">
            ${c.job_count || 0} Round(s) &middot; ${c.interview_count || 0} Candidate(s) &middot; ${c.completed_count || 0} Completed &middot; Credits Left: ${c.included_interviews ?? 0}
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" onclick="openCompanyBoxFromOverview('${sanitizeFolderKey(c.id)}')">
        <i class="bi bi-folder2-open"></i> Open Company Box
      </button>
    </div>
  `).join('');
}

async function loadDashboardStats(isSilent = false) {
  try {
    const res = await fetch(`${API_BASE}/stats`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    if (res.status === 401) {
      await verifyAdminSession();
      return;
    }
    if (!res.ok) return;

    const data = await res.json();
    if (!data.success) return;

    const s = data.stats;
    document.getElementById('kpi-total-users').textContent = s.users.total;
    document.getElementById('kpi-users-sub').textContent = `${s.users.pending} Pending Approval · ${s.users.approved} Active`;

    document.getElementById('kpi-total-orgs').textContent = s.orgs;
    document.getElementById('kpi-total-jobs').textContent = s.jobs;

    document.getElementById('kpi-total-interviews').textContent = s.interviews.total;
    document.getElementById('kpi-interviews-sub').textContent = `${s.interviews.completed} Done · ${s.interviews.inProgress} Live · ${s.interviews.disqualified} Disqualified`;

    const compRateEl = document.getElementById('kpi-completion-rate');
    if (compRateEl) compRateEl.textContent = `${s.completionRate ?? 0}%`;
    const compSubEl = document.getElementById('kpi-completion-sub');
    if (compSubEl) compSubEl.textContent = `${s.interviews.attempted ?? 0} attempted → ${s.interviews.completed} finished`;

    const avgScoreEl = document.getElementById('kpi-avg-score');
    if (avgScoreEl) avgScoreEl.textContent = (s.avgScore !== null && s.avgScore !== undefined) ? `${s.avgScore}/100` : '—';

    document.getElementById('kpi-token-cost').textContent = `₹${Math.round(s.tokens.estCostInr)}`;
    document.getElementById('kpi-tokens-sub').textContent = `${(s.tokens.inputTokens + s.tokens.outputTokens).toLocaleString()} Tokens ($${s.tokens.estCostUsd})`;

    document.getElementById('kpi-today-events').textContent = s.activitiesToday;

    renderQuickActionsStrip(s.quickActions);
    renderOverviewFunnel(s.funnel, s.completionRate);
    renderOverviewScoreChart(s.scoreDistribution);
    renderOverviewTopCompanies(s.topCompanies);

    // Badges in tabs & sidebar
    const pendingBadge = document.getElementById('pending-users-badge');
    if (pendingBadge) {
      if (s.users.pending > 0) {
        pendingBadge.textContent = `${s.users.pending} Pending`;
        pendingBadge.style.display = 'inline-block';
      } else {
        pendingBadge.style.display = 'none';
      }
    }

    const liveBadge = document.getElementById('sidebar-live-badge');
    const liveCountEl = document.getElementById('sidebar-live-count');
    if (liveBadge && liveCountEl) {
      const liveN = Number(s.interviews?.inProgress || 0);
      liveCountEl.textContent = liveN;
      liveBadge.style.display = liveN > 0 ? 'inline-flex' : 'none';
    }

    const fbBadge = document.getElementById('feedbacks-badge');
    if (fbBadge) {
      const fbCount = Number(s.feedbacks || 0);
      fbBadge.textContent = fbCount;
      fbBadge.style.display = fbCount > 0 ? 'inline-block' : 'none';
    }

    if (seatsTextEl) {
      seatsTextEl.textContent = `Active Admins: ${s.admins.occupied}`;
    }

    // Render interactive Chart.js line and bar trends
    if (s.charts && typeof Chart !== 'undefined') {
      renderOverviewCharts(s.charts);
    }

    updateLastSyncBadge();
  } catch (err) {
    if (!isSilent) console.error('Failed to load stats:', err);
  }
}

let interviewsChartInstance = null;
let activityChartInstance = null;

function renderOverviewCharts(charts) {
  try {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    const textColor = isDark ? '#94a3b8' : '#475467';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)';

    // Chart 1: Interview Volume
    const canvas1 = document.getElementById('chart-interviews-trend');
    if (canvas1) {
      if (interviewsChartInstance) interviewsChartInstance.destroy();
      interviewsChartInstance = new Chart(canvas1, {
        type: 'line',
        data: {
          labels: charts.labels,
          datasets: [{
            label: 'Interviews Started',
            data: charts.interviews,
            borderColor: '#0ea5e9',
            backgroundColor: 'rgba(14, 165, 233, 0.15)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.35,
            pointBackgroundColor: '#0ea5e9',
            pointRadius: 4,
            pointHoverRadius: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: isDark ? '#1a253b' : '#ffffff',
              titleColor: isDark ? '#ffffff' : '#101828',
              bodyColor: isDark ? '#94a3b8' : '#475467',
              borderColor: isDark ? '#243047' : '#cbd5e1',
              borderWidth: 1,
              padding: 10,
              boxPadding: 4
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor, font: { size: 11, family: 'Inter' } }
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: textColor, precision: 0, font: { size: 11, family: 'Inter' } }
            }
          }
        }
      });
    }

    // Chart 2: Recruiter Signups & Platform Activity
    const canvas2 = document.getElementById('chart-activity-trend');
    if (canvas2) {
      if (activityChartInstance) activityChartInstance.destroy();
      activityChartInstance = new Chart(canvas2, {
        type: 'bar',
        data: {
          labels: charts.labels,
          datasets: [
            {
              label: 'Recruiter Signups',
              data: charts.users,
              backgroundColor: '#8b5cf6',
              borderRadius: 6,
              barPercentage: 0.55
            },
            {
              label: 'Platform Audit Events',
              data: charts.activities,
              backgroundColor: '#10b981',
              borderRadius: 6,
              barPercentage: 0.55
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              labels: {
                color: textColor,
                boxWidth: 12,
                font: { size: 11, family: 'Inter', weight: 600 }
              }
            },
            tooltip: {
              backgroundColor: isDark ? '#1a253b' : '#ffffff',
              titleColor: isDark ? '#ffffff' : '#101828',
              bodyColor: isDark ? '#94a3b8' : '#475467',
              borderColor: isDark ? '#243047' : '#cbd5e1',
              borderWidth: 1,
              padding: 10
            }
          },
          scales: {
            x: {
              grid: { color: gridColor },
              ticks: { color: textColor, font: { size: 11, family: 'Inter' } }
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: textColor, precision: 0, font: { size: 11, family: 'Inter' } }
            }
          }
        }
      });
    }
  } catch (err) {
    console.warn('Error rendering charts:', err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 2: REAL-TIME ACTIVITY STREAM
// ─────────────────────────────────────────────────────────────────────────────

let activityViewMode = 'tree';
let cachedActivityTree = null;
const expandedFolderIds = new Set();
const loadedInterviewDetails = new Map();

function sanitizeFolderKey(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_:-]/g, '');
}

function matchesInterviewFilter(intv, filterVal) {
  if (!filterVal) return true;
  const f = String(filterVal).toLowerCase();
  const st = String(intv.state || '').toLowerCase();
  const outcome = String(intv.outcome_category || '').toLowerCase();
  if (f === 'live') return st === 'in_progress' || st === 'live';
  if (f === 'completed') return st === 'completed' || st === 'report_ready';
  if (f === 'disqualified' || f === 'created') return st === f;
  if (['selected', 'borderline', 'rejected'].includes(f)) return outcome === f;
  return st === f || outcome === f;
}

function getInterviewStateBadge(state) {
  const s = String(state || 'created').toLowerCase();
  if (s === 'completed' || s === 'report_ready') return '<span class="badge badge-success">Completed</span>';
  if (s === 'live' || s === 'in_progress') return '<span class="badge badge-warning"><i class="bi bi-record-circle"></i> Live</span>';
  if (s === 'disqualified') return '<span class="badge badge-danger">Disqualified</span>';
  return `<span class="badge badge-info">${escapeHtml(s)}</span>`;
}

function renderFolderWrapper({ id, levelClass, icon, iconBg, iconColor, titleHtml, subtitleHtml = '', chipsHtml = '', bodyHtml = '', actionsHtml = '' }) {
  const safeId = sanitizeFolderKey(id);
  const isOpen = expandedFolderIds.has(safeId);
  const chevronIcon = isOpen ? 'bi-chevron-down' : 'bi-chevron-right';
  const folderIcon = isOpen && icon === 'bi-folder-fill' ? 'bi-folder2-open' : icon;

  return `
    <div class="folder-node ${levelClass}">
      <div class="folder-header" onclick="toggleFolderNode('${safeId}')">
        <div class="folder-title-wrap">
          <i class="bi ${chevronIcon} folder-chevron"></i>
          <div class="folder-icon-badge" style="background: ${iconBg}; color: ${iconColor};">
            <i class="bi ${folderIcon}"></i>
          </div>
          <div style="min-width: 0;">
            <div style="font-size: 0.86rem; font-weight: 600; color: var(--text); display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;">
              ${titleHtml}
            </div>
            ${subtitleHtml ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 0.1rem;">${subtitleHtml}</div>` : ''}
          </div>
        </div>
        <div class="folder-meta-chips" onclick="event.stopPropagation()">
          ${chipsHtml}
          ${actionsHtml}
        </div>
      </div>
      ${isOpen ? `<div class="folder-children">${bodyHtml}</div>` : ''}
    </div>
  `;
}

window.setActivityViewMode = function(mode) {
  activityViewMode = mode === 'stream' ? 'stream' : 'tree';
  const isTree = activityViewMode === 'tree';

  const btnTree = document.getElementById('btn-view-tree');
  const btnStream = document.getElementById('btn-view-stream');
  const treeControls = document.getElementById('tree-controls-bar');
  const streamFilter = document.getElementById('filter-activity-action');
  const treeContainer = document.getElementById('activity-tree-container');
  const streamContainer = document.getElementById('full-activity-stream');

  if (btnTree) btnTree.classList.toggle('active', isTree);
  if (btnStream) btnStream.classList.toggle('active', !isTree);
  if (treeControls) treeControls.style.display = isTree ? 'flex' : 'none';
  if (streamFilter) streamFilter.style.display = isTree ? 'none' : 'inline-block';
  if (treeContainer) treeContainer.style.display = isTree ? 'flex' : 'none';
  if (streamContainer) streamContainer.style.display = isTree ? 'none' : 'flex';

  updateTailAdminChrome(currentTab);
  refreshActiveActivitiesView();
};

window.refreshActiveActivitiesView = function() {
  if (activityViewMode === 'tree') {
    loadActivityTree();
  } else {
    loadActivityStream();
  }
};

window.toggleFolderNode = function(folderId) {
  const safeId = sanitizeFolderKey(folderId);
  if (!safeId) return;

  if (expandedFolderIds.has(safeId)) {
    expandedFolderIds.delete(safeId);
  } else {
    expandedFolderIds.add(safeId);
    if (safeId.startsWith('intv_')) {
      const intvId = safeId.slice(5);
      if (intvId && !loadedInterviewDetails.has(intvId)) {
        loadInlineInterviewTranscript(intvId);
      }
    }
  }
  renderActivityTree();
};

window.toggleAllOrgFolders = function(expand) {
  expandedFolderIds.clear();
  if (expand && cachedActivityTree) {
    (cachedActivityTree.organizations || []).forEach(org => {
      expandedFolderIds.add(sanitizeFolderKey(`org_${org.id}`));
    });
    if ((cachedActivityTree.directActivities || []).length) expandedFolderIds.add('direct_org_activities');
    if ((cachedActivityTree.directOrders || []).length) expandedFolderIds.add('direct_orders');
    if ((cachedActivityTree.directFeedbacks || []).length) expandedFolderIds.add('direct_feedbacks');
  }
  renderActivityTree();
};

window.manageUserFromTree = function(userId) {
  if (!userId) return;
  if (!cachedUsers.some(u => u.id === userId) && cachedActivityTree?.organizations) {
    for (const org of cachedActivityTree.organizations) {
      const found = (org.recruiters || []).find(r => r.id === userId);
      if (found) {
        cachedUsers.push({
          ...found,
          org_name: org.name,
          plan: org.plan,
          included_interviews: org.included_interviews
        });
        break;
      }
    }
  }
  openManageUserModal(userId);
};

async function loadInlineInterviewTranscript(interviewId) {
  loadedInterviewDetails.set(interviewId, { loading: true });
  try {
    const res = await fetch(`${API_BASE}/interviews/${encodeURIComponent(interviewId)}`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) {
      loadedInterviewDetails.set(interviewId, { error: data.error || 'Could not load transcript' });
    } else {
      loadedInterviewDetails.set(interviewId, {
        loading: false,
        turns: data.turns || [],
        report: data.report || null
      });
    }
  } catch (err) {
    loadedInterviewDetails.set(interviewId, { error: err.message || 'Network error' });
  }
  if (activityViewMode === 'tree') renderActivityTree();
}

window.loadActivityTree = async function(isSilent = false) {
  const container = document.getElementById('activity-tree-container');
  try {
    const res = await fetch(`${API_BASE}/activity-tree`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    cachedActivityTree = data;
    renderActivityTree();
  } catch (err) {
    if (!isSilent && container) {
      container.innerHTML = `<p style="color:var(--danger); text-align:center; padding: 1.5rem;">Failed to load folder tree: ${escapeHtml(err.message)}</p>`;
    }
  }
};

function matchesTreeSearch(searchTerm, ...values) {
  if (!searchTerm) return true;
  return values.some(v => v && String(v).toLowerCase().includes(searchTerm));
}

function renderInterviewFolderNode(intv) {
  const folderId = `intv_${intv.id}`;
  const detailState = loadedInterviewDetails.get(intv.id);
  const proctorLogs = Array.isArray(intv.proctor_logs) ? intv.proctor_logs : [];
  const skillsList = Array.isArray(intv.skills_evaluated) ? intv.skills_evaluated : [];
  const dsa = intv.dsa_result && typeof intv.dsa_result === 'object' ? intv.dsa_result : null;

  let transcriptHtml = '';
  if (!detailState || detailState.loading) {
    transcriptHtml = `<div style="color: var(--text-muted); font-size: 0.76rem; padding: 0.4rem 0;"><i class="bi bi-hourglass-split"></i> Loading inline Q&amp;A transcript...</div>`;
  } else if (detailState.error) {
    transcriptHtml = `<div style="color: var(--danger); font-size: 0.76rem;">${escapeHtml(detailState.error)}</div>`;
  } else if (!detailState.turns?.length) {
    transcriptHtml = `<div style="color: var(--text-muted); font-size: 0.76rem;">No Q&amp;A turns recorded yet.</div>`;
  } else {
    transcriptHtml = detailState.turns.map(t => `
      <div style="border-bottom: 1px dashed var(--border); padding: 0.45rem 0;">
        <div style="font-size: 0.75rem; font-weight: 600; color: var(--primary-hover);">Q${t.turn_index}: ${escapeHtml(t.question_text || '')}</div>
        <div style="font-size: 0.76rem; color: var(--text); margin-top: 0.2rem; white-space: pre-wrap;">${escapeHtml(t.answer_text || '(No response)')}</div>
        ${t.ai_followup ? `<div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 0.15rem;"><em>AI Follow-up:</em> ${escapeHtml(t.ai_followup)}</div>` : ''}
      </div>
    `).join('');
  }

  const timelineHtml = (intv.activities || []).length
    ? intv.activities.map(a => renderActivityItem(a, true)).join('')
    : '<div style="font-size: 0.75rem; color: var(--text-muted);">No timeline events logged for this session yet.</div>';

  const bodyHtml = `
    <div class="candidate-timing-grid">
      <div class="candidate-timing-tile">
        <div class="t-label"><i class="bi bi-envelope-check"></i> Invited / Created</div>
        <div class="t-val">${formatExactClock(intv.invited_at)}</div>
      </div>
      <div class="candidate-timing-tile">
        <div class="t-label"><i class="bi bi-play-circle"></i> Started At</div>
        <div class="t-val">${formatExactClock(intv.started_at)}</div>
      </div>
      <div class="candidate-timing-tile">
        <div class="t-label"><i class="bi bi-stop-circle"></i> Ended At</div>
        <div class="t-val">${formatExactClock(intv.ended_at)}</div>
      </div>
      <div class="candidate-timing-tile">
        <div class="t-label"><i class="bi bi-stopwatch"></i> Exact Duration</div>
        <div class="t-val">${formatDurationExact(intv.duration_seconds)}${intv.link_timer_minutes ? ` <span style="color:var(--text-muted);font-weight:400;">/ ${intv.link_timer_minutes}m limit</span>` : ''}</div>
      </div>
      <div class="candidate-timing-tile">
        <div class="t-label"><i class="bi bi-calendar-x"></i> Link Expires</div>
        <div class="t-val">${formatExactClock(intv.expires_at)}</div>
      </div>
    </div>

    <div class="folder-detail-grid">
      <div class="folder-detail-card">
        <div class="folder-detail-label">Candidate &amp; Session</div>
        <div><strong>Name:</strong> ${escapeHtml(intv.candidate_name || 'N/A')}</div>
        <div><strong>Email:</strong> ${escapeHtml(intv.candidate_email || 'N/A')}</div>
        <div><strong>Phone:</strong> ${escapeHtml(intv.candidate_phone || 'N/A')}</div>
        <div><strong>Source:</strong> ${escapeHtml(intv.candidate_source || 'direct')} &middot; <strong>Channel:</strong> ${escapeHtml(intv.dispatch_channel || 'email')} (${escapeHtml(intv.dispatch_status || 'created')})</div>
        <div><strong>Consent:</strong> ${intv.consent_at ? `${formatExactClock(intv.consent_at)} (${formatTimeAgo(intv.consent_at)})` : 'Pending'}</div>
      </div>

      <div class="folder-detail-card">
        <div class="folder-detail-label">AI Evaluation &amp; Outcome</div>
        <div><strong>Score:</strong> ${intv.score !== null && intv.score !== undefined ? `${intv.score}/100` : 'Pending'} &middot; <strong>Outcome:</strong> ${getOutcomeBadgeHtml(intv.outcome_category)}</div>
        <div><strong>Verdict:</strong> ${escapeHtml(intv.verdict || intv.recommendation || 'N/A')}</div>
        <div><strong>Turns:</strong> ${intv.turns_count || 0} &middot; <strong>Tokens:</strong> ${(intv.tokens_used || 0).toLocaleString()} &middot; <strong>Cost:</strong> &#8377;${Number(intv.est_cost || 0).toFixed(2)}</div>
        ${intv.overall_summary ? `<div style="margin-top: 0.3rem; color: var(--text-muted);">${escapeHtml(intv.overall_summary)}</div>` : ''}
        ${intv.hiring_clarification ? `<div style="margin-top: 0.25rem; color: var(--text-muted);"><strong>Note:</strong> ${escapeHtml(intv.hiring_clarification)}</div>` : ''}
        ${skillsList.length ? `<div style="margin-top: 0.3rem;"><strong>Skills:</strong> ${skillsList.map(s => `<span class="badge badge-info" style="margin: 0.1rem;">${escapeHtml(typeof s === 'object' ? `${s.skill || s.name}: ${s.score ?? ''}` : s)}</span>`).join('')}</div>` : ''}
      </div>

      <div class="folder-detail-card">
        <div class="folder-detail-label">Proctoring &amp; Code Lab</div>
        <div><strong>Warnings:</strong> ${intv.proctor_warnings || 0}${intv.disqualified_reason ? ` &middot; <span style="color:var(--danger);">Disqualified: ${escapeHtml(intv.disqualified_reason)}</span>` : ''}</div>
        ${proctorLogs.length ? `<div style="margin-top: 0.25rem; color: var(--text-muted);">${proctorLogs.slice(-3).map(l => `<div>&bull; ${escapeHtml(l.type || l.reason || JSON.stringify(l))}</div>`).join('')}</div>` : '<div style="color: var(--text-muted);">No proctoring alerts.</div>'}
        ${dsa ? `<div style="margin-top: 0.35rem; padding-top: 0.35rem; border-top: 1px dashed var(--border);"><strong>DSA Result:</strong> ${escapeHtml(dsa.problem || dsa.title || 'Submitted')} (${escapeHtml(dsa.status || (dsa.passed ? 'Passed' : 'Recorded'))})</div>` : ''}
        ${intv.reviewed_by || intv.reviewer_note ? `<div style="margin-top: 0.35rem;"><strong>Reviewer (${escapeHtml(intv.reviewed_by || 'Team')}):</strong> ${escapeHtml(intv.reviewer_note || '')}</div>` : ''}
      </div>
    </div>

    ${intv.resume_text ? `
      <div class="folder-detail-card" style="margin-top: 0.6rem;">
        <div class="folder-detail-label">Candidate Resume Extract</div>
        <div style="max-height: 110px; overflow-y: auto; white-space: pre-wrap; color: var(--text-muted); font-size: 0.74rem;">${escapeHtml(intv.resume_text.slice(0, 1200))}${intv.resume_text.length > 1200 ? '...' : ''}</div>
      </div>
    ` : ''}

    <div class="folder-detail-card" style="margin-top: 0.6rem;">
      <div class="folder-detail-label">Interview Q&amp;A Transcript</div>
      <div style="max-height: 240px; overflow-y: auto;">${transcriptHtml}</div>
    </div>

    <div class="folder-detail-card" style="margin-top: 0.6rem;">
      <div class="folder-detail-label">Session Activity Timeline (${(intv.activities || []).length})</div>
      <div class="activity-feed">${timelineHtml}</div>
    </div>
  `;

  return renderFolderWrapper({
    id: folderId,
    levelClass: 'level-interview',
    icon: 'bi-person-video3',
    iconBg: 'rgba(16, 185, 129, 0.14)',
    iconColor: '#10b981',
    titleHtml: `${escapeHtml(intv.candidate_name || 'Candidate')} ${getInterviewStateBadge(intv.state)} ${getOutcomeBadgeHtml(intv.outcome_category)}`,
    subtitleHtml: `${escapeHtml(intv.candidate_email || '')} &middot; Started: ${formatExactClock(intv.started_at)} &middot; Ended: ${formatExactClock(intv.ended_at)} &middot; Duration: ${formatDurationExact(intv.duration_seconds)}`,
    chipsHtml: `
      ${intv.score !== null && intv.score !== undefined ? `<span class="badge badge-primary">Score: ${intv.score}/100</span>` : ''}
      <span class="badge badge-info">${intv.turns_count || 0} Q&amp;A</span>
      ${(intv.proctor_warnings || 0) > 0 ? `<span class="badge badge-warning">${intv.proctor_warnings} Warn</span>` : ''}
    `,
    actionsHtml: `
      <button type="button" class="btn btn-secondary btn-sm" onclick="inspectInterview('${sanitizeFolderKey(intv.id)}')">
        <i class="bi bi-arrows-fullscreen"></i> Full Modal
      </button>
    `,
    bodyHtml
  });
}

function formatExactClock(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatDurationExact(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return '—';
  const total = Math.max(0, Math.round(Number(seconds)));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function getOutcomeBadgeHtml(outcomeCategory) {
  const key = String(outcomeCategory || 'pending').toLowerCase();
  if (key === 'selected') return '<span class="badge badge-success"><i class="bi bi-check-circle-fill"></i> Successful</span>';
  if (key === 'borderline') return '<span class="badge badge-warning"><i class="bi bi-hourglass-split"></i> Review</span>';
  if (key === 'rejected') return '<span class="badge badge-danger"><i class="bi bi-x-circle-fill"></i> Rejected</span>';
  if (key === 'disqualified') return '<span class="badge badge-danger"><i class="bi bi-shield-exclamation"></i> Disqualified</span>';
  return '<span class="badge badge-info"><i class="bi bi-clock"></i> Pending</span>';
}

function renderBoxStatsRow(stats) {
  return `
    <div class="box-stat-grid">
      ${stats.map(st => `
        <div class="box-stat-pill ${st.tone ? `tone-${st.tone}` : ''}">
          <span class="stat-num">${escapeHtml(String(st.value ?? 0))}</span>
          <span class="stat-lbl">${escapeHtml(st.label)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderJobFolderNode(job, searchTerm, stateFilter, fallbackInterviewer = '') {
  const jobMatchesSelf = matchesTreeSearch(searchTerm, job.title, job.category, job.skills, job.purpose, job.created_by_name);
  const filteredInterviews = (job.interviews || []).filter(intv => {
    if (!matchesInterviewFilter(intv, stateFilter)) return false;
    if (jobMatchesSelf) return true;
    const skillsText = Array.isArray(intv.skills_evaluated) ? intv.skills_evaluated.map(s => typeof s === 'object' ? (s.skill || s.name) : s).join(' ') : '';
    return matchesTreeSearch(searchTerm, intv.candidate_name, intv.candidate_email, intv.id, intv.verdict, intv.outcome_category, intv.score, skillsText);
  });

  if (searchTerm && !jobMatchesSelf && filteredInterviews.length === 0) return '';
  if (stateFilter && filteredInterviews.length === 0) return '';

  const folderId = sanitizeFolderKey(`job_${job.id}`);
  const isOpen = expandedFolderIds.has(folderId);
  const s = job.summary || {};
  const totalCands = s.totalCandidates ?? (job.interviews || []).length;
  const attempted = s.attemptedCount ?? (job.interviews || []).filter(i => i.attempted).length;
  const successful = s.successfulCount ?? (job.interviews || []).filter(i => i.outcome_category === 'selected').length;
  const borderline = s.borderlineCount ?? (job.interviews || []).filter(i => i.outcome_category === 'borderline').length;
  const rejectedAll = (s.rejectedCount || 0) + (s.disqualifiedCount || 0);
  const avgScore = s.avgScore !== null && s.avgScore !== undefined ? `${s.avgScore}/100` : '—';
  const interviewerName = job.created_by_name || fallbackInterviewer || 'Organization Recruiter';
  const skillsStr = Array.isArray(job.skills) ? job.skills.join(', ') : (job.skills || '');

  const statsHtml = renderBoxStatsRow([
    { label: 'Candidates', value: totalCands },
    { label: 'Attempted', value: attempted, tone: 'info' },
    { label: 'Successful', value: successful, tone: 'success' },
    { label: 'Review / Rej', value: `${borderline} / ${rejectedAll}`, tone: rejectedAll > 0 ? 'danger' : (borderline > 0 ? 'warning' : '') },
    { label: 'Avg Score', value: avgScore, tone: 'info' }
  ]);

  const bodyHtml = isOpen ? `
    <div class="interview-box-body">
      <div class="folder-detail-grid" style="margin-top: 0;">
        <div class="folder-detail-card">
          <div class="folder-detail-label">Interview Round Configuration</div>
          <div><strong>Conducted / Created By:</strong> ${escapeHtml(interviewerName)}${job.created_by_email ? ` (${escapeHtml(job.created_by_email)})` : ''}</div>
          <div><strong>Level:</strong> ${escapeHtml(job.level || 'N/A')} &middot; <strong>Exp:</strong> ${escapeHtml(job.experience_required || 'N/A')}</div>
          <div><strong>Duration Limit:</strong> ${job.max_minutes || 0} mins / ${job.max_questions || 0} Qs &middot; <strong>Custom Qs:</strong> ${job.custom_questions_count || 0}</div>
          <div><strong>Cutoffs:</strong> Selected &ge; ${job.selected_threshold ?? 70}% &middot; Borderline &ge; ${job.borderline_threshold ?? 50}%</div>
        </div>
        <div class="folder-detail-card">
          <div class="folder-detail-label">Skills, Tools &amp; Round Timing</div>
          <div><strong>Skills:</strong> ${escapeHtml(skillsStr || 'Not specified')}</div>
          <div><strong>Tools:</strong> ${job.terminal_required ? 'Terminal ' : ''}${job.word_editor_required ? 'Editor ' : ''}${job.resume_required ? 'Resume ' : ''}${job.auto_submit_timer ? 'Auto-Submit' : 'Standard'}</div>
          <div><strong>Created:</strong> ${formatExactClock(job.created_at)} &middot; <strong>Last Session:</strong> ${s.lastActivityAt ? formatExactClock(s.lastActivityAt) : '—'}</div>
          ${job.purpose ? `<div style="margin-top: 0.25rem; color: var(--text-muted);">${escapeHtml(job.purpose)}</div>` : ''}
        </div>
      </div>
      <div class="section-subhead" style="margin-top: 0.25rem; margin-bottom: 0;">
        <span><i class="bi bi-people-fill"></i> Candidates in "${escapeHtml(job.title || 'Interview')}" (${filteredInterviews.length})</span>
        <span>Pending: ${s.pendingCount || 0} &middot; Live: ${s.liveCount || 0} &middot; Cost: &#8377;${Number(s.totalCostInr || 0).toFixed(2)}</span>
      </div>
      <div class="folder-tree">
        ${filteredInterviews.length
          ? filteredInterviews.map(renderInterviewFolderNode).join('')
          : '<div style="font-size: 0.76rem; color: var(--text-muted); padding: 0.35rem 0;">No candidate interviews in this round match the active filter.</div>'}
      </div>
    </div>
  ` : '';

  return `
    <div class="interview-box-card ${isOpen ? 'is-open' : ''}">
      <div class="interview-box-head" onclick="toggleFolderNode('${folderId}')">
        <div class="company-box-head-top">
          <div style="min-width: 0; flex: 1;">
            <div style="font-size: 0.92rem; font-weight: 700; color: var(--text); display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
              <i class="bi bi-briefcase-fill" style="color:#0ea5e9;"></i>
              <span>${escapeHtml(job.title || 'Untitled Interview')}</span>
              <span class="badge badge-info">${escapeHtml(job.category || 'General')}</span>
            </div>
            <div style="font-size: 0.73rem; color: var(--text-muted); margin-top: 0.18rem;">
              Taken by: <strong>${escapeHtml(interviewerName)}</strong> &middot; ${job.max_minutes || 0}m limit &middot; ${escapeHtml(job.level || 'Standard')}
            </div>
          </div>
          <span class="badge ${isOpen ? 'badge-primary' : 'badge-info'}">
            <i class="bi bi-${isOpen ? 'chevron-up' : 'box-arrow-in-right'}"></i> ${isOpen ? 'Opened' : 'Open Candidates'}
          </span>
        </div>
        ${statsHtml}
        <div class="timing-strip">
          <span class="timing-chip"><i class="bi bi-calendar-plus"></i> Created: <strong>${formatExactClock(job.created_at)}</strong></span>
          <span class="timing-chip"><i class="bi bi-clock-history"></i> Last Session: <strong>${s.lastActivityAt ? `${formatExactClock(s.lastActivityAt)} (${formatTimeAgo(s.lastActivityAt)})` : 'None yet'}</strong></span>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderRecruitersSubFolder(org, recruiters) {
  const bodyHtml = recruiters.map(rec => renderFolderWrapper({
    id: `rec_${rec.id}`,
    levelClass: 'level-job',
    icon: 'bi-person-badge-fill',
    iconBg: 'rgba(139, 92, 246, 0.15)',
    iconColor: '#8b5cf6',
    titleHtml: `${escapeHtml(rec.full_name || rec.email)} <span class="badge badge-${rec.approval_status === 'suspended' ? 'danger' : (rec.approval_status === 'pending' ? 'warning' : 'success')}">${escapeHtml(rec.approval_status || 'approved')}</span>`,
    subtitleHtml: `${escapeHtml(rec.email)}${rec.job_title ? ` &middot; ${escapeHtml(rec.job_title)}` : ''} &middot; Last login: ${rec.last_login_at ? `${formatExactClock(rec.last_login_at)} (${formatTimeAgo(rec.last_login_at)})` : 'Never'}`,
    chipsHtml: `<span class="badge badge-info">${rec.activityCount || 0} Actions</span>`,
    actionsHtml: `
      <button type="button" class="btn btn-secondary btn-sm" onclick="manageUserFromTree('${sanitizeFolderKey(rec.id)}')">
        <i class="bi bi-sliders"></i> Manage
      </button>
    `,
    bodyHtml: `
      <div class="folder-detail-card" style="margin-bottom: 0.5rem;">
        <div class="folder-detail-label">Interviewer / Recruiter Details</div>
        <div><strong>Role:</strong> ${escapeHtml(rec.role || 'recruiter')} &middot; <strong>Verified:</strong> ${rec.is_verified ? 'Yes' : 'No'} &middot; <strong>Joined:</strong> ${formatExactClock(rec.created_at)}</div>
        <div><strong>Phone:</strong> ${escapeHtml(rec.phone || 'N/A')}</div>
        ${rec.admin_notes ? `<div style="margin-top: 0.25rem; color: var(--text-muted);"><strong>Admin Notes:</strong> ${escapeHtml(rec.admin_notes)}</div>` : ''}
      </div>
      <div class="activity-feed">
        ${(rec.activities || []).length
          ? rec.activities.map(a => renderActivityItem(a, true)).join('')
          : '<div style="font-size: 0.75rem; color: var(--text-muted);">No individual actions logged yet.</div>'}
      </div>
    `
  })).join('');

  return renderFolderWrapper({
    id: `org_rec_${org.id}`,
    levelClass: 'level-sub',
    icon: 'bi-people-fill',
    iconBg: 'rgba(139, 92, 246, 0.14)',
    iconColor: '#8b5cf6',
    titleHtml: `Interviewers &amp; Team Activity Log`,
    subtitleHtml: `${recruiters.length} team member(s) managing interviews under ${escapeHtml(org.name || 'this company')}`,
    chipsHtml: `<span class="badge badge-primary">${recruiters.length} Members</span>`,
    bodyHtml
  });
}

function renderOrgFolderNode(org, searchTerm, stateFilter) {
  const orgMatchesSelf = matchesTreeSearch(searchTerm, org.name, org.website, org.industry, org.plan, org.id);
  const matchingRecruiters = (org.recruiters || []).filter(r =>
    !searchTerm || orgMatchesSelf || matchesTreeSearch(searchTerm, r.full_name, r.email, r.job_title)
  );
  const teamLabel = (org.recruiters || [])
    .map(r => r.full_name || r.email)
    .filter(Boolean)
    .slice(0, 3)
    .join(', ');

  const renderedJobs = (org.jobs || [])
    .map(job => renderJobFolderNode(job, orgMatchesSelf ? '' : searchTerm, stateFilter, teamLabel))
    .filter(Boolean);

  if (stateFilter && renderedJobs.length === 0) return '';
  if (searchTerm && !orgMatchesSelf && matchingRecruiters.length === 0 && renderedJobs.length === 0) return '';

  const folderId = sanitizeFolderKey(`org_${org.id}`);
  const isOpen = expandedFolderIds.has(folderId);
  const s = org.summary || {};

  const companyStatsHtml = renderBoxStatsRow([
    { label: 'Interviews Taken', value: s.jobCount || 0 },
    { label: 'Candidates', value: s.totalCandidates ?? s.interviewCount ?? 0 },
    { label: 'Attempted', value: s.attemptedCount ?? ((s.completedCount || 0) + (s.liveCount || 0) + (s.disqualifiedCount || 0)), tone: 'info' },
    { label: 'Successful', value: s.successfulCount || 0, tone: 'success' },
    { label: 'Avg Score', value: s.avgScore !== null && s.avgScore !== undefined ? `${s.avgScore}%` : '—', tone: 'info' }
  ]);

  const secondaryFolders = [];
  if (matchingRecruiters.length > 0) {
    secondaryFolders.push(renderRecruitersSubFolder(org, matchingRecruiters));
  }
  if ((org.activities || []).length > 0) {
    secondaryFolders.push(renderFolderWrapper({
      id: `org_acts_${org.id}`,
      levelClass: 'level-sub',
      icon: 'bi-activity',
      iconBg: 'rgba(245, 158, 11, 0.14)',
      iconColor: '#f59e0b',
      titleHtml: `Company Event Log`,
      subtitleHtml: `All chronological events triggered inside ${escapeHtml(org.name || 'this company')}`,
      chipsHtml: `<span class="badge badge-warning">${org.activities.length} Events</span>`,
      bodyHtml: `<div class="activity-feed">${org.activities.map(a => renderActivityItem(a, true)).join('')}</div>`
    }));
  }
  if ((org.orders || []).length > 0) {
    secondaryFolders.push(renderFolderWrapper({
      id: `org_orders_${org.id}`,
      levelClass: 'level-sub',
      icon: 'bi-receipt',
      iconBg: 'rgba(16, 185, 129, 0.14)',
      iconColor: '#10b981',
      titleHtml: `Billing &amp; Plan Orders`,
      subtitleHtml: `Credit purchases and Razorpay order history`,
      chipsHtml: `<span class="badge badge-success">${org.orders.length} Orders</span>`,
      bodyHtml: org.orders.map(o => `
        <div class="folder-detail-card">
          <strong>${escapeHtml(o.plan || 'Plan')}</strong> &middot; ${o.credits || 0} credits &middot; &#8377;${Number(o.amount_inr || 0).toFixed(2)} &middot;
          <span class="badge badge-${o.status === 'paid' ? 'success' : 'warning'}">${escapeHtml(o.status || 'created')}</span> &middot;
          <span style="color:var(--text-muted);">${formatExactClock(o.created_at)} (${formatTimeAgo(o.created_at)})</span>
        </div>
      `).join('')
    }));
  }
  if ((org.feedbacks || []).length > 0) {
    secondaryFolders.push(renderFolderWrapper({
      id: `org_fb_${org.id}`,
      levelClass: 'level-sub',
      icon: 'bi-chat-heart-fill',
      iconBg: 'rgba(236, 72, 153, 0.14)',
      iconColor: '#ec4899',
      titleHtml: `User Feedback`,
      subtitleHtml: `Submitted product feedback from this organization`,
      chipsHtml: `<span class="badge badge-primary">${org.feedbacks.length} Feedbacks</span>`,
      bodyHtml: org.feedbacks.map(f => `
        <div class="folder-detail-card">
          <div><strong>${escapeHtml(f.name || f.email || 'User')}</strong> ${f.rating ? `(${f.rating}/5)` : ''} &middot; <span class="badge badge-info">${escapeHtml(f.category || 'general')}</span> &middot; ${formatExactClock(f.created_at)}</div>
          <div style="margin-top: 0.25rem; color: var(--text-muted);">${escapeHtml(f.message || '')}</div>
        </div>
      `).join('')
    }));
  }

  const bodyHtml = isOpen ? `
    <div class="company-box-body">
      <div class="folder-detail-grid" style="margin-top: 0;">
        <div class="folder-detail-card">
          <div class="folder-detail-label">Company Information</div>
          <div><strong>Company:</strong> ${escapeHtml(org.name || 'Unnamed Company')} &middot; <strong>ID:</strong> <span class="code-font">${escapeHtml(org.id)}</span></div>
          <div><strong>Industry:</strong> ${escapeHtml(org.industry || 'N/A')} &middot; <strong>Size:</strong> ${escapeHtml(org.company_size || 'N/A')} &middot; <strong>Country:</strong> ${escapeHtml(org.country || 'N/A')}</div>
          <div><strong>Website:</strong> ${escapeHtml(org.website || 'N/A')}</div>
          <div><strong>Created:</strong> ${formatExactClock(org.created_at)} &middot; <strong>Last Active:</strong> ${s.lastActiveAt ? formatExactClock(s.lastActiveAt) : 'N/A'}</div>
        </div>
        <div class="folder-detail-card">
          <div class="folder-detail-label">Plan, Credits &amp; Outcomes Summary</div>
          <div><strong>Plan:</strong> ${escapeHtml(org.plan || 'free_trial')} &middot; <strong>Credits Left:</strong> ${org.included_interviews ?? 0}</div>
          <div><strong>Successful:</strong> <span style="color:#34d399;font-weight:700;">${s.successfulCount || 0}</span> &middot; <strong>Review:</strong> ${s.borderlineCount || 0} &middot; <strong>Rejected/Disq:</strong> ${(s.rejectedCount || 0) + (s.disqualifiedCount || 0)} &middot; <strong>Pending:</strong> ${s.pendingCount || 0}</div>
          <div><strong>Live Now:</strong> ${s.liveCount || 0} &middot; <strong>Tokens:</strong> ${(s.totalTokens || 0).toLocaleString()} &middot; <strong>AI Cost:</strong> &#8377;${Number(s.totalCostInr || 0).toFixed(2)}</div>
        </div>
      </div>

      ${(org.recruiters || []).length ? `
        <div>
          <div class="section-subhead">
            <span><i class="bi bi-person-check-fill"></i> Interviewers / Recruiters Taking Interviews (${org.recruiters.length})</span>
          </div>
          <div class="timing-strip">
            ${org.recruiters.map(rec => `
              <span class="timing-chip" style="padding:0.3rem 0.6rem;">
                <i class="bi bi-person-badge" style="color:#8b5cf6;"></i>
                <strong>${escapeHtml(rec.full_name || rec.email)}</strong>
                <span>(${escapeHtml(rec.job_title || rec.role || 'Recruiter')} &middot; Last login ${rec.last_login_at ? formatTimeAgo(rec.last_login_at) : 'N/A'})</span>
                <button type="button" class="btn btn-secondary btn-sm" style="padding:0.1rem 0.4rem;font-size:0.65rem;" onclick="event.stopPropagation(); manageUserFromTree('${sanitizeFolderKey(rec.id)}')">Manage</button>
              </span>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div>
        <div class="section-subhead">
          <span><i class="bi bi-grid-3x3-gap-fill" style="color:#0ea5e9;"></i> Interviews Conducted by ${escapeHtml(org.name || 'This Company')} (${renderedJobs.length} Boxes)</span>
          <span>Click any interview box below to inspect every candidate&apos;s exact timing &amp; score</span>
        </div>
        ${renderedJobs.length
          ? `<div class="interview-boxes-grid">${renderedJobs.join('')}</div>`
          : '<div class="folder-detail-card" style="color:var(--text-muted);">No interview rounds created under this company yet.</div>'}
      </div>

      ${secondaryFolders.length ? `
        <div class="folder-tree">
          ${secondaryFolders.join('')}
        </div>
      ` : ''}
    </div>
  ` : '';

  return `
    <div class="company-box-card ${isOpen ? 'is-open' : ''}">
      <div class="company-box-head" onclick="toggleFolderNode('${folderId}')">
        <div class="company-box-head-top">
          <div class="company-box-identity">
            <div class="folder-icon" style="background: rgba(99, 102, 241, 0.16); color: #818cf8; width:36px; height:36px; font-size:1.05rem;">
              <i class="bi bi-building-fill"></i>
            </div>
            <div style="min-width:0;">
              <div class="company-box-title">
                <span>${escapeHtml(org.name || 'Unnamed Company')}</span>
                <span class="badge badge-primary">${escapeHtml(org.plan || 'free_trial')}</span>
                ${(s.liveCount || 0) > 0 ? `<span class="badge badge-warning">${s.liveCount} Live</span>` : ''}
              </div>
              <div class="company-box-meta">
                ${org.industry ? `${escapeHtml(org.industry)} &middot; ` : ''}${teamLabel ? `Team: ${escapeHtml(teamLabel)}` : `${s.recruiterCount || 0} Recruiter(s)`}
              </div>
            </div>
          </div>
          <span class="badge ${isOpen ? 'badge-primary' : 'badge-info'}" style="font-size:0.74rem; padding:0.32rem 0.65rem;">
            <i class="bi bi-${isOpen ? 'chevron-up' : 'folder2-open'}"></i> ${isOpen ? 'Close Company Box' : 'Open Company Box'}
          </span>
        </div>

        ${companyStatsHtml}

        <div class="timing-strip">
          <span class="timing-chip"><i class="bi bi-clock-history"></i> Last Active: <strong>${s.lastActiveAt ? `${formatExactClock(s.lastActiveAt)} (${formatTimeAgo(s.lastActiveAt)})` : 'N/A'}</strong></span>
          <span class="timing-chip"><i class="bi bi-calendar3"></i> Joined: <strong>${formatExactClock(org.created_at)}</strong></span>
          <span class="timing-chip"><i class="bi bi-ticket-perforated"></i> Credits: <strong>${org.included_interviews ?? 0}</strong></span>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

window.renderActivityTree = function() {
  const container = document.getElementById('activity-tree-container');
  if (!container) return;
  if (!cachedActivityTree) {
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 2rem;">Loading company activity boxes...</p>';
    return;
  }

  const searchTerm = (document.getElementById('tree-search-input')?.value || '').trim().toLowerCase();
  const stateFilter = (document.getElementById('tree-state-filter')?.value || '').trim().toLowerCase();

  const orgHtml = (cachedActivityTree.organizations || [])
    .map(org => renderOrgFolderNode(org, searchTerm, stateFilter))
    .filter(Boolean);

  const directHtml = [];
  if (!stateFilter) {
    const directActs = (cachedActivityTree.directActivities || []).filter(a =>
      !searchTerm || matchesTreeSearch(searchTerm, a.action, a.actor_name, a.actor_email, JSON.stringify(a.details || ''))
    );
    if (directActs.length > 0) {
      directHtml.push(renderFolderWrapper({
        id: 'direct_org_activities',
        levelClass: 'level-org',
        icon: 'bi-globe2',
        iconBg: 'rgba(245, 158, 11, 0.15)',
        iconColor: '#f59e0b',
        titleHtml: 'Platform &amp; Unassigned Events',
        subtitleHtml: 'Global admin, waitlist, and system-level activity records',
        chipsHtml: `<span class="badge badge-warning">${directActs.length} Events</span>`,
        bodyHtml: `<div class="activity-feed">${directActs.map(a => renderActivityItem(a, true)).join('')}</div>`
      }));
    }

    const directFbs = (cachedActivityTree.directFeedbacks || cachedActivityTree.feedbacks || []).filter(f =>
      !searchTerm || matchesTreeSearch(searchTerm, f.name, f.email, f.category, f.message)
    );
    if (directFbs.length > 0) {
      directHtml.push(renderFolderWrapper({
        id: 'direct_feedbacks',
        levelClass: 'level-org',
        icon: 'bi-chat-square-quote-fill',
        iconBg: 'rgba(236, 72, 153, 0.15)',
        iconColor: '#ec4899',
        titleHtml: 'Website Feedback Folder',
        subtitleHtml: 'All user &amp; candidate experience feedback submissions',
        chipsHtml: `<span class="badge badge-primary">${directFbs.length} Submissions</span>`,
        bodyHtml: directFbs.map(f => `
          <div class="folder-detail-card">
            <div><strong>${escapeHtml(f.name || f.email || 'Anonymous')}</strong> ${f.rating ? `(${f.rating}/5)` : ''} &middot; <span class="badge badge-info">${escapeHtml(f.category || 'general')}</span> &middot; <span style="color:var(--text-muted);">${escapeHtml(f.source_page || 'website')}</span> &middot; ${formatTimeAgo(f.created_at)}</div>
            <div style="margin-top: 0.25rem; color: var(--text-muted);">${escapeHtml(f.message || '')}</div>
          </div>
        `).join('')
      }));
    }
  }

  if (orgHtml.length === 0 && directHtml.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 2rem;">No company boxes match the current search or status filter.</p>';
    return;
  }

  const parts = [];
  if (orgHtml.length > 0) {
    parts.push(`<div class="company-boxes-grid">${orgHtml.join('')}</div>`);
  }
  if (directHtml.length > 0) {
    parts.push(`<div class="folder-tree" style="margin-top: 0.85rem;">${directHtml.join('')}</div>`);
  }

  container.innerHTML = parts.join('');
};

window.loadActivityStream = async function(isSilent = false) {
  const container = document.getElementById('full-activity-stream');
  const previewContainer = document.getElementById('overview-recent-activities-list');
  const actionFilter = document.getElementById('filter-activity-action')?.value || '';

  try {
    let url = `${API_BASE}/activities?limit=40`;
    if (actionFilter) url += `&action=${encodeURIComponent(actionFilter)}`;

    const res = await fetch(url, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();

    if (!data.success) return;

    const activitiesBadge = document.getElementById('activities-badge');
    if (activitiesBadge) activitiesBadge.textContent = data.total;

    if (data.activities.length === 0) {
      if (container) container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 2rem;">No platform activities recorded yet.</p>';
      if (previewContainer) previewContainer.innerHTML = '<p style="color:var(--text-muted); font-size:0.8rem;">No events recorded yet.</p>';
      return;
    }

    const html = data.activities.map(a => renderActivityItem(a)).join('');
    if (container) container.innerHTML = html;

    // First 5 for preview on Overview Tab
    if (previewContainer) {
      previewContainer.innerHTML = data.activities.slice(0, 5).map(a => renderActivityItem(a, true)).join('');
    }
  } catch (err) {
    if (!isSilent) console.error('Failed to load activities:', err);
  }
};

function renderActivityItem(act, isCompact = false) {
  const actionStyles = {
    USER_SIGNUP: { icon: 'bi-person-plus-fill', color: '#6366f1', label: 'New Recruiter Signup' },
    USER_LOGIN: { icon: 'bi-box-arrow-in-right', color: '#3b82f6', label: 'Recruiter Login' },
    USER_VERIFIED: { icon: 'bi-patch-check-fill', color: '#10b981', label: 'Email Verified' },
    USER_PASSWORD_RESET: { icon: 'bi-key-fill', color: '#f59e0b', label: 'Password Reset' },
    COMPANY_PROFILE_UPDATED: { icon: 'bi-building', color: '#8b5cf6', label: 'Company Profile Set' },
    JOB_CREATED: { icon: 'bi-plus-square-fill', color: '#0ea5e9', label: 'Job Role Created' },
    JOB_DELETED: { icon: 'bi-trash3-fill', color: '#ef4444', label: 'Job Deleted' },
    INTERVIEW_DISPATCHED: { icon: 'bi-send-fill', color: '#10b981', label: 'Interview Invitation Sent' },
    INTERVIEW_STARTED: { icon: 'bi-play-circle-fill', color: '#f59e0b', label: 'Candidate Started Screening' },
    INTERVIEW_COMPLETED: { icon: 'bi-check-all', color: '#10b981', label: 'Interview Completed' },
    INTERVIEW_DISQUALIFIED: { icon: 'bi-shield-x', color: '#ef4444', label: 'Proctoring Disqualification' },
    FEEDBACK_SUBMITTED: { icon: 'bi-chat-heart-fill', color: '#ec4899', label: 'User Feedback Submitted' },
    SMTP_TEST_SENT: { icon: 'bi-envelope-check-fill', color: '#10b981', label: 'Test Mail Sent' },
    PLATFORM_SETTINGS_UPDATED: { icon: 'bi-sliders', color: '#6366f1', label: 'Platform Settings Updated' },
    USER_STATUS_UPDATED: { icon: 'bi-person-gear', color: '#ec4899', label: 'Admin Status Override' },
    CREDITS_ADJUSTED: { icon: 'bi-coin', color: '#eab308', label: 'Credits Modified' },
    ADMIN_REGISTERED: { icon: 'bi-shield-lock-fill', color: '#a855f7', label: 'New Superadmin Activated' },
    ADMIN_LOGIN: { icon: 'bi-shield-check', color: '#6366f1', label: 'Superadmin Logged In' },
  };

  const style = actionStyles[act.action] || { icon: 'bi-circle-fill', color: '#71717a', label: act.action };
  const timeFormatted = formatTimeAgo(act.created_at);

  let detailsText = '';
  if (act.details) {
    if (typeof act.details === 'object') {
      const parts = [];
      if (act.details.companyName) parts.push(`Company: <strong>${escapeHtml(act.details.companyName)}</strong>`);
      if (act.details.jobTitle) parts.push(`Job: <strong>${escapeHtml(act.details.jobTitle)}</strong>`);
      if (act.details.title) parts.push(`Role: <strong>${escapeHtml(act.details.title)}</strong>`);
      if (act.details.candidateEmail) parts.push(`Candidate: <strong>${escapeHtml(act.details.candidateEmail)}</strong>`);
      if (act.details.email) parts.push(`Email: <strong>${escapeHtml(act.details.email)}</strong>`);
      if (act.details.category) parts.push(`Category: <span class="badge badge-info">${escapeHtml(act.details.category)}</span>`);
      if (act.details.rating) parts.push(`Rating: <strong>${escapeHtml(act.details.rating)}/5</strong>`);
      if (act.details.sourcePage) parts.push(`Source: ${escapeHtml(act.details.sourcePage)}`);
      if (act.details.newStatus) parts.push(`Status &rarr; <span class="badge badge-primary">${escapeHtml(act.details.newStatus)}</span>`);
      if (act.details.newCredits !== undefined) parts.push(`Credits set to <strong>${act.details.newCredits}</strong>`);
      if (act.details.reason) parts.push(`<span style="color:var(--danger)">Violation: ${escapeHtml(act.details.reason)}</span>`);
      if (act.details.score !== undefined) parts.push(`Score: <strong>${act.details.score}/100</strong>`);
      if (act.ip_address) parts.push(`IP: <span class="code-font">${escapeHtml(act.ip_address)}</span>`);
      detailsText = parts.join(' &middot; ');
    } else {
      detailsText = escapeHtml(String(act.details));
    }
  }

  const actorLabel = act.actor_email 
    ? `<span style="font-weight:600; color:var(--text);">${escapeHtml(act.actor_name || act.actor_email)}</span> <span style="color:var(--text-subtle);">(${escapeHtml(act.actor_email)})</span>`
    : `<span style="color:var(--text-subtle);">Anonymous / Candidate</span>`;

  return `
    <div class="activity-item">
      <div class="activity-icon" style="background-color: ${style.color}20; color: ${style.color};">
        <i class="bi ${style.icon}"></i>
      </div>
      <div class="activity-main">
        <div class="activity-title">
          <span>${style.label}</span>
          <span style="font-weight: 400; color: var(--text-muted); font-size: 0.75rem;">&middot; ${actorLabel}</span>
        </div>
        ${detailsText ? `<div class="activity-desc">${detailsText}</div>` : ''}
      </div>
      <div class="activity-time">${timeFormatted}</div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 3: RECRUITER & USER MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

window.loadRecruitersDirectory = async function() {
  const tbody = document.getElementById('recruiters-table-body');
  try {
    const res = await fetch(`${API_BASE}/users`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    cachedUsers = data.users || [];
    renderUsersTable();

    // Render pending users list on Overview
    const pendingListEl = document.getElementById('overview-pending-users-list');
    if (pendingListEl) {
      const pending = cachedUsers.filter(u => u.approval_status === 'pending_approval');
      if (pending.length === 0) {
        pendingListEl.innerHTML = '<p style="color: var(--success); font-size: 0.8rem;"><i class="bi bi-check-circle-fill"></i> All recruiter accounts are reviewed and approved.</p>';
      } else {
        pendingListEl.innerHTML = pending.map(u => `
          <div style="display: flex; align-items: center; justify-content: space-between; padding: 0.6rem 0; border-bottom: 1px solid var(--border);">
            <div>
              <strong style="display:block; font-size:0.82rem;">${escapeHtml(u.full_name || 'Recruiter')}</strong>
              <span style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(u.email)} &middot; ${escapeHtml(u.org_name || 'No Org')}</span>
            </div>
            <button class="btn btn-success btn-sm" onclick="quickUpdateUserStatus('${u.id}', 'approved')">
              <i class="bi bi-check2"></i> Approve
            </button>
          </div>
        `).join('');
      }
    }
  } catch (err) {
    console.error('Failed to load recruiters:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger); padding:2rem; text-align:center;">Failed to load recruiters: ${err.message}</td></tr>`;
  }
};

let selectedUserIds = new Set();
let pendingConfirmedAction = null;

window.toggleSelectAllUsers = function(checked) {
  const visibleCheckboxes = document.querySelectorAll('.user-select-chk');
  visibleCheckboxes.forEach(chk => {
    chk.checked = checked;
    if (checked) {
      selectedUserIds.add(chk.value);
    } else {
      selectedUserIds.delete(chk.value);
    }
  });
  updateBulkBarUi();
};

window.toggleUserSelect = function(userId, checked) {
  if (checked) {
    selectedUserIds.add(userId);
  } else {
    selectedUserIds.delete(userId);
  }
  const allCount = document.querySelectorAll('.user-select-chk').length;
  const selectAllChk = document.getElementById('users-select-all');
  if (selectAllChk) {
    selectAllChk.checked = (selectedUserIds.size > 0 && selectedUserIds.size === allCount);
  }
  updateBulkBarUi();
};

window.deselectAllUsers = function() {
  selectedUserIds.clear();
  const selectAllChk = document.getElementById('users-select-all');
  if (selectAllChk) selectAllChk.checked = false;
  document.querySelectorAll('.user-select-chk').forEach(chk => chk.checked = false);
  updateBulkBarUi();
};

function updateBulkBarUi() {
  const bar = document.getElementById('users-bulk-bar');
  const countBadge = document.getElementById('bulk-selected-count');
  if (!bar || !countBadge) return;

  if (selectedUserIds.size > 0) {
    bar.style.display = 'flex';
    countBadge.textContent = `${selectedUserIds.size} Selected`;
  } else {
    bar.style.display = 'none';
  }
}

// Danger Zone Confirmation Dialog
window.showConfirmDialog = function({ title, message, subtext = '', btnText = 'Proceed & Confirm', onConfirm }) {
  document.getElementById('confirm-modal-title').innerHTML = `<i class="bi bi-exclamation-triangle-fill"></i> ${escapeHtml(title)}`;
  document.getElementById('confirm-modal-message').innerHTML = message;
  document.getElementById('confirm-modal-subtext').innerHTML = subtext;
  const btn = document.getElementById('confirm-modal-btn-execute');
  if (btn) btn.innerHTML = `<i class="bi bi-trash3-fill"></i> ${escapeHtml(btnText)}`;

  pendingConfirmedAction = onConfirm;
  document.getElementById('modal-confirm-action').classList.add('show');
};

window.closeConfirmModal = function() {
  pendingConfirmedAction = null;
  document.getElementById('modal-confirm-action').classList.remove('show');
};

window.executeConfirmedAction = async function() {
  if (typeof pendingConfirmedAction === 'function') {
    const fn = pendingConfirmedAction;
    closeConfirmModal();
    await fn();
  } else {
    closeConfirmModal();
  }
};

window.confirmDeleteUser = function(userId, userEmail) {
  showConfirmDialog({
    title: 'Delete Recruiter Account',
    message: `Are you sure you want to permanently delete recruiter <strong style="color:var(--danger);">${escapeHtml(userEmail)}</strong>?`,
    subtext: 'This action is irreversible. The account, associated organization access, and active sessions will be deleted.',
    btnText: 'Delete Recruiter Permanently',
    onConfirm: async () => {
      try {
        const res = await fetch(`${API_BASE}/users/${userId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to delete user');

        showToast(data.message || 'User deleted successfully', 'success');
        selectedUserIds.delete(userId);
        loadRecruitersDirectory();
        loadDashboardStats(true);
        loadActivityStream(true);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    }
  });
};

window.executeBulkUserAction = function(action) {
  if (selectedUserIds.size === 0) {
    showToast('No recruiters selected.', 'warning');
    return;
  }
  const count = selectedUserIds.size;
  const ids = Array.from(selectedUserIds);

  let title = 'Bulk Operation';
  let message = `Are you sure you want to <strong>${action.toUpperCase()}</strong> ${count} selected recruiter accounts?`;
  let subtext = `Target: ${count} recruiter profile(s).`;
  let btnText = `Bulk ${action.toUpperCase()}`;

  if (action === 'delete') {
    title = 'Confirm Bulk Recruiter Deletion';
    message = `Are you sure you want to permanently <strong>DELETE ${count} recruiter accounts</strong>?`;
    subtext = 'WARNING: All selected recruiter profiles will be deleted from the database. This action cannot be undone.';
    btnText = `Delete ${count} Recruiters`;
  }

  showConfirmDialog({
    title,
    message,
    subtext,
    btnText,
    onConfirm: async () => {
      try {
        const res = await fetch(`${API_BASE}/users/bulk`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${adminToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ action, userIds: ids })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Bulk operation failed');

        showToast(data.message, 'success');
        deselectAllUsers();
        loadRecruitersDirectory();
        loadDashboardStats(true);
        loadActivityStream(true);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    }
  });
};

let usersStatusFilter = '';

window.setUsersStatusFilter = function(status) {
  usersStatusFilter = status || '';
  document.querySelectorAll('#users-status-chips .filter-chip').forEach(btn => {
    btn.classList.toggle('active', (btn.getAttribute('data-status') || '') === usersStatusFilter);
  });
  renderUsersTable();
};

window.renderUsersTable = function() {
  const tbody = document.getElementById('recruiters-table-body');
  if (!tbody) return;

  const counts = {
    all: cachedUsers.length,
    pending_approval: cachedUsers.filter(u => u.approval_status === 'pending_approval').length,
    approved: cachedUsers.filter(u => u.approval_status === 'approved').length,
    suspended: cachedUsers.filter(u => u.approval_status === 'suspended').length
  };
  document.querySelectorAll('#users-status-chips .filter-chip').forEach(btn => {
    const st = btn.getAttribute('data-status') || '';
    if (st === '') btn.textContent = `All (${counts.all})`;
    else if (st === 'pending_approval') btn.textContent = `Pending (${counts.pending_approval})`;
    else if (st === 'approved') btn.textContent = `Approved (${counts.approved})`;
    else if (st === 'suspended') btn.textContent = `Suspended (${counts.suspended})`;
  });

  const filter = (document.getElementById('search-users-input')?.value || '').toLowerCase().trim();

  let list = cachedUsers;
  if (usersStatusFilter) {
    list = list.filter(u => (u.approval_status || '') === usersStatusFilter);
  }
  if (filter) {
    list = list.filter(u => 
      (u.full_name && u.full_name.toLowerCase().includes(filter)) ||
      (u.email && u.email.toLowerCase().includes(filter)) ||
      (u.org_name && u.org_name.toLowerCase().includes(filter)) ||
      (u.approval_status && u.approval_status.toLowerCase().includes(filter))
    );
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--text-muted);">No recruiters match the search filter.</td></tr>`;
    updateBulkBarUi();
    return;
  }

  tbody.innerHTML = list.map(u => {
    let statusBadge = '<span class="badge badge-success">Approved</span>';
    if (u.approval_status === 'pending_approval') {
      statusBadge = '<span class="badge badge-warning">Pending Review</span>';
    } else if (u.approval_status === 'suspended') {
      statusBadge = '<span class="badge badge-danger">Suspended</span>';
    } else if (u.approval_status === 'rejected') {
      statusBadge = '<span class="badge badge-neutral">Rejected</span>';
    }

    const lastLogin = u.last_login_at ? formatTimeAgo(u.last_login_at) : 'Never';
    const isChecked = selectedUserIds.has(u.id);

    return `
      <tr>
        <td style="text-align: center;">
          <input type="checkbox" class="user-select-chk" value="${u.id}" ${isChecked ? 'checked' : ''} onchange="toggleUserSelect('${u.id}', this.checked)" style="cursor: pointer; width: 16px; height: 16px;">
        </td>
        <td>
          <strong style="color:var(--text); display:block;">${escapeHtml(u.full_name || 'Hiring Manager')}</strong>
          <span style="font-size:0.75rem; color:var(--text-muted); font-family:var(--mono);">${escapeHtml(u.email)}</span>
          ${u.phone ? `<div style="font-size:0.7rem; color:var(--text-subtle);"><i class="bi bi-telephone"></i> ${escapeHtml(u.phone)}</div>` : ''}
        </td>
        <td>
          <strong style="display:block;">${escapeHtml(u.org_name || 'My Organization')}</strong>
          <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(u.org_industry || 'Tech')} &middot; ${escapeHtml(u.org_country || 'India')}</span>
        </td>
        <td>${statusBadge}</td>
        <td>
          <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
            <strong style="color:var(--primary); font-size:0.95rem;">${u.org_credits || 0} Credits</strong>
            <span class="badge badge-primary" style="font-size:0.62rem; text-transform:uppercase;">${escapeHtml(u.org_plan || 'free_trial')}</span>
          </div>
          <div style="font-size:0.72rem; color:var(--success); font-weight:700; margin-top:0.2rem;">
            <i class="bi bi-cash-stack"></i> $${parseFloat(u.total_spent_usd || 0).toFixed(2)} (${u.paid_orders || 0} paid)
          </div>
          ${u.latest_order_status && u.latest_order_status !== 'paid' ? `
            <div style="font-size:0.68rem; color:var(--warning); margin-top:0.15rem; font-weight:600;">
              <i class="bi bi-hourglass-split"></i> Order: ${escapeHtml(u.latest_order_status.toUpperCase())}
            </div>
          ` : ''}
        </td>
        <td>
          <span style="font-size:0.8rem;">${u.total_jobs || 0} Jobs</span>
          <span style="font-size:0.72rem; color:var(--text-muted); display:block;">${u.total_interviews || 0} Interviews</span>
        </td>
        <td style="font-size:0.75rem; color:var(--text-muted); font-family:var(--mono);">${lastLogin}</td>
        <td style="text-align: right;">
          <div style="display:inline-flex; gap:0.35rem; align-items:center;">
            ${u.approval_status !== 'approved' ? `
              <button class="btn btn-success btn-sm" title="Approve Recruiter" onclick="quickUpdateUserStatus('${u.id}', 'approved')">
                <i class="bi bi-check2"></i> Approve
              </button>
            ` : `
              <button class="btn btn-secondary btn-sm" title="Suspend Recruiter" onclick="quickUpdateUserStatus('${u.id}', 'suspended')" style="color:var(--warning);">
                <i class="bi bi-slash-circle"></i> Suspend
              </button>
            `}
            <button class="btn btn-secondary btn-sm" title="Edit Profile & Adjust Credits" onclick="openManageUserModal('${u.id}')">
              <i class="bi bi-sliders2"></i> Edit
            </button>
            <button class="btn btn-secondary btn-sm" title="Delete Recruiter Permanently" onclick="confirmDeleteUser('${u.id}', '${escapeHtml(u.email)}')" style="color:var(--danger); border-color: rgba(239, 68, 68, 0.3);">
              <i class="bi bi-trash3"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  updateBulkBarUi();
};

window.quickUpdateUserStatus = async function(userId, status) {
  try {
    const res = await fetch(`${API_BASE}/users/${userId}/status`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update status');

    showToast(data.message, 'success');
    loadRecruitersDirectory();
    loadDashboardStats(true);
    loadActivityStream(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.openManageUserModal = function(userId) {
  const user = cachedUsers.find(u => u.id === userId);
  if (!user) return;

  document.getElementById('manage-user-id').value = user.id;
  document.getElementById('manage-user-email').textContent = user.email;
  document.getElementById('manage-user-org').textContent = user.org_name || 'Organization';
  document.getElementById('manage-user-status-select').value = user.approval_status || 'approved';
  document.getElementById('manage-user-notes').value = user.admin_notes || '';
  document.getElementById('manage-user-set-credits').value = user.org_credits || 10;
  document.getElementById('manage-user-plan-select').value = user.org_plan || 'free_trial';

  document.getElementById('modal-manage-user').classList.add('show');
};

window.closeManageUserModal = function() {
  document.getElementById('modal-manage-user').classList.remove('show');
};

window.quickAddCredits = function(delta) {
  const input = document.getElementById('manage-user-set-credits');
  const current = parseInt(input.value || '0', 10);
  input.value = current + delta;
};

window.submitUserManagement = async function() {
  const userId = document.getElementById('manage-user-id').value;
  const status = document.getElementById('manage-user-status-select').value;
  const notes = document.getElementById('manage-user-notes').value.trim();
  const setCredits = document.getElementById('manage-user-set-credits').value;
  const plan = document.getElementById('manage-user-plan-select').value;

  try {
    // 1. Update status
    await fetch(`${API_BASE}/users/${userId}/status`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status, notes })
    });

    // 2. Update credits and plan
    await fetch(`${API_BASE}/users/${userId}/credits`, {
      method: 'PUT',
      headers: { 
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ setCredits, plan })
    });

    showToast('Recruiter profile, credits, and status updated!', 'success');
    closeManageUserModal();
    loadRecruitersDirectory();
    loadDashboardStats(true);
    loadActivityStream(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// TAB 4: GLOBAL CANDIDATE INTERVIEWS OVERSIGHT
// ─────────────────────────────────────────────────────────────────────────────

window.loadInterviewsList = async function() {
  const tbody = document.getElementById('interviews-table-body');
  try {
    const res = await fetch(`${API_BASE}/interviews`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    cachedInterviews = data.interviews || [];
    renderInterviewsTable();
    renderOverviewLiveSessions();
  } catch (err) {
    console.error('Failed to load interviews:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger); padding:2rem; text-align:center;">Failed to load interviews: ${err.message}</td></tr>`;
  }
};

function renderOverviewLiveSessions() {
  const listEl = document.getElementById('overview-live-sessions-list');
  const badgeEl = document.getElementById('overview-live-count-badge');
  if (!listEl) return;

  const liveSessions = (cachedInterviews || []).filter(i => i.state === 'in_progress');
  if (badgeEl) {
    badgeEl.textContent = `${liveSessions.length} Active`;
    badgeEl.className = `badge ${liveSessions.length > 0 ? 'badge-success' : 'badge-neutral'}`;
  }

  if (liveSessions.length === 0) {
    listEl.innerHTML = '<p style="color: var(--text-muted); font-size: 0.8rem; margin: 0;">No live interviews right now &mdash; monitoring every 15s.</p>';
    return;
  }

  listEl.innerHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:0.75rem;">` +
    liveSessions.slice(0, 6).map(s => {
      const warns = Number(s.proctor_warnings || 0);
      return `
        <div style="padding:0.8rem 0.95rem; border:1px solid var(--border); border-radius:10px; background:var(--surface-elevated); display:flex; justify-content:space-between; align-items:center; gap:0.75rem;">
          <div style="min-width:0;">
            <div style="font-size:0.84rem; font-weight:700; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              <span class="live-dot" style="margin-right:0.35rem;"></span>${escapeHtml(s.candidate_name || s.candidate_email || 'Candidate')}
            </div>
            <div style="font-size:0.73rem; color:var(--text-muted); margin-top:0.15rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${escapeHtml(s.job_title || 'Screening')} &middot; ${escapeHtml(s.org_name || 'Organization')}
            </div>
            <div style="font-size:0.7rem; color:var(--text-subtle); margin-top:0.2rem;">
              Started ${formatExactClock(s.started_at)} &middot; Turns: ${s.turns_count || 0} &middot;
              <span style="color:${warns > 0 ? 'var(--danger)' : 'var(--success)'}; font-weight:600;">${warns} warn(s)</span>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="inspectInterview('${s.id}')">
            <i class="bi bi-eye"></i> Inspect
          </button>
        </div>
      `;
    }).join('') +
  `</div>`;
}

function downloadCsvFile(filename, headers, rows) {
  const csvEscape = (v) => {
    const str = String(v ?? '').replace(/\r?\n/g, ' ');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(csvEscape).join(','), ...rows.map(r => r.map(csvEscape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

window.exportActivityTreeCsv = function() {
  if (!cachedActivityTree || !Array.isArray(cachedActivityTree.organizations)) {
    showToast('Activity boxes are still loading.', 'warning');
    return;
  }
  const headers = ['Company', 'Plan', 'Recruiter/Created By', 'Interview Round', 'Candidate Name', 'Candidate Email', 'State', 'Outcome', 'Score', 'Duration (s)', 'Invited At', 'Started At', 'Ended At', 'Warnings'];
  const rows = [];
  for (const org of cachedActivityTree.organizations) {
    for (const job of org.jobs || []) {
      if ((job.interviews || []).length === 0) {
        rows.push([org.name, org.plan, job.created_by_name || '', job.title, '', '', 'no_candidates', '', '', '', job.created_at || '', '', '', '']);
      } else {
        for (const intv of job.interviews) {
          rows.push([
            org.name || '', org.plan || '', job.created_by_name || '', job.title || '',
            intv.candidate_name || '', intv.candidate_email || '', intv.state || '',
            intv.outcome_category || '', intv.score ?? '', intv.duration_seconds ?? '',
            intv.invited_at || '', intv.started_at || '', intv.ended_at || '', intv.proctor_warnings || 0
          ]);
        }
      }
    }
  }
  downloadCsvFile(`roundone-company-activity-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  showToast(`Exported ${rows.length} record(s) to CSV.`, 'success');
};

function getFilteredGlobalInterviews() {
  const searchTerm = (document.getElementById('interviews-search-input')?.value || '').trim().toLowerCase();
  const stateFilter = (document.getElementById('interviews-state-filter')?.value || '').trim().toLowerCase();
  const tierFilter = (document.getElementById('interviews-tier-filter')?.value || '').trim().toLowerCase();

  return cachedInterviews.filter(i => {
    if (stateFilter && !matchesInterviewFilter(i, stateFilter)) return false;
    if (tierFilter) {
      const hasScore = i.score !== null && i.score !== undefined;
      if (tierFilter === 'pending' && hasScore) return false;
      if (tierFilter === 'top' && (!hasScore || i.score < 70)) return false;
      if (tierFilter === 'mid' && (!hasScore || i.score < 50 || i.score >= 70)) return false;
      if (tierFilter === 'low' && (!hasScore || i.score >= 50)) return false;
    }
    if (searchTerm) {
      return matchesTreeSearch(searchTerm, i.candidate_name, i.candidate_email, i.job_title, i.job_skills, i.org_name, i.id, i.verdict);
    }
    return true;
  });
}

window.exportGlobalInterviewsCsv = function() {
  const list = getFilteredGlobalInterviews();
  const headers = ['ID', 'Candidate', 'Email', 'Company', 'Job Role', 'State', 'Score', 'Verdict', 'Proctor Warnings', 'Turns', 'Started At', 'Expires At'];
  const rows = list.map(i => [
    i.id, i.candidate_name || '', i.candidate_email || '', i.org_name || '', i.job_title || '',
    i.state || '', i.score ?? '', i.verdict || '', i.proctor_warnings || 0, i.turns_count || 0,
    i.started_at || '', i.expires_at || ''
  ]);
  downloadCsvFile(`roundone-interviews-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  showToast(`Exported ${rows.length} interview session(s) to CSV.`, 'success');
};

function renderInterviewsTable() {
  const tbody = document.getElementById('interviews-table-body');
  if (!tbody) return;

  const filtered = getFilteredGlobalInterviews();
  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--text-muted);">No candidate screening interviews match the active filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(i => {
    let stateBadge = '<span class="badge badge-neutral">Created</span>';
    if (i.state === 'in_progress') stateBadge = '<span class="badge badge-warning"><i class="bi bi-record-circle"></i> Live</span>';
    else if (i.state === 'completed' || i.state === 'report_ready') stateBadge = '<span class="badge badge-success"><i class="bi bi-check2"></i> Finished</span>';
    else if (i.state === 'disqualified') stateBadge = '<span class="badge badge-danger"><i class="bi bi-x-octagon"></i> Disqualified</span>';

    const scoreDisplay = i.score !== null && i.score !== undefined
      ? `<strong style="color:${i.score >= 70 ? 'var(--success)' : (i.score < 50 ? 'var(--danger)' : 'var(--warning)')}; font-size:0.95rem;">${i.score}/100</strong>`
      : `<span style="color:var(--text-subtle);">Pending</span>`;

    const proctorBadge = i.proctor_warnings > 0
      ? `<span class="badge badge-danger" title="${escapeHtml(i.disqualified_reason || 'Proctor Breach')}">${i.proctor_warnings} Warn</span>`
      : `<span class="badge badge-neutral">Clean</span>`;

    const dateStr = i.started_at ? `${formatExactClock(i.started_at)} (${formatTimeAgo(i.started_at)})` : (i.expires_at ? `Exp: ${formatExactClock(i.expires_at)}` : 'Recently');

    return `
      <tr>
        <td>
          <strong style="color:var(--text); display:block;">${escapeHtml(i.candidate_name || 'Candidate')}</strong>
          <span style="font-size:0.75rem; color:var(--text-muted); font-family:var(--mono);">${escapeHtml(i.candidate_email || '')}</span>
          ${i.candidate_phone ? `<div style="font-size:0.7rem; color:var(--text-subtle);"><i class="bi bi-whatsapp"></i> ${escapeHtml(i.candidate_phone)}</div>` : ''}
        </td>
        <td>
          <strong style="display:block;">${escapeHtml(i.job_title || 'Software Role')}</strong>
          <span style="font-size:0.72rem; color:var(--text-subtle);">${escapeHtml(i.job_skills || '')}</span>
        </td>
        <td>
          <span style="font-weight:600;">${escapeHtml(i.org_name || 'Company')}</span>
        </td>
        <td>${stateBadge}</td>
        <td>
          <div>${scoreDisplay} &middot; ${proctorBadge}</div>
          <span style="font-size:0.7rem; color:var(--text-subtle);">${i.turns_count || 0} Turns</span>
        </td>
        <td style="font-size:0.73rem; color:var(--text-muted); font-family:var(--mono);">${dateStr}</td>
        <td style="text-align: right;">
          <button class="btn btn-primary btn-sm" onclick="inspectInterview('${sanitizeFolderKey(i.id)}')">
            <i class="bi bi-search"></i> Inspect Session
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

let activeInspectedPayload = null;

window.downloadInspectedSessionJson = function() {
  if (!activeInspectedPayload) return;
  const blob = new Blob([JSON.stringify(activeInspectedPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `roundone-session-${sanitizeFolderKey(activeInspectedPayload.interview?.id || 'report')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

window.filterInspectModalTranscript = function() {
  const q = (document.getElementById('inspect-transcript-search')?.value || '').trim().toLowerCase();
  const nodes = document.querySelectorAll('#inspect-turns-list .inspect-turn-item');
  nodes.forEach(n => {
    const txt = (n.textContent || '').toLowerCase();
    n.style.display = (!q || txt.includes(q)) ? 'block' : 'none';
  });
};

window.inspectInterview = async function(interviewId) {
  const modal = document.getElementById('modal-inspect-interview');
  const body = document.getElementById('inspect-body');
  modal.classList.add('show');
  body.innerHTML = '<p style="text-align:center; padding:2rem; color:var(--text-muted);"><i class="bi bi-arrow-repeat spin"></i> Loading interview transcript, competencies and proctor audit logs...</p>';

  try {
    const res = await fetch(`${API_BASE}/interviews/${interviewId}`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to inspect interview');

    activeInspectedPayload = data;
    const intv = data.interview;
    const turns = data.turns || [];
    const report = data.report || null;

    let durationSec = null;
    if (intv.started_at && intv.ended_at) {
      const diff = Math.round((new Date(intv.ended_at) - new Date(intv.started_at)) / 1000);
      if (Number.isFinite(diff) && diff >= 0) durationSec = diff;
    }

    let proctorLogs = [];
    try { proctorLogs = intv.proctor_logs ? (typeof intv.proctor_logs === 'string' ? JSON.parse(intv.proctor_logs) : intv.proctor_logs) : []; } catch {}
    let dsaResult = null;
    try { dsaResult = intv.dsa_result ? (typeof intv.dsa_result === 'string' ? JSON.parse(intv.dsa_result) : intv.dsa_result) : null; } catch {}

    let turnsHtml = '';
    if (turns.length === 0) {
      turnsHtml = '<p style="color:var(--text-muted); font-size:0.8rem;">No transcript recorded for this session yet.</p>';
    } else {
      turnsHtml = turns.map(t => `
        <div class="inspect-turn-item" style="padding: 0.75rem; border-radius: 8px; margin-bottom: 0.6rem; background-color: ${t.role === 'ai' ? 'var(--surface-elevated)' : (t.role === 'candidate' ? 'rgba(99, 102, 241, 0.08)' : 'rgba(239, 68, 68, 0.08)')}; border: 1px solid var(--border);">
          <div style="display:flex; justify-content:space-between; margin-bottom:0.3rem;">
            <strong style="text-transform:uppercase; font-size:0.7rem; color:${t.role === 'ai' ? 'var(--primary)' : (t.role === 'candidate' ? 'var(--success)' : 'var(--danger)')};">
              Turn ${t.idx}: ${escapeHtml(t.role)} ${t.skill ? `&middot; ${escapeHtml(t.skill)}` : ''}
            </strong>
            <span style="font-size:0.7rem; color:var(--text-subtle); font-family:var(--mono);">${formatExactClock(t.created_at)}</span>
          </div>
          <div style="font-size:0.8rem; line-height:1.45; color:var(--text); white-space:pre-wrap;">${escapeHtml(t.text)}</div>
        </div>
      `).join('');
    }

    const skillsBreakdown = Array.isArray(report?.skill_breakdown) ? report.skill_breakdown : (Array.isArray(report?.skills) ? report.skills : []);
    const skillsBarsHtml = skillsBreakdown.length ? `
      <div style="margin-top:0.85rem;">
        <div class="folder-detail-label" style="margin-bottom:0.45rem;">Competency Scorecards (HireVue Style)</div>
        ${skillsBreakdown.map(sk => {
          const name = typeof sk === 'object' ? (sk.skill || sk.name || 'Skill') : String(sk);
          const sc = typeof sk === 'object' && typeof sk.score === 'number' ? sk.score : null;
          const pct = sc !== null ? Math.min(100, Math.max(0, sc <= 10 ? sc * 10 : sc)) : 0;
          const color = pct >= 70 ? '#10b981' : (pct >= 50 ? '#f59e0b' : '#ef4444');
          return `
            <div class="modal-skill-bar-row">
              <div style="display:flex; justify-content:space-between; font-size:0.75rem;">
                <span><strong>${escapeHtml(name)}</strong></span>
                <span style="color:var(--text-muted);">${sc !== null ? `${sc}/100` : 'Evaluated'}</span>
              </div>
              ${sc !== null ? `<div class="modal-skill-track"><div class="modal-skill-fill" style="width:${pct}%; background:${color};"></div></div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    let reportHtml = '';
    if (report) {
      reportHtml = `
        <div style="margin-top: 1.15rem; padding: 1rem; background-color: var(--surface-elevated); border-radius: 10px; border: 1px solid var(--border);">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:0.75rem; flex-wrap:wrap; gap:0.5rem;">
            <h4 style="font-size:0.9rem; font-weight:700;"><i class="bi bi-file-earmark-text"></i> Evidence-Backed AI Evaluation Report</h4>
            <span class="badge ${report.overall_score >= 70 ? 'badge-success' : (report.overall_score < 50 ? 'badge-danger' : 'badge-warning')}">
              ${escapeHtml(report.candidate_verdict || report.recommendation || 'EVALUATED')} &middot; Score: ${report.overall_score ?? 0}/100
            </span>
          </div>
          <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:0.65rem;">${escapeHtml(report.overall_summary || '')}</p>
          ${report.hiring_clarification ? `<div style="font-size:0.78rem; padding:0.5rem 0.75rem; background:rgba(99, 102, 241, 0.1); border-left:3px solid var(--primary); border-radius:4px; margin-bottom:0.65rem;">${escapeHtml(report.hiring_clarification)}</div>` : ''}
          ${skillsBarsHtml}
        </div>
      `;
    }

    const integrityHtml = (Array.isArray(proctorLogs) && proctorLogs.length) || dsaResult ? `
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:0.75rem; margin-bottom:1rem;">
        ${Array.isArray(proctorLogs) && proctorLogs.length ? `
          <div class="folder-detail-card">
            <div class="folder-detail-label"><i class="bi bi-shield-exclamation"></i> Proctoring &amp; Integrity Signals (${proctorLogs.length})</div>
            <div style="max-height:120px; overflow-y:auto; font-size:0.74rem; color:var(--text-muted);">
              ${proctorLogs.map(l => `<div>&bull; ${escapeHtml(l.type || l.event || l.reason || JSON.stringify(l))} ${l.ts || l.timestamp ? `<span style="color:var(--text-subtle);">(${formatExactClock(l.ts || l.timestamp)})</span>` : ''}</div>`).join('')}
            </div>
          </div>
        ` : ''}
        ${dsaResult ? `
          <div class="folder-detail-card">
            <div class="folder-detail-label"><i class="bi bi-code-slash"></i> Technical / DSA Submission</div>
            <div style="font-size:0.76rem;"><strong>Problem:</strong> ${escapeHtml(dsaResult.problem || dsaResult.title || 'Coding Task')} &middot; <strong>Status:</strong> ${escapeHtml(dsaResult.status || (dsaResult.passed ? 'Passed' : 'Submitted'))}</div>
            ${dsaResult.code ? `<pre class="code-box" style="max-height:110px; overflow:auto; margin-top:0.35rem;">${escapeHtml(String(dsaResult.code).slice(0, 600))}</pre>` : ''}
          </div>
        ` : ''}
      </div>
    ` : '';

    body.innerHTML = `
      <div style="margin-bottom: 1rem; padding-bottom: 0.9rem; border-bottom: 1px solid var(--border); display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; flex-wrap:wrap;">
        <div>
          <h3 style="font-size: 1.15rem; font-weight:800; color:var(--text); margin-bottom:0.25rem;">
            ${escapeHtml(intv.candidate_name || 'Candidate')} &mdash; ${escapeHtml(intv.job_title)}
          </h3>
          <p style="font-size:0.78rem; color:var(--text-muted);">
            Company: <strong>${escapeHtml(intv.org_name)}</strong> &middot; Email: <strong>${escapeHtml(intv.candidate_email)}</strong>
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" onclick="downloadInspectedSessionJson()">
          <i class="bi bi-filetype-json"></i> Export Session JSON
        </button>
      </div>

      <div class="candidate-timing-grid">
        <div class="candidate-timing-tile">
          <div class="t-label">Session State</div>
          <div class="t-val">${escapeHtml(intv.state)}</div>
        </div>
        <div class="candidate-timing-tile">
          <div class="t-label">Started At</div>
          <div class="t-val">${formatExactClock(intv.started_at)}</div>
        </div>
        <div class="candidate-timing-tile">
          <div class="t-label">Ended At</div>
          <div class="t-val">${formatExactClock(intv.ended_at)}</div>
        </div>
        <div class="candidate-timing-tile">
          <div class="t-label">Duration / Limit</div>
          <div class="t-val">${formatDurationExact(durationSec)} / ${intv.max_minutes || 15}m</div>
        </div>
        <div class="candidate-timing-tile">
          <div class="t-label">Proctor Warnings</div>
          <div class="t-val" style="color:${intv.proctor_warnings > 0 ? 'var(--danger)' : 'var(--success)'};">${intv.proctor_warnings || 0} Warns</div>
        </div>
      </div>

      ${integrityHtml}

      ${((data.snapshots || []).filter(s => String(s.image_data || '').startsWith('data:image/')).length > 0) ? `
        <div style="margin-bottom:1.15rem; padding:0.85rem 1rem; border-radius:10px; border:1px solid var(--border); background-color:var(--surface-elevated);">
          <strong style="font-size:0.82rem; display:block; margin-bottom:0.55rem;"><i class="bi bi-camera-video"></i> Captured Proctoring Snapshots (${data.snapshots.filter(s => String(s.image_data || '').startsWith('data:image/')).length})</strong>
          <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(130px, 1fr)); gap:0.5rem;">
            ${data.snapshots.filter(s => String(s.image_data || '').startsWith('data:image/')).map(s => `
              <div style="border:1px solid var(--border); border-radius:8px; overflow:hidden; background:var(--surface);">
                <img src="${s.image_data}" alt="${escapeHtml(s.reason)}" style="width:100%; height:85px; object-fit:cover; display:block;">
                <div style="padding:0.35rem 0.45rem; font-size:0.68rem;">
                  <div style="font-weight:700; color:var(--danger);">${escapeHtml(s.reason)}</div>
                  <div style="color:var(--text-muted);">${formatExactClock(s.created_at)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${Array.isArray(data.code_history) && data.code_history.length > 0 ? (() => {
        window._adminReplayFrames = data.code_history;
        const maxIdx = data.code_history.length - 1;
        const latest = data.code_history[maxIdx];
        const bursts = data.code_history.filter(f => (f.pasteDelta || 0) >= 120).length;
        return `
          <div style="margin-bottom:1.15rem; padding:0.85rem 1rem; border-radius:10px; border:1px solid var(--border); background-color:var(--surface-elevated);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.5rem;">
              <strong style="font-size:0.82rem;"><i class="bi bi-film"></i> Keystroke Code Replay (${data.code_history.length} keyframes${bursts ? ` &middot; <span style="color:var(--danger);">${bursts} large paste(s)</span>` : ''})</strong>
              <span id="admin-replay-meta" style="font-size:0.72rem; color:var(--text-muted);">Frame ${maxIdx + 1}/${data.code_history.length} &middot; ${formatExactClock(latest.t)} &middot; ${(latest.code || '').length} chars</span>
            </div>
            <input type="range" min="0" max="${maxIdx}" value="${maxIdx}" style="width:100%; margin-bottom:0.5rem;" oninput="(function(idx){ const f = (window._adminReplayFrames || [])[Number(idx)]; if(!f) return; document.getElementById('admin-replay-code').textContent = f.code || ''; document.getElementById('admin-replay-meta').innerHTML = 'Frame ' + (Number(idx)+1) + '/' + window._adminReplayFrames.length + ' &middot; ' + new Date(f.t).toLocaleTimeString() + ' &middot; ' + (f.code||'').length + ' chars' + ((f.pasteDelta||0)>=120 ? ' &middot; <strong style=color:var(--danger)>Paste +' + f.pasteDelta + ' chars</strong>' : ''); })(this.value)">
            <pre id="admin-replay-code" style="max-height:220px; overflow:auto; background:#0f172a; color:#e2e8f0; padding:0.7rem; border-radius:8px; font-size:0.74rem; margin:0; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(latest.code || '')}</pre>
          </div>
        `;
      })() : ''}

      <!-- Admin Decision Override & Session Controls -->
      <div style="margin-bottom: 1.15rem; padding: 0.9rem 1rem; border-radius: 10px; border: 1px solid var(--border); background-color: var(--surface-elevated);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.65rem;">
          <strong style="font-size:0.82rem; color:var(--text);"><i class="bi bi-sliders2"></i> Admin Session Controls</strong>
          <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            ${intv.state !== 'expired' ? `
              <button type="button" class="btn btn-secondary btn-sm" style="color:var(--warning);" onclick="runAdminSessionAction('${intv.id}', 'expire')">
                <i class="bi bi-stop-circle"></i> Expire Session
              </button>
            ` : ''}
            ${intv.state !== 'completed' && intv.state !== 'report_ready' ? `
              <button type="button" class="btn btn-secondary btn-sm" onclick="runAdminSessionAction('${intv.id}', 'reopen')">
                <i class="bi bi-arrow-counterclockwise"></i> Reopen +48h
              </button>
            ` : ''}
          </div>
        </div>
        <div style="display:grid; grid-template-columns: 180px 1fr auto; gap:0.55rem; align-items:center;">
          <select id="admin-override-decision" class="form-input" style="padding:0.4rem 0.6rem; font-size:0.78rem;">
            <option value="auto" ${!(data.reportMeta?.manual_decision || report?.manual_decision) ? 'selected' : ''}>AI Automatic</option>
            <option value="selected" ${(data.reportMeta?.manual_decision || report?.manual_decision) === 'selected' ? 'selected' : ''}>Force Selected</option>
            <option value="borderline" ${(data.reportMeta?.manual_decision || report?.manual_decision) === 'borderline' ? 'selected' : ''}>Mark Borderline</option>
            <option value="rejected" ${(data.reportMeta?.manual_decision || report?.manual_decision) === 'rejected' ? 'selected' : ''}>Force Rejected</option>
          </select>
          <input type="text" id="admin-override-note" class="form-input" style="padding:0.4rem 0.65rem; font-size:0.78rem;" placeholder="Optional reviewer note..." value="${escapeHtml(data.reportMeta?.reviewer_note || '')}">
          <button type="button" class="btn btn-primary btn-sm" onclick="saveAdminInterviewDecision('${intv.id}')">
            <i class="bi bi-check2"></i> Save Decision
          </button>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.65rem; flex-wrap:wrap;">
        <h4 style="font-size:0.85rem; font-weight:700; margin:0;"><i class="bi bi-chat-left-text"></i> Full Conversational Transcript (${turns.length} Turns)</h4>
        <input type="text" id="inspect-transcript-search" class="form-input" placeholder="Search transcript (Metaview filter)..." style="width: 230px; padding: 0.3rem 0.6rem; font-size: 0.74rem;" oninput="filterInspectModalTranscript()">
      </div>
      <div id="inspect-turns-list" style="max-height:330px; overflow-y:auto; padding-right:0.5rem;">
        ${turnsHtml}
      </div>

      ${reportHtml}
    `;
  } catch (err) {
    body.innerHTML = `<p style="color:var(--danger); padding:2rem; text-align:center;">Failed to load interview details: ${err.message}</p>`;
  }
};

window.closeInspectModal = function() {
  document.getElementById('modal-inspect-interview').classList.remove('show');
};

window.saveAdminInterviewDecision = async function(interviewId) {
  const decisionEl = document.getElementById('admin-override-decision');
  const noteEl = document.getElementById('admin-override-note');
  if (!decisionEl) return;
  try {
    const res = await fetch(`${API_BASE}/interviews/${interviewId}/decision`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        manual_decision: decisionEl.value,
        reviewer_note: noteEl?.value || ''
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update decision');
    showToast(data.message || 'Decision updated.', 'success');
    await inspectInterview(interviewId);
    loadInterviewsList();
    loadActivityTree(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.runAdminSessionAction = async function(interviewId, action) {
  const label = action === 'expire' ? 'expire and close this session' : 'reset and extend this invite by 48 hours';
  if (!confirm(`Are you sure you want to ${label}?`)) return;
  try {
    const res = await fetch(`${API_BASE}/interviews/${interviewId}/state`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update session state');
    showToast(data.message || 'Session updated.', 'success');
    await inspectInterview(interviewId);
    loadInterviewsList();
    loadDashboardStats(true);
    loadActivityTree(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// TAB 5: PLATFORM ADMINISTRATORS & UNIQUE IDS (UNLIMITED ACCESS)
// ─────────────────────────────────────────────────────────────────────────────

window.loadAdminInvites = async function() {
  try {
    const res = await fetch(`${API_BASE}/team`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    const adminsContainer = document.getElementById('admins-list-container');
    if (adminsContainer) {
      if ((data.admins || []).length === 0) {
        adminsContainer.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem;">No administrators registered yet.</p>';
      } else {
        adminsContainer.innerHTML = data.admins.map((adm, idx) => `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap; padding:0.9rem 1.15rem; background-color:var(--surface-elevated); border:1px solid var(--border); border-radius:8px;">
            <div style="display:flex; align-items:center; gap:0.75rem;">
              <div style="width:36px; height:36px; border-radius:8px; background:linear-gradient(135deg, #6366f1, #8b5cf6); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800;">
                ${idx + 1}
              </div>
              <div>
                <strong style="display:block; font-size:0.88rem; color:var(--text);">${escapeHtml(adm.full_name || 'Admin')}</strong>
                <span style="font-size:0.75rem; color:var(--text-muted); font-family:var(--mono);">${escapeHtml(adm.email)}</span>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
              <code class="code-font" style="padding:0.25rem 0.6rem; border-radius:6px; background:rgba(99,102,241,0.12); color:var(--primary); font-weight:700; font-size:0.82rem;">
                ${escapeHtml(adm.admin_uid || 'N/A')}
              </code>
              ${adm.admin_uid ? `
                <button class="btn btn-secondary btn-sm" onclick="copyAdminUid('${escapeHtml(adm.admin_uid)}')" title="Copy Unique Admin ID">
                  <i class="bi bi-clipboard"></i> Copy ID
                </button>
              ` : ''}
              <span class="badge badge-success"><i class="bi bi-shield-fill-check"></i> Active</span>
              <span style="font-size:0.7rem; color:var(--text-subtle);">Joined ${formatTimeAgo(adm.created_at)}</span>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (err) {
    console.error('Failed to load admin team:', err);
  }
};

window.loadAdminTeam = window.loadAdminInvites;

window.copyAdminUid = function(uid) {
  navigator.clipboard.writeText(uid);
  showToast(`Copied Unique Admin ID: ${uid}`, 'success');
};

// ─────────────────────────────────────────────────────────────────────────────
// TAB: ORDERS & SUBSCRIPTIONS
// ─────────────────────────────────────────────────────────────────────────────

let cachedOrders = [];

window.loadOrdersDirectory = async function() {
  const tbody = document.getElementById('orders-table-body');
  try {
    const res = await fetch(`${API_BASE}/orders`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load orders');

    cachedOrders = data.orders || [];
    const stats = data.stats || {};

    const elRev = document.getElementById('kpi-orders-revenue');
    const elPaid = document.getElementById('kpi-orders-paid');
    const elPending = document.getElementById('kpi-orders-pending');
    const elTotal = document.getElementById('kpi-orders-total');

    if (elRev) elRev.textContent = `$${parseFloat(stats.totalRevenue || 0).toFixed(2)}`;
    if (elPaid) elPaid.textContent = stats.paidOrders || 0;
    if (elPending) elPending.textContent = stats.pendingOrders || 0;
    if (elTotal) elTotal.textContent = stats.totalOrders || 0;

    renderOrdersTable();
    if (typeof loadAdminCoupons === 'function') loadAdminCoupons();
  } catch (err) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger); text-align:center; padding:1.5rem;">${escapeHtml(err.message)}</td></tr>`;
  }
};

function getFilteredOrders() {
  const filterStatus = document.getElementById('filter-orders-status')?.value || '';
  const searchTerm = (document.getElementById('orders-search-input')?.value || '').trim().toLowerCase();
  return cachedOrders.filter(o => {
    if (filterStatus && o.status !== filterStatus) return false;
    if (searchTerm) {
      return matchesTreeSearch(searchTerm, o.id, o.org_name, o.recruiter_email, o.recruiter_name, o.plan_id, o.type);
    }
    return true;
  });
}

window.exportOrdersCsv = function() {
  const list = getFilteredOrders();
  const headers = ['Order ID', 'Company', 'Recruiter Email', 'Type', 'Plan / Quantity', 'Amount USD', 'Status', 'Created At', 'Paid At'];
  const rows = list.map(o => [
    o.id, o.org_name || '', o.recruiter_email || o.recruiter_name || '', o.type || '',
    o.type === 'pay_per_use' ? `${o.quantity} (${o.duration_minutes}m)` : (o.plan_id || ''),
    parseFloat(o.amount_usd || 0).toFixed(2), o.status || '', o.created_at || '', o.paid_at || ''
  ]);
  downloadCsvFile(`roundone-orders-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  showToast(`Exported ${rows.length} order(s) to CSV.`, 'success');
};

window.renderOrdersTable = function() {
  const tbody = document.getElementById('orders-table-body');
  if (!tbody) return;

  const filtered = getFilteredOrders();

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:2rem; color:var(--text-muted);">No orders found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(o => {
    const isPaid = o.status === 'paid';
    const planDesc = o.type === 'pay_per_use' 
      ? `${o.quantity} interviews (${o.duration_minutes}m)` 
      : (o.plan_id ? o.plan_id.replace(/_/g, ' ').toUpperCase() : 'Subscription');

    return `
      <tr>
        <td><code style="font-size:0.75rem; color:var(--primary);">${escapeHtml(o.id.substring(0, 16))}…</code></td>
        <td>
          <strong>${escapeHtml(o.org_name || 'Organization')}</strong><br>
          <span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(o.recruiter_email || o.recruiter_name || 'N/A')}</span>
        </td>
        <td>
          <span class="badge ${o.type === 'pay_per_use' ? 'badge-primary' : 'badge-info'}" style="text-transform:uppercase; font-size:0.68rem;">
            ${escapeHtml(o.type)}
          </span>
          <span style="font-size:0.75rem; margin-left:0.3rem;">${escapeHtml(planDesc)}</span>
        </td>
        <td style="font-weight:700; color:var(--text);">$${parseFloat(o.amount_usd || 0).toFixed(2)}</td>
        <td>
          <span class="badge ${isPaid ? 'badge-success' : 'badge-warning'}">
            <i class="bi ${isPaid ? 'bi-check-circle-fill' : 'bi-clock-history'}"></i> ${escapeHtml(o.status.toUpperCase())}
          </span>
          ${o.payment_method ? `<div style="font-size:0.68rem;color:var(--text-muted);margin-top:0.2rem;text-transform:uppercase;">${escapeHtml(o.payment_method)}</div>` : ''}
          ${o.utr_number ? `<div style="font-size:0.7rem;font-weight:700;color:var(--primary);margin-top:0.15rem;">UTR: ${escapeHtml(o.utr_number)}</div>` : ''}
          ${o.coupon_code ? `<div style="font-size:0.68rem;color:var(--success);margin-top:0.1rem;">Coupon: ${escapeHtml(o.coupon_code)} (-$${Number(o.discount_usd || 0).toFixed(2)})</div>` : ''}
        </td>
        <td style="font-size:0.75rem; color:var(--text-muted);">${new Date(o.created_at).toLocaleDateString()}</td>
        <td style="text-align:right;">
          ${!isPaid ? `
            <button class="btn btn-success btn-sm" onclick="markOrderPaid('${o.id}')" title="Manually approve order and credit organization">
              <i class="bi bi-check-lg"></i> Mark Paid &amp; Credit
            </button>
          ` : `
            <span style="font-size:0.72rem; color:var(--success);"><i class="bi bi-patch-check-fill"></i> Credited</span>
          `}
        </td>
      </tr>
    `;
  }).join('');
};

window.markOrderPaid = async function(orderId) {
  if (!confirm(`Mark order ${orderId} as paid and grant interview credits to organization?`)) return;
  try {
    const res = await fetch(`${API_BASE}/orders/${orderId}/mark-paid`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to approve order');

    showToast(data.message, 'success');
    loadOrdersDirectory();
    loadRecruitersDirectory();
    loadDashboardStats(true);
    if (typeof loadActivityTree === 'function') loadActivityTree(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.loadAdminCoupons = async function() {
  const el = document.getElementById('admin-coupons-list');
  if (!el) return;
  try {
    const res = await fetch(`${API_BASE}/coupons`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load coupons');
    const coupons = data.coupons || [];
    el.innerHTML = coupons.map((c) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:0.5rem 0.75rem;border:1px solid var(--border);border-radius:8px;background:var(--surface);">
        <div>
          <strong style="color:var(--text);">${escapeHtml(c.code)}</strong>
          <span style="margin-left:0.5rem;color:var(--success);font-weight:600;">${c.discount_percent > 0 ? `${c.discount_percent}% OFF` : `$${Number(c.discount_usd || 0).toFixed(2)} OFF`}</span>
          <span style="margin-left:0.5rem;font-size:0.72rem;color:var(--text-muted);">Used: ${c.used_count || 0}/${c.max_uses || 100}</span>
        </div>
        <button class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="deleteAdminCoupon('${escapeHtml(c.code)}')"><i class="bi bi-trash"></i> Delete</button>
      </div>
    `).join('') || 'No coupons created yet.';
  } catch (err) {
    el.textContent = err.message;
  }
};

window.createAdminCoupon = async function(e) {
  e.preventDefault();
  const code = document.getElementById('coupon-code-input')?.value.trim();
  const discountPercent = Number(document.getElementById('coupon-pct-input')?.value || 0);
  const discountUsd = Number(document.getElementById('coupon-usd-input')?.value || 0);
  const maxUses = Number(document.getElementById('coupon-uses-input')?.value || 100);
  try {
    const res = await fetch(`${API_BASE}/coupons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ code, discountPercent, discountUsd, maxUses })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Coupon creation failed');
    showToast(`Coupon ${data.coupon.code} saved!`, 'success');
    e.target.reset();
    loadAdminCoupons();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.deleteAdminCoupon = async function(code) {
  if (!confirm(`Delete coupon ${code}?`)) return;
  try {
    const res = await fetch(`${API_BASE}/coupons/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    if (res.ok) loadAdminCoupons();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// TAB: FEEDBACKS INBOX
// ─────────────────────────────────────────────────────────────────────────────

let cachedFeedbacks = [];

window.loadFeedbacksInbox = async function() {
  const container = document.getElementById('feedbacks-inbox-container');
  try {
    const res = await fetch(`${API_BASE}/feedbacks`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load feedbacks');
    cachedFeedbacks = data.feedbacks || [];

    const badge = document.getElementById('feedbacks-badge');
    if (badge) {
      badge.textContent = cachedFeedbacks.length;
      badge.style.display = cachedFeedbacks.length > 0 ? 'inline-block' : 'none';
    }
    renderFeedbacksList();
  } catch (err) {
    if (container) container.innerHTML = `<p style="color:var(--danger); text-align:center; padding:1.5rem;">${escapeHtml(err.message)}</p>`;
  }
};

window.renderFeedbacksList = function() {
  const container = document.getElementById('feedbacks-inbox-container');
  if (!container) return;

  const search = (document.getElementById('feedbacks-search-input')?.value || '').trim().toLowerCase();
  const ratingFilter = document.getElementById('feedbacks-rating-filter')?.value || '';

  const filtered = (cachedFeedbacks || []).filter(fb => {
    const rating = Number(fb.rating || 0);
    if (ratingFilter === '5' && rating !== 5) return false;
    if (ratingFilter === '4' && rating < 4) return false;
    if (ratingFilter === 'low' && rating > 3) return false;
    if (search) {
      return matchesTreeSearch(search, fb.user_name, fb.user_email, fb.category, fb.message, fb.source_page);
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding:2rem; font-size:0.82rem;">No feedback submissions match the current filter.</p>';
    return;
  }

  container.innerHTML = filtered.map(fb => {
    const stars = Number(fb.rating || 0);
    const starsHtml = '★'.repeat(Math.max(0, Math.min(5, stars))) + '☆'.repeat(Math.max(0, 5 - Math.min(5, stars)));
    const ratingTone = stars >= 4 ? 'badge-success' : (stars === 3 ? 'badge-warning' : 'badge-danger');
    return `
      <div style="padding:1rem 1.15rem; border:1px solid var(--border); border-radius:12px; background:var(--surface-elevated); display:flex; justify-content:space-between; gap:1rem; flex-wrap:wrap; align-items:flex-start;">
        <div style="flex:1; min-width:260px;">
          <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.4rem;">
            <strong style="font-size:0.88rem; color:var(--text);">${escapeHtml(fb.user_name || 'Anonymous')}</strong>
            ${fb.user_email ? `<span style="font-size:0.75rem; color:var(--text-muted); font-family:var(--mono);">${escapeHtml(fb.user_email)}</span>` : ''}
            <span class="badge ${ratingTone}" style="font-size:0.68rem;">${starsHtml} (${stars}/5)</span>
            ${fb.category ? `<span class="badge badge-info" style="font-size:0.68rem;">${escapeHtml(fb.category)}</span>` : ''}
            ${fb.source_page ? `<span class="badge badge-neutral" style="font-size:0.66rem;">${escapeHtml(fb.source_page)}</span>` : ''}
          </div>
          <p style="font-size:0.82rem; color:var(--text); line-height:1.5; margin:0; white-space:pre-wrap;">${escapeHtml(fb.message || '')}</p>
        </div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.45rem;">
          <span style="font-size:0.72rem; color:var(--text-subtle);">${formatTimeAgo(fb.created_at)}</span>
          <button type="button" class="btn btn-secondary btn-sm" style="color:var(--danger);" onclick="deleteFeedbackItem('${fb.id}')">
            <i class="bi bi-trash"></i> Delete
          </button>
        </div>
      </div>
    `;
  }).join('');
};

window.deleteFeedbackItem = async function(feedbackId) {
  if (!confirm('Delete this feedback entry?')) return;
  try {
    const res = await fetch(`${API_BASE}/feedbacks/${feedbackId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete feedback');
    showToast('Feedback deleted.', 'info');
    loadFeedbacksInbox();
    loadDashboardStats(true);
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.switchSettingsSubtab = function(subtab) {
  const panels = ['governance', 'payments', 'email', 'database'];
  panels.forEach(p => {
    const el = document.getElementById(`settings-panel-${p}`);
    if (el) el.style.display = p === subtab ? 'block' : 'none';
  });
  document.querySelectorAll('.settings-subtab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-subtab') === subtab);
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// TAB 6: GOVERNANCE SETTINGS, PAYMENTS & WEBSITE CONTROLS
// ─────────────────────────────────────────────────────────────────────────────

window.loadPlatformSettings = async function() {
  try {
    const res = await fetch(`${API_BASE}/settings`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    const s = data.settings || {};
    const emailStatus = data.emailStatus || data.smtpStatus || {};
    const payStatus = data.paymentStatus || {};
    const authCfg = data.authConfig || {};
    const siteCfg = data.siteConfig || {};

    const setVal = (id, val) => { const el = document.getElementById(id); if (el && val !== undefined) el.value = val; };
    const setChk = (id, checked) => { const el = document.getElementById(id); if (el) el.checked = Boolean(checked); };

    // Auth & Governance
    setChk('setting-allow-public-signup', authCfg.allowPublicSignup !== false);
    setChk('setting-require-approval', s.require_admin_approval === '1');
    setChk('setting-require-email-otp', authCfg.requireEmailOtp !== false);
    setChk('setting-allow-dev-otp', authCfg.allowDevOtpFallback);
    if (s.default_trial_credits) setVal('setting-trial-credits', s.default_trial_credits);

    // Payments, UPI & Bank
    setChk('pay-enable-upi', payStatus.enableUpiDirect !== false);
    setChk('pay-enable-bank', payStatus.enableBankTransfer !== false);
    setChk('pay-enable-card', payStatus.enableCard !== false);
    setChk('pay-enable-razorpay', payStatus.enableRazorpay !== false);
    setChk('pay-auto-approve', s.payment_auto_approve !== undefined ? s.payment_auto_approve !== '0' : payStatus.autoApprovePayments !== false);
    setVal('pay-upi-id', s.merchant_upi_id ?? payStatus.upiId ?? '');
    setVal('pay-upi-name', s.merchant_upi_name ?? payStatus.upiName ?? 'RoundOne AI');
    setVal('pay-usd-inr', s.usd_to_inr_rate ?? String(payStatus.usdToInrRate || 85));
    setVal('pay-bank-holder', s.merchant_bank_holder ?? payStatus.bankDetails?.holder ?? '');
    setVal('pay-bank-name', s.merchant_bank_name ?? payStatus.bankDetails?.bankName ?? '');
    setVal('pay-bank-account', s.merchant_bank_account ?? payStatus.bankDetails?.accountNumber ?? '');
    setVal('pay-bank-ifsc', s.merchant_bank_ifsc ?? payStatus.bankDetails?.ifscOrSwift ?? '');
    setVal('pay-stripe-pk', s.stripe_publishable_key ?? payStatus.stripePublishableKey ?? '');
    setVal('pay-stripe-sk', s.stripe_secret_key || (payStatus.hasStripeSecret ? '••••••••' : ''));
    setVal('pay-stripe-whsec', s.stripe_webhook_secret || (payStatus.hasStripeWebhookSecret ? '••••••••' : ''));
    setVal('pay-rzp-id', s.razorpay_key_id ?? payStatus.razorpayKeyId ?? '');
    setVal('pay-rzp-secret', s.razorpay_key_secret || (payStatus.hasRazorpaySecret ? '••••••••' : ''));
    setVal('pay-rzp-whsec', s.razorpay_webhook_secret || (payStatus.hasRazorpayWebhookSecret ? '••••••••' : ''));

    // Website & Maintenance Controls
    setVal('site-brand-name', s.site_brand_name ?? siteCfg.brandName ?? 'RoundOne AI');
    setVal('site-tagline', s.site_tagline ?? siteCfg.tagline ?? 'Technical Screening & Hiring Platform');
    setVal('site-support-email', s.site_support_email ?? siteCfg.supportEmail ?? '');
    setChk('site-announcement-enabled', siteCfg.announcement?.enabled);
    setVal('site-announcement-text', s.site_announcement_text ?? siteCfg.announcement?.text ?? '');
    setVal('site-announcement-tone', s.site_announcement_tone ?? siteCfg.announcement?.tone ?? 'info');
    setChk('site-maintenance-enabled', siteCfg.maintenance?.enabled);
    setVal('site-maintenance-message', s.site_maintenance_message ?? siteCfg.maintenance?.message ?? '');

    // Email Settings Inputs (DB -> Server Env emailStatus -> Saved Non-Secret Local Profile -> Defaults)
    const localSmtp = getLocalSmtpProfile();
    setVal('setting-email-provider', s.email_provider || (emailStatus.preferredProvider && emailStatus.preferredProvider !== 'auto' ? emailStatus.preferredProvider : '') || localSmtp.email_provider || (s.resend_api_key ? 'auto' : 'smtp'));
    setVal('setting-resend-api-key', s.resend_api_key || '');
    setVal('setting-smtp-host', s.smtp_host || emailStatus.host || localSmtp.smtp_host || 'smtp.gmail.com');
    setVal('setting-smtp-port', s.smtp_port || (emailStatus.port ? String(emailStatus.port) : '') || localSmtp.smtp_port || '587');
    setVal('setting-smtp-user', s.smtp_user || emailStatus.user || localSmtp.smtp_user || '');
    setVal('setting-smtp-pass', s.smtp_pass || (emailStatus.hasPass ? '••••••••' : ''));
    setVal('setting-smtp-from-name', s.smtp_from_name || emailStatus.fromName || localSmtp.smtp_from_name || 'RoundOne AI Platform');
    setVal('setting-smtp-from-email', s.smtp_from_email || emailStatus.fromEmail || localSmtp.smtp_from_email || emailStatus.user || '');

    const chkSecure = document.getElementById('setting-smtp-secure');
    if (chkSecure) {
      chkSecure.checked = (s.smtp_secure === '1') || (!s.smtp_secure && (Boolean(emailStatus.secure) || localSmtp.smtp_secure === '1'));
    }

    const badge = document.getElementById('smtp-status-badge');
    if (badge) {
      if (emailStatus.isConfigured) {
        badge.className = 'badge badge-success';
        badge.innerHTML = `<i class="bi bi-check-circle-fill"></i> Live Email Active (${(emailStatus.provider || 'SMTP').toUpperCase()})`;
      } else {
        badge.className = 'badge badge-warning';
        badge.innerHTML = `<i class="bi bi-exclamation-triangle-fill"></i> Email Credentials Needed`;
      }
    }

    // Database Status & Settings Inputs
    const dbStatus = data.databaseStatus || {};
    setVal('setting-database-url', s.database_url || '');

    const dbBadge = document.getElementById('db-status-badge');
    const dbDisplay = document.getElementById('db-engine-display');

    if (dbBadge) {
      if (dbStatus.isPostgresConnected) {
        dbBadge.className = 'badge badge-success';
        dbBadge.innerHTML = `<i class="bi bi-database-check"></i> PostgreSQL Connected (${dbStatus.postgresLatencyMs}ms)`;
      } else if (dbStatus.hasDatabaseUrl) {
        dbBadge.className = 'badge badge-warning';
        dbBadge.innerHTML = `<i class="bi bi-exclamation-circle"></i> PostgreSQL Configured (Unreachable)`;
      } else {
        dbBadge.className = 'badge badge-info';
        dbBadge.innerHTML = `<i class="bi bi-file-earmark-code"></i> SQLite Active (Local)`;
      }
    }

    if (dbDisplay) {
      if (dbStatus.isPostgresConnected) {
        dbDisplay.style.color = 'var(--success)';
        dbDisplay.innerHTML = `<strong>PostgreSQL Active</strong> &mdash; ${escapeHtml(dbStatus.postgresVersion ? dbStatus.postgresVersion.split(' on ')[0] : 'Connected')} (Latency: ${dbStatus.postgresLatencyMs}ms)`;
      } else {
        dbDisplay.style.color = 'var(--primary)';
        dbDisplay.innerHTML = `<strong>SQLite Active</strong> &mdash; Local embedded zero-dependency database (<code>ai_interviewer.db</code>). PostgreSQL driver ready for deployment.`;
      }
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
};

window.savePlatformSettings = async function() {
  const allowPublicSignup = document.getElementById('setting-allow-public-signup')?.checked ? '1' : '0';
  const requireApproval = document.getElementById('setting-require-approval')?.checked ? '1' : '0';
  const requireEmailOtp = document.getElementById('setting-require-email-otp')?.checked ? '1' : '0';
  const allowDevOtp = document.getElementById('setting-allow-dev-otp')?.checked ? '1' : '0';
  const defaultCredits = document.getElementById('setting-trial-credits')?.value || '10';

  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        settings: {
          allow_public_signup: allowPublicSignup,
          require_admin_approval: requireApproval,
          require_email_otp: requireEmailOtp,
          allow_dev_otp_fallback: allowDevOtp,
          default_trial_credits: defaultCredits
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save settings');

    showToast('Platform auth & governance settings updated!', 'success');
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.savePaymentControlSettings = async function() {
  const getV = (id) => (document.getElementById(id)?.value ?? '').trim();
  const getC = (id) => (document.getElementById(id)?.checked ? '1' : '0');
  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        settings: {
          payment_enable_upi_direct: getC('pay-enable-upi'),
          payment_enable_bank_transfer: getC('pay-enable-bank'),
          payment_enable_card: getC('pay-enable-card'),
          payment_enable_razorpay: getC('pay-enable-razorpay'),
          payment_auto_approve: getC('pay-auto-approve') ? '1' : '0',
          merchant_upi_id: getV('pay-upi-id'),
          merchant_upi_name: getV('pay-upi-name') || 'RoundOne AI',
          usd_to_inr_rate: getV('pay-usd-inr') || '85',
          merchant_bank_holder: getV('pay-bank-holder'),
          merchant_bank_name: getV('pay-bank-name'),
          merchant_bank_account: getV('pay-bank-account'),
          merchant_bank_ifsc: getV('pay-bank-ifsc'),
          stripe_publishable_key: getV('pay-stripe-pk'),
          stripe_secret_key: getV('pay-stripe-sk'),
          stripe_webhook_secret: getV('pay-stripe-whsec'),
          razorpay_key_id: getV('pay-rzp-id'),
          razorpay_key_secret: getV('pay-rzp-secret'),
          razorpay_webhook_secret: getV('pay-rzp-whsec'),
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save payment settings');
    showToast('Payment, UPI & Bank settings pushed live to user website!', 'success');
    loadPlatformSettings();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.saveWebsiteControlSettings = async function() {
  const getV = (id) => (document.getElementById(id)?.value ?? '').trim();
  const getC = (id) => (document.getElementById(id)?.checked ? '1' : '0');
  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        settings: {
          site_brand_name: getV('site-brand-name') || 'RoundOne AI',
          site_tagline: getV('site-tagline') || 'Technical Screening & Hiring Platform',
          site_support_email: getV('site-support-email'),
          site_announcement_enabled: getC('site-announcement-enabled'),
          site_announcement_text: getV('site-announcement-text'),
          site_announcement_tone: getV('site-announcement-tone') || 'info',
          maintenance_mode_enabled: getC('site-maintenance-enabled'),
          maintenance_message: getV('site-maintenance-message'),
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save website settings');
    showToast('Website branding, banner & maintenance settings updated!', 'success');
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

function collectEmailSettingsPayload() {
  const emailProvider = document.getElementById('setting-email-provider')?.value || 'auto';
  const resendKey = document.getElementById('setting-resend-api-key')?.value.trim();
  let host = document.getElementById('setting-smtp-host')?.value.trim();
  const port = document.getElementById('setting-smtp-port')?.value.trim() || '587';
  const user = document.getElementById('setting-smtp-user')?.value.trim();
  const pass = document.getElementById('setting-smtp-pass')?.value;
  const fromName = document.getElementById('setting-smtp-from-name')?.value.trim();
  const fromEmail = document.getElementById('setting-smtp-from-email')?.value.trim();
  let secure = document.getElementById('setting-smtp-secure')?.checked ? '1' : '0';

  if (host && host.includes('@')) {
    host = 'smtp.gmail.com';
    const hostInput = document.getElementById('setting-smtp-host');
    if (hostInput) hostInput.value = 'smtp.gmail.com';
    showToast('Auto-corrected SMTP Host to smtp.gmail.com (server address)', 'warning');
  }

  if (port === '587' && secure === '1') {
    secure = '0';
    const chkSecure = document.getElementById('setting-smtp-secure');
    if (chkSecure) chkSecure.checked = false;
    showToast('Auto-disabled SSL for Port 587 (Port 587 uses STARTTLS)', 'warning');
  }

  return {
    email_provider: emailProvider,
    resend_api_key: resendKey,
    smtp_host: host,
    smtp_port: port,
    smtp_user: user,
    smtp_pass: pass,
    smtp_from_name: fromName,
    smtp_from_email: fromEmail,
    smtp_secure: secure
  };
}

window.saveSmtpSettings = async function() {
  try {
    const settingsPayload = collectEmailSettingsPayload();
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        settings: settingsPayload
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save email settings');

    saveLocalSmtpProfile(settingsPayload);
    showToast('Done — email settings saved.', 'success');
    loadPlatformSettings();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.sendTestSmtpEmail = async function() {
  const recipientInput = document.getElementById('smtp-test-recipient');
  const btn = document.getElementById('btn-test-smtp');
  const resultDiv = document.getElementById('smtp-test-result');
  const recipientEmail = recipientInput?.value.trim();

  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Testing SMTP Handshake...'; }
  if (resultDiv) { resultDiv.style.display = 'none'; }

  try {
    const settingsPayload = collectEmailSettingsPayload();
    const res = await fetch(`${API_BASE}/settings/test-email`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ recipientEmail, settings: settingsPayload })
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'SMTP delivery handshake failed');

    saveLocalSmtpProfile(settingsPayload);
    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--success)';
      resultDiv.innerHTML = `<strong>✓ Success:</strong> ${escapeHtml(data.message)}`;
    }
    showToast('Done — mail sent!', 'success');
    loadPlatformSettings();
  } catch (err) {
    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--danger)';
      resultDiv.innerHTML = `<strong>❌ Handshake Failed:</strong> ${escapeHtml(err.message)}`;
    }
    showToast(err.message, 'danger');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-lightning-charge"></i> Send Test Email'; }
  }
};

window.saveDatabaseSettings = async function() {
  const dbUrl = document.getElementById('setting-database-url')?.value.trim();

  try {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        settings: {
          database_url: dbUrl
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save database configuration');

    showToast('Database configuration saved successfully!', 'success');
    loadPlatformSettings();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.testDatabaseConnection = async function() {
  const btn = document.getElementById('btn-test-db');
  const resultDiv = document.getElementById('db-test-result');

  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Testing Connection...'; }
  if (resultDiv) { resultDiv.style.display = 'none'; }

  try {
    const res = await fetch(`${API_BASE}/settings/test-db`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Connection failed');

    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--success)';
      resultDiv.innerHTML = `<strong>✓ PostgreSQL Live:</strong> ${escapeHtml(data.message)}`;
    }
    showToast('PostgreSQL Connection Verified!', 'success');
    loadPlatformSettings();
  } catch (err) {
    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--danger)';
      resultDiv.innerHTML = `<strong>❌ Connection Failed:</strong> ${escapeHtml(err.message)}`;
    }
    showToast(err.message, 'danger');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-broadcast"></i> Test PostgreSQL Connection'; }
  }
};

window.runDatabaseMigration = async function() {
  const confirmed = confirm('Are you sure you want to run the SQLite → PostgreSQL migration?\n\nThis will bootstrap all tables in PostgreSQL and sync all current organizations, recruiters, jobs, candidates, interviews, turns, and billing orders into PostgreSQL.');
  if (!confirmed) return;

  const btn = document.getElementById('btn-migrate-db');
  const resultDiv = document.getElementById('db-test-result');

  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="bi bi-arrow-repeat spin"></i> Migrating Data...'; }
  if (resultDiv) { resultDiv.style.display = 'none'; }

  try {
    const res = await fetch(`${API_BASE}/settings/migrate-pg`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Migration failed');

    const summary = data.counts ? Object.entries(data.counts).map(([k, v]) => `${k}: ${v}`).join(', ') : 'All tables migrated';

    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--success)';
      resultDiv.innerHTML = `<strong>✓ Migration Successful!</strong><br><small style="color:var(--text-muted);">${escapeHtml(summary)}</small>`;
    }
    showToast('SQLite → PostgreSQL migration completed!', 'success');
    loadPlatformSettings();
  } catch (err) {
    if (resultDiv) {
      resultDiv.style.display = 'block';
      resultDiv.style.color = 'var(--danger)';
      resultDiv.innerHTML = `<strong>❌ Migration Error:</strong> ${escapeHtml(err.message)}`;
    }
    showToast(err.message, 'danger');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Migrate SQLite &rarr; PostgreSQL'; }
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// UTILITIES & HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = {
    success: 'bi-check-circle-fill',
    warning: 'bi-exclamation-triangle-fill',
    danger: 'bi-x-circle-fill',
    info: 'bi-info-circle-fill'
  };

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.style.borderLeft = `4px solid var(--${type})`;
  toast.innerHTML = `
    <i class="bi ${icons[type] || 'bi-info-circle'}" style="color:var(--${type}); font-size:1.1rem;"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatTimeAgo(isoString) {
  if (!isoString) return 'Just now';
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);

  if (diffSec < 60) return `${Math.max(1, diffSec)}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

// ─────────────────────────────────────────────────────────────────────────────
// TAB 9: ADMINISTRATIVE AUDIT LOG TRAIL
// ─────────────────────────────────────────────────────────────────────────────

let cachedAuditLogs = [];

window.loadAdminAuditLogs = async function() {
  const tbody = document.getElementById('audit-logs-table-body');
  if (!tbody) return;

  try {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 2rem; color: var(--text-muted);"><i class="bi bi-arrow-repeat spin"></i> Fetching audit records...</td></tr>`;

    const res = await fetch(`${API_BASE}/audit-logs?limit=100`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to load audit logs');

    cachedAuditLogs = data.logs || [];
    renderAuditLogsTable();
  } catch (err) {
    console.error('Failed to load audit logs:', err);
    tbody.innerHTML = `<tr><td colspan="6" style="color:var(--danger); padding:2rem; text-align:center;">Failed to load audit records: ${err.message}</td></tr>`;
  }
};

function renderAuditLogsTable() {
  const tbody = document.getElementById('audit-logs-table-body');
  if (!tbody) return;

  if (cachedAuditLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 2.5rem; color: var(--text-muted);">No administrative audit records logged yet.</td></tr>`;
    return;
  }

  const actionPills = {
    ADMIN_LOGIN: { label: 'Admin Login', badge: 'badge-primary', icon: 'bi-box-arrow-in-right' },
    ADMIN_REGISTERED: { label: 'Admin Signup', badge: 'badge-success', icon: 'bi-person-check-fill' },
    ADMIN_PASSWORD_RESET: { label: 'Password Reset', badge: 'badge-warning', icon: 'bi-key-fill' },
    USER_STATUS_UPDATED: { label: 'Status Update', badge: 'badge-warning', icon: 'bi-shield-check' },
    CREDITS_ADJUSTED: { label: 'Credits Adjusted', badge: 'badge-primary', icon: 'bi-coin' },
    USER_DELETED: { label: 'User Deleted', badge: 'badge-danger', icon: 'bi-trash3-fill' },
    ADMIN_BULK_APPROVE: { label: 'Bulk Approve', badge: 'badge-success', icon: 'bi-check-all' },
    ADMIN_BULK_SUSPEND: { label: 'Bulk Suspend', badge: 'badge-warning', icon: 'bi-slash-circle' },
    ADMIN_BULK_DELETE: { label: 'Bulk Delete', badge: 'badge-danger', icon: 'bi-trash3-fill' },
    ADMIN_ORDER_APPROVED: { label: 'Order Approved', badge: 'badge-success', icon: 'bi-credit-card-2-front-fill' },
    PLATFORM_SETTINGS_UPDATED: { label: 'Settings Changed', badge: 'badge-neutral', icon: 'bi-sliders' },
    SMTP_TEST_SENT: { label: 'SMTP Ping', badge: 'badge-neutral', icon: 'bi-envelope-check' },
    DB_CONNECTION_TEST: { label: 'DB Ping', badge: 'badge-neutral', icon: 'bi-database' },
    DB_MIGRATION_EXECUTED: { label: 'DB Migration', badge: 'badge-warning', icon: 'bi-database-fill-gear' }
  };

  tbody.innerHTML = cachedAuditLogs.map(log => {
    const meta = actionPills[log.action] || { label: log.action, badge: 'badge-neutral', icon: 'bi-info-circle' };
    const dateFormatted = log.created_at ? new Date(log.created_at).toLocaleString() : 'Just now';
    
    let detailsHtml = '<span style="color:var(--text-subtle);">None</span>';
    if (log.details) {
      try {
        const parsed = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
        const keys = Object.keys(parsed);
        if (keys.length > 0) {
          detailsHtml = `<div style="font-family:var(--mono); font-size:0.7rem; color:var(--text); background:var(--surface-elevated); padding:0.25rem 0.5rem; border-radius:4px; max-width:340px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(JSON.stringify(parsed, null, 2))}">
            ${escapeHtml(JSON.stringify(parsed))}
          </div>`;
        }
      } catch {
        detailsHtml = `<span style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(String(log.details))}</span>`;
      }
    }

    const adminDisplay = log.admin_full_name || log.actor_name || 'System / Platform';
    const adminEmail = log.admin_email || log.actor_email || '';

    return `
      <tr>
        <td style="font-size: 0.74rem; font-family: var(--mono); color: var(--text-muted); white-space: nowrap;">
          ${dateFormatted}
        </td>
        <td>
          <span class="badge ${meta.badge}" style="display:inline-flex; align-items:center; gap:0.35rem;">
            <i class="bi ${meta.icon}"></i> ${meta.label}
          </span>
        </td>
        <td>
          <strong style="color:var(--text); display:block; font-size:0.79rem;">${escapeHtml(adminDisplay)}</strong>
          ${adminEmail ? `<span style="font-size:0.7rem; color:var(--text-muted); font-family:var(--mono);">${escapeHtml(adminEmail)}</span>` : ''}
        </td>
        <td>
          <span style="font-size: 0.76rem; color: var(--text-muted); text-transform: capitalize;">
            ${escapeHtml(log.entity_type || 'Platform')}
          </span>
          ${log.entity_id ? `<span style="display:block; font-family:var(--mono); font-size:0.68rem; color:var(--text-subtle);">${escapeHtml(log.entity_id)}</span>` : ''}
        </td>
        <td>${detailsHtml}</td>
        <td style="font-size: 0.72rem; font-family: var(--mono); color: var(--text-muted);">
          ${escapeHtml(log.ip_address || 'Internal')}
        </td>
      </tr>
    `;
  }).join('');
}

window.exportAuditLogsCsv = function() {
  if (cachedAuditLogs.length === 0) {
    showToast('No audit logs available to export.', 'warning');
    return;
  }

  const headers = ['Timestamp', 'Action', 'Admin Name', 'Admin Email', 'Entity Type', 'Entity ID', 'IP Address', 'Details'];
  const rows = cachedAuditLogs.map(l => [
    `"${l.created_at || ''}"`,
    `"${l.action || ''}"`,
    `"${(l.admin_full_name || l.actor_name || '').replace(/"/g, '""')}"`,
    `"${(l.admin_email || l.actor_email || '').replace(/"/g, '""')}"`,
    `"${l.entity_type || ''}"`,
    `"${l.entity_id || ''}"`,
    `"${l.ip_address || ''}"`,
    `"${(typeof l.details === 'string' ? l.details : JSON.stringify(l.details || {})).replace(/"/g, '""')}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `admin_audit_log_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Audit log CSV exported successfully!', 'success');
};

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN CONTROL: SUBSCRIPTION PLANS, USER SUBS, CUSTOM PAGES & SERVER OPS
// ─────────────────────────────────────────────────────────────────────────────

let adminPlansDraft = [];
let cachedAdminPages = [];

window.loadAdminSubscriptionPlans = async function() {
  const tbody = document.getElementById('admin-plans-tbody');
  if (!tbody) return;
  try {
    const res = await fetch(`${API_BASE}/plans`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load plans');
    adminPlansDraft = (data.plans || []).map(p => ({ ...p }));
    renderAdminPlansTable();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="9" style="color:var(--danger); text-align:center; padding:1rem;">${escapeHtml(err.message)}</td></tr>`;
  }
};

function renderAdminPlansTable() {
  const tbody = document.getElementById('admin-plans-tbody');
  if (!tbody) return;
  if (!adminPlansDraft.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:1rem; color:var(--text-muted);">No plans configured.</td></tr>';
    return;
  }
  tbody.innerHTML = adminPlansDraft.map((p, idx) => `
    <tr>
      <td><input class="form-input" style="width:110px; font-size:0.75rem;" value="${escapeHtml(p.id)}" onchange="adminPlansDraft[${idx}].id=this.value.trim()"></td>
      <td><input class="form-input" style="width:120px; font-size:0.75rem;" value="${escapeHtml(p.label)}" onchange="adminPlansDraft[${idx}].label=this.value.trim()"></td>
      <td><input type="number" min="1" class="form-input" style="width:70px; font-size:0.75rem;" value="${p.months}" onchange="adminPlansDraft[${idx}].months=Number(this.value)"></td>
      <td><input type="number" min="0" step="0.5" class="form-input" style="width:85px; font-size:0.75rem;" value="${p.priceUsd}" onchange="adminPlansDraft[${idx}].priceUsd=Number(this.value)"></td>
      <td><input type="number" min="1" class="form-input" style="width:85px; font-size:0.75rem;" value="${p.includedInterviews}" onchange="adminPlansDraft[${idx}].includedInterviews=Number(this.value)"></td>
      <td><input class="form-input" style="width:130px; font-size:0.75rem;" value="${escapeHtml(p.savingsLabel || '')}" placeholder="e.g. Best Value" onchange="adminPlansDraft[${idx}].savingsLabel=this.value.trim()||null"></td>
      <td style="text-align:center;"><input type="checkbox" ${p.popular ? 'checked' : ''} onchange="adminPlansDraft[${idx}].popular=this.checked"></td>
      <td style="text-align:center;"><input type="checkbox" ${p.active !== false ? 'checked' : ''} onchange="adminPlansDraft[${idx}].active=this.checked"></td>
      <td><button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="removeAdminPlanRow(${idx})"><i class="bi bi-trash"></i></button></td>
    </tr>
  `).join('');
}

window.addAdminPlanRow = function() {
  const n = adminPlansDraft.length + 1;
  adminPlansDraft.push({
    id: `custom_${n}`,
    label: `Custom Plan ${n}`,
    months: 1,
    priceUsd: 29,
    includedInterviews: 75,
    savingsLabel: 'New',
    popular: false,
    active: true,
    subtitle: 'Custom tier',
  });
  renderAdminPlansTable();
};

window.removeAdminPlanRow = function(idx) {
  if (adminPlansDraft.length <= 1) {
    showToast('At least one subscription plan must remain.', 'warning');
    return;
  }
  adminPlansDraft.splice(idx, 1);
  renderAdminPlansTable();
};

window.saveAdminSubscriptionPlans = async function() {
  try {
    const res = await fetch(`${API_BASE}/plans`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ plans: adminPlansDraft }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save subscription plans');
    adminPlansDraft = data.plans || adminPlansDraft;
    renderAdminPlansTable();
    showToast(data.message || 'Subscription plans pushed live!', 'success');
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.resetAdminPlansToDefault = async function() {
  if (!confirm('Reset all subscription plans back to defaults?')) return;
  try {
    const res = await fetch(`${API_BASE}/plans/reset`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Reset failed');
    adminPlansDraft = data.plans || [];
    renderAdminPlansTable();
    showToast(data.message || 'Plans reset to defaults.', 'info');
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.adminAssignUserSubscription = async function(action) {
  const userId = document.getElementById('manage-user-id')?.value;
  const planId = document.getElementById('manage-user-sub-plan')?.value;
  if (!userId) return;
  if (action === 'cancel' && !confirm('Cancel this organization’s active subscription and revert to free_trial?')) return;
  try {
    const res = await fetch(`${API_BASE}/users/${userId}/subscription`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, planId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Subscription action failed');
    showToast(data.message || 'Subscription updated!', 'success');
    if (data.org && document.getElementById('manage-user-set-credits')) {
      document.getElementById('manage-user-set-credits').value = data.org.included_interviews;
      document.getElementById('manage-user-plan-select').value = data.org.plan;
    }
    loadRecruitersDirectory();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.adminVerifyUserEmail = async function(action) {
  const userId = document.getElementById('manage-user-id')?.value;
  if (!userId) return;
  try {
    const res = await fetch(`${API_BASE}/users/${userId}/verify-email`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Verification update failed');
    showToast(data.message || 'Done!', 'success');
    loadRecruitersDirectory();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.loadAdminPages = async function() {
  const container = document.getElementById('admin-pages-list');
  if (!container) return;
  try {
    const res = await fetch(`${API_BASE}/pages`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load pages');
    cachedAdminPages = data.pages || [];
    if (!cachedAdminPages.length) {
      container.innerHTML = '<div style="padding:1rem; text-align:center;">No custom pages or links created yet. Use the form above to add one!</div>';
      return;
    }
    container.innerHTML = cachedAdminPages.map((pg) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; flex-wrap:wrap; padding:0.75rem 0.9rem; border:1px solid var(--border); border-radius:8px; background:var(--surface);">
        <div>
          <strong style="color:var(--text);">${escapeHtml(pg.title)}</strong>
          <span class="badge ${pg.is_published ? 'badge-success' : 'badge-neutral'}" style="margin-left:0.4rem; font-size:0.68rem;">${pg.is_published ? 'Published' : 'Draft'}</span>
          <span class="badge badge-info" style="margin-left:0.35rem; font-size:0.68rem;">${escapeHtml(pg.placement || 'header')}</span>
          <div style="font-size:0.73rem; color:var(--text-muted); margin-top:0.2rem;">
            ${pg.link_url ? `Link: <code>${escapeHtml(pg.link_url)}</code>` : `Page URL: <a href="/p/${encodeURIComponent(pg.slug)}" target="_blank">/p/${escapeHtml(pg.slug)}</a>`}
          </div>
        </div>
        <div style="display:flex; gap:0.45rem;">
          <a href="${pg.link_url && !pg.content ? escapeHtml(pg.link_url) : `/p/${encodeURIComponent(pg.slug)}`}" target="_blank" class="btn btn-secondary btn-sm"><i class="bi bi-box-arrow-up-right"></i> Open</a>
          <button type="button" class="btn btn-secondary btn-sm" onclick="editAdminPage('${escapeHtml(pg.id)}')"><i class="bi bi-pencil"></i> Edit</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="deleteAdminPage('${escapeHtml(pg.id)}')"><i class="bi bi-trash"></i></button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<span style="color:var(--danger);">${escapeHtml(err.message)}</span>`;
  }
};

window.editAdminPage = function(pageId) {
  const pg = cachedAdminPages.find(p => p.id === pageId);
  if (!pg) return;
  document.getElementById('page-edit-id').value = pg.id;
  document.getElementById('page-title-input').value = pg.title || '';
  document.getElementById('page-slug-input').value = pg.slug || '';
  document.getElementById('page-placement-input').value = pg.placement || 'header';
  document.getElementById('page-linkurl-input').value = pg.link_url || '';
  document.getElementById('page-content-input').value = pg.content || '';
  document.getElementById('page-published-input').checked = Boolean(pg.is_published);
};

window.resetAdminPageForm = function() {
  document.getElementById('page-edit-id').value = '';
  document.getElementById('page-title-input').value = '';
  document.getElementById('page-slug-input').value = '';
  document.getElementById('page-placement-input').value = 'header';
  document.getElementById('page-linkurl-input').value = '';
  document.getElementById('page-content-input').value = '';
  document.getElementById('page-published-input').checked = true;
};

window.saveAdminPage = async function(e) {
  e.preventDefault();
  const editId = document.getElementById('page-edit-id')?.value.trim();
  const payload = {
    title: document.getElementById('page-title-input')?.value.trim(),
    slug: document.getElementById('page-slug-input')?.value.trim(),
    placement: document.getElementById('page-placement-input')?.value || 'header',
    linkUrl: document.getElementById('page-linkurl-input')?.value.trim(),
    content: document.getElementById('page-content-input')?.value || '',
    isPublished: Boolean(document.getElementById('page-published-input')?.checked),
  };
  try {
    const url = editId ? `${API_BASE}/pages/${encodeURIComponent(editId)}` : `${API_BASE}/pages`;
    const res = await fetch(url, {
      method: editId ? 'PUT' : 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save page');
    showToast(`Page "${data.page.title}" published!`, 'success');
    resetAdminPageForm();
    loadAdminPages();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.deleteAdminPage = async function(pageId) {
  if (!confirm('Delete this custom page/link?')) return;
  try {
    const res = await fetch(`${API_BASE}/pages/${encodeURIComponent(pageId)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    if (res.ok) {
      showToast('Page deleted.', 'info');
      loadAdminPages();
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

// ─── Editorial Resources & Blog CMS ──────────────────────────────────────────
let cachedAdminResources = [];

window.loadAdminResourcesList = async function() {
  const tbody = document.getElementById('admin-resources-table-body');
  if (!tbody) return;
  try {
    const res = await fetch(`${API_BASE}/resources`, {
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load resources');
    cachedAdminResources = data.resources || [];

    // Calculate KPIs
    const total = cachedAdminResources.length;
    const published = cachedAdminResources.filter(r => Boolean(r.is_published)).length;
    const drafts = total - published;
    const views = cachedAdminResources.reduce((acc, r) => acc + (Number(r.views_count) || 0), 0);

    const elTotal = document.getElementById('res-stat-total');
    const elPub = document.getElementById('res-stat-published');
    const elDrafts = document.getElementById('res-stat-drafts');
    const elViews = document.getElementById('res-stat-views');
    const elBadge = document.getElementById('res-badge-live-count');
    const elSideBadge = document.getElementById('resources-count-badge');

    if (elTotal) elTotal.textContent = total;
    if (elPub) elPub.textContent = published;
    if (elDrafts) elDrafts.textContent = drafts;
    if (elViews) elViews.textContent = views.toLocaleString();
    if (elBadge) elBadge.textContent = `${published} Live / ${total} Total`;
    if (elSideBadge) {
      elSideBadge.textContent = total;
      elSideBadge.style.display = total > 0 ? 'inline-block' : 'none';
    }

    window.filterAdminResourcesList();
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1.5rem; color:var(--danger);">${escapeHtml(err.message)}</td></tr>`;
  }
};

window.filterAdminResourcesList = function() {
  const tbody = document.getElementById('admin-resources-table-body');
  if (!tbody) return;

  const q = String(document.getElementById('res-filter-search')?.value || '').trim().toLowerCase();
  const cat = String(document.getElementById('res-filter-category')?.value || 'all');
  const status = String(document.getElementById('res-filter-status')?.value || 'all');

  let list = cachedAdminResources.slice();

  if (q) {
    list = list.filter(r =>
      (r.title || '').toLowerCase().includes(q) ||
      (r.slug || '').toLowerCase().includes(q) ||
      (r.summary || '').toLowerCase().includes(q) ||
      (r.tags || '').toLowerCase().includes(q)
    );
  }
  if (cat !== 'all') {
    list = list.filter(r => (r.category || '').toLowerCase() === cat.toLowerCase());
  }
  if (status === 'published') {
    list = list.filter(r => Boolean(r.is_published));
  } else if (status === 'draft') {
    list = list.filter(r => !Boolean(r.is_published));
  }

  renderAdminResourcesTable(list);
};

function renderAdminResourcesTable(list) {
  const tbody = document.getElementById('admin-resources-table-body');
  if (!tbody) return;

  if (!list.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align:center; padding:2rem; color:var(--text-muted);">
          <i class="bi bi-journal-x" style="font-size:1.6rem; display:block; margin-bottom:0.4rem; color:var(--text-muted);"></i>
          No articles match your filter criteria. Click <strong>+ Add New Article</strong> to publish one!
        </td>
      </tr>
    `;
    return;
  }

  const categoryColorMap = {
    'guides': 'badge-primary',
    'comparisons': 'badge-purple',
    'tech hiring': 'badge-success',
    'engineering': 'badge-warning',
    'company news': 'badge-info'
  };

  tbody.innerHTML = list.map(r => {
    const catClass = categoryColorMap[String(r.category || '').toLowerCase()] || 'badge-neutral';
    const cleanDate = r.updated_at ? new Date(r.updated_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '--';

    return `
      <tr>
        <td style="max-width:280px;">
          <div style="font-weight:700; color:var(--text); line-height:1.35; margin-bottom:0.25rem;">${escapeHtml(r.title)}</div>
          <div style="display:flex; align-items:center; gap:0.4rem; font-size:0.72rem; color:var(--text-muted);">
            <code style="background:var(--surface-elevated); padding:1px 5px; border-radius:3px;">/${escapeHtml(r.slug)}</code>
            <a href="/blog.html?slug=${encodeURIComponent(r.slug)}" target="_blank" style="color:var(--primary); text-decoration:none;" title="Preview Live Post"><i class="bi bi-box-arrow-up-right"></i></a>
          </div>
          ${r.tags ? `<div style="font-size:0.68rem; color:var(--text-muted); margin-top:0.2rem;"><i class="bi bi-tags"></i> ${escapeHtml(r.tags)}</div>` : ''}
        </td>
        <td>
          <span class="badge ${catClass}">${escapeHtml(r.category || 'Guides')}</span>
        </td>
        <td>
          <div style="font-weight:600; font-size:0.8rem; color:var(--text);">${escapeHtml(r.author_name || 'RoundOne Team')}</div>
          <div style="font-size:0.7rem; color:var(--text-muted);">${escapeHtml(r.author_role || 'Staff')}</div>
        </td>
        <td style="font-size:0.78rem; color:var(--text-muted);">
          <i class="bi bi-clock"></i> ${escapeHtml(r.read_time || '5 min read')}
        </td>
        <td>
          <button type="button" class="badge ${r.is_published ? 'badge-success' : 'badge-neutral'}" onclick="toggleResourcePublishStatus('${r.id}', ${Boolean(r.is_published)})" style="cursor:pointer; border:none;" title="Click to toggle status">
            ${r.is_published ? '<i class="bi bi-check2"></i> Published' : '<i class="bi bi-lock-fill"></i> Draft'}
          </button>
        </td>
        <td style="font-size:0.8rem; font-weight:600; color:var(--text);">
          <i class="bi bi-eye" style="color:var(--text-muted);"></i> ${(r.views_count || 0).toLocaleString()}
        </td>
        <td style="font-size:0.74rem; color:var(--text-muted);">
          ${cleanDate}
        </td>
        <td style="text-align:right;">
          <div style="display:inline-flex; gap:0.35rem; align-items:center;">
            <a href="/blog.html?slug=${encodeURIComponent(r.slug)}" target="_blank" class="btn btn-secondary btn-sm" title="View live article" style="padding:0.25rem 0.5rem;">
              <i class="bi bi-eye"></i>
            </a>
            <button type="button" class="btn btn-secondary btn-sm" onclick="openResourceEditorModal('${r.id}')" title="Edit article" style="padding:0.25rem 0.5rem;">
              <i class="bi bi-pencil-fill"></i>
            </button>
            <button type="button" class="btn btn-danger btn-sm" onclick="deleteAdminResource('${r.id}', '${escapeHtml(r.title).replace(/'/g, "\\'")}')" title="Delete article" style="padding:0.25rem 0.5rem;">
              <i class="bi bi-trash3-fill"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

window.openResourceEditorModal = async function(resourceId = null) {
  const modal = document.getElementById('modal-resource-editor');
  if (!modal) return;

  const elId = document.getElementById('res-input-id');
  const elTitle = document.getElementById('res-input-title');
  const elSlug = document.getElementById('res-input-slug');
  const elCat = document.getElementById('res-input-category');
  const elRead = document.getElementById('res-input-readtime');
  const elAuthor = document.getElementById('res-input-author');
  const elRole = document.getElementById('res-input-role');
  const elSort = document.getElementById('res-input-sort');
  const elImage = document.getElementById('res-input-image');
  const elTags = document.getElementById('res-input-tags');
  const elSummary = document.getElementById('res-input-summary');
  const elContent = document.getElementById('res-input-content');
  const elPub = document.getElementById('res-input-published');
  const elModalTitle = document.getElementById('resource-modal-title');

  if (resourceId) {
    if (elModalTitle) elModalTitle.innerHTML = '<i class="bi bi-pencil-square" style="color:var(--primary);"></i> Edit Resource Article';
    let r = cachedAdminResources.find(x => x.id === resourceId);
    if (!r) {
      try {
        const res = await fetch(`${API_BASE}/resources/${encodeURIComponent(resourceId)}`, {
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        const data = await res.json();
        r = data.resource;
      } catch (_) {}
    }
    if (r) {
      if (elId) elId.value = r.id;
      if (elTitle) elTitle.value = r.title || '';
      if (elSlug) elSlug.value = r.slug || '';
      if (elCat) elCat.value = r.category || 'Guides';
      if (elRead) elRead.value = r.read_time || '5 min read';
      if (elAuthor) elAuthor.value = r.author_name || 'RoundOne Team';
      if (elRole) elRole.value = r.author_role || 'Technical Recruitment';
      if (elSort) elSort.value = r.sort_order || 0;
      if (elImage) elImage.value = r.cover_image || '';
      if (elTags) elTags.value = r.tags || '';
      if (elSummary) elSummary.value = r.summary || '';
      if (elContent) elContent.value = r.content || '';
      if (elPub) elPub.checked = Boolean(r.is_published);
    }
  } else {
    if (elModalTitle) elModalTitle.innerHTML = '<i class="bi bi-plus-circle-fill" style="color:var(--primary);"></i> Create New Resource Article';
    if (elId) elId.value = '';
    if (elTitle) elTitle.value = '';
    if (elSlug) elSlug.value = '';
    if (elCat) elCat.value = 'Guides';
    if (elRead) elRead.value = '5 min read';
    if (elAuthor) elAuthor.value = 'RoundOne Team';
    if (elRole) elRole.value = 'Technical Recruitment';
    if (elSort) elSort.value = 0;
    if (elImage) elImage.value = '';
    if (elTags) elTags.value = '';
    if (elSummary) elSummary.value = '';
    if (elContent) elContent.value = '';
    if (elPub) elPub.checked = true;
  }

  modal.style.display = 'flex';
};

window.closeResourceEditorModal = function() {
  const modal = document.getElementById('modal-resource-editor');
  if (modal) modal.style.display = 'none';
};

window.autoGenerateResourceSlug = function(title) {
  const editId = document.getElementById('res-input-id')?.value;
  // Only auto-generate slug for new articles
  if (editId) return;
  const slugInput = document.getElementById('res-input-slug');
  if (slugInput) {
    slugInput.value = String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
  }
};

window.insertResourceMarkdown = function(prefix) {
  const textarea = document.getElementById('res-input-content');
  if (!textarea) return;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  textarea.value = text.substring(0, start) + prefix + text.substring(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + prefix.length;
};

window.wrapResourceSelection = function(before, after) {
  const textarea = document.getElementById('res-input-content');
  if (!textarea) return;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const selected = text.substring(start, end) || 'text';
  textarea.value = text.substring(0, start) + before + selected + after + text.substring(end);
  textarea.focus();
  textarea.selectionStart = start + before.length;
  textarea.selectionEnd = textarea.selectionStart + selected.length;
};

window.submitResourceForm = async function(forcePublish = null) {
  const editId = document.getElementById('res-input-id')?.value.trim();
  const title = String(document.getElementById('res-input-title')?.value || '').trim();
  const slug = String(document.getElementById('res-input-slug')?.value || '').trim();

  if (!title) {
    showToast('Please enter an article title.', 'warning');
    document.getElementById('res-input-title')?.focus();
    return;
  }
  if (!slug) {
    showToast('Please enter or generate a URL slug.', 'warning');
    document.getElementById('res-input-slug')?.focus();
    return;
  }

  let isPublished = Boolean(document.getElementById('res-input-published')?.checked);
  if (forcePublish !== null) isPublished = forcePublish;

  const payload = {
    title,
    slug,
    category: document.getElementById('res-input-category')?.value || 'Guides',
    read_time: document.getElementById('res-input-readtime')?.value.trim() || '5 min read',
    author_name: document.getElementById('res-input-author')?.value.trim() || 'RoundOne Team',
    author_role: document.getElementById('res-input-role')?.value.trim() || 'Technical Recruitment',
    sort_order: parseInt(document.getElementById('res-input-sort')?.value, 10) || 0,
    cover_image: document.getElementById('res-input-image')?.value.trim() || '',
    tags: document.getElementById('res-input-tags')?.value.trim() || '',
    summary: document.getElementById('res-input-summary')?.value.trim() || '',
    content: document.getElementById('res-input-content')?.value || '',
    is_published: isPublished
  };

  try {
    const url = editId ? `${API_BASE}/resources/${encodeURIComponent(editId)}` : `${API_BASE}/resources`;
    const res = await fetch(url, {
      method: editId ? 'PUT' : 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save resource article');

    showToast(`Article "${data.resource?.title || title}" ${isPublished ? 'published live' : 'saved as draft'}!`, 'success');
    closeResourceEditorModal();
    loadAdminResourcesList();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.toggleResourcePublishStatus = async function(id, currentStatus) {
  try {
    const res = await fetch(`${API_BASE}/resources/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ is_published: currentStatus ? 0 : 1 }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update article status');

    showToast(`Article is now ${currentStatus ? 'saved as Draft' : 'Published Live'}!`, 'info');
    loadAdminResourcesList();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.deleteAdminResource = function(id, title) {
  if (typeof openConfirmModal === 'function') {
    openConfirmModal({
      title: 'Delete Resource Article',
      message: `Are you sure you want to delete "${title}"?`,
      subtext: 'This article will be immediately removed from the live public blog and cannot be restored.',
      buttonText: 'Delete Article',
      onConfirm: async () => {
        try {
          const res = await fetch(`${API_BASE}/resources/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${adminToken}` },
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to delete article');
          showToast(`Article "${title}" deleted.`, 'info');
          loadAdminResourcesList();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      }
    });
  } else {
    if (!confirm(`Delete article "${title}"?`)) return;
    fetch(`${API_BASE}/resources/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    }).then(async res => {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete article');
      showToast(`Article deleted.`, 'info');
      loadAdminResourcesList();
    }).catch(err => showToast(err.message, 'danger'));
  }
};

window.loadServerDiagnostics = async function() {
  try {
    const [diagRes, otpRes] = await Promise.all([
      fetch(`${API_BASE}/server/diagnostics`, { headers: { 'Authorization': `Bearer ${adminToken}` } }),
      fetch(`${API_BASE}/auth/otps`, { headers: { 'Authorization': `Bearer ${adminToken}` } }),
    ]);
    const diag = await diagRes.json();
    const otps = await otpRes.json();
    if (!diagRes.ok) throw new Error(diag.error || 'Failed to fetch server diagnostics');

    const rt = diag.runtime || {};
    const dbInfo = diag.database || {};
    const integ = diag.integrations || {};

    const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    const mins = Math.floor((rt.uptimeSeconds || 0) / 60);
    setEl('srv-kpi-uptime', `${Math.floor(mins / 60)}h ${mins % 60}m`);
    setEl('srv-kpi-env', `${rt.nodeVersion || 'node'} · PID ${rt.pid || '--'} · ${rt.nodeEnv || 'dev'}`);
    setEl('srv-kpi-memory', `${rt.memoryRssMb || 0} / ${rt.memoryHeapMb || 0} MB`);
    setEl('srv-kpi-load', `Load: ${(rt.loadAvg || []).join(', ')} (${rt.platform || ''})`);

    const rails = [];
    if (integ.emailConfigured) rails.push(`Email:${integ.emailProvider}`);
    if (integ.upiDirectConfigured) rails.push('UPI');
    if (integ.bankTransferConfigured) rails.push('Bank');
    if (integ.stripeConfigured) rails.push('Stripe');
    if (integ.razorpayConfigured) rails.push('Razorpay');
    setEl('srv-kpi-rails', rails.length ? rails.join(' · ') : 'Demo / Unconfigured');
    setEl('srv-kpi-db', dbInfo.postgresConnected ? `PostgreSQL (${dbInfo.postgresLatencyMs}ms)` : 'SQLite Active');
    setEl('srv-kpi-ratelimits', String(diag.rateLimits?.totalBuckets || 0));

    const dbCountsEl = document.getElementById('srv-db-counts');
    if (dbCountsEl) {
      dbCountsEl.innerHTML = Object.entries(dbInfo.tableCounts || {}).map(([tbl, cnt]) => `
        <div style="display:flex; justify-content:space-between; padding:0.4rem 0; border-bottom:1px solid var(--border);">
          <code>${escapeHtml(tbl)}</code>
          <strong>${Number(cnt).toLocaleString()}</strong>
        </div>
      `).join('');
    }

    const otpsEl = document.getElementById('srv-otps-container');
    if (otpsEl) {
      const userList = otps.userOtps || [];
      const adminList = otps.adminOtps || [];
      otpsEl.innerHTML = `
        <div style="margin-bottom:0.75rem;">
          <strong style="color:var(--text);">Recruiter Pending Codes (${userList.length})</strong>
          ${userList.length === 0 ? '<div style="margin-top:0.25rem;">None pending.</div>' : userList.map(u => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; padding:0.4rem 0; border-bottom:1px solid var(--border);">
              <div>
                <strong>${escapeHtml(u.email)}</strong>
                <div style="font-size:0.7rem;">Code: <code style="color:var(--primary); font-weight:700;">${escapeHtml(u.verification_code)}</code> · ${escapeHtml(u.approval_status)}</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" onclick="adminForceVerifyById('${escapeHtml(u.id)}')">Verify</button>
            </div>
          `).join('')}
        </div>
        <div>
          <strong style="color:var(--text);">Recent Admin OTP Requests (${adminList.length})</strong>
          ${adminList.slice(0, 6).map(a => `
            <div style="display:flex; justify-content:space-between; padding:0.3rem 0; border-bottom:1px solid var(--border); font-size:0.72rem;">
              <span>${escapeHtml(a.email)} (${escapeHtml(a.purpose)})</span>
              <span><code>${escapeHtml(a.code)}</code> · ${a.used ? 'used' : 'active'}</span>
            </div>
          `).join('') || '<div>None</div>'}
        </div>
      `;
    }

    const logsEl = document.getElementById('srv-logs-container');
    if (logsEl) {
      const events = diag.events || [];
      logsEl.innerHTML = events.length
        ? events.map(ev => `
            <div style="padding:0.45rem 0; border-bottom:1px solid var(--border);">
              <span style="color:${ev.level === 'error' ? 'var(--danger)' : 'var(--warning)'}; font-weight:700;">[${escapeHtml(ev.level.toUpperCase())}]</span>
              <span style="color:var(--text-subtle);">${escapeHtml(ev.timestamp)}</span>
              <strong>${escapeHtml(ev.source)}</strong>: ${escapeHtml(ev.message)}
            </div>
          `).join('')
        : '<div style="padding:1rem; text-align:center;">No runtime server errors recorded in buffer.</div>';
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.adminForceVerifyById = async function(userId) {
  try {
    const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/verify-email`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'force_verify' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    showToast(data.message, 'success');
    loadServerDiagnostics();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.clearAllRateLimitsAdmin = async function() {
  try {
    const res = await fetch(`${API_BASE}/server/clear-rate-limits`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    showToast(data.message, 'success');
    loadServerDiagnostics();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.testPaymentConfigAdmin = async function() {
  const box = document.getElementById('srv-ops-feedback');
  try {
    const res = await fetch(`${API_BASE}/server/test-payment`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    if (box) {
      box.style.display = 'block';
      box.innerHTML = `<strong>${escapeHtml(data.message)}</strong><ul style="margin:0.4rem 0 0 1.2rem;">
        <li>Direct UPI QR: ${escapeHtml(data.checks.directUpi)}</li>
        <li>Bank Transfer: ${escapeHtml(data.checks.bankTransfer)}</li>
        <li>Stripe Card: ${escapeHtml(data.checks.stripeCard)}</li>
        <li>Razorpay: ${escapeHtml(data.checks.razorpay)}</li>
      </ul>`;
    }
    showToast(data.anyReady ? 'Payment config check passed!' : 'Payment setup incomplete', data.anyReady ? 'success' : 'warning');
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

window.clearServerLogsAdmin = async function() {
  try {
    const res = await fetch(`${API_BASE}/server/clear-logs`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` },
    });
    if (res.ok) {
      showToast('Server diagnostic log buffer cleared.', 'info');
      loadServerDiagnostics();
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }
};
