// Optional manual real-provider AI QA smoke check.
// Refuses to run unless ALLOW_LIVE_AI_QA=RUN_LIVE_QA is explicitly set.
// Never used in routine PR/push CI.

const confirm = process.env.ALLOW_LIVE_AI_QA;
if (confirm !== 'RUN_LIVE_QA') {
  console.error(
    'Refusing to make billable API calls. Set ALLOW_LIVE_AI_QA=RUN_LIVE_QA to run live AI QA.',
  );
  process.exit(1);
}

const provider = (process.env.LIVE_QA_PROVIDER || 'deepgram').toLowerCase();
const maxRequests = Math.min(5, Math.max(1, Number(process.env.MAX_LIVE_QA_REQUESTS || 3)));
let made = 0;

function budget() {
  if (made >= maxRequests) {
    throw new Error(`Spend guard triggered: reached max ${maxRequests} live requests.`);
  }
  made += 1;
}

const samplePrompt = 'Hello. Can you hear me clearly?';

async function checkDeepgram() {
  const key = process.env.DEEPGRAM_QA_API_KEY?.trim();
  if (!key) {
    console.log('SKIP deepgram: DEEPGRAM_QA_API_KEY not configured.');
    return;
  }
  budget();
  const start = Date.now();
  const res = await fetch(
    'https://api.deepgram.com/v1/speak?model=aura-2-thalia-en&encoding=mp3&mip_opt_out=true',
    {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Token ${key}`,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({ text: samplePrompt }),
    },
  );
  const bytes = (await res.arrayBuffer()).byteLength;
  const elapsed = Date.now() - start;
  if (!res.ok || bytes <= 44) {
    throw new Error(`deepgram check failed: HTTP ${res.status}, bytes=${bytes}`);
  }
  console.log(`PASS deepgram: HTTP ${res.status}, bytes=${bytes}, latency=${elapsed}ms`);
}

async function checkSarvam() {
  const key = process.env.SARVAM_QA_API_KEY?.trim();
  if (!key) {
    console.log('SKIP sarvam: SARVAM_QA_API_KEY not configured.');
    return;
  }
  budget();
  const { SarvamAIClient } = await import('sarvamai');
  const start = Date.now();
  const client = new SarvamAIClient({ apiSubscriptionKey: key });
  const response = await client.textToSpeech.convert(
    {
      text: samplePrompt,
      model: 'bulbul:v3',
      language_code: 'en-IN',
      speaker: 'kavya',
      output_audio_codec: 'mp3',
    },
    { maxRetries: 0, timeoutInSeconds: 8 },
  );
  const audio = Buffer.from(response.audios?.[0] || '', 'base64');
  const elapsed = Date.now() - start;
  if (!audio.length) {
    throw new Error('sarvam check failed: empty audio response');
  }
  console.log(`PASS sarvam: bytes=${audio.length}, latency=${elapsed}ms`);
}

async function main() {
  const targets = provider === 'all' ? ['deepgram', 'sarvam'] : [provider];
  for (const target of targets) {
    if (target === 'deepgram') await checkDeepgram();
    else if (target === 'sarvam') await checkSarvam();
    else console.log(`SKIP ${target}: unsupported live QA target.`);
  }
  console.log(`Completed live AI QA check (${made}/${maxRequests} requests used).`);
}

main().catch((err) => {
  console.error('Live AI QA failed:', err.message);
  process.exit(1);
});
