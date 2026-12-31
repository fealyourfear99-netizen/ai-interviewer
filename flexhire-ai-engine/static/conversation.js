// Conversational turns can read a draft, but only the builder handles edits.
let conversation = null;
function answerFor(raw, plan, step, previous) {
  const s = raw
    .toLowerCase()
    .trim()
    .replace(/[’']/g, '')
    .replace(/[.,!?:;]+$/g, '')
    .replace(/\s+/g, ' ');
  const hi =
    /\b(kaun|kon|kya|kaise|kitne|kitna|kaisi|aap|tum|tu|mujhe|batao|mera|meri|hai|ho|karu|chahiye|ky|kyaaa|hmm)\b|[\u0900-\u097f]/.test(
      s,
    );
  const say = (en, hindi) => (hi ? hindi : en);
  const reply = (text, topic = '', offer = '') => ({ text, topic, offer });
  const { role, count, items, budget } = plan;
  const mins = items.reduce((n, q) => n + q.minutes, 0),
    left = count - items.length;
  const summary = !role
    ? say('No position selected yet.', 'Abhi position select nahi hui hai.')
    : !count
      ? say(
          role + ' is selected. The question count is still open.',
          role + ' select hai. Question count abhi decide nahi hua.',
        )
      : say(
          role +
            ' · ' +
            items.length +
            ' of ' +
            count +
            ' questions prepared, ' +
            left +
            ' remaining. Planned duration is ' +
            mins +
            ' min' +
            (budget ? ' out of ' + budget : '') +
            '.',
          role +
            ' ke ' +
            count +
            ' mein se ' +
            items.length +
            ' sawaal ready hain, ' +
            left +
            ' baaki hain. Abhi ' +
            mins +
            ' min plan hue hain' +
            (budget ? ' (budget ' + budget + ' min)' : '') +
            '.',
        );
  const explicit =
    /^(?:please )?(?:add|ask|insert|manual|include)\s+(?:(?:a|this|the|one)\s+)?(?:(?:spoken|voice|coding|interview)\s+)?(?:question|qsn|sawal)\b|^(?:question|qsn|sawal)\s*:|^add\s+(?:what|how|who|why|explain|describe|tell)\b/i;
  const command =
    /^(?:please )?(?:generate|create|make|prepare|add|ask|plan|design|include|write|build)\b.*\b(?:interview|questions?|qsn|coding|compiler|dsa|repository|two sum|test cases?)\b|\b(?:banao|bana do|add karo|add kar do|poochho|pucho|rakho)\b/;
  const question =
    /^(?:hey |hi |hello )?(?:who|what|whats|where|when|why|which|how|whos|is|are|can|could|do|does|should|will|would|tell me|explain|describe|suggest|recommend|kya|ky|kaise|kitne|kitna|kon|kaun|batao|tum|aap|tu)\b|\b(?:kya|kaise|kitne|kitna|batao|kyun)\b|[?？]/;
  const negated = /\b(?:dont|do not|never|mat|nahi|nhi|cancel|stop)\b/;
  if (negated.test(s))
    return reply(
      say('Okay, I’ve left the plan unchanged.', 'Theek hai, plan mein koi change nahi kiya.'),
    );
  if (step === 'build' && explicit.test(s)) return null;
  if (
    /^(?:continue|resume|back to interview|lets continue|aage badho|aage chalo|wapas chalo)$/.test(
      s,
    )
  )
    return { resume: true };
  if (
    /(?:who (?:exactly )?(?:are|r) (?:you|u)|whats? (?:is )?(?:your|ur) name|introduce yourself|tell me about yourself|are you (?:a |an )?(?:bot|human|ai)|(?:tum|tu|aap) (?:ho )?(?:kaun|kon)|(?:kaun|kon) ho|(?:tumhara|aapka|tera) (?:naam|name)|आप कौन|तुम कौन)/.test(
      s,
    )
  )
    return reply(
      say(
        'I’m FlexHire AI, your interview planning assistant. I can talk through hiring decisions, explain a technical concept or review your draft. You can chat with me without adding a question.',
        'Main FlexHire AI hoon, aapka interview planning assistant. Aap mujhse hiring, technical concepts ya apne draft par baat kar sakte ho. Baat karne se koi question add nahi hoga.',
      ),
      'identity',
    );
  if (
    /^(?:hi+|hey+|hello+|hii+|namaste|namaskar|hola|good (?:morning|afternoon|evening)|yo)(?: (?:there|bro|bhai|flexhire|ai|everyone))?$/.test(
      s,
    )
  )
    return reply(
      role
        ? 'Hi! We were working on ' + role + '. What’s on your mind?'
        : 'Hi! I’m FlexHire AI. What would you like to talk about?',
      'hello',
    );
  if (
    /^(?:(?:hi+|hey+|hello+)[,! ]+)?(?:how (?:are|r) (?:you|u)|hru|how is it going|kaise ho|kaisi ho|kya haal|whats up)(?: (?:today|doing|bhai|bro|hai|aap|tum|yaar))*$/.test(
      s,
    )
  )
    return reply(
      say('I’m here and ready to help. How’s your day going?', 'Main ready hoon! Aap kaise ho?'),
    );
  if (
    /^(thanks|thank you|dhanyavaad|shukriya|ok|okay|good|nice|great|theek hai|badhiya)(?: .*)?$/.test(
      s,
    )
  )
    return reply(
      say(
        'You’re welcome. We can pick up whenever you’re ready.',
        'Bilkul. Jab chahein, yahin se continue kar sakte hain.',
      ),
    );
  if (
    /^(help|features|options|what can (?:you|u) do|what do (?:you|u) do|how can (?:you|u) help|what are your capabilities)|(?:kya|ky) (?:kya )?kar sak|kya kaam/.test(
      s,
    )
  )
    return reply(
      say(
        'I can suggest interview formats, explain coding tasks, check timing and summarize your plan. Try “What would you recommend?” or “How much time is left?”',
        'Main interview format suggest kar sakta hoon, coding task samjha sakta hoon aur timing check kar sakta hoon. “Mera plan batao” ya “Kitna time bacha hai?” pooch kar dekho.',
      ),
      'help',
    );
  if (step === 'count' && /^(?:do|teen|ek)(?: (?:sawaal|sawal|questions?|qsn))?$/.test(s))
    return null;
  if (
    command.test(s) &&
    !/[?？]$/.test(raw.trim()) &&
    !/^(?:how|why|what|should|can|could|kya|kaise)\b/.test(s)
  )
    return null;
  const asks = question.test(s);
  if (
    /^(?:review|check|critique|evaluate|analyse|analyze) (?:my |the |this )?(?:draft|plan|interview|questions)|(?:plan|draft) (?:kaisa|check|review)/.test(
      s,
    )
  ) {
    if (!items.length)
      return reply(
        summary + ' Add a question and I can check timing, coverage and repetition.',
        'review',
      );
    const notes = [];
    if (budget && mins > budget) notes.push('You’re ' + (mins - budget) + ' minutes over budget.');
    if (budget && left > 0 && mins <= budget)
      notes.push(
        'You have about ' + Math.floor((budget - mins) / left) + ' minutes per remaining question.',
      );
    const seen = new Set();
    items.forEach((q, i) => {
      const key = q.text.toLowerCase().replace(/\W/g, '');
      if (seen.has(key)) notes.push('Q' + (i + 1) + ' repeats an earlier question.');
      seen.add(key);
      if (q.kind === 'code' && q.minutes < 8)
        notes.push(
          'Q' + (i + 1) + ' is short for coding. Allow time to run and explain the solution.',
        );
      if (q.kind === 'code' && q.tests.length < 2)
        notes.push('Add a boundary test to Q' + (i + 1) + '.');
    });
    if (items.every((q) => q.kind === 'voice'))
      notes.push('Consider a practical scenario to see how the candidate applies their knowledge.');
    return reply(
      summary +
        '\n' +
        (notes.join('\n') ||
          'No repeated prompts or obvious timing issues. Check whether each question covers a different skill.'),
      'review',
    );
  }
  if (
    /what (?:questions? )?should i ask|suggest (?:a |one |an )?(?:sample |interview )?question|(?:example|sample) question|kya (?:puchu|poochu|puchna)|sawaal suggest/.test(
      s,
    ) ||
    (previous?.topic === 'idea' &&
      /^(?:another|another one|one more|aur|ek aur|next|something else)$/.test(s))
  ) {
    if (!role) return reply('Which role should I suggest a question for?', 'idea');
    return { topic: 'idea', offer: 'question' };
  }
  if (
    step === 'build' &&
    !asks &&
    (/^(?:edit|change|delete|remove|update|set)?\s*(?:question|qsn|sawal|q)\s*#?\d+\b/i.test(s) ||
      /^(?:https:\/\/github\.com\/|coding task|repository task|manual:)/.test(s))
  )
    return null;
  const qnum = s.match(/\b(?:q|qsn|question|sawal)\s*#?(\d+)/);
  if (asks && qnum) {
    const item = items[Number(qnum[1]) - 1];
    return reply(
      item
        ? 'Q' + qnum[1] + ' · ' + item.minutes + ' min · ' + item.kind + '\n' + item.text
        : 'Q' + qnum[1] + ' hasn’t been added yet. ' + summary,
      'plan',
    );
  }
  if (
    /^(?:summary|status|plan|progress|my draft|my plan|show (?:me )?(?:the |my )?(?:draft|plan|questions)|summari[sz]e)\b/.test(
      s,
    ) ||
    (asks &&
      /\b(?:my role|which role|selected|position|draft|my plan|kitne|remaining|left|bache|baaki|bacha|how many|duration|time|minutes|so far|progress|status|chose|choose|mera role|interview plan|current role)\b/.test(
        s,
      ) &&
      !/recommend|suggest|should|ideal|chahiye/.test(s))
  ) {
    return reply(
      summary +
        (items.length && /list|show|questions so far|summary/.test(s)
          ? '\n' +
            items
              .map((q, i) => 'Q' + (i + 1) + ' · ' + q.minutes + ' min · ' + q.text.slice(0, 110))
              .join('\n')
          : ''),
      'plan',
    );
  }
  if (
    /recommend|suggest|advice|ideal|how (?:many|long).*should|kitne.*chahiye|kya rakhu|best format/.test(
      s,
    )
  ) {
    const dev = /engineer|developer|programmer|sde|software|backend|frontend/i.test(role);
    const amount = count || 4;
    const length = budget || amount * 4 + (dev ? 12 : 0);
    const split =
      dev && amount > 1 && length >= amount + 10
        ? 'Reserve ' +
          Math.min(20, length - amount + 1, Math.floor(length * 0.6)) +
          ' minutes for one coding exercise. Use the other ' +
          (amount - 1) +
          ' for project decisions and debugging.'
        : 'Start with one real scenario and ask for the reasoning behind the decision.';
    return reply(
      'For ' +
        (role || 'an initial screening') +
        ', I’d plan ' +
        amount +
        ' question' +
        (amount > 1 ? 's' : '') +
        ' in ' +
        length +
        ' minutes. ' +
        split +
        ' Leave time for a follow-up.',
      'advice',
    );
  }
  if (previous?.topic === 'advice' && /^(why|why so|kyun|kyu|reason)$/.test(s))
    return reply(
      'A short practical example shows how the candidate makes decisions. A follow-up lets you check their reasoning without rushing through a long list.',
      'advice',
    );
  if (asks && /leetcode|compiler|coding task|test cases?|github|repository/.test(s)) {
    if (/github|repository/.test(s))
      return reply(
        'Choose Public repository, paste a public GitHub project URL and select Analyze repository. I inspect the file tree and one source file without executing it.',
        'repo',
      );
    return reply(
      'Open Coding task to write a question, choose a local LeetCode example or try a prompt. The JavaScript runner calls solve(input) for each JSON case and checks the returned value against the expected output.',
      'coding',
    );
  }
  if (asks && /two sum|binary search|recursion|\bdsa\b|rest api|\bapi\b/.test(s)) {
    if (/two sum/.test(s))
      return reply(
        'Two Sum asks for two different indices whose values add up to a target. For [2, 7, 11] and target 9, the answer is [0, 1].',
        'coding',
      );
    if (/binary search/.test(s))
      return reply(
        'Binary search finds a target in sorted data by checking the middle and discarding half of the remaining range each time. It takes O(log n) comparisons.',
        'coding',
      );
    if (/recursion/.test(s))
      return reply(
        'Recursion means solving a smaller version of the same problem until a base case ends the calls.',
        'coding',
      );
    if (/api/.test(s))
      return reply(
        'An API defines how programs request data or actions from each other. A REST API typically exposes resources through HTTP methods like GET and POST.',
        'coding',
      );
    return reply(
      'DSA means data structures and algorithms. It covers how you organize information and how efficiently you solve problems with it.',
      'coding',
    );
  }
  if (
    !asks &&
    step === 'build' &&
    (/^(?:two sum|binary search|palindrome|valid parentheses|array sum|fibonacci|reverse string|maximum subarray)\b/.test(
      s,
    ) ||
      /\b(?:compiler|coding|dsa)\b.*\b\d+\s*(?:min|minutes?)\b/.test(s))
  )
    return null;
  if (
    !asks &&
    step === 'role' &&
    /\b(?:engineer|developer|designer|manager|executive|sales|analyst|scientist|recruiter|intern|sde|qa|accountant|teacher|writer|architect|specialist|marketing|devops|tester|lead|consultant|director|hr|hiring|interview|position)\b/.test(
      s,
    )
  )
    return null;
  if (
    step === 'count' &&
    !/[?？]/.test(raw) &&
    (!asks || /^do (questions?|sawaal|sawal|qsn)\b/.test(s)) &&
    (/\d|questions?|sawaa?l|qsn|सवाल/.test(s) ||
      /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|char|chaar|panch|paanch|chhe|saat|aath|nau|das|few|couple|[ऀ-ॿ]+)$/.test(
        s,
      ))
  )
    return null;
  const offer =
    step === 'build' &&
    /^(?:explain|describe|tell me about|what is the difference|write a|design a|implement|why should we|how would you|what are your)\b/.test(
      s,
    )
      ? 'question'
      : step === 'role' && !asks
        ? 'role'
        : '';
  return reply(
    say(
      'I’m not sure what you mean. Could you give me a little more context?' +
        (offer === 'question'
          ? ' If that was meant for a candidate, you can review it as a question below.'
          : ''),
      'Thoda aur context doge? Abhi maine draft mein kuch change nahi kiya.',
    ),
    'unknown',
    offer,
  );
}
async function converse(raw) {
  const intent = answerFor(raw, state, stage(), conversation);
  if (!intent) {
    conversation = null;
    return false;
  }
  input.value = '';
  if (intent.resume) {
    conversation = null;
    return true;
  }
  if (intent.topic === 'idea' && !intent.text && model === 'Manual')
    intent.text = 'Connect AI for suggestions or write your own question.';
  if (intent.topic === 'idea' && !intent.text) {
    const previous = conversation?.ideas || [];
    const [idea] = await api('generate', {
      role: state.role,
      brief: state.brief,
      count: 1,
      kind: 'voice',
      basic: state.basic,
      previous: [...state.items.map((q) => q.text), ...previous].slice(-30),
    });
    if (idea) {
      intent.idea = idea.text;
      intent.ideas = [...previous, idea.text];
      intent.text =
        'For ' + state.role + ', I’d ask:\n“' + idea.text + '”\nYou can ask for another example.';
      if (stage() !== 'build') intent.offer = '';
    } else {
      intent.text = 'I’m out of distinct examples for this role. Try a different skill.';
      intent.offer = '';
    }
  }
  if (intent.topic === 'unknown' && ['Qwen', 'Ollama'].includes(model)) {
    try {
      const result = await api('chat', {
        text: raw,
        role: state.role,
        history: state.history.slice(-6).map(([who, t]) => [who, t.slice(0, 350)]),
      });
      if (result.reply) {
        intent.text = result.reply;
        intent.offer = '';
      }
    } catch {
      /* Keep the local clarification. */
    }
  }
  message(raw, 'user');
  message(intent.text);
  conversation = { ...intent, raw };
  activePrompt = '';
  return true;
}
