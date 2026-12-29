import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { withTransaction, initPostgresSchema, checkPostgresConnection } from './postgres.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultPath = path.resolve(__dirname, '../../../ai_interviewer.db');

// Pass JSON text directly to pg. A parsed JS array is sent as a PostgreSQL
// array, and parsing large JSON numbers in JS can lose precision.
function jsonText(value) {
  return value == null || value === '' ? null : value;
}

// Older installations allowed free text in these two job fields.
function jobSetting(value, type) {
  if (type !== 'jsonb' || value == null) return value;
  try {
    JSON.parse(value);
    return value;
  } catch {
    return JSON.stringify(value);
  }
}

// On replay an existing ID may have newer contents, but it must still
// belong to the same parent before we attach more records to it.
const parents = new Map([
  ['users', ['org_id']],
  ['jobs', ['org_id']],
  ['candidates', ['org_id']],
  ['interviews', ['job_id', 'candidate_id']],
  ['turns', ['interview_id']],
  ['usage_events', ['org_id', 'interview_id', 'kind']],
  ['reports', ['interview_id']],
]);
async function checkParent(client, table, row) {
  const keys = parents.get(table);
  if (!keys) return;
  const { rows } = await client.query(
    'SELECT ' + keys.join(',') + ' FROM ' + table + ' WHERE id=$1 FOR SHARE',
    [row.id],
  );
  if (!rows.length || keys.some((key) => rows[0][key] !== row[key])) {
    throw Object.assign(new Error('Conflicting parent'), { code: 'parent mismatch' });
  }
}

export async function runMigration({ sqlitePath = defaultPath, schemaOnly = false } = {}) {
  console.log('======================================================');
  console.log('🚀 FlexHire: SQLite → PostgreSQL Data Migration');
  console.log('======================================================\n');

  // 1. Verify PostgreSQL connection
  console.log('1. Checking PostgreSQL connection...');
  const health = await checkPostgresConnection();
  if (!health.connected) {
    const msg = `Could not connect to PostgreSQL: ${health.error}`;
    console.error('\n❌ ' + msg);
    console.log('👉 Please set DATABASE_URL in your .env file or environment variables:');
    console.log('   DATABASE_URL="postgresql://postgres:password@localhost:5432/ai_interviewer"');
    console.log('   or use a free managed PostgreSQL cloud database:');
    console.log('   - Supabase (https://supabase.com) - free PostgreSQL with JSONB & pgvector');
    console.log('   - Neon (https://neon.tech) - free serverless PostgreSQL');
    console.log('\n   If using local Docker, start PostgreSQL with:');
    console.log(
      '   docker run --name ai-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ai_interviewer -p 5432:5432 -d postgres:16-alpine\n',
    );
    throw new Error(msg);
  }

  console.log(
    `✓ Connected to PostgreSQL (${health.version.split(' ')[0]} ${health.version.split(' ')[1]}) in ${health.latencyMs}ms\n`,
  );

  // 2. Initialize PostgreSQL tables and indexes
  console.log('2. Bootstrapping PostgreSQL schema from schema.postgres.sql...');
  await initPostgresSchema();
  console.log('✓ Tables, indexes, and constraints ready\n');

  if (schemaOnly) return { success: true, schemaOnly: true, counts: {} };

  // 3. Connect to SQLite
  if (!fs.existsSync(sqlitePath)) {
    console.log('⚠️ No existing SQLite database file found at:', sqlitePath);
    console.log('PostgreSQL schema is ready without importing any rows.');
    return { success: true, schemaOnly: true, counts: {} };
  }

  console.log('3. Connecting to existing SQLite database at:', sqlitePath);

  const jobTypes = {};

  const migrationCounts = {};

  // Table migration definitions in topological dependency order
  const tables = [
    {
      name: 'organizations',
      sqliteSql: 'SELECT * FROM organizations',
      insertSql: `
        INSERT INTO organizations (id, name, website, industry, company_size, country, plan, included_interviews, subscription_plan_id, subscription_expires_at, stripe_customer_id, stripe_subscription_id, stripe_subscription_status, created_at, discovery_source, extra_hr_seats, preferred_language)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.name,
        r.website,
        r.industry,
        r.company_size,
        r.country,
        r.plan,
        r.included_interviews,
        r.subscription_plan_id,
        r.subscription_expires_at,
        r.stripe_customer_id || null,
        r.stripe_subscription_id || null,
        r.stripe_subscription_status || null,
        r.created_at,
        r.discovery_source || null,
        r.extra_hr_seats ?? 0,
        r.preferred_language ?? 'en',
      ],
    },
    {
      name: 'users',
      sqliteSql: 'SELECT * FROM users',
      insertSql: `
        INSERT INTO users (id, org_id, full_name, phone, job_title, email, password_hash, role, admin_uid, is_verified, verification_code, approval_status, last_login_at, admin_notes, created_at, org_role)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.full_name,
        r.phone,
        r.job_title,
        r.email,
        r.password_hash,
        r.role,
        r.admin_uid || null,
        r.is_verified,
        r.verification_code,
        r.approval_status,
        r.last_login_at,
        r.admin_notes,
        r.created_at,
        r.org_role === undefined ? 'owner' : r.org_role,
      ],
    },
    {
      name: 'provider_keys',
      sqliteSql: 'SELECT * FROM provider_keys',
      insertSql: `
        INSERT INTO provider_keys (id, org_id, provider, key_encrypted, key_last4, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.provider,
        r.key_encrypted,
        r.key_last4,
        r.status,
        r.created_at,
      ],
    },
    {
      name: 'jobs',
      sqliteSql: 'SELECT * FROM jobs',
      insertSql: `
        INSERT INTO jobs (id, org_id, title, jd_text, skills, level, max_minutes, max_questions, qualifications, interview_type, question_mode, custom_questions, terminal_required, word_editor_required, resume_required, purpose, experience_required, assessment_rules, leetcode_problem, compiler_languages, category, show_timer, auto_submit_timer, dsa_time_limit_ms, dsa_memory_limit_mb, dsa_question_mode, dsa_questions_count, dsa_blind_mode, created_at, hiring_closed, selected_threshold, borderline_threshold, results_config)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.title,
        r.jd_text,
        r.skills,
        r.level,
        r.max_minutes,
        r.max_questions,
        r.qualifications,
        r.interview_type,
        r.question_mode,
        jobSetting(r.custom_questions, jobTypes.custom_questions),
        r.terminal_required,
        r.word_editor_required,
        r.resume_required,
        r.purpose,
        r.experience_required,
        jobSetting(r.assessment_rules, jobTypes.assessment_rules),
        r.leetcode_problem,
        r.compiler_languages,
        r.category,
        r.show_timer,
        r.auto_submit_timer,
        r.dsa_time_limit_ms || 2000,
        r.dsa_memory_limit_mb || 256,
        r.dsa_question_mode || 'solve',
        r.dsa_questions_count || 1,
        r.dsa_blind_mode ?? 1,
        r.created_at,
        r.hiring_closed ?? 0,
        r.selected_threshold ?? 70,
        r.borderline_threshold ?? 50,
        r.results_config,
      ],
    },
    {
      name: 'candidates',
      sqliteSql: 'SELECT * FROM candidates',
      insertSql: `
        INSERT INTO candidates (id, org_id, name, email, phone, source, resume_text, consent_at, consent_version, deleted_at, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.name,
        r.email,
        r.phone,
        r.source,
        r.resume_text,
        r.consent_at,
        r.consent_version,
        r.deleted_at,
        r.created_at,
      ],
    },
    {
      name: 'interviews',
      sqliteSql: 'SELECT * FROM interviews',
      insertSql: `
        INSERT INTO interviews (id, job_id, candidate_id, token_hash, state, started_at, ended_at, expires_at, link_timer_minutes, show_timer, auto_submit_timer, proctor_warnings, disqualified_reason, proctor_logs, dispatch_status, dispatch_channel, source, dsa_result, code_draft, code_lang, code_history, answer_draft, draft_version)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.job_id,
        r.candidate_id,
        r.token_hash,
        r.state,
        r.started_at,
        r.ended_at,
        r.expires_at,
        r.link_timer_minutes,
        r.show_timer,
        r.auto_submit_timer,
        r.proctor_warnings,
        r.disqualified_reason,
        jsonText(r.proctor_logs),
        r.dispatch_status,
        r.dispatch_channel,
        r.source,
        jsonText(r.dsa_result),
        r.code_draft,
        r.code_lang ?? 'javascript',
        jsonText(r.code_history),
        r.answer_draft ?? null,
        r.draft_version ?? 0,
      ],
    },
    {
      name: 'turns',
      sqliteSql: 'SELECT * FROM turns',
      insertSql: `
        INSERT INTO turns (id, interview_id, idx, role, text, skill, level, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [r.id, r.interview_id, r.idx, r.role, r.text, r.skill, r.level, r.created_at],
    },
    {
      name: 'usage_events',
      sqliteSql:
        "SELECT * FROM usage_events WHERE kind='interview_completed' AND id='completion_' || interview_id",
      insertSql:
        'INSERT INTO usage_events (id, org_id, interview_id, kind, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
      mapRow: (r) => [r.id, r.org_id, r.interview_id, r.kind, r.created_at],
    },
    {
      name: 'reports',
      sqliteSql: 'SELECT * FROM reports',
      insertSql: `
        INSERT INTO reports (id, interview_id, json, model, reviewed_by, reviewer_note, created_at, manual_decision)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.interview_id,
        jsonText(r.json),
        r.model,
        r.reviewed_by,
        r.reviewer_note,
        r.created_at,
        r.manual_decision ?? null,
      ],
    },
    {
      name: 'candidate_reports',
      sqliteSql: 'SELECT * FROM candidate_reports',
      insertSql: `INSERT INTO candidate_reports (interview_id, outcome, feedback, ai_score, published_at)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (interview_id) DO NOTHING`,
      mapRow: (r) => [r.interview_id, r.outcome, r.feedback, r.ai_score, r.published_at],
    },
    {
      name: 'billing_orders',
      sqliteSql: 'SELECT * FROM billing_orders',
      insertSql: `
        INSERT INTO billing_orders (id, org_id, type, plan_id, quantity, duration_minutes, amount_usd, status, paid_at, quote_json, stripe_session_id, stripe_invoice_id, invoice_pdf_url, hosted_invoice_url, coupon_code, discount_usd, payment_method, utr_number, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.type,
        r.plan_id,
        r.quantity,
        r.duration_minutes,
        r.amount_usd,
        r.status,
        r.paid_at,
        jsonText(r.quote_json),
        r.stripe_session_id || null,
        r.stripe_invoice_id || null,
        r.invoice_pdf_url || null,
        r.hosted_invoice_url || null,
        r.coupon_code || null,
        r.discount_usd || 0,
        r.payment_method || null,
        r.utr_number || null,
        r.created_at,
      ],
    },
    {
      name: 'billing_coupons',
      sqliteSql: 'SELECT * FROM billing_coupons',
      insertSql: `
        INSERT INTO billing_coupons (code, discount_percent, discount_usd, max_uses, used_count, active, expires_at, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (code) DO NOTHING`,
      mapRow: (r) => [
        r.code,
        r.discount_percent || 0,
        r.discount_usd || 0,
        r.max_uses || 100,
        r.used_count || 0,
        r.active ?? 1,
        r.expires_at || null,
        r.created_at,
      ],
    },
    {
      name: 'site_pages',
      sqliteSql: 'SELECT * FROM site_pages',
      insertSql: `
        INSERT INTO site_pages (id, slug, title, content, link_url, placement, is_published, sort_order, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.slug,
        r.title,
        r.content || '',
        r.link_url || '',
        r.placement || 'header',
        r.is_published ?? 1,
        r.sort_order || 0,
        r.created_at,
        r.updated_at,
      ],
    },
    {
      name: 'billing_events',
      sqliteSql: 'SELECT * FROM billing_events',
      insertSql: `
        INSERT INTO billing_events (id, org_id, order_id, event, amount_usd, created_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [r.id, r.org_id, r.order_id, r.event, r.amount_usd, r.created_at],
    },
    {
      name: 'org_question_bank',
      sqliteSql: 'SELECT * FROM org_question_bank',
      insertSql: `
        INSERT INTO org_question_bank (id, org_id, question, skill, category, difficulty, expected_answer, company_tag, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.question,
        r.skill,
        r.category,
        r.difficulty,
        r.expected_answer,
        r.company_tag,
        r.created_at,
      ],
    },
    {
      name: 'admin_team',
      sqliteSql: 'SELECT email,permission FROM admin_team',
      insertSql:
        'INSERT INTO admin_team(email,permission) VALUES ($1,$2) ON CONFLICT(email) DO NOTHING',
      mapRow: (r) => [r.email, r.permission],
    },
    {
      // admin_access contains ephemeral login challenges and sessions. Never import them.
      name: 'admin_invites',
      sqliteSql: 'SELECT * FROM admin_invites',
      insertSql: `
        INSERT INTO admin_invites (id, code_hash, label, created_by, used_by, is_used, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO UPDATE SET
          is_used = GREATEST(admin_invites.is_used, EXCLUDED.is_used),
          used_by = COALESCE(admin_invites.used_by, EXCLUDED.used_by)
      `,
      mapRow: (r) => [r.id, r.code_hash, r.label, r.created_by, r.used_by, r.is_used, r.created_at],
    },
    {
      // Never import email challenges. Encrypted MFA requires the same vault key.
      name: 'admin_mfa',
      sqliteSql: 'SELECT email,secret,last_step FROM admin_mfa',
      insertSql:
        'INSERT INTO admin_mfa(email,secret,last_step) VALUES ($1,$2,$3) ON CONFLICT(email) DO NOTHING',
      mapRow: (r) => [r.email, r.secret, r.last_step],
    },
    {
      name: 'platform_activities',
      sqliteSql: 'SELECT * FROM platform_activities',
      insertSql: `
        INSERT INTO platform_activities (id, action, actor_type, actor_id, actor_email, actor_name, org_id, entity_type, entity_id, details, ip_address, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.action,
        r.actor_type,
        r.actor_id,
        r.actor_email,
        r.actor_name,
        r.org_id,
        r.entity_type,
        r.entity_id,
        jsonText(r.details),
        r.ip_address,
        r.created_at,
      ],
    },
    {
      name: 'platform_settings',
      sqliteSql: 'SELECT * FROM platform_settings',
      insertSql: `
        INSERT INTO platform_settings (key, value, updated_at)
        VALUES ($1, $2, $3)
        ON CONFLICT (key) DO NOTHING`,
      mapRow: (r) => [r.key, r.value, r.updated_at],
    },
    {
      name: 'feedbacks',
      sqliteSql: 'SELECT * FROM feedbacks',
      insertSql: `
        INSERT INTO feedbacks (id, user_name, user_email, rating, category, message, source_page, email_sent, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.user_name,
        r.user_email,
        r.rating,
        r.category,
        r.message,
        r.source_page,
        r.email_sent,
        r.created_at,
      ],
    },
    {
      name: 'org_team_invites',
      sqliteSql: 'SELECT * FROM org_team_invites',
      insertSql: `
        INSERT INTO org_team_invites (id, org_id, email, org_role, token_hash, invited_by, status, expires_at, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.email,
        r.org_role,
        r.token_hash,
        r.invited_by,
        r.status,
        r.expires_at,
        r.created_at,
      ],
    },
    {
      name: 'org_webhooks',
      sqliteSql: 'SELECT * FROM org_webhooks',
      insertSql: `
        INSERT INTO org_webhooks (id, org_id, name, url, secret, events, is_active, last_triggered_at, last_status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.name,
        r.url,
        r.secret,
        r.events,
        r.is_active,
        r.last_triggered_at,
        r.last_status,
        r.created_at,
      ],
    },
    {
      name: 'webhook_deliveries',
      sqliteSql: 'SELECT * FROM webhook_deliveries',
      insertSql: `
        INSERT INTO webhook_deliveries (id, webhook_id, org_id, event, payload, status_code, response_body, success, duration_ms, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.webhook_id,
        r.org_id,
        r.event,
        jsonText(r.payload),
        r.status_code,
        r.response_body,
        r.success,
        r.duration_ms,
        r.created_at,
      ],
    },
    {
      name: 'proctor_snapshots',
      sqliteSql: 'SELECT * FROM proctor_snapshots',
      insertSql: `
        INSERT INTO proctor_snapshots (id, interview_id, reason, image_data, created_at)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [r.id, r.interview_id, r.reason, r.image_data, r.created_at],
    },
    {
      name: 'report_shares',
      sqliteSql: 'SELECT * FROM report_shares',
      insertSql: `
        INSERT INTO report_shares (id, interview_id, org_id, token_hash, hide_pii, expires_at, created_by, view_count, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING`,
      mapRow: (r) => [
        r.id,
        r.interview_id,
        r.org_id,
        r.token_hash,
        r.hide_pii,
        r.expires_at,
        r.created_by,
        r.view_count,
        r.created_at,
      ],
    },
    {
      name: 'org_custom_problems',
      sqliteSql: 'SELECT * FROM org_custom_problems',
      insertSql: `
        INSERT INTO org_custom_problems (id, org_id, title, difficulty, description, function_name_js, function_name_py, starter_js, starter_py, starter_sql, test_cases_json, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (id) DO NOTHING
      `,
      mapRow: (r) => [
        r.id,
        r.org_id,
        r.title,
        r.difficulty,
        r.description,
        r.function_name_js,
        r.function_name_py,
        r.starter_js,
        r.starter_py,
        r.starter_sql,
        jsonText(r.test_cases_json),
        r.created_at,
      ],
    },
  ];

  // Hold a single read snapshot even if the app writes to SQLite during import.
  const sqlite = new Database(sqlitePath, { readonly: true });
  const existing = {};
  try {
    sqlite.exec('BEGIN');
    const hasTable = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
    await withTransaction(async (client) => {
      const fields =
        await client.query(`SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema='public' AND table_name='jobs' AND column_name IN ('custom_questions','assessment_rules')`);
      for (const field of fields.rows) jobTypes[field.column_name] = field.data_type;
      for (const table of tables) {
        if (!hasTable.get(table.name)) {
          console.log('Absent in SQLite:', table.name);
          continue;
        }
        let written = 0;
        let seen = 0;
        try {
          for (const row of sqlite.prepare(table.sqliteSql).iterate()) {
            seen++;
            const result = await client.query(table.insertSql, table.mapRow(row));
            if (result.rowCount === 0) await checkParent(client, table.name, row);
            written += result.rowCount;
          }
        } catch (error) {
          // Do not include row contents or parameter values in logs or API errors.
          throw new Error(
            `Import failed at ${table.name} (row ${seen}, ${error.code || 'mapping error'}). Rolling back data changes.`,
          );
        }
        migrationCounts[table.name] = written;
        existing[table.name] = seen - written;
      }
    });
  } finally {
    sqlite.close();
  }
  console.log('PostgreSQL import committed. Rows written:', migrationCounts);
  console.log('Existing rows retained:', existing);
  return { success: true, counts: migrationCounts, existing };
}

if (process.argv[1] && process.argv[1].endsWith('migrateToPostgres.js')) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--schema-only'))
    throw new Error('Expected no arguments or --schema-only');
  runMigration({ schemaOnly: args.length === 1 })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal migration error:', err.message);
      process.exit(1);
    });
}
