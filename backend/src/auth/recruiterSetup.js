import { Router } from 'express';
import { db, isPostgresConfigured } from '../db/database.js';
import { getPostgresPool } from '../db/postgres.js';
import { getEffectiveSubscriptionPlans } from '../billing/pricing.js';
import { getEffectivePaymentConfig } from '../services/platformConfigService.js';
import { recordServerEvent } from '../services/serverMonitorService.js';

export const recruiterSetupRouter = Router();
let schemaReady;

function preparePostgresSchema(pool) {
  if (!schemaReady) {
    schemaReady = pool.query('ALTER TABLE organizations ADD COLUMN IF NOT EXISTS discovery_source VARCHAR(64)')
      .catch(error => { schemaReady = undefined; throw error; });
  }
  return schemaReady;
}

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ').map(code => countryNames.of(code)).sort();
const choices = {
  companySize: ['Just me', '2–10', '11–50', '51–200', '201–1,000', '1,001+'],
  industry: ['Technology', 'Recruitment and staffing', 'Consulting', 'Retail and commerce', 'Finance', 'Healthcare', 'Education', 'Manufacturing', 'Government or nonprofit', 'Other'],
  country: countries,
  discoverySource: ['Search engine', 'Colleague or friend', 'Social media', 'GitHub', 'Event or community', 'Other', 'Prefer not to say'],
};

const ownerPredicate = `u.org_id = organizations.id AND u.id = ? AND u.password_hash <> 'jwt_rehydrated'
  AND COALESCE(NULLIF(u.org_role, ''), u.role) IN ('owner','admin')`;
const identity = user => [user.org_id, user.id];
const numbered = sql => { let index = 0; return sql.replace(/\?/g, () => '$' + (++index)); };

recruiterSetupRouter.get('/', async (req, res) => {
  try {
    const sql = `SELECT 1 FROM organizations WHERE id = ? AND EXISTS (SELECT 1 FROM users u WHERE ${ownerPredicate})`;
    const args = identity(req.user);
    const permitted = req.user.id && (isPostgresConfigured()
      ? (await getPostgresPool().query(numbered(sql), args)).rowCount
      : db.prepare(sql).get(...args));
    if (!permitted) return res.json({ eligible: false });
  } catch {
    return res.status(503).json({ error: 'Could not check workspace access.' });
  }
  const plans = getEffectiveSubscriptionPlans().filter(p => ['monthly_1', 'quarterly'].includes(p.id));
  res.json({ eligible: true, choices, plans, usdToInrRate: getEffectivePaymentConfig().usdToInrRate });
});

recruiterSetupRouter.post('/', async (req, res) => {
  const { companyName, industry, companySize, country, discoverySource } = req.body || {};
  if (typeof companyName !== 'string' || !companyName.trim() || companyName.trim().length > 128 ||
      !Object.entries(choices).every(([key, values]) => values.includes(req.body?.[key]))) {
    return res.status(400).json({ error: 'Choose a valid answer for each question and a company name of up to 128 characters.' });
  }
  const args = [companyName.trim(), industry, companySize, country, discoverySource, ...identity(req.user)];
  if (!req.user.id) return res.sendStatus(403);
  try {
    // Check membership in the same store as the organization being updated.
    const update = `UPDATE organizations SET name = ?, industry = ?, company_size = ?, country = ?, discovery_source = ?
      WHERE id = ? AND EXISTS (SELECT 1 FROM users u WHERE ${ownerPredicate})`;
    if (isPostgresConfigured()) {
      const pool = getPostgresPool();
      await preparePostgresSchema(pool);
      const result = await pool.query(numbered(update), args);
      if (!result.rowCount) return res.status(403).json({ error: 'A workspace owner or admin must complete company setup.' });
      db.prepare('UPDATE organizations SET name = ?, industry = ?, company_size = ?, country = ?, discovery_source = ? WHERE id = ?').run(...args.slice(0, 6));
    } else if (!db.prepare(update).run(...args).changes) {
      return res.status(403).json({ error: 'A workspace owner or admin must complete company setup.' });
    }
    res.json({ success: true });
  } catch (error) {
    recordServerEvent({ level: 'error', source: 'auth.recruiter_setup', message: error.message });
    res.status(503).json({ error: 'Your company setup could not be saved. Please try again.' });
  }
});
