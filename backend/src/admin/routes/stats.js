import { studioStats } from '../../routes/questionStudio.js';
import { adminSeatCondition, ownerAddress } from '../adminTeam.js';
import { adminStore } from '../../db/adminStore.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';

export function registerStatsRoutes(adminRouter, { requireAdmin }) {
  // ─────────────────────────────────────────────────────────────────────────────
  // 2. PLATFORM OVERVIEW & LIVE METRICS
  // ─────────────────────────────────────────────────────────────────────────────

  adminRouter.get('/stats', requireAdmin, async (req, res) => {
    try {
      const userAgg = await adminStore.get(
        `
      SELECT
        SUM(CASE WHEN role != 'superadmin' THEN 1 ELSE 0 END) as total_users,
        SUM(CASE WHEN role != 'superadmin' AND approval_status = 'pending_approval' THEN 1 ELSE 0 END) as pending_users,
        SUM(CASE WHEN role != 'superadmin' AND approval_status = 'approved' THEN 1 ELSE 0 END) as approved_users,
        SUM(CASE WHEN role != 'superadmin' AND approval_status = 'suspended' THEN 1 ELSE 0 END) as suspended_users,
        SUM(CASE WHEN ${adminSeatCondition} THEN 1 ELSE 0 END) as admin_seats
      FROM users
    `,
        ownerAddress(),
      );

      const intvAgg = await adminStore.get(`
      SELECT
        COUNT(*) as total_interviews,
        SUM(CASE WHEN state IN ('completed', 'report_ready') THEN 1 ELSE 0 END) as completed_interviews,
        SUM(CASE WHEN state = 'in_progress' THEN 1 ELSE 0 END) as in_progress_interviews,
        SUM(CASE WHEN state = 'disqualified' THEN 1 ELSE 0 END) as disqualified_interviews,
        SUM(CASE WHEN started_at IS NOT NULL OR state IN ('in_progress','completed','report_ready','disqualified') THEN 1 ELSE 0 END) as attempted_interviews
      FROM interviews
    `);

      const countsAgg = await adminStore.get(`
      SELECT
        (SELECT COUNT(*) FROM organizations WHERE id != 'org_platform_admins') as total_orgs,
        (SELECT COUNT(*) FROM jobs) as total_jobs,
        (SELECT COUNT(*) FROM candidates) as total_candidates,
        (SELECT COUNT(*) FROM platform_activities WHERE date(created_at) = date('now')) as today_activities,
        (SELECT COUNT(*) FROM feedbacks) as total_feedbacks
    `);

      const tokenStats = await adminStore.get(`
      SELECT
        COALESCE(SUM(input_tokens), 0) as total_input,
        COALESCE(SUM(output_tokens), 0) as total_output,
        COALESCE(SUM(est_cost), 0) as total_cost_inr
      FROM usage_events
    `);

      // Candidate funnel data
      const funnelData = {
        invited: intvAgg.total_interviews || 0,
        attempted: intvAgg.attempted_interviews || 0,
        completed: intvAgg.completed_interviews || 0,
        disqualified: intvAgg.disqualified_interviews || 0,
        live: intvAgg.in_progress_interviews || 0,
        pending: Math.max(0, (intvAgg.total_interviews || 0) - (intvAgg.attempted_interviews || 0)),
      };

      // Score distribution buckets: 0-10, 10-20, ..., 90-100
      let scoreDistribution = [];
      try {
        scoreDistribution = await adminStore.all(`
        SELECT
          CASE
            WHEN json_extract(r.json, '$.overall_score') < 10 THEN '0-9'
            WHEN json_extract(r.json, '$.overall_score') < 20 THEN '10-19'
            WHEN json_extract(r.json, '$.overall_score') < 30 THEN '20-29'
            WHEN json_extract(r.json, '$.overall_score') < 40 THEN '30-39'
            WHEN json_extract(r.json, '$.overall_score') < 50 THEN '40-49'
            WHEN json_extract(r.json, '$.overall_score') < 60 THEN '50-59'
            WHEN json_extract(r.json, '$.overall_score') < 70 THEN '60-69'
            WHEN json_extract(r.json, '$.overall_score') < 80 THEN '70-79'
            WHEN json_extract(r.json, '$.overall_score') < 90 THEN '80-89'
            ELSE '90-100'
          END as range,
          COUNT(*) as count
        FROM reports r
        WHERE json_extract(r.json, '$.overall_score') IS NOT NULL
          AND typeof(json_extract(r.json, '$.overall_score')) IN ('integer','real')
        GROUP BY range
        ORDER BY range
      `);
      } catch {
        scoreDistribution = [];
      }

      // Top 5 active companies
      let topCompanies = [];
      try {
        topCompanies = await adminStore.all(`
        SELECT o.id, o.name, o.plan, o.included_interviews,
          (SELECT COUNT(*) FROM jobs j WHERE j.org_id = o.id) as job_count,
          (SELECT COUNT(*) FROM interviews i JOIN jobs j2 ON i.job_id = j2.id WHERE j2.org_id = o.id) as interview_count,
          (SELECT COUNT(*) FROM interviews i2 JOIN jobs j3 ON i2.job_id = j3.id WHERE j3.org_id = o.id AND i2.state IN ('completed','report_ready')) as completed_count,
          (SELECT COUNT(*) FROM interviews i3 JOIN jobs j4 ON i3.job_id = j4.id WHERE j4.org_id = o.id AND i3.state = 'in_progress') as live_count
        FROM organizations o
        WHERE o.id != 'org_platform_admins'
        ORDER BY interview_count DESC
        LIMIT 5
      `);
      } catch {
        topCompanies = [];
      }

      // Quick action items
      const quickActions = [];
      try {
        const liveCount = intvAgg.in_progress_interviews || 0;
        if (liveCount > 0)
          quickActions.push({
            type: 'live',
            label: `${liveCount} interview(s) happening right now`,
            icon: 'broadcast',
            tone: 'warning',
          });
        const pendingUsers = userAgg.pending_users || 0;
        if (pendingUsers > 0)
          quickActions.push({
            type: 'approval',
            label: `${pendingUsers} recruiter(s) awaiting approval`,
            icon: 'person-check',
            tone: 'danger',
          });
        const expiringCount =
          (
            await adminStore.get(
              `SELECT COUNT(*) as c FROM interviews WHERE state = 'created' AND expires_at IS NOT NULL AND datetime(expires_at) < datetime('now', '+24 hours') AND datetime(expires_at) > datetime('now')`,
            )
          )?.c || 0;
        if (expiringCount > 0)
          quickActions.push({
            type: 'expiring',
            label: `${expiringCount} interview link(s) expiring in 24h`,
            icon: 'clock-history',
            tone: 'warning',
          });
        const feedbacksToday =
          (
            await adminStore.get(
              `SELECT COUNT(*) as c FROM feedbacks WHERE date(created_at) = date('now')`,
            )
          )?.c || 0;
        if (feedbacksToday > 0)
          quickActions.push({
            type: 'feedback',
            label: `${feedbacksToday} new feedback(s) submitted today`,
            icon: 'chat-heart',
            tone: 'info',
          });
      } catch {
        /* non-critical */
      }

      // Average score
      let avgScore = null;
      try {
        const avg = await adminStore.get(
          `SELECT AVG(json_extract(r.json, '$.overall_score')) as avg_score FROM reports r WHERE json_extract(r.json, '$.overall_score') IS NOT NULL AND typeof(json_extract(r.json, '$.overall_score')) IN ('integer','real')`,
        );
        if (avg?.avg_score !== null && avg?.avg_score !== undefined)
          avgScore = Math.round(avg.avg_score);
      } catch {
        /* skip */
      }

      // Completion rate
      const completionRate =
        funnelData.attempted > 0
          ? Math.round((funnelData.completed / funnelData.attempted) * 100)
          : 0;

      const settingApproval = await adminStore.get(
        "SELECT value FROM platform_settings WHERE key = 'require_admin_approval'",
      );

      // 7-day trend series for Analytics Charts & Graphs
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        last7Days.push(d.toISOString().slice(0, 10));
      }

      const dailyInterviewsRows = await adminStore.all(`
      SELECT date(started_at) as day, COUNT(*) as count
      FROM interviews
      WHERE started_at IS NOT NULL AND date(started_at) >= date('now', '-6 days')
      GROUP BY date(started_at)
    `);
      const dailyInterviewsMap = new Map(dailyInterviewsRows.map((r) => [r.day, r.count]));

      const dailyUsersRows = await adminStore.all(`
      SELECT date(created_at) as day, COUNT(*) as count
      FROM users
      WHERE role != 'superadmin' AND date(created_at) >= date('now', '-6 days')
      GROUP BY date(created_at)
    `);
      const dailyUsersMap = new Map(dailyUsersRows.map((r) => [r.day, r.count]));

      const dailyActivitiesRows = await adminStore.all(`
      SELECT date(created_at) as day, COUNT(*) as count
      FROM platform_activities
      WHERE date(created_at) >= date('now', '-6 days')
      GROUP BY date(created_at)
    `);
      const dailyActivitiesMap = new Map(dailyActivitiesRows.map((r) => [r.day, r.count]));

      const chartSeries = {
        labels: last7Days.map((d) => {
          const parts = d.split('-');
          return `${parts[1]}/${parts[2]}`;
        }),
        days: last7Days,
        interviews: last7Days.map((d) => dailyInterviewsMap.get(d) || 0),
        users: last7Days.map((d) => dailyUsersMap.get(d) || 0),
        activities: last7Days.map((d) => dailyActivitiesMap.get(d) || 0),
      };

      res.json({
        success: true,
        stats: {
          studio: await studioStats().catch(() => null),
          users: {
            total: userAgg.total_users || 0,
            pending: userAgg.pending_users || 0,
            approved: userAgg.approved_users || 0,
            suspended: userAgg.suspended_users || 0,
          },
          orgs: countsAgg.total_orgs || 0,
          jobs: countsAgg.total_jobs || 0,
          interviews: {
            total: intvAgg.total_interviews || 0,
            completed: intvAgg.completed_interviews || 0,
            inProgress: intvAgg.in_progress_interviews || 0,
            disqualified: intvAgg.disqualified_interviews || 0,
            attempted: intvAgg.attempted_interviews || 0,
          },
          candidates: countsAgg.total_candidates || 0,
          feedbacks: countsAgg.total_feedbacks || 0,
          tokens: {
            inputTokens: tokenStats.total_input,
            outputTokens: tokenStats.total_output,
            estCostInr: tokenStats.total_cost_inr,
            estCostUsd: +(tokenStats.total_cost_inr / 85).toFixed(2),
          },
          admins: {
            occupied: userAgg.admin_seats || 0,
            max: null,
            remaining: null,
            unlimited: true,
          },
          funnel: funnelData,
          scoreDistribution,
          topCompanies,
          quickActions,
          avgScore,
          completionRate,
          activitiesToday: countsAgg.today_activities || 0,
          requireAdminApproval: settingApproval?.value === '1',
          charts: chartSeries,
        },
      });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });
}
