import { randomUUID } from 'node:crypto';
import { readContext, requireCurrent, roomEvents } from '../interview/events.js';
import { missingAnswerStatus } from '../interview/missingAnswer.js';
import { hydrateInterviewFromPostgres } from '../services/supabaseLiveSync.js';
import { readInterviewSession } from '../interview/sessionStore.js';
import { hiringBlocked } from '../interview/hiring.js';
import { getProviderForOrg } from '../interview/engine.js';
import { auraAudio } from '../services/voice/deepgramAura.js';
import { waveNetAudio, previewText } from '../services/voice/waveNet.js';
import {
  generateNeuralAudio,
  generateSarvamAudio,
  NEURAL_VOICES,
} from '../services/voice/neuralTtsService.js';

export function registerSpeechRoutes(app, { upload, getOrHydrateInterview }) {
  // --- Universal Cross-Browser Speech-to-Text Endpoint (Safari, Firefox, Chrome, Edge, Mobile) ---
  app.post('/i/:token/transcribe', upload.single('audio'), async (req, res) => {
    try {
      const rawToken = req.params.token;

      let interview = getOrHydrateInterview(rawToken);
      if (!interview) {
        await hydrateInterviewFromPostgres(rawToken);
        interview = getOrHydrateInterview(rawToken);
      }
      if (!interview) return res.status(404).json({ error: 'Invalid interview session' });
      if (
        !['completed', 'report_ready', 'disqualified'].includes(interview.state) &&
        (await hiringBlocked(res, interview.job_id))
      )
        return;

      if (['completed', 'report_ready', 'disqualified'].includes(interview.state)) {
        return res.status(400).json({ error: 'Interview session is not active' });
      }

      let audioBuffer = null;
      let mimeType = 'audio/webm';

      if (req.file) {
        audioBuffer = req.file.buffer;
        mimeType = req.file.mimetype || 'audio/webm';
      } else if (req.body && req.body.audioBase64) {
        audioBuffer = Buffer.from(req.body.audioBase64, 'base64');
        mimeType = req.body.mimeType || 'audio/webm';
      }

      if (!audioBuffer || audioBuffer.length === 0) {
        return res.status(400).json({ error: 'No audio stream or buffer received' });
      }

      const context = req.body?.context === undefined ? null : readContext(req.body.context);
      if (context) requireCurrent(await readInterviewSession(rawToken), context);
      const provider = getProviderForOrg(interview.org_id);
      const transcript = await provider.transcribeAudio(audioBuffer, mimeType);

      if (missingAnswerStatus(transcript))
        return res
          .status(422)
          .json({ error: 'No speech detected. Try recording again or type your answer.' });
      // Another tab may have answered while speech recognition was running.
      if (context) requireCurrent(await readInterviewSession(rawToken), context);
      res.json({
        success: true,
        ...(context && {
          event: roomEvents['transcript.final'].parse({
            ...context,
            version: 1,
            type: 'transcript.final',
            eventId: randomUUID(),
            timestamp: new Date().toISOString(),
            text: transcript,
          }),
        }),
        transcript,
        bytesReceived: audioBuffer.length,
      });
    } catch (err) {
      res.locals.incidentCause = err;
      if (err.status === 409 || err.status === 400)
        return res
          .status(err.status)
          .json({ error: 'Invalid recording context. Reload the interview.' });
      res.status(503).json({
        error:
          'Transcription is unavailable. Type your answer below. Your existing text has been kept.',
      });
    }
  });

  // --- Microsoft Neural Text-to-Speech Engine Endpoint (ElevenLabs Quality) ---
  app.post('/api/tts/speak', async (req, res) => {
    try {
      const text = (req.body && req.body.text) || '';
      const voiceName = (req.body && req.body.voice) || 'en-IN-female';

      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for TTS synthesis' });
      }

      if (text.trim().length > 2500)
        return res.status(400).json({ error: 'Question exceeds the voice length limit.' });
      const hindi = /[\u0900-\u097f]/.test(text);
      const useGoogle = Boolean(process.env.GOOGLE_TTS_CREDENTIALS_JSON);
      const useAura =
        Boolean(process.env.DEEPGRAM_API_KEY?.trim()) && !hindi && text.trim().length <= 2000;
      const preview = text === previewText && !req.body.interviewToken;
      const sendAudio = (audio, provider) =>
        res
          .set({
            'Cache-Control': 'no-store',
            'X-Voice-Provider': provider,
          })
          .type('audio/mpeg')
          .send(audio);
      if (req.body.interviewToken && (useAura || useGoogle || process.env.SARVAM_API_KEY)) {
        const { interview, turns } = await readInterviewSession(req.body.interviewToken);
        if (
          interview.state !== 'in_progress' ||
          !turns.some((turn) => turn.role === 'ai' && turn.text === text)
        ) {
          return res.status(403).json({ error: 'Choose a question from your active interview.' });
        }
      }
      if (preview || req.body.interviewToken) {
        const providers = [];
        if (useAura) providers.push(['deepgram-aura-2', auraAudio]);
        if (useGoogle) providers.push(['google-wavenet', waveNetAudio]);
        if (process.env.TTS_PRIMARY === 'wavenet') providers.reverse();
        for (const [name, generate] of providers) {
          try {
            return sendAudio(
              await generate(text.trim(), (error) => {
                res.locals.voiceFallback ??= { from: name, error };
              }),
              name,
            );
          } catch (err) {
            res.locals.voiceFallback ??= { from: name, error: err };
            // Never log credentials, invitation tokens or interview text.
            const status = /^(?:WaveNet|Aura) HTTP (\d{3})$/.exec(err.message)?.[1];
            console.warn('[TTS] Provider unavailable', name, status || '');
          }
        }
      }
      if (!useGoogle && req.body.interviewToken && process.env.SARVAM_API_KEY) {
        try {
          return sendAudio(await generateSarvamAudio(text.trim()), 'sarvam');
        } catch (err) {
          res.locals.voiceFallback ??= { from: 'sarvam', error: err };
          console.warn('[TTS] Sarvam unavailable. Trying the backup voice.');
        }
      }

      const voice = hindi
        ? NEURAL_VOICES['hi-IN-female']
        : NEURAL_VOICES[voiceName] || NEURAL_VOICES['en-IN-female'];
      const audio = await generateNeuralAudio(text.trim(), { voice });
      if (!audio.length) throw new Error('Empty speech response');
      return sendAudio(audio, 'microsoft');
    } catch (err) {
      res.locals.incidentCause = err;
      res
        .status(err.status || 503)
        .json({ error: 'Interviewer audio is temporarily unavailable.' });
    }
  });

  app.get('/api/tts/speak', async (req, res) => {
    try {
      const text = req.query.text || '';
      const voiceName = req.query.voice || 'en-IN-female';

      if (!text || text.trim().length === 0) {
        return res.status(400).send('Text query param is required');
      }

      const voiceKey = NEURAL_VOICES[voiceName] || NEURAL_VOICES['en-IN-female'];
      const audioBuffer = await generateNeuralAudio(text.trim(), { voice: voiceKey });

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', audioBuffer.length);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(audioBuffer);
    } catch (err) {
      res.locals.incidentCause = err;
      res.status(500).send('TTS Error: ' + err.message);
    }
  });
}
