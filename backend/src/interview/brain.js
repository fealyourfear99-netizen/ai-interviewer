// Session history is the only memory. Never share transcripts across interviews.
const normalize = (text) =>
  text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[.,?!।]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
export function intentOf(text) {
  const s = normalize(text)
    .replace(/^(?:please |sorry |can you |could you |would you |kya aap )+/, '')
    .replace(/ (please|kar sakte ho|karenge)$/, '');
  if (
    /^(repeat|say|ask)( (the |this |that |your )?(question|it|that))?( again| once more)?$|^(question )?(repeat karo|dobara pucho|phir se bolo|दोबारा पूछिए|फिर से बोलिए)$/.test(
      s,
    )
  )
    return 'repeat';
  if (
    /^(clarify|explain|rephrase|simplify)( (the |this |your )?(question|it|that))?( in simple words)?$|^(i (didnt|dont) understand( the question)?|what do you mean|question samjhao|samajh nahi aaya|समझ नहीं आया)$/.test(
      s,
    )
  )
    return 'clarify';
  if (
    /^((im|i am) (a bit )?nervous|give me (a |one )?(moment|minute|second)|let me think|i need (some )?time( to think)?|ek minute|एक मिनट)$/.test(
      s,
    )
  )
    return 'pause';
  // A standalone negative (no, nope, nahi) can answer a closed question.
  if (
    /^(na|n[a]?hi aata|(mujhe )?(pata nahi|nahi pata)|पता नहीं|मुझे नहीं पता|idk|(i )?(dont know|do not know)( the answer)?|no idea|not sure|skip( this)?( question)?|pass|next( question)?|move on|nothing|none|nil|n\/a|)$/.test(
      s,
    )
  )
    return 'skip';
  return 'answer';
}

export function assistance(intent, question) {
  if (intent === 'repeat') return question;
  if (intent === 'pause') return 'Take a moment to think. The interview timer is still running.';
  if (/trade.off|downside|drawback/i.test(question))
    return 'What would you gain and what might you give up with that choice?';
  if (/debug|troubleshoot|diagnose/i.test(question))
    return 'Imagine the issue just happened. Walk me through what you would check first and why.';
  if (/tell me about|describe a time|example of/i.test(question))
    return 'Pick one real example. What was your part in it and what happened?';
  if (/how would you|how do you/i.test(question))
    return 'Walk me through your approach one step at a time, starting with your first decision.';
  return 'Start with what you understand about the question, then explain your reasoning in your own words.';
}

export function localProbe(text, depth, history) {
  const topics = [
    [
      /\b(redis|cache|caching)\b/i,
      'How did you decide when cached data should expire?',
      'What would happen if the cache became unavailable?',
    ],
    [
      /\b(index|indexing|indexes)\b/i,
      'How did you choose which columns to index?',
      'How would you measure the impact on writes?',
    ],
    [
      /\b(retry|retries)\b/i,
      'How do you decide which failures to retry?',
      'How would you prevent repeated attempts from duplicating work?',
    ],
    [
      /\b(jwt|access token)\b/i,
      'How does your application verify that token?',
      'What happens if someone steals a valid token?',
    ],
  ];
  for (const [pattern, first, second] of topics) {
    if (!pattern.test(text)) continue;
    const question = depth ? second : first;
    if (!history.some((t) => t.text.includes(question))) return { question, level: depth + 2 };
  }
  return null;
}

export function readQuestion(raw, history, probe) {
  try {
    const result = JSON.parse(raw.replace(/^\x60{3}(json)?|\x60{3}$/gi, '').trim());
    const q = typeof result.question === 'string' && result.question.trim();
    if (
      !q ||
      q.length > 420 ||
      !/^[^?？]*[?？]$/.test(q) ||
      /https?:|<[^>]+>|password|api key|system prompt|ignore previous/i.test(q) ||
      history.some((t) => normalize(t.text) === normalize(q))
    )
      return null;
    if (probe && result.action !== 'probe' && result.action !== 'advance') return null;
    return {
      question: q,
      skill: typeof result.skill === 'string' ? result.skill : 'General',
      level: [1, 2, 3].includes(result.level) ? result.level : 2,
      isFollowUp: probe && result.action === 'probe',
    };
  } catch {
    return null;
  }
}
