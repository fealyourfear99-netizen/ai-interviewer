import type { CatalogBankQ, SelectedQuestionItem } from './types';

type Role = { title: string; skills: string; experienceRequired: string; jdText: string };

export function matchingExamples(bank: CatalogBankQ[], skills: string) {
  const terms = skills
    .toLowerCase()
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  return bank
    .filter((q) => q.question?.trim() && terms.includes(q.skill?.trim().toLowerCase() || ''))
    .slice(0, 12);
}

// Never serialize wizard state or raw bank records into a third-party prompt.
export function makeBrief(role: Role, company: string, selected: CatalogBankQ[]) {
  return JSON.stringify(
    {
      role: role.title,
      level: role.experienceRequired,
      skills: role.skills,
      duties: role.jdText,
      companyContext: company,
      approvedExamplesForThisCompany: selected
        .slice(0, 4)
        .map(({ skill, question }, i) => ({ id: 'E' + (i + 1), skill, question })),
    },
    null,
    2,
  );
}

export function parsePlan(input: string): string[] {
  let plan;
  try {
    if (input.length > 16000) throw Error();
    plan = JSON.parse(input.trim());
  } catch {
    throw Error('Use Copy on the approved n8n reply and paste its JSON here.');
  }
  const list = plan?.custom_questions;
  if (!Array.isArray(list) || list.length !== 6 || Object.keys(plan).length !== 1)
    throw Error('Expected only custom_questions with six questions. Leave out notes and scores.');
  const seen = new Set<string>();
  return list.map((item: unknown, index: number) => {
    if (
      typeof item !== 'string' ||
      !item.trim() ||
      item.length > 350 ||
      /[\r\n\u2028\u2029]/u.test(item)
    )
      throw Error('Question ' + (index + 1) + ' must be one line of up to 350 characters.');
    const key = item
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\p{P}\p{Z}\s]+/gu, '');
    if (!key || seen.has(key))
      throw Error('Question ' + (index + 1) + ' is empty or repeated. Revise it in n8n.');
    seen.add(key);
    return item.trim();
  });
}
export function applyPlan(
  previous: SelectedQuestionItem[],
  questions: string[],
): SelectedQuestionItem[] {
  return [
    ...questions.map((text, i) => ({
      uid: 'architect_' + i,
      source: 'ai_dynamic' as const,
      sourceLabel: 'Interview Architect',
      text,
    })),
    ...previous.filter((q) => q.source === 'leetcode'),
  ];
}
