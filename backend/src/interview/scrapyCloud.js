import { setTimeout as sleep } from 'node:timers/promises';
import { invalid, publicPage } from './companyKnowledge.js';

// Scrapy Cloud does not expose the student discount in the jobs API. Only the
// operator may enable a project after verifying its free allocation in Billing.
export function freeProject() {
  const project = process.env.SCRAPY_CLOUD_FREE_PROJECT?.trim();
  const key = process.env.SCRAPY_CLOUD_API_KEY?.trim();
  if (!key || !/^[1-9]\d{0,11}$/.test(project || '')) return null;
  return { project, key };
}

function checkJob(job, project) {
  if (typeof job !== 'string' || !/^\d+\/\d+\/\d+$/.test(job) || job.split('/')[0] !== project)
    invalid('Unexpected Scrapy Cloud job. Use public notes instead.', 502);
}

async function cloud(request, key, url, body) {
  const response = await request(url, {
    method: body ? 'POST' : 'GET',
    body,
    headers: { Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64') },
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
    cache: 'no-store',
  });
  if (!response.ok) invalid('Scrapy Cloud is unavailable. Use public notes instead.', 502);
  return response.json();
}

export async function schedulePage(url, { project, key }, request = fetch) {
  const page = publicPage(url).href;
  const result = await cloud(
    request,
    key,
    'https://app.zyte.com/api/run.json',
    new URLSearchParams({ project, spider: 'company_page', units: '1', page }),
  );
  if (result.status !== 'ok')
    invalid('Could not start the page check. Use public notes instead.', 502);
  checkJob(result.jobid, project);
  return result.jobid;
}

// Resume a server-owned job after a refresh, timeout or a busy free worker.
export async function collectPage({ url, job }, { project, key }, request = fetch) {
  checkJob(job, project);
  const end = Date.now() + 18000;
  do {
    const status = await cloud(request, key, 'https://storage.zyte.com/jobs/' + job);
    if (['pending', 'running'].includes(status.state)) {
      await sleep(1800);
      continue;
    }
    if (
      status.state !== 'finished' ||
      status.close_reason !== 'finished' ||
      status.spider !== 'company_page'
    )
      invalid('The page could not be read. Check access or paste public notes.', 422);
    const row = await cloud(request, key, 'https://storage.zyte.com/items/' + job + '/0');
    if (row?.url !== url || typeof row.text !== 'string' || !row.text.trim())
      invalid('No readable text on this page. Try another public page or paste notes.', 422);
    return row.text.slice(0, 30000);
  } while (Date.now() < end);
  return null;
}
