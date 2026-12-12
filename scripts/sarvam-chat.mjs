import { loadEnvFile } from 'node:process';
import { SarvamAIClient } from 'sarvamai';

loadEnvFile(new URL('../.env', import.meta.url));
const apiSubscriptionKey = process.env.SARVAM_API_KEY?.trim();
if (!apiSubscriptionKey) throw new Error('Set SARVAM_API_KEY in .env first.');

const client = new SarvamAIClient({ apiSubscriptionKey });
const reply = await client.chat.completionsV2({
  model: 'sarvam-105b',
  messages: [{ role: 'user', content: 'Say hello in one sentence.' }],
}, { maxRetries: 0, timeoutInSeconds: 30 });
console.log(reply.choices[0].message.content);
