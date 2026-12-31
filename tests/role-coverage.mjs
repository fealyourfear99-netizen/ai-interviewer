import assert from 'node:assert/strict';
import { ROLE_CATEGORIES, getDefaultsForRole } from '../frontend/src/data/roleCatalog.ts';
const roles = ROLE_CATEGORIES.flatMap(({ category, roles }) =>
  roles.map((role) => {
    const { skills, jd } = getDefaultsForRole(role, category);
    const targets = skills.split(',').map((v) => v.trim());
    assert.ok(
      targets.length >= 4 && targets.length <= 10 && targets.every((v) => v && v.length <= 65),
      role,
    );
    assert.equal(new Set(targets).size, targets.length, role);
    return { role, skills: targets, description: jd, category };
  }),
);
assert.equal(new Set(roles.map((r) => r.role)).size, roles.length);
assert.equal(
  new Set(roles.map((r) => r.skills.join(','))).size,
  roles.length,
  'Shared category skills hide role-specific tasks',
);
assert.match(
  roles.find((r) => r.role === 'Embedded Systems Engineer').skills.join(','),
  /firmware/i,
);
assert.ok(roles.length >= 116);
if (process.argv.includes('--json')) console.log(JSON.stringify(roles));
else console.log(roles.length, 'distinct role briefs verified');
