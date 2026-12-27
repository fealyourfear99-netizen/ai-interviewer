# I1 · Interview room events, version 1

Piyush maintains the [runtime schemas](../../backend/src/interview/events.js). The [browser helpers](../../frontend/src/lib/roomEvents.ts) build outbound messages. The [two-room fixture](../../tests/test_room_events.mjs) is an executable example with isolated SQLite and synthetic speech.

## Producers and receivers

| Event              | Producer                                              | Receiver                     | Effect                                                                                                       |
| ------------------ | ----------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `session.started`  | Aditya, fullscreen room after consent                 | Piyush, interview controller | Request the first question with revision 0 and a null turn ID.                                               |
| `question.ready`   | Piyush, interview controller                          | Aditya, room and playback    | Render the saved question, use spokenText for playback and expose its voice or coding mode.                  |
| `transcript.final` | Himanshu, speech adapter                              | Aditya, response editor      | Append a recognized clip once to the current draft. The candidate can edit or discard it.                    |
| `answer.final`     | Harshit, submission integration in the candidate room | Piyush, interview controller | Save the confirmed text against the current prompt. Repeat and clarification commands leave the prompt open. |
| `integrity.event`  | Harshit, room interruption listener                   | Aditya, review timeline      | Record a warning independently of the transcript. No skill points are deducted.                              |

## Wire format

Each event carries `version`, `type`, `interviewId`, `turnId`, `revision`, `eventId` and a UTC ISO `timestamp`. The invitation in the request URL determines the authorized interview. Never copy the token into an event. The turn ID is the saved AI question ID. Its index is the revision, usually 1, 3, 5 and so on. Use the server's question context, never the client clock, to order submissions.

- Send `{event}` to `POST /i/:token/answer` for start and final answer. Stable IDs are `start:<interviewId>`, `question:<turnId>` and `answer:<turnId>`. An answer carries `text`. The response supplies the next question in `event`, assistance for the same question or completion. Refresh via `GET /i/:token` and use `currentQuestion`.
- Send audio and a JSON-encoded `context` containing just the interview ID, turn ID and revision to `POST /i/:token/transcribe`. The server checks before and after recognition. Each result has a UUID and text. Only submitted answers enter the permanent transcript.
- Send `{event}` to `POST /i/:token/proctor-event` with a UUID and one signal from `tab_switch`, `focus_interruption`, `fullscreen_interruption` or `microphone_interruption`. Retry with the same ID. A candidate may attach a reason once using `call`, `browser` or `other`. Store the server receipt time separately. No clipboard content, camera frames, disqualification commands or answer text belong here.

## Failure and replay rules

Invalid envelopes return 400. A wrong session, conflicting retry or outdated question returns 409. Unusable audio or missing evidence of speech returns 422. Keep the draft for retry. A matching immediate replay returns the saved outcome with `duplicate: true` and performs no second write. Repeated warning delivery cannot increment the count twice. A second tab cannot replace an accepted answer. The server checks the invitation and saved turns under the existing per-session write lock. Older flat requests are supported for existing clients and lack the new envelope checks.

Run `npm test` for contract and scoring regressions. After `npm run build`, run `node tests/audio-retry-ui.mjs` for six questions, interrupted capture, a mismatched clip, duplicate transcript delivery, typed fallback and report reload. These are local fixtures. Live provider quality, PostgreSQL concurrency and the voice-to-coding transition require separate verification.
