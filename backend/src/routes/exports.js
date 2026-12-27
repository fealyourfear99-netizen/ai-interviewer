import { requireAuth } from '../auth/auth.js';

export function registerExportsRoutes(
  app,
  { normalizeThresholds, getOrgJobOrNull, fetchEnrichedJobInterviews },
) {
  // --- Shared Export Filter & Sort Helper for CSV / JSON Downloads ---
  async function buildFilteredJobExport(job, orgId, query = {}) {
    const { selectedCutoff, borderlineCutoff } = normalizeThresholds(
      query.selectedCutoff ?? job.selected_threshold,
      query.borderlineCutoff ?? job.borderline_threshold,
    );

    let items = await fetchEnrichedJobInterviews(job, orgId, selectedCutoff, borderlineCutoff);

    const catFilter = String(query.category || 'all').toLowerCase();
    if (catFilter === 'shortlisted' || catFilter === 'selected_borderline') {
      items = items.filter((i) => i.category === 'selected' || i.category === 'borderline');
    } else if (['selected', 'borderline', 'rejected', 'pending'].includes(catFilter)) {
      items = items.filter((i) => i.category === catFilter);
    }

    const searchTerm = String(query.search || '')
      .trim()
      .toLowerCase();
    if (searchTerm) {
      items = items.filter((i) => {
        const skillsText = (i.skills || [])
          .map((s) => s.skill)
          .join(' ')
          .toLowerCase();
        return (
          String(i.candidate_name || '')
            .toLowerCase()
            .includes(searchTerm) ||
          String(i.candidate_email || '')
            .toLowerCase()
            .includes(searchTerm) ||
          String(i.candidate_phone || '')
            .toLowerCase()
            .includes(searchTerm) ||
          skillsText.includes(searchTerm)
        );
      });
    }

    const sortMode = String(query.sort || 'score_desc');
    const tierOrder = { selected: 1, borderline: 2, pending: 3, rejected: 4 };
    items.sort((a, b) => {
      if (sortMode === 'score_asc') {
        return (a.score ?? -1) - (b.score ?? -1);
      }
      if (sortMode === 'name_asc') {
        return String(a.candidate_name || '').localeCompare(String(b.candidate_name || ''));
      }
      if (sortMode === 'recent') {
        const tA = new Date(a.ended_at || a.started_at || 0).getTime() || 0;
        const tB = new Date(b.ended_at || b.started_at || 0).getTime() || 0;
        return tB - tA;
      }
      // Default: Merit category tier, then point-wise score descending
      const tierDiff = (tierOrder[a.category] || 9) - (tierOrder[b.category] || 9);
      if (tierDiff !== 0) return tierDiff;
      return (b.score ?? -1) - (a.score ?? -1);
    });

    return { selectedCutoff, borderlineCutoff, items };
  }

  function escapeCsvCell(val) {
    const s = String(val ?? '')
      .replace(/\r?\n/g, ' ')
      .replace(/"/g, '""');
    return `"${s}"`;
  }

  // --- Rich CSV Export for ATS & Spreadsheet Integration ---
  app.get('/jobs/:id/export.csv', requireAuth, async (req, res) => {
    try {
      const job = await getOrgJobOrNull(req.params.id, req.user.org_id);
      if (!job) return res.status(404).send('Job not found');

      const { items } = await buildFilteredJobExport(job, req.user.org_id, req.query);

      const headers = [
        'Rank',
        'Candidate Name',
        'Email',
        'Phone',
        'Category',
        'Score (/100)',
        'AI Verdict',
        'Manual Decision',
        'Reviewer Note',
        'Top Skills Evaluated',
        'Proctor Warnings',
        'Disqualification Reason',
        'Source',
        'Duration (min)',
        'Started At',
        'Completed At',
        'Report Summary',
      ];
      let csv = '\uFEFF' + headers.join(',') + '\n';

      items.forEach((r, idx) => {
        const skillsSummary = (r.skills || []).map((s) => `${s.skill}:${s.score}/5`).join(' | ');
        const mins = r.duration_seconds !== null ? (r.duration_seconds / 60).toFixed(1) : '';
        const row = [
          idx + 1,
          r.candidate_name || '',
          r.candidate_email || '',
          r.candidate_phone || '',
          (r.category || 'pending').toUpperCase(),
          typeof r.score === 'number' ? r.score : '',
          r.verdict || r.state || 'N/A',
          r.manual_decision || 'Auto',
          r.reviewer_note || '',
          skillsSummary,
          r.proctor_warnings || 0,
          r.disqualified_reason || '',
          r.interview_source || r.candidate_source || 'direct',
          mins,
          r.started_at || '',
          r.ended_at || '',
          r.summary || '',
        ];
        csv += row.map(escapeCsvCell).join(',') + '\n';
      });

      const catSuffix =
        req.query.category && req.query.category !== 'all'
          ? `_${String(req.query.category).replace(/[^a-z0-9_]/gi, '')}`
          : '';
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="candidates_${job.title.replace(/[^a-z0-9]/gi, '_')}${catSuffix}.csv"`,
      );
      res.send(csv);
    } catch (err) {
      res.status(500).send('Export error: ' + err.message);
    }
  });

  // --- Structured JSON Export ---
  app.get('/jobs/:id/export.json', requireAuth, async (req, res) => {
    try {
      const job = await getOrgJobOrNull(req.params.id, req.user.org_id);
      if (!job) return res.status(404).json({ error: 'Job not found' });

      const { selectedCutoff, borderlineCutoff, items } = await buildFilteredJobExport(
        job,
        req.user.org_id,
        req.query,
      );
      const catSuffix =
        req.query.category && req.query.category !== 'all'
          ? `_${String(req.query.category).replace(/[^a-z0-9_]/gi, '')}`
          : '';

      res.setHeader(
        'Content-Disposition',
        `attachment; filename="candidates_${job.title.replace(/[^a-z0-9]/gi, '_')}${catSuffix}.json"`,
      );
      res.json({
        exported_at: new Date().toISOString(),
        job: {
          id: job.id,
          title: job.title,
          level: job.level,
          interview_type: job.interview_type,
          max_minutes: job.max_minutes,
          selected_threshold: selectedCutoff,
          borderline_threshold: borderlineCutoff,
        },
        total_exported: items.length,
        candidates: items.map((c, idx) => ({
          rank: idx + 1,
          interview_id: c.interview_id,
          candidate_name: c.candidate_name,
          candidate_email: c.candidate_email,
          candidate_phone: c.candidate_phone,
          category: c.category,
          score: c.score,
          verdict: c.verdict,
          manual_decision: c.manual_decision,
          reviewer_note: c.reviewer_note,
          reviewed_by: c.reviewed_by,
          skills: c.skills,
          proctor_warnings: c.proctor_warnings || 0,
          disqualified_reason: c.disqualified_reason || null,
          duration_seconds: c.duration_seconds,
          summary: c.summary,
          started_at: c.started_at,
          ended_at: c.ended_at,
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
