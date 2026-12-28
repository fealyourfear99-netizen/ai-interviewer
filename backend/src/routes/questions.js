import { registerStudio } from './questionStudio.js';
import crypto from 'crypto';
import { db } from '../db/database.js';
import { requireAuth } from '../auth/auth.js';
import { getPlannedQuestions } from '../interview/questionBank.js';
import {
  DOMAIN_FIELDS,
  TOP_COMPANIES,
  getCatalogQuestions,
} from '../interview/questionBankCatalog.js';
import {
  persistCustomQuestionToPostgres,
  deleteCustomQuestionFromPostgres,
  hydrateOrgCustomQuestionsFromPostgres,
} from '../services/supabaseLiveSync.js';

export function registerQuestionsRoutes(app) {
  registerStudio(app);
  // --- Questions Preview Endpoint (for company/recruiter to preview questions in advance) ---
  app.post('/api/questions/preview', (req, res) => {
    try {
      const {
        role = '',
        category = 'Software & Tech',
        skills = '',
        leetcode = '',
        max_questions = 6,
        custom_questions = '',
      } = req.body;
      const questions = getPlannedQuestions({
        role,
        category,
        skills,
        leetcode,
        maxQuestions: parseInt(max_questions, 10) || 6,
        customQuestions: custom_questions,
      });
      res.json({ success: true, count: questions.length, questions });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Question Bank: Curated Company-Wise Catalog & Org Custom Bank ---
  // Supports both /question-bank and /api/question-bank paths
  const handleGetCatalog = (req, res) => {
    try {
      const { field = 'all', company = 'all', search = '' } = req.query;
      const questions = getCatalogQuestions({ field, company, search });
      res.json({
        success: true,
        domains: DOMAIN_FIELDS,
        companies: TOP_COMPANIES,
        count: questions.length,
        questions,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
  app.get('/question-bank/catalog', handleGetCatalog);
  app.get('/api/question-bank/catalog', handleGetCatalog);

  const handleGetCustom = async (req, res) => {
    try {
      const orgId = req.user.org_id;
      await hydrateOrgCustomQuestionsFromPostgres(orgId);
      const rows = db
        .prepare(
          `
      SELECT * FROM org_question_bank WHERE org_id = ? ORDER BY created_at DESC
    `,
        )
        .all(orgId);
      res.json({ success: true, count: rows.length, questions: rows });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
  app.get('/question-bank/custom', requireAuth, handleGetCustom);
  app.get('/api/question-bank/custom', requireAuth, handleGetCustom);

  const handlePostCustom = async (req, res) => {
    try {
      const orgId = req.user.org_id;
      const {
        question,
        skill = '',
        category = '',
        difficulty = 'Medium',
        expected_answer = '',
        company_tag = '',
      } = req.body;
      if (!question || !question.trim()) {
        return res.status(400).json({ error: 'Question text is required' });
      }
      const id = 'q_custom_' + crypto.randomUUID();
      db.prepare(
        `
      INSERT INTO org_question_bank (id, org_id, question, skill, category, difficulty, expected_answer, company_tag)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
      ).run(
        id,
        orgId,
        question.trim(),
        skill.trim(),
        category.trim(),
        difficulty,
        expected_answer.trim(),
        company_tag.trim(),
      );

      const created = db.prepare(`SELECT * FROM org_question_bank WHERE id = ?`).get(id);
      await persistCustomQuestionToPostgres(created);
      res.json({ success: true, question: created });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
  app.post('/question-bank/custom', requireAuth, handlePostCustom);
  app.post('/api/question-bank/custom', requireAuth, handlePostCustom);

  const handleDeleteCustom = async (req, res) => {
    try {
      const orgId = req.user.org_id;
      const { id } = req.params;
      const result = db
        .prepare(`DELETE FROM org_question_bank WHERE id = ? AND org_id = ?`)
        .run(id, orgId);
      await deleteCustomQuestionFromPostgres(id, orgId);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Custom question not found or unauthorized' });
      }
      res.json({ success: true, message: 'Question deleted successfully' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  };
  app.delete('/question-bank/custom/:id', requireAuth, handleDeleteCustom);
  app.delete('/api/question-bank/custom/:id', requireAuth, handleDeleteCustom);
}
