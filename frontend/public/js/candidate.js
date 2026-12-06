import { VoiceManager } from './voice.js';
import { ProctorEngine } from './proctor.js';

const urlParams = new URLSearchParams(window.location.search);
let token = urlParams.get('token');
const jobId = urlParams.get('job');
let proctor = null;

// DOM Elements
const registerScreen = document.getElementById('register-screen');
const consentScreen = document.getElementById('consent-screen');
const micScreen = document.getElementById('mic-screen');
const interviewRoomWrapper = document.getElementById('interview-room-wrapper');
const completedScreen = document.getElementById('completed-screen');

const consentCheckbox = document.getElementById('consent-checkbox');
const btnConsentNext = document.getElementById('btn-consent-next');
const btnTestMic = document.getElementById('btn-test-mic');
const micTestStatus = document.getElementById('mic-test-status');
const micTestResult = document.getElementById('mic-test-result');

const btnStartVoice = document.getElementById('btn-start-interview-voice');

const jobTitleBadge = document.getElementById('job-title-badge');
const btnToggleToolsPanel = document.getElementById('btn-toggle-tools-panel');
const headerTimer = document.getElementById('header-timer');
const headerTimerClock = document.getElementById('header-timer-clock');
const roomTimerText = document.getElementById('room-timer-text');
const aiQuestionText = document.getElementById('ai-question-text');
const candidateAnswerBox = document.getElementById('candidate-answer-box');
const btnSubmitAnswer = document.getElementById('btn-submit-answer');
const btnRepeatAudio = document.getElementById('btn-repeat-audio');
const btnFinishEarly = document.getElementById('btn-finish-early');
const voiceIndicator = document.getElementById('voice-indicator');
const avatar = document.getElementById('avatar');

const voiceStatusPulse = document.getElementById('voice-status-pulse');
const voiceStateTitle = document.getElementById('voice-state-title');
const voiceStateSubtitle = document.getElementById('voice-state-subtitle');

// Interactive tool elements
const interactiveToolsContainer = document.getElementById('interactive-tools-container');
const terminalToolPanel = document.getElementById('terminal-tool-panel');
const wordToolPanel = document.getElementById('word-tool-panel');
const terminalCodeInput = document.getElementById('terminal-code-input');
const terminalConsoleOutput = document.getElementById('terminal-console-output');
const terminalLangSelect = document.getElementById('terminal-lang-select');
const wordCanvasContent = document.getElementById('word-canvas-content');
const wordCountDisplay = document.getElementById('word-count-display');

let interviewData = null;
let countdownTimerId = null;
let silenceTimer = null;
let isSubmitting = false;

// Setup Voice Manager (Universal Cross-Browser Audio Engine)
const interviewVoiceHandlers = {
  onInterimResult: (interim) => {
    if (silenceTimer) clearTimeout(silenceTimer);
    if (voiceIndicator) voiceIndicator.style.display = 'inline-block';
    if (candidateAnswerBox) candidateAnswerBox.placeholder = interim;
  },
  onFinalResult: (final) => {
    if (!candidateAnswerBox) return;
    const prev = candidateAnswerBox.value.trim();
    candidateAnswerBox.value = prev ? `${prev} ${final}` : final;
    if (voiceIndicator) voiceIndicator.style.display = 'inline-block';

    // Automated Silence Detection / VAD:
    // If candidate has spoken and pauses for 2.4 seconds, auto-submit response!
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      const text = candidateAnswerBox.value.trim();
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (wordCount >= 3 && !isSubmitting) {
        console.log('[VoiceVAD] Silence detected after speech. Auto-submitting response...');
        submitCurrentAnswer();
      }
    }, 2400);
  }
};

function restoreInterviewVoiceHandlers() {
  voice.onInterimResult = interviewVoiceHandlers.onInterimResult;
  voice.onFinalResult = interviewVoiceHandlers.onFinalResult;
}

const voice = new VoiceManager({
  token: token || '',
  onInterimResult: interviewVoiceHandlers.onInterimResult,
  onFinalResult: interviewVoiceHandlers.onFinalResult,
  onTranscribing: (isTranscribing) => {
    if (isTranscribing) {
      setVoiceBarState('transcribing');
    } else if (!isSubmitting) {
      setVoiceBarState('listening');
    }
  },
  onError: (err) => {
    console.warn('Voice error:', err);
    // If recognition times out while listening, auto-restart if still candidate turn
    if (interviewRoomWrapper && interviewRoomWrapper.style.display !== 'none' && !isSubmitting && !avatar.classList.contains('speaking')) {
      setTimeout(() => {
        try { voice.startListening(); } catch (e) {}
      }, 500);
    }
  },
  onSpeakStart: () => {
    setVoiceBarState('speaking');
    try { voice.stopListening(); } catch (e) {}
  },
  onSpeakEnd: () => {
    setVoiceBarState('listening');
    try { voice.startListening(); } catch (e) {}
  }
});

function setVoiceBarState(state) {
  const soundwave = document.getElementById('hud-soundwave');
  const interruptBtn = document.getElementById('btn-interrupt-ai');
  if (!voiceStatusPulse || !voiceStateTitle) return;
  if (state === 'speaking') {
    if (interruptBtn) interruptBtn.style.display = 'inline-flex';
    voiceStatusPulse.style.background = '#38bdf8';
    voiceStatusPulse.style.boxShadow = '0 0 10px #38bdf8';
    voiceStatusPulse.style.animation = 'none';
    voiceStateTitle.textContent = 'RoundOne AI Speaking...';
    voiceStateSubtitle.textContent = 'Please listen to the question carefully.';
    if (voiceIndicator) voiceIndicator.style.display = 'none';
    avatar.classList.add('speaking');
    if (soundwave) soundwave.classList.add('active');
    if (window.RoundOneMotion) {
      window.RoundOneMotion.startAiAvatarPulse();
      window.RoundOneMotion.startVoiceEqualizer();
    }
  } else if (state === 'listening') {
    if (interruptBtn) interruptBtn.style.display = 'none';
    voiceStatusPulse.style.background = '#00ea64';
    voiceStatusPulse.style.boxShadow = '0 0 12px #00ea64';
    voiceStatusPulse.style.animation = 'pulse 1.5s infinite';
    voiceStateTitle.textContent = 'Live Mic Active · Listening to your voice';
    voiceStateSubtitle.textContent = 'Universal Audio Active (Chrome, Safari, Firefox, iOS, Android)';
    if (voiceIndicator) voiceIndicator.style.display = 'inline-block';
    avatar.classList.remove('speaking');
    if (soundwave) soundwave.classList.add('active');
    if (window.RoundOneMotion) {
      window.RoundOneMotion.stopAiAvatarPulse();
      window.RoundOneMotion.startVoiceEqualizer();
    }
  } else if (state === 'transcribing') {
    if (interruptBtn) interruptBtn.style.display = 'none';
    voiceStatusPulse.style.background = '#a855f7';
    voiceStatusPulse.style.boxShadow = '0 0 12px #a855f7';
    voiceStatusPulse.style.animation = 'pulse 1s infinite';
    voiceStateTitle.textContent = 'Transcribing Speech via AI...';
    voiceStateSubtitle.textContent = 'Processing cross-browser audio stream...';
    if (voiceIndicator) voiceIndicator.style.display = 'inline-block';
    avatar.classList.remove('speaking');
    if (soundwave) soundwave.classList.add('active');
    if (window.RoundOneMotion) {
      window.RoundOneMotion.startVoiceEqualizer();
    }
  } else if (state === 'submitting') {
    if (interruptBtn) interruptBtn.style.display = 'none';
    voiceStatusPulse.style.background = '#f59e0b';
    voiceStatusPulse.style.boxShadow = '0 0 10px #f59e0b';
    voiceStatusPulse.style.animation = 'none';
    voiceStateTitle.textContent = 'AI Evaluating Response...';
    voiceStateSubtitle.textContent = 'Analyzing technical depth and reasoning...';
    if (voiceIndicator) voiceIndicator.style.display = 'none';
    avatar.classList.remove('speaking');
    if (soundwave) soundwave.classList.remove('active');
    if (window.RoundOneMotion) {
      window.RoundOneMotion.stopVoiceEqualizer();
      window.RoundOneMotion.stopAiAvatarPulse();
    }
  }
}

window.interruptAiSpeaking = function() {
  try {
    voice.stopSpeaking();
    setVoiceBarState('listening');
    try { voice.startListening(); } catch(e) {}
  } catch (err) {
    console.warn('Interruption error:', err);
  }
};

// Floating Widgets & HackerRank Studio Helpers
window.toggleFullscreen = function() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => {
      console.warn('Error enabling fullscreen mode:', err);
    });
  } else {
    document.exitFullscreen().catch(() => {});
  }
};

window.toggleFloatingScratchpad = function() {
  const drawer = document.getElementById('floating-scratchpad-drawer');
  if (!drawer) return;
  const isHidden = drawer.style.display === 'none' || !drawer.style.display;
  drawer.style.display = isHidden ? 'block' : 'none';
  if (isHidden) {
    const txt = document.getElementById('scratchpad-text');
    if (txt) txt.focus();
  }
};

window.copyScratchToAnswer = function() {
  const txt = document.getElementById('scratchpad-text');
  if (!txt || !txt.value.trim()) {
    alert('Engineering scratchpad is empty.');
    return;
  }
  const snippet = `\n\n[Engineering Scratchpad Notes]:\n${txt.value.trim()}\n`;
  if (candidateAnswerBox) {
    candidateAnswerBox.value = candidateAnswerBox.value ? `${candidateAnswerBox.value}${snippet}` : snippet;
    candidateAnswerBox.focus();
  }
  window.toggleFloatingScratchpad();
};

window.insertScratchSnippet = function(type) {
  const txt = document.getElementById('scratchpad-text');
  if (!txt) return;
  if (type === 'complexity') {
    const s = `// Time Complexity: O(N log N)\n// Space Complexity: O(1) Auxiliary\n`;
    txt.value = txt.value ? `${txt.value}\n${s}` : s;
  } else if (type === 'architecture') {
    const s = `[Architecture Design]\n- API Gateway / Reverse Proxy\n- Core Microservice Logic\n- Cache Layer (Redis)\n- Storage (PostgreSQL)\n`;
    txt.value = txt.value ? `${txt.value}\n${s}` : s;
  }
};

// Setup Active Interview Session Countdown Timer
let activeTimerSecondsRemaining = 0;
let hasWarnedOneMinute = false;

function startInterviewDurationTimer(minutes, showTimer = true, autoSubmit = true) {
  if (countdownTimerId) clearInterval(countdownTimerId);
  hasWarnedOneMinute = false;

  const totalMinutes = Math.max(1, parseInt(minutes, 10) || 15);
  const maxSecs = totalMinutes * 60;
  const serverRemaining = Number(interviewData?.remainingSeconds);
  activeTimerSecondsRemaining = (Number.isFinite(serverRemaining) && serverRemaining > 0 && serverRemaining < maxSecs)
    ? Math.floor(serverRemaining)
    : maxSecs;

  const roomBadge = document.getElementById('session-timer-badge');
  if (!showTimer) {
    if (headerTimer) headerTimer.style.display = 'none';
    if (roomBadge) roomBadge.style.display = 'none';
  } else {
    if (headerTimer) headerTimer.style.display = 'inline-flex';
    if (roomBadge) roomBadge.style.display = 'inline-flex';
  }

  function renderClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  function update() {
    activeTimerSecondsRemaining--;

    if (activeTimerSecondsRemaining <= 0) {
      clearInterval(countdownTimerId);
      if (headerTimerClock) headerTimerClock.textContent = '00:00';
      if (roomTimerText) roomTimerText.textContent = '00:00';

      if (autoSubmit) {
        alert(`⏱️ Time Limit Reached: The ${totalMinutes}-minute interview session has concluded. Your answers will now be evaluated.`);
        finishInterview();
      }
      return;
    }

    const clockStr = renderClock(activeTimerSecondsRemaining);
    if (headerTimerClock) headerTimerClock.textContent = clockStr;
    if (roomTimerText) roomTimerText.textContent = clockStr;

    // 1-minute remaining alert
    if (activeTimerSecondsRemaining <= 60) {
      if (headerTimer) {
        headerTimer.style.borderColor = '#ef4444';
        headerTimer.style.color = '#ef4444';
      }
      if (roomBadge) {
        roomBadge.style.borderColor = '#ef4444';
        roomBadge.style.color = '#ef4444';
      }
      if (!hasWarnedOneMinute) {
        hasWarnedOneMinute = true;
        console.warn('[Timer] 1 minute remaining in interview');
      }
    }
  }

  // Initial display
  const initialClock = renderClock(activeTimerSecondsRemaining);
  if (headerTimerClock) headerTimerClock.textContent = initialClock;
  if (roomTimerText) roomTimerText.textContent = initialClock;

  countdownTimerId = setInterval(update, 1000);
}

// --- Generic Language Templates (When no DSA problem is attached) ---
const GENERAL_LANGUAGE_TEMPLATES = {
  javascript: `// JavaScript / Node.js Sandbox\n// Write or test your code implementation below:\nfunction solution() {\n  // TODO: Implement your solution here\n  \n  return true;\n}\n\n// Test execution:\nconsole.log('Result:', solution());`,
  python: `# Python 3 Sandbox\n# Write or test your code implementation below:\ndef solution():\n    # TODO: Implement your solution here\n    return True\n\n# Test execution:\nprint('Result:', solution())`,
  cpp: `// C++ (GCC) Sandbox\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // TODO: Implement your solution here\n    cout << "Program running successfully" << endl;\n    return 0;\n}`,
  java: `// Java 21 Sandbox\nimport java.util.*;\n\npublic class Solution {\n    public static void main(String[] args) {\n        // TODO: Implement your solution here\n        System.out.println("Program running successfully");\n    }\n}`,
  sql: `-- SQL Sandbox\n-- Write your SQL query below:\nSELECT \n    id, name, created_at\nFROM records\nWHERE status = 'active'\nLIMIT 10;`
};

// --- LeetCode Problem Catalog (Clean unsolved skeletons across all languages) ---
const LEETCODE_CATALOG = {
  '1': {
    title: 'LeetCode #1: Two Sum',
    difficulty: 'Easy',
    description: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. Each input has exactly one solution.',
    testcases: 'Input: nums = [2,7,11,15], target = 9 | Expected Output: [0,1]',
    templates: {
      javascript: `/**\n * @param {number[]} nums\n * @param {number} target\n * @return {number[]}\n */\nfunction twoSum(nums, target) {\n  // TODO: Implement your solution here\n  \n}\n\n// Test execution:\nconst res = twoSum([2, 7, 11, 15], 9);\nconsole.log('Test [2,7,11,15], target 9 -> Result:', res);`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:\n    # TODO: Implement your solution here\n    pass\n\n# Test execution:\nprint('Test [2,7,11,15], target 9 -> Result:', two_sum([2, 7, 11, 15], 9))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<int> twoSum(vector<int>& nums, int target) {\n    // TODO: Implement your solution here\n    return {};\n}\n\nint main() {\n    vector<int> nums = {2, 7, 11, 15};\n    auto res = twoSum(nums, 9);\n    cout << "Finished testing." << endl;\n    return 0;\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static int[] twoSum(int[] nums, int target) {\n        // TODO: Implement your solution here\n        return new int[]{};\n    }\n\n    public static void main(String[] args) {\n        int[] nums = {2, 7, 11, 15};\n        System.out.println(Arrays.toString(twoSum(nums, 9)));\n    }\n}`,
      sql: `-- Select pairs summing to target:\nSELECT a.val, b.val\nFROM numbers a\nJOIN numbers b ON a.id < b.id\nWHERE a.val + b.val = 9;`
    }
  },
  '20': {
    title: 'LeetCode #20: Valid Parentheses',
    difficulty: 'Easy',
    description: 'Given a string s containing just characters \'()[]{}\', determine if the input string is valid. Open brackets must be closed by the same type in correct order.',
    testcases: 'Input: s = "()[]{}" | Expected Output: true',
    templates: {
      javascript: `/**\n * @param {string} s\n * @return {boolean}\n */\nfunction isValid(s) {\n  // TODO: Implement using stack\n  \n}\n\nconsole.log('Test "()[]{}":', isValid("()[]{}"));`,
      python: `def is_valid(s: str) -> bool:\n    # TODO: Implement using stack\n    pass\n\nprint('Test "()[]{}":', is_valid("()[]{}"))`,
      cpp: `#include <iostream>\n#include <string>\n#include <stack>\nusing namespace std;\n\nbool isValid(string s) {\n    // TODO: Implement using stack\n    return false;\n}\n\nint main() {\n    cout << boolalpha << isValid("()[]{}") << endl;\n    return 0;\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static boolean isValid(String s) {\n        // TODO: Implement using stack\n        return false;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(isValid("()[]{}"));\n    }\n}`
    }
  },
  '21': {
    title: 'LeetCode #21: Merge Two Sorted Lists',
    difficulty: 'Easy',
    description: 'Merge two sorted linked lists list1 and list2 into a single sorted list.',
    testcases: 'Input: list1 = [1,2,4], list2 = [1,3,4] | Expected Output: [1,1,2,3,4,4]',
    templates: {
      javascript: `function mergeTwoLists(list1, list2) {\n  // TODO: Implement merging logic\n  \n}\n\nconsole.log('Result:', mergeTwoLists([1,2,4], [1,3,4]));`,
      python: `def merge_two_lists(list1, list2):\n    # TODO: Implement merging logic\n    pass\n\nprint('Result:', merge_two_lists([1,2,4], [1,3,4]))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<int> mergeTwoLists(vector<int>& l1, vector<int>& l2) {\n    // TODO: Implement merging logic\n    return {};\n}`,
      java: `import java.util.*;\n\npublic class Solution {\n    public static List<Integer> mergeTwoLists(List<Integer> l1, List<Integer> l2) {\n        // TODO: Implement merging logic\n        return new ArrayList<>();\n    }\n}`
    }
  },
  '53': {
    title: 'LeetCode #53: Maximum Subarray',
    difficulty: 'Medium',
    description: 'Given an integer array nums, find the contiguous subarray with the largest sum and return its sum (Kadane\'s Algorithm).',
    testcases: 'Input: nums = [-2,1,-3,4,-1,2,1,-5,4] | Expected Output: 6',
    templates: {
      javascript: `/**\n * @param {number[]} nums\n * @return {number}\n */\nfunction maxSubArray(nums) {\n  // TODO: Implement Kadane's Algorithm\n  \n}\n\nconsole.log('Result:', maxSubArray([-2,1,-3,4,-1,2,1,-5,4]));`,
      python: `def max_sub_array(nums: list[int]) -> int:\n    # TODO: Implement Kadane's Algorithm\n    pass\n\nprint('Result:', max_sub_array([-2,1,-3,4,-1,2,1,-5,4]))`,
      cpp: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nint maxSubArray(vector<int>& nums) {\n    // TODO: Implement Kadane's Algorithm\n    return 0;\n}`,
      java: `public class Solution {\n    public static int maxSubArray(int[] nums) {\n        // TODO: Implement Kadane's Algorithm\n        return 0;\n    }\n}`
    }
  },
  '3': {
    title: 'LeetCode #3: Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    description: 'Find the length of the longest substring without duplicate characters using a sliding window.',
    testcases: 'Input: s = "abcabcbb" | Expected Output: 3 ("abc")',
    templates: {
      javascript: `function lengthOfLongestSubstring(s) {\n  // TODO: Implement sliding window\n  \n}\n\nconsole.log('Result:', lengthOfLongestSubstring("abcabcbb"));`,
      python: `def length_of_longest_substring(s: str) -> int:\n    # TODO: Implement sliding window\n    pass\n\nprint('Result:', length_of_longest_substring("abcabcbb"))`,
      cpp: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint lengthOfLongestSubstring(string s) {\n    // TODO: Implement sliding window\n    return 0;\n}`,
      java: `public class Solution {\n    public static int lengthOfLongestSubstring(String s) {\n        // TODO: Implement sliding window\n        return 0;\n    }\n}`
    }
  },
  '206': {
    title: 'LeetCode #206: Reverse Linked List',
    difficulty: 'Easy',
    description: 'Given the head of a singly linked list, reverse the list, and return the reversed list.',
    testcases: 'Input: head = [1,2,3,4,5] | Expected Output: [5,4,3,2,1]',
    templates: {
      javascript: `function reverseList(head) {\n  // TODO: Implement linked list reversal\n  \n}\n\nconsole.log('Result:', reverseList([1,2,3,4,5]));`,
      python: `def reverse_list(head):\n    # TODO: Implement linked list reversal\n    pass\n\nprint('Result:', reverse_list([1,2,3,4,5]))`,
      cpp: `// Reverse Linked List skeleton in C++\nstruct ListNode { int val; ListNode *next; };\nListNode* reverseList(ListNode* head) {\n    // TODO: Implement linked list reversal\n    return nullptr;\n}`,
      java: `public class Solution {\n    // TODO: Implement linked list reversal\n}`
    }
  },
  '70': {
    title: 'LeetCode #70: Climbing Stairs',
    difficulty: 'Easy',
    description: 'You are climbing a staircase with n steps. Each time you climb 1 or 2 steps. How many distinct ways can you climb to the top?',
    testcases: 'Input: n = 3 | Expected Output: 3',
    templates: {
      javascript: `function climbStairs(n) {\n  // TODO: Implement dynamic programming solution\n  \n}\n\nconsole.log('Ways for 3 steps:', climbStairs(3));`,
      python: `def climb_stairs(n: int) -> int:\n    # TODO: Implement dynamic programming solution\n    pass\n\nprint('Ways for 3 steps:', climb_stairs(3))`,
      cpp: `int climbStairs(int n) {\n    // TODO: Implement dynamic programming solution\n    return 0;\n}`,
      java: `public class Solution {\n    public static int climbStairs(int n) {\n        // TODO: Implement dynamic programming solution\n        return 0;\n    }\n}`
    }
  },
  '121': {
    title: 'LeetCode #121: Best Time to Buy and Sell Stock',
    difficulty: 'Easy',
    description: 'Given array prices where prices[i] is stock price on day i. Return maximum profit from a single buy and sell transaction.',
    testcases: 'Input: prices = [7,1,5,3,6,4] | Expected Output: 5',
    templates: {
      javascript: `function maxProfit(prices) {\n  // TODO: Implement single-pass price tracking\n  \n}\n\nconsole.log('Max profit for [7,1,5,3,6,4]:', maxProfit([7,1,5,3,6,4]));`,
      python: `def max_profit(prices: list[int]) -> int:\n    # TODO: Implement single-pass price tracking\n    pass\n\nprint('Max profit for [7,1,5,3,6,4]:', max_profit([7,1,5,3,6,4]))`,
      cpp: `#include <vector>\nusing namespace std;\nint maxProfit(vector<int>& prices) {\n    // TODO: Implement single-pass price tracking\n    return 0;\n}`,
      java: `public class Solution {\n    public static int maxProfit(int[] prices) {\n        // TODO: Implement single-pass price tracking\n        return 0;\n    }\n}`
    }
  },
  '15': {
    title: 'LeetCode #15: 3Sum',
    difficulty: 'Medium',
    description: 'Find all unique triplets [nums[i], nums[j], nums[k]] in nums that sum to 0.',
    testcases: 'Input: nums = [-1,0,1,2,-1,-4] | Expected Output: [[-1,-1,2],[-1,0,1]]',
    templates: {
      javascript: `function threeSum(nums) {\n  // TODO: Sort array and use two-pointer technique\n  \n}\n\nconsole.log('Result:', threeSum([-1,0,1,2,-1,-4]));`,
      python: `def three_sum(nums: list[int]) -> list[list[int]]:\n    # TODO: Sort array and use two-pointer technique\n    pass\n\nprint('Result:', three_sum([-1,0,1,2,-1,-4]))`,
      cpp: `#include <vector>\nusing namespace std;\nvector<vector<int>> threeSum(vector<int>& nums) {\n    // TODO: Sort array and use two-pointer technique\n    return {};\n}`,
      java: `import java.util.*;\npublic class Solution {\n    public static List<List<Integer>> threeSum(int[] nums) {\n        // TODO: Sort array and use two-pointer technique\n        return new ArrayList<>();\n    }\n}`
    }
  },
  '200': {
    title: 'LeetCode #200: Number of Islands',
    difficulty: 'Medium',
    description: 'Count the number of islands in an m x n 2D binary grid using DFS/BFS traversal.',
    testcases: 'Input: 4x5 grid of 1s and 0s | Expected Output: 1',
    templates: {
      javascript: `function numIslands(grid) {\n  // TODO: Implement DFS or BFS grid traversal\n  \n}\n\nconsole.log('Test Grid Result:', numIslands([["1","1"],["0","1"]]));`,
      python: `def num_islands(grid: list[list[str]]) -> int:\n    # TODO: Implement DFS or BFS grid traversal\n    pass\n\nprint('Test Grid Result:', num_islands([["1","1"],["0","1"]]))`,
      cpp: `#include <vector>\nusing namespace std;\nint numIslands(vector<vector<char>>& grid) {\n    // TODO: Implement DFS or BFS grid traversal\n    return 0;\n}`,
      java: `public class Solution {\n    public static int numIslands(char[][] grid) {\n        // TODO: Implement DFS or BFS grid traversal\n        return 0;\n    }\n}`
    }
  }
};

// Helper to determine if current editor text is an unedited template
function isDefaultTemplate(text) {
  if (!text) return true;
  const trimmed = text.trim();
  // Check against all known templates
  for (const t of Object.values(GENERAL_LANGUAGE_TEMPLATES)) {
    if (t.trim() === trimmed) return true;
  }
  for (const prob of Object.values(LEETCODE_CATALOG)) {
    if (prob.templates) {
      for (const t of Object.values(prob.templates)) {
        if (t.trim() === trimmed) return true;
      }
    }
  }
  return false;
}

function resolveProblemDetails(probString) {
  if (!probString) return null;
  const pStr = probString.trim();

  // 0. Check organization-defined custom coding/SQL problem attached to interviewData
  if (interviewData && interviewData.custom_problem &&
      (pStr === interviewData.custom_problem.id || pStr.includes(interviewData.custom_problem.id))) {
    const cp = interviewData.custom_problem;
    const publicCases = Array.isArray(cp.test_cases)
      ? cp.test_cases.filter((tc) => !tc.type || tc.type === 'public')
      : [];
    const tcSummary = publicCases.length
      ? publicCases.map((tc) => `Input: ${JSON.stringify(tc.input)} | Expected: ${JSON.stringify(tc.expected)}`).join(' || ')
      : 'Custom organization test cases';
    return {
      title: cp.title || 'Custom Coding Challenge',
      difficulty: cp.difficulty || 'Custom',
      description: cp.description || 'Solve the custom engineering challenge and verify all test cases.',
      testcases: tcSummary,
      templates: {
        javascript: cp.starter_js || GENERAL_LANGUAGE_TEMPLATES.javascript,
        python: cp.starter_py || GENERAL_LANGUAGE_TEMPLATES.python,
        sql: cp.starter_sql || GENERAL_LANGUAGE_TEMPLATES.sql,
        cpp: GENERAL_LANGUAGE_TEMPLATES.cpp,
        java: GENERAL_LANGUAGE_TEMPLATES.java
      }
    };
  }

  // 1. Check in LEETCODE_CATALOG by ID or Title
  for (const [key, prob] of Object.entries(LEETCODE_CATALOG)) {
    if (
      pStr === key ||
      pStr.toLowerCase() === prob.title.toLowerCase() ||
      pStr.includes(prob.title) ||
      pStr.includes(`#${key}:`) ||
      pStr.includes(`#${key} `)
    ) {
      return prob;
    }
  }

  // 2. Custom problem fallback: format custom string into rich problem spec
  const cleanTitle = pStr.startsWith('LeetCode') ? pStr : `LeetCode Challenge: ${pStr}`;
  return {
    title: cleanTitle,
    difficulty: 'Medium / Technical Screening',
    description: `Problem Challenge: ${pStr}.\nImplement an optimal, production-ready solution. Analyze time & space complexities and handle all edge cases.`,
    testcases: `Input: Standard sample test case for ${pStr} | Output: Verified optimal result`,
    templates: {
      javascript: `/**\n * Solution for: ${cleanTitle}\n * @param {*} input\n * @return {*}\n */\nfunction solution(input) {\n  // TODO: Implement your solution here\n  \n}\n\n// Test execution:\nconsole.log('Running test for ${cleanTitle}...');`,
      python: `# Solution for: ${cleanTitle}\ndef solution(input):\n    # TODO: Implement your solution here\n    pass\n\n# Test execution:\nprint('Running test for ${cleanTitle}...')`,
      cpp: `// Solution for: ${cleanTitle}\n#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    // TODO: Implement solution\n    cout << "Testing ${cleanTitle}" << endl;\n    return 0;\n}`,
      java: `// Solution for: ${cleanTitle}\nimport java.util.*;\n\npublic class Solution {\n    public static void main(String[] args) {\n        // TODO: Implement solution\n        System.out.println("Testing ${cleanTitle}");\n    }\n}`,
      sql: `-- SQL Solution for: ${cleanTitle}\nSELECT * FROM data_table\nLIMIT 10;`
    }
  };
}

function isCodingOrWritingQuestion(qText = '', skill = '') {
  const text = (qText + ' ' + (skill || '')).toLowerCase();
  const codingKeywords = [
    'code', 'function', 'implement', 'algorithm', 'leetcode', 'array', 'string',
    'tree', 'graph', 'dynamic programming', 'pointer', 'binary search', 'write a function',
    'write a program', 'write code', 'solve', 'data structure', 'complexity', 'time complexity',
    'space complexity', 'two sum', 'valid parenthes', 'linked list', 'sql query', 'database query',
    'class ', 'def ', 'return ', 'test cases', 'scratchpad', 'diagram', 'design a system',
    'architecture', 'schema'
  ];
  return codingKeywords.some(k => text.includes(k));
}

function updateToolVisibilityForQuestion(qText = '', skill = '') {
  const isCoding = isCodingOrWritingQuestion(qText, skill);
  const hasTerminal = Boolean(interviewData?.terminal_required);
  const hasWordEditor = Boolean(interviewData?.word_editor_required);
  const hasDsa = Boolean(interviewData?.leetcode_problem);

  if ((hasTerminal || hasDsa || hasWordEditor) && isCoding) {
    if (interactiveToolsContainer) interactiveToolsContainer.style.display = 'flex';
    if (interviewRoomWrapper) interviewRoomWrapper.classList.add('expanded');
    if (hasTerminal || hasDsa) {
      if (terminalToolPanel) terminalToolPanel.style.display = 'flex';
      if (wordToolPanel) wordToolPanel.style.display = 'none';
    } else if (hasWordEditor) {
      if (wordToolPanel) wordToolPanel.style.display = 'flex';
      if (terminalToolPanel) terminalToolPanel.style.display = 'none';
    }
    if (btnToggleToolsPanel) {
      btnToggleToolsPanel.style.display = 'inline-flex';
      btnToggleToolsPanel.innerHTML = '<i class="bi bi-code-slash"></i> Hide Coding Sandbox';
      btnToggleToolsPanel.classList.add('btn-primary');
      btnToggleToolsPanel.classList.remove('btn-outline-secondary');
    }
  } else {
    // Pure verbal/conversational question: Keep tools hidden for full-width immersive interview
    if (interactiveToolsContainer) interactiveToolsContainer.style.display = 'none';
    if (interviewRoomWrapper) interviewRoomWrapper.classList.remove('expanded');
    if (terminalToolPanel) terminalToolPanel.style.display = 'none';
    if (wordToolPanel) wordToolPanel.style.display = 'none';
    if (btnToggleToolsPanel && (hasTerminal || hasDsa || hasWordEditor)) {
      btnToggleToolsPanel.style.display = 'inline-flex';
      btnToggleToolsPanel.innerHTML = '<i class="bi bi-code-slash"></i> Open Coding Sandbox';
      btnToggleToolsPanel.classList.remove('btn-primary');
      btnToggleToolsPanel.classList.add('btn-outline-secondary');
    }
  }
}

window.toggleInteractiveToolsManual = function() {
  if (!interactiveToolsContainer || !interviewRoomWrapper) return;
  const isCurrentlyOpen = interactiveToolsContainer.style.display !== 'none';
  if (isCurrentlyOpen) {
    interactiveToolsContainer.style.display = 'none';
    interviewRoomWrapper.classList.remove('expanded');
    if (btnToggleToolsPanel) {
      btnToggleToolsPanel.innerHTML = '<i class="bi bi-code-slash"></i> Open Coding Sandbox';
      btnToggleToolsPanel.classList.remove('btn-primary');
      btnToggleToolsPanel.classList.add('btn-outline-secondary');
    }
  } else {
    interactiveToolsContainer.style.display = 'flex';
    interviewRoomWrapper.classList.add('expanded');
    const hasWordOnly = interviewData?.word_editor_required && !interviewData?.terminal_required && !interviewData?.leetcode_problem;
    if (hasWordOnly) {
      if (wordToolPanel) wordToolPanel.style.display = 'flex';
      if (terminalToolPanel) terminalToolPanel.style.display = 'none';
    } else {
      if (terminalToolPanel) terminalToolPanel.style.display = 'flex';
      if (wordToolPanel) wordToolPanel.style.display = 'none';
    }
    if (btnToggleToolsPanel) {
      btnToggleToolsPanel.innerHTML = '<i class="bi bi-code-slash"></i> Hide Coding Sandbox';
      btnToggleToolsPanel.classList.add('btn-primary');
      btnToggleToolsPanel.classList.remove('btn-outline-secondary');
    }
    syncTerminalLineNumbers();
  }
};

function syncTerminalLineNumbers() {
  const gutter = document.getElementById('terminal-line-numbers');
  if (!gutter || !terminalCodeInput) return;
  const lineCount = Math.max(1, (terminalCodeInput.value || '').split('\n').length);
  const lines = [];
  for (let i = 1; i <= lineCount; i++) lines.push(String(i));
  gutter.textContent = lines.join('\n');
  gutter.scrollTop = terminalCodeInput.scrollTop;
}

window.activeLeetCodeProblemIdx = 0;
window.candidateCodeBuffers = {};

function getActiveProblemObj() {
  const list = Array.isArray(interviewData?.leetcode_problems) ? interviewData.leetcode_problems : [];
  if (list.length > 0) {
    return list[window.activeLeetCodeProblemIdx] || list[0];
  }
  if (interviewData && interviewData.leetcode_problem) {
    return resolveProblemDetails(interviewData.leetcode_problem);
  }
  return null;
}

window.renderActiveProblemCard = function() {
  const prob = getActiveProblemObj();
  const problemSpec = document.getElementById('terminal-problem-spec');
  if (!problemSpec || !prob) return;

  problemSpec.style.display = 'block';
  const specTitle = document.getElementById('spec-problem-title');
  const specDiff = document.getElementById('spec-problem-diff');
  const specMode = document.getElementById('spec-problem-mode');
  const specLimits = document.getElementById('spec-problem-limits');
  const specTopics = document.getElementById('spec-problem-topics');
  const specDesc = document.getElementById('spec-problem-desc');
  const specConstraints = document.getElementById('spec-problem-constraints');
  const specTestcases = document.getElementById('spec-problem-testcases');

  const titleLabel = prob.frontend_id ? `LeetCode #${prob.frontend_id}: ${prob.title}` : prob.title;
  if (specTitle) specTitle.textContent = titleLabel;
  if (specDiff) {
    specDiff.textContent = prob.difficulty || 'Medium';
    specDiff.className = `hr-difficulty-badge ${(prob.difficulty || 'medium').toLowerCase()}`;
  }
  const isFixMode = interviewData?.dsa_question_mode === 'fix_bug';
  if (specMode) specMode.textContent = isFixMode ? 'Fix Bug / Error Code' : 'Complete Solution';
  const tLim = interviewData?.dsa_time_limit_ms || prob.time_limit_ms || 2000;
  const mLim = interviewData?.dsa_memory_limit_mb || prob.memory_limit_mb || 256;
  if (specLimits) specLimits.textContent = `Time: ${tLim}ms · Memory: ${mLim}MB`;

  if (specTopics) {
    const topics = Array.isArray(prob.topics) ? prob.topics : [];
    specTopics.innerHTML = topics.map(t => `<span class="hud-pill-btn" style="font-size:0.62rem; padding:0.1rem 0.42rem; pointer-events:none;">${t}</span>`).join('');
  }
  if (specDesc) specDesc.textContent = prob.description || '';
  if (specConstraints) {
    if (prob.constraints) {
      specConstraints.style.display = 'block';
      specConstraints.textContent = `Constraints: ${prob.constraints}`;
    } else {
      specConstraints.style.display = 'none';
    }
  }
  if (specTestcases) {
    if (Array.isArray(prob.examples) && prob.examples.length > 0) {
      specTestcases.textContent = prob.examples.map((ex, i) => `Example ${i + 1}: Input: ${ex.input}${ex.output ? ` -> Output: ${ex.output}` : ''}`).join('  |  ');
    } else {
      specTestcases.textContent = prob.testcases || 'Write a clean function matching the starter signature.';
    }
  }

  // Render multi-problem tabs if > 1 question
  const tabsEl = document.getElementById('lc-candidate-problem-tabs');
  const list = Array.isArray(interviewData?.leetcode_problems) ? interviewData.leetcode_problems : [];
  if (tabsEl) {
    if (list.length > 1) {
      tabsEl.style.display = 'flex';
      tabsEl.innerHTML = list.map((p, idx) => `
        <button type="button" onclick="switchCandidateProblem(${idx})" class="hud-pill-btn" style="font-size:0.68rem; padding:0.25rem 0.6rem; ${idx === window.activeLeetCodeProblemIdx ? 'background:#e8551a;color:#fff;border-color:#e8551a;' : ''}">
          Q${idx + 1}: ${p.frontend_id ? `#${p.frontend_id} ` : ''}${p.title}
        </button>
      `).join('');
    } else {
      tabsEl.style.display = 'none';
    }
  }
};

window.switchCandidateProblem = function(idx) {
  const prev = getActiveProblemObj();
  if (prev && terminalCodeInput) {
    window.candidateCodeBuffers[String(prev.id)] = terminalCodeInput.value;
  }
  window.activeLeetCodeProblemIdx = idx;
  renderActiveProblemCard();
  const next = getActiveProblemObj();
  const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
  if (next && window.candidateCodeBuffers[String(next.id)] !== undefined && terminalCodeInput) {
    terminalCodeInput.value = window.candidateCodeBuffers[String(next.id)];
    syncTerminalLineNumbers();
  } else {
    updateStarterCodeForLanguage(lang, true);
  }
};

window.updateStarterCodeForLanguage = function(lang, force = false) {
  if (!terminalCodeInput) return;
  const currentCode = terminalCodeInput.value.trim();

  const matchedProblem = getActiveProblemObj();
  const isFixMode = interviewData?.dsa_question_mode === 'fix_bug';

  let newTemplate = '';
  if (isFixMode && matchedProblem?.buggy_starter && matchedProblem.buggy_starter[lang]) {
    newTemplate = matchedProblem.buggy_starter[lang];
  } else if (matchedProblem?.starter && matchedProblem.starter[lang]) {
    newTemplate = matchedProblem.starter[lang];
  } else if (matchedProblem?.templates && matchedProblem.templates[lang]) {
    newTemplate = matchedProblem.templates[lang];
  } else if (GENERAL_LANGUAGE_TEMPLATES[lang]) {
    newTemplate = GENERAL_LANGUAGE_TEMPLATES[lang];
  } else {
    newTemplate = GENERAL_LANGUAGE_TEMPLATES.javascript;
  }

  if (newTemplate) {
    if (force || !currentCode || isDefaultTemplate(currentCode)) {
      terminalCodeInput.value = newTemplate;
      syncTerminalLineNumbers();
      if (window.monacoEditor) {
        window.monacoEditor.setValue(newTemplate);
        if (typeof monaco !== 'undefined') {
          const monacoLangMap = { 'javascript': 'javascript', 'python': 'python', 'cpp': 'cpp', 'java': 'java', 'sql': 'sql' };
          monaco.editor.setModelLanguage(window.monacoEditor.getModel(), monacoLangMap[lang] || 'javascript');
        }
      }
    }
  }
};

window.resetToStarterCode = function() {
  const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
  updateStarterCodeForLanguage(lang, true);
  if (terminalConsoleOutput) {
    terminalConsoleOutput.textContent = `>>> Reset editor to starter skeleton for ${lang.toUpperCase()}.`;
  }
};

window.handleLangChange = function() {
  const lang = terminalLangSelect.value;
  terminalConsoleOutput.textContent = `>>> Switched compiler environment to ${lang.toUpperCase()}.\nClick "Run Code" to execute.`;
  updateStarterCodeForLanguage(lang, false);
  if (window.monacoEditor && typeof monaco !== 'undefined') {
    const monacoLangMap = { 'javascript': 'javascript', 'python': 'python', 'cpp': 'cpp', 'java': 'java', 'sql': 'sql' };
    monaco.editor.setModelLanguage(window.monacoEditor.getModel(), monacoLangMap[lang] || 'javascript');
  }
  scheduleDraftAutosave();
};

// Monaco IDE & Tabbed Drawer Controls
window.initMonacoEditor = function(initialCode, initialLang) {
  if (typeof require === 'undefined') {
    const fallback = document.getElementById('terminal-editor-shell');
    if (fallback) fallback.style.display = 'flex';
    return;
  }
  try {
    require.config({ paths: { 'vs': 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' } });
    require(['vs/editor/editor.main'], function() {
      const container = document.getElementById('monaco-editor-instance');
      const shell = document.getElementById('monaco-editor-shell');
      const fallback = document.getElementById('terminal-editor-shell');
      if (!container || window.monacoEditor) return;

      const monacoLangMap = { 'javascript': 'javascript', 'python': 'python', 'cpp': 'cpp', 'java': 'java', 'sql': 'sql' };
      const codeVal = initialCode || (terminalCodeInput ? terminalCodeInput.value : '');
      const langVal = monacoLangMap[initialLang] || 'javascript';

      window.monacoEditor = monaco.editor.create(container, {
        value: codeVal,
        language: langVal,
        theme: 'vs-dark',
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 13,
        fontFamily: "'JetBrains Mono', Consolas, monospace",
        tabSize: 2,
        scrollBeyondLastLine: false,
        lineNumbers: 'on',
        renderLineHighlight: 'all',
        bracketPairColorization: { enabled: true }
      });

      if (shell) shell.style.display = 'block';
      if (fallback) fallback.style.display = 'none';

      window.monacoEditor.onDidChangeModelContent((e) => {
        const val = window.monacoEditor.getValue();
        if (terminalCodeInput) terminalCodeInput.value = val;
        if (e && Array.isArray(e.changes)) {
          for (const ch of e.changes) {
            if (ch.text && ch.text.length >= 120) {
              pendingPasteDelta += ch.text.length;
              logPasteBurst(ch.text.length, 'Monaco IDE');
            }
          }
        }
        scheduleDraftAutosave();
      });
    });
  } catch (err) {
    console.warn('Monaco init error, using fallback editor:', err);
    const fallback = document.getElementById('terminal-editor-shell');
    if (fallback) fallback.style.display = 'flex';
  }
};

window.formatMonacoCode = function() {
  if (window.monacoEditor) {
    window.monacoEditor.getAction('editor.action.formatDocument')?.run();
  }
};

window.switchIdeTab = function(tabName) {
  const tabs = ['cases', 'output', 'notes'];
  tabs.forEach(t => {
    const btn = document.getElementById(`tab-btn-${t}`);
    const pane = document.getElementById(`ide-tab-pane-${t}`);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (pane) pane.style.display = t === tabName ? 'block' : 'none';
  });
};

window.selectTestCaseTab = function(caseNum) {
  [1, 2, 3].forEach(n => {
    const chip = document.getElementById(`tc-chip-${n}`);
    if (chip) chip.classList.toggle('active', n === caseNum);
  });
  const activeProb = getActiveProblemObj();
  const cases = activeProb?.cases || activeProb?.test_cases || [];
  const selectedCase = cases[caseNum - 1] || null;
  const inEl = document.getElementById('tc-detail-input');
  const expEl = document.getElementById('tc-detail-expected');
  if (selectedCase) {
    if (inEl) inEl.textContent = typeof selectedCase.input === 'object' ? JSON.stringify(selectedCase.input) : String(selectedCase.input);
    if (expEl) expEl.textContent = typeof selectedCase.expected === 'object' ? JSON.stringify(selectedCase.expected) : String(selectedCase.expected);
  }
};

window.toggleCustomTestCaseInput = function() {
  const chk = document.getElementById('chk-custom-testcase');
  const container = document.getElementById('custom-testcase-container');
  if (container) {
    container.style.display = chk && chk.checked ? 'block' : 'none';
  }
};

let draftSaveTimer = null;
let pendingPasteDelta = 0;

function logPasteBurst(charCount, surfaceLabel) {
  if (!token || charCount < 120) return;
  fetch(`/i/${token}/proctor-event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'paste_burst',
      reason: `Large paste detected (${charCount} chars in ${surfaceLabel})`,
      warningsCount: (proctor || window.proctorEngine)?.warningsCount || 0
    })
  }).catch(() => {});

  // Trigger photographic snapshot evidence for anti-cheat audit
  const engine = proctor || window.proctorEngine;
  if (engine && typeof engine.captureAndUploadSnapshot === 'function') {
    engine.captureAndUploadSnapshot(`paste_burst_${charCount}chars`);
  }
}

function scheduleDraftAutosave(flushImmediate = false) {
  if (!token || !terminalCodeInput) return;
  clearTimeout(draftSaveTimer);
  const delayMs = flushImmediate ? 150 : 1200;
  draftSaveTimer = setTimeout(() => {
    const code = terminalCodeInput.value || '';
    const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
    const pasteDelta = pendingPasteDelta;
    pendingPasteDelta = 0;
    fetch(`/i/${token}/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        lang,
        keyframe: { t: Date.now(), pasteDelta }
      })
    }).catch(() => {});
  }, delayMs);
}

if (terminalCodeInput) {
  terminalCodeInput.addEventListener('input', () => {
    syncTerminalLineNumbers();
    scheduleDraftAutosave();
  });
  terminalCodeInput.addEventListener('scroll', () => {
    const gutter = document.getElementById('terminal-line-numbers');
    if (gutter) gutter.scrollTop = terminalCodeInput.scrollTop;
  });
  terminalCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = terminalCodeInput.selectionStart;
      const end = terminalCodeInput.selectionEnd;
      const val = terminalCodeInput.value;
      terminalCodeInput.value = val.slice(0, start) + '  ' + val.slice(end);
      terminalCodeInput.selectionStart = terminalCodeInput.selectionEnd = start + 2;
      syncTerminalLineNumbers();
      scheduleDraftAutosave();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (interviewData && interviewData.leetcode_problem) {
        window.runLeetCodeJudge();
      } else {
        window.runSandboxCode();
      }
    }
  });
  terminalCodeInput.addEventListener('paste', (e) => {
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    if (pasted.length >= 120) {
      pendingPasteDelta += pasted.length;
      logPasteBurst(pasted.length, 'code editor');
      scheduleDraftAutosave(true);
    }
  });
  syncTerminalLineNumbers();
}

if (candidateAnswerBox) {
  candidateAnswerBox.addEventListener('paste', (e) => {
    const pasted = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    if (pasted.length >= 120) {
      logPasteBurst(pasted.length, 'answer box');
    }
  });
}
// Interactive Terminal Functions
window.lastJudgeResult = null;

// Determine active LeetCode Problem ID from active problem object or code heuristics
function resolveActiveProblemId(code, lang) {
  const activeProb = getActiveProblemObj();
  if (activeProb && activeProb.id) {
    return String(activeProb.id);
  }
  if (interviewData && interviewData.custom_problem && interviewData.custom_problem.id) {
    return interviewData.custom_problem.id;
  }
  if (interviewData && interviewData.leetcode_problem) {
    const pStr = String(interviewData.leetcode_problem).split(',')[0].trim();
    if (pStr.startsWith('cprob_') || /^\d+$/.test(pStr)) return pStr;
    for (const key of Object.keys(LEETCODE_CATALOG)) {
      if (pStr.includes(`#${key}:`) || pStr.includes(`#${key} `) || pStr.includes(LEETCODE_CATALOG[key].title)) {
        return key;
      }
    }
  }

  if (code.includes('twoSum') || code.includes('two_sum')) return '1';
  if (code.includes('isValid') || code.includes('is_valid')) return '20';
  if (code.includes('mergeTwoLists') || code.includes('merge_two_lists')) return '21';
  if (code.includes('maxSubArray') || code.includes('max_sub_array')) return '53';
  if (code.includes('lengthOfLongestSubstring') || code.includes('length_of_longest_substring')) return '3';
  if (code.includes('reverseList') || code.includes('reverse_list')) return '206';
  if (code.includes('climbStairs') || code.includes('climb_stairs')) return '70';
  if (code.includes('maxProfit') || code.includes('max_profit')) return '121';
  if (code.includes('threeSum') || code.includes('three_sum')) return '15';
  if (code.includes('numIslands') || code.includes('num_islands')) return '200';

  return '1';
}

window.runLeetCodeJudge = async function() {
  let code = '';
  if (window.monacoEditor) {
    code = window.monacoEditor.getValue().trim();
    if (terminalCodeInput) terminalCodeInput.value = code;
  } else {
    code = terminalCodeInput ? terminalCodeInput.value.trim() : '';
  }
  const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
  const insertBtn = document.getElementById('btn-insert-judge-result');
  const judgeBtn = document.getElementById('btn-judge-testcases');

  if (!code) {
    alert('Please write or fix your code before submitting.');
    return;
  }

  // Switch to output tab so candidate sees test results
  if (typeof window.switchIdeTab === 'function') {
    window.switchIdeTab('output');
  }

  // Check for custom testcase input
  let customCase = null;
  const chkCustom = document.getElementById('chk-custom-testcase');
  if (chkCustom && chkCustom.checked) {
    const rawCustom = document.getElementById('custom-testcase-input')?.value.trim();
    if (rawCustom) {
      try {
        customCase = { input: JSON.parse(rawCustom) };
      } catch (e) {
        customCase = { input: rawCustom };
      }
    }
  }

  const problemId = resolveActiveProblemId(code, lang);
  const activeProb = getActiveProblemObj();
  const probTitle = activeProb
    ? (activeProb.frontend_id ? `LeetCode #${activeProb.frontend_id}: ${activeProb.title}` : activeProb.title)
    : `Problem #${problemId}`;

  terminalConsoleOutput.innerHTML = `
    <div style="color: #60a5fa; font-family: monospace;">
      <i class="bi bi-cloud-arrow-up" style="animation: spin 1s linear infinite;"></i>
      Submitting <strong>${probTitle}</strong> (${lang.toUpperCase()}) to server for evaluation...
    </div>
  `;

  const originalJudgeText = judgeBtn ? judgeBtn.innerHTML : '';
  if (judgeBtn) {
    judgeBtn.disabled = true;
    judgeBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" style="width:0.75rem;height:0.75rem;"></span> Submitting...';
  }

  try {
    const res = await fetch('/api/compiler/judge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        problemId,
        lang,
        code,
        token: token || '',
        customCase
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Server submission failed');
    }

    const payload = await res.json();

    // Blind Interview Mode: Do NOT show pass/fail verdicts, expected outputs, or test details to candidate
    if (payload.blindMode) {
      window.lastJudgeResult = null;
      if (insertBtn) insertBtn.style.display = 'none';
      const ts = payload.timestamp ? new Date(payload.timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();
      terminalConsoleOutput.textContent = [
        '====================================================================',
        'SERVER SUBMISSION RECORDED',
        `Problem:  ${probTitle}`,
        `Language: ${lang.toUpperCase()}`,
        `Recorded: ${ts}`,
        '--------------------------------------------------------------------',
        payload.message || 'Solution received and evaluated on the server. Results & performance metrics have been saved for your interviewer.',
        '===================================================================='
      ].join('\n');
      return;
    }

    const result = payload.result;
    window.lastJudgeResult = { ...result, problemTitle: probTitle, lang };

    // Update testcase chips with pass/fail visual status
    if (result && Array.isArray(result.cases)) {
      result.cases.forEach((c, idx) => {
        const chip = document.getElementById(`tc-chip-${idx + 1}`);
        if (chip) {
          chip.classList.remove('passed', 'failed');
          chip.classList.add(c.passed ? 'passed' : 'failed');
          chip.innerHTML = c.passed ? `Case ${idx + 1} ✓` : `Case ${idx + 1} ✗`;
        }
      });
    }

    let outputText = '';
    const divider = '====================================================================';
    const subDivider = '--------------------------------------------------------------------';

    if (result.verdict === 'ACCEPTED') {
      outputText = `
${divider}
ACCEPTED (${result.passedCount}/${result.totalCount} Test Cases Passed)
Problem: ${probTitle} | Language: ${lang.toUpperCase()}
Runtime: ${result.runtimeMs} ms | Memory: ${result.memoryMb} MB
${subDivider}
${(result.cases || []).map(c => `PASS Test Case ${c.id} [${c.type}] (${c.durationMs || 1}ms)`).join('\n')}
${divider}`;
    } else if (result.verdict === 'WRONG_ANSWER') {
      outputText = `
${divider}
WRONG ANSWER (${result.passedCount}/${result.totalCount} Test Cases Passed)
Problem: ${probTitle} | Language: ${lang.toUpperCase()}
Runtime: ${result.runtimeMs} ms | Memory: ${result.memoryMb} MB
${subDivider}
${(result.cases || []).map(c => c.passed
  ? `PASS Test Case ${c.id} [${c.type}]`
  : `FAIL Test Case ${c.id} [${c.type}]\n   Input: ${JSON.stringify(c.input)}\n   Expected: ${JSON.stringify(c.expected)}\n   Actual:   ${JSON.stringify(c.actual)}`
).join('\n\n')}
${divider}`;
    } else {
      outputText = `
${divider}
${result.status ? result.status.toUpperCase() : 'EXECUTION FAILED'}
Problem: ${probTitle} | Language: ${lang.toUpperCase()}
${subDivider}
${result.error || 'Execution encountered an error.'}
${divider}`;
    }

    terminalConsoleOutput.textContent = outputText.trim();
    if (insertBtn) insertBtn.style.display = 'inline-block';
  } catch (err) {
    terminalConsoleOutput.textContent = `>>> Submission Error: ${err.message}`;
  } finally {
    if (judgeBtn) {
      judgeBtn.disabled = false;
      judgeBtn.innerHTML = originalJudgeText;
    }
  }
};

window.copyJudgeResultToAnswer = function() {
  if (!window.lastJudgeResult) {
    alert('No judge results available yet. Run test cases first.');
    return;
  }
  const r = window.lastJudgeResult;
  const summary = `\n\n[Automated LeetCode Judge Results]:\nProblem: ${r.problemTitle} (${r.lang.toUpperCase()})\nVerdict: ${r.verdict} (${r.passedCount}/${r.totalCount} Test Cases Passed)\nRuntime: ${r.runtimeMs} ms | Memory: ${r.memoryMb} MB\n`;
  
  if (candidateAnswerBox) {
    candidateAnswerBox.value = candidateAnswerBox.value ? `${candidateAnswerBox.value}${summary}` : summary.trim();
    candidateAnswerBox.focus();
  }
};

window.runSandboxCode = function() {
  if (token && interviewData?.dsa_blind_mode !== 0) {
    return window.runLeetCodeJudge();
  }
  let code = '';
  if (window.monacoEditor) {
    code = window.monacoEditor.getValue();
    if (terminalCodeInput) terminalCodeInput.value = code;
  } else {
    code = terminalCodeInput ? terminalCodeInput.value : '';
  }
  if (typeof window.switchIdeTab === 'function') {
    window.switchIdeTab('output');
  }
  const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
  terminalConsoleOutput.textContent = `>>> Executing ${lang.toUpperCase()} sandbox...\n`;

  if (lang === 'javascript') {
    const logs = [];
    const originalLog = console.log;
    try {
      console.log = (...args) => {
        logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' '));
      };
      const result = new Function(code)();
      console.log = originalLog;

      let output = logs.join('\n');
      if (result !== undefined) {
        output += `\n>>> Return Value: ${typeof result === 'object' ? JSON.stringify(result) : result}`;
      }
      terminalConsoleOutput.textContent = output ? `>>> Execution Output:\n${output}` : '>>> Executed cleanly (no stdout).';
    } catch (err) {
      console.log = originalLog;
      terminalConsoleOutput.textContent = `>>> Runtime Error:\n${err.name}: ${err.message}`;
    }
  } else {
    return window.runLeetCodeJudge();
  }
};

window.copyCodeToAnswer = function() {
  const code = terminalCodeInput.value.trim();
  const lang = terminalLangSelect ? terminalLangSelect.value : 'code';
  if (!code) {
    alert('Code sandbox is empty.');
    return;
  }
  const formatted = `\n\`\`\`${lang}\n${code}\n\`\`\`\n`;
  candidateAnswerBox.value = candidateAnswerBox.value ? `${candidateAnswerBox.value}\n${formatted}` : formatted;
  candidateAnswerBox.focus();
};

window.clearConsole = function() {
  terminalConsoleOutput.textContent = 'Console cleared. Click "Run Code" to execute.';
};

// Interactive Word Document Editor Functions
window.copyDocToAnswer = function() {
  const text = wordCanvasContent.value.trim();
  if (!text) {
    alert('Document scratchpad is empty.');
    return;
  }
  candidateAnswerBox.value = candidateAnswerBox.value ? `${candidateAnswerBox.value}\n\n[Design Notes]:\n${text}` : `[Design Notes]:\n${text}`;
  candidateAnswerBox.focus();
};

window.insertDocSnippet = function(type) {
  if (type === 'bullets') {
    const snippet = `• Key Technical Requirement:\n• Architecture & Data Flow:\n• Trade-offs & Performance:\n`;
    wordCanvasContent.value = wordCanvasContent.value ? `${wordCanvasContent.value}\n${snippet}` : snippet;
  } else if (type === 'architecture') {
    const snippet = `[Architecture Blueprint]\n1. Input Gateway / API Layer\n2. Service & Business Logic Layer\n3. Database & Caching Strategy (PostgreSQL / Redis)\n4. Error Handling & Fallbacks\n`;
    wordCanvasContent.value = wordCanvasContent.value ? `${wordCanvasContent.value}\n${snippet}` : snippet;
  }
  updateWordCount();
};

function updateWordCount() {
  if (!wordCanvasContent || !wordCountDisplay) return;
  const words = wordCanvasContent.value.trim().split(/\s+/).filter(Boolean).length;
  wordCountDisplay.textContent = `${words} words`;
}

if (wordCanvasContent) {
  wordCanvasContent.addEventListener('input', updateWordCount);
}

// --- Candidate Self-Registration (Direct Share Link: /interview.html?job=<jobId>) ---
window.handleCandidateSelfRegSubmit = async function(e) {
  e.preventDefault();
  const activeJobId = jobId || (token && token.startsWith('job_') ? token : null);
  if (!activeJobId) {
    alert('Missing interview round reference.');
    return;
  }

  const name = document.getElementById('reg-candidate-name')?.value.trim();
  const email = document.getElementById('reg-candidate-email')?.value.trim();
  const phone = document.getElementById('reg-candidate-phone')?.value.trim();
  const resume_text = document.getElementById('reg-candidate-resume')?.value.trim();
  const btn = document.getElementById('btn-reg-start');

  if (!email && !phone) {
    alert('Please enter at least an Email address or WhatsApp number.');
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const source = urlParams.get('source') || urlParams.get('utm_source') || 'direct_link';
  let jobData = null;
  if (urlParams.get('d')) {
    try {
      let jsonStr = '';
      try {
        jsonStr = decodeURIComponent(escape(atob(urlParams.get('d'))));
      } catch (e) {
        jsonStr = atob(urlParams.get('d'));
      }
      jobData = JSON.parse(jsonStr);
    } catch (e) {}
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Initializing Session...';
  }

  try {
    const res = await fetch(`/public/jobs/${activeJobId}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, phone, resume_text, source, jobData })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to start interview');
    }

    const data = await res.json();
    token = data.token;
    voice.setToken(token);
    window.history.replaceState({}, '', `/interview.html?token=${token}`);

    if (registerScreen) registerScreen.style.display = 'none';
    if (consentScreen) consentScreen.style.display = 'block';

    await loadInterviewData();
  } catch (err) {
    alert(err.message);
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = 'Start Interview Assessment <i class="bi bi-arrow-right"></i>';
    }
  }
};

async function loadJobPublicDetails(targetJobId) {
  if (consentScreen) consentScreen.style.display = 'none';
  if (registerScreen) registerScreen.style.display = 'block';

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const sourceParam = urlParams.get('source') || urlParams.get('utm_source');
    const dParam = urlParams.get('d');
    const sourceBadgeContainer = document.getElementById('reg-source-badge-container');
    const sourceBadge = document.getElementById('reg-source-badge');
    if (sourceBadgeContainer && sourceBadge && sourceParam) {
      sourceBadgeContainer.style.display = 'block';
      sourceBadge.innerHTML = `<i class="bi bi-link-45deg"></i> Applying via ${sourceParam.toUpperCase()}`;
    }

    const queryStr = dParam ? `?d=${encodeURIComponent(dParam)}` : '';
    const res = await fetch(`/public/jobs/${targetJobId}${queryStr}`);
    
    let job = null;
    if (res.ok) {
      job = await res.json();
    } else if (dParam) {
      try {
        let jsonStr = '';
        try {
          jsonStr = decodeURIComponent(escape(atob(dParam)));
        } catch (e) {
          jsonStr = atob(dParam);
        }
        job = JSON.parse(jsonStr);
      } catch (e) {}
    }

    if (!job) {
      alert('Interview round not found or has expired. Please verify the link with the recruiter.');
      return;
    }
    const titleEl = document.getElementById('reg-job-title');
    const compEl = document.getElementById('reg-company-name');
    const badgeEl = document.getElementById('reg-duration-badge');
    const catEl = document.getElementById('reg-job-category');
    const expEl = document.getElementById('reg-job-exp');
    const skillsEl = document.getElementById('reg-job-skills');

    if (titleEl) titleEl.textContent = job.title || 'Technical Assessment';
    if (compEl) compEl.textContent = job.company_name ? `${job.company_name} · Technical Screening` : 'Technical Interview Screening';
    if (badgeEl) badgeEl.textContent = `${job.max_minutes || 15} Mins · ${job.max_questions || 6} Questions`;
    if (catEl) catEl.textContent = job.category || 'General';
    if (expEl) expEl.textContent = job.experience_required || '0-1 Yrs';
    if (skillsEl) skillsEl.textContent = job.skills || 'Core Skills';
  } catch (err) {
    console.error('Error fetching public job:', err);
  }
}

// Load interview info from session token
async function loadInterviewData() {
  if (!token) return;
  voice.setToken(token);

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const dParam = urlParams.get('d');
    const queryStr = dParam ? `?d=${encodeURIComponent(dParam)}` : '';
    const res = await fetch(`/i/${token}${queryStr}`);
    if (!res.ok) {
      const err = await res.json();
      alert(err.error || 'Failed to load interview session');
      return;
    }
    const resData = await res.json();

    if (resData.isJobLink && resData.jobId) {
      await loadJobPublicDetails(resData.jobId);
      return;
    }

    interviewData = resData;
    if (jobTitleBadge) {
      jobTitleBadge.textContent = `${interviewData.job_title} · Candidate: ${interviewData.candidate_name}`;
    }

    // Update duration info badges
    const durBadge = document.getElementById('reg-duration-badge');
    if (durBadge) {
      durBadge.textContent = `${interviewData.max_minutes || 15} Mins · ${interviewData.max_questions || 6} Questions`;
    }

    // Configure candidate room tools (Terminal Sandbox / Word Document Pad / DSA LeetCode)
    const hasTerminal = Boolean(interviewData.terminal_required);
    const hasWordEditor = Boolean(interviewData.word_editor_required);
    const hasDsa = Boolean(interviewData.leetcode_problem);
    const btnToggle = document.getElementById('btn-toggle-tools-panel');

    // Default to clean, full-width conversational mode (tools hidden until coding question arrives)
    interviewRoomWrapper.classList.remove('expanded');
    interactiveToolsContainer.style.display = 'none';
    if (terminalToolPanel) terminalToolPanel.style.display = 'none';
    if (wordToolPanel) wordToolPanel.style.display = 'none';

    if (hasTerminal || hasWordEditor || hasDsa) {
      if (btnToggle) btnToggle.style.display = 'inline-flex';
    } else {
      if (btnToggle) btnToggle.style.display = 'none';
    }

    // Configure language selector options FIRST if interviewData.compiler_languages is set
    if (interviewData.compiler_languages && terminalLangSelect) {
      const allowedLangs = interviewData.compiler_languages.split(',').map(s => s.trim().toLowerCase());
      Array.from(terminalLangSelect.options).forEach(opt => {
        if (!allowedLangs.includes(opt.value.toLowerCase())) {
          opt.disabled = true;
          if (!opt.textContent.includes('(Not Enabled)')) opt.textContent += ' (Not Enabled)';
        }
      });
      if (allowedLangs.length > 0 && !allowedLangs.includes(terminalLangSelect.value)) {
        const firstAllowed = Array.from(terminalLangSelect.options).find(opt => !opt.disabled);
        if (firstAllowed) terminalLangSelect.value = firstAllowed.value;
      }
    }

    if (hasDsa) {
      window.activeLeetCodeProblemIdx = 0;
      renderActiveProblemCard();
      const activeLang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
      updateStarterCodeForLanguage(activeLang, true);
    }

    // Restore autosaved code draft & language after page refresh/reconnect
    if (interviewData.code_lang && terminalLangSelect) {
      const opt = Array.from(terminalLangSelect.options).find(o => o.value === interviewData.code_lang && !o.disabled);
      if (opt) terminalLangSelect.value = opt.value;
    }
    if (interviewData.code_draft && terminalCodeInput) {
      terminalCodeInput.value = interviewData.code_draft;
      syncTerminalLineNumbers();
    }

    // If already disqualified
    if (interviewData.state === 'disqualified') {
      if (consentScreen) consentScreen.style.display = 'none';
      if (micScreen) micScreen.style.display = 'none';
      if (interviewRoomWrapper) interviewRoomWrapper.style.display = 'none';
      if (completedScreen) completedScreen.style.display = 'none';
      const proctorInst = new ProctorEngine({ token });
      proctorInst.renderDisqualifiedScreen(interviewData.disqualified_reason || 'Security Violation: Candidate left the interview screen.');
      return;
    }

    // If already completed
    if (interviewData.state === 'completed' || interviewData.state === 'report_ready') {
      if (consentScreen) consentScreen.style.display = 'none';
      if (micScreen) micScreen.style.display = 'none';
      if (interviewRoomWrapper) interviewRoomWrapper.style.display = 'none';
      if (completedScreen) completedScreen.style.display = 'block';
      return;
    }

    // If already in progress, resume right away
    if (interviewData.state === 'in_progress') {
      showInterviewRoom();
      const turns = interviewData.turns || [];
      const lastTurn = turns[turns.length - 1];

      if (lastTurn && lastTurn.role === 'ai') {
        aiQuestionText.textContent = lastTurn.text;
        if (window.RoundOneMotion) {
          window.RoundOneMotion.animateQuestionEntrance('.question-box, #ai-question-text');
        }
      } else {
        fetchNextQuestion(null);
      }
    }
  } catch (e) {
    alert('Error connecting to interview server: ' + e.message);
  }
}

// Master init function
async function init() {
  // If token is actually a job ID (e.g. ?token=job_12345 or ?job=job_12345)
  if (token && token.startsWith('job_')) {
    await loadJobPublicDetails(token);
    return;
  }

  if (jobId) {
    await loadJobPublicDetails(jobId);
    return;
  }

  if (token) {
    if (registerScreen) registerScreen.style.display = 'none';
    if (consentScreen) consentScreen.style.display = 'block';
    await loadInterviewData();
    return;
  }

  alert('No interview token or job link provided. Please use the direct link provided by your recruiter.');
}

// Candidate Resume Drag & Drop Handlers
window.handleCandidateResumeDragOver = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('candidate-resume-dropzone');
  if (dz) dz.classList.add('dragover');
};

window.handleCandidateResumeDragLeave = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('candidate-resume-dropzone');
  if (dz) dz.classList.remove('dragover');
};

window.handleCandidateResumeDrop = function(e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('candidate-resume-dropzone');
  if (dz) dz.classList.remove('dragover');

  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    handleCandidateResumeUpload(files[0]);
  }
};

window.handleCandidateResumeUpload = async function(file) {
  if (!file) return;

  const idle = document.getElementById('candidate-resume-idle');
  const loading = document.getElementById('candidate-resume-loading');
  const success = document.getElementById('candidate-resume-success');
  const statusText = document.getElementById('candidate-resume-status-text');

  if (idle) idle.style.display = 'none';
  if (loading) loading.style.display = 'block';
  if (success) success.style.display = 'none';

  try {
    const formData = new FormData();
    formData.append('resume', file);

    const res = await fetch(`/i/${token}/resume`, {
      method: 'POST',
      body: formData
    });

    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Failed to upload resume');

    const skillCount = result.data?.skills?.length || 0;
    if (statusText) {
      statusText.textContent = `✓ Resume attached (${skillCount} skills detected). RoundOne AI will tailor questions accordingly.`;
    }
    if (success) success.style.display = 'block';

  } catch (err) {
    alert('Resume upload error: ' + err.message);
    if (idle) idle.style.display = 'block';
  } finally {
    if (loading) loading.style.display = 'none';
  }
};

// 1. Consent Screen Handlers
consentCheckbox.addEventListener('change', () => {
  btnConsentNext.disabled = !consentCheckbox.checked;
});

btnConsentNext.addEventListener('click', async () => {
  try {
    const res = await fetch(`/i/${token}/consent`, { method: 'POST' });
    if (!res.ok) throw new Error('Consent registration failed');
    consentScreen.style.display = 'none';
    micScreen.style.display = 'block';
    if (typeof window.runPreflightPingCheck === 'function') {
      window.runPreflightPingCheck();
    }
  } catch (err) {
    alert(err.message);
  }
});

// Pre-Flight Audio VU Level Meter
let preflightAudioCtx = null;
let preflightAnalyser = null;
let preflightVuAnimId = null;

window.startVuMeter = function(stream) {
  try {
    if (!stream) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (preflightAudioCtx) {
      try { preflightAudioCtx.close(); } catch(e) {}
    }
    preflightAudioCtx = new AudioContextClass();
    const source = preflightAudioCtx.createMediaStreamSource(stream);
    preflightAnalyser = preflightAudioCtx.createAnalyser();
    preflightAnalyser.fftSize = 64;
    source.connect(preflightAnalyser);

    const dataArray = new Uint8Array(preflightAnalyser.frequencyBinCount);
    function updateVuBars() {
      if (!preflightAnalyser) return;
      preflightAnalyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const avg = sum / dataArray.length;
      const pct = Math.min(100, Math.round((avg / 128) * 100));

      const lbl = document.getElementById('vu-volume-label');
      if (lbl) lbl.textContent = `Level: ${pct}%`;

      const clarity = document.getElementById('mic-clarity-label');
      if (clarity && pct > 12) {
        clarity.textContent = 'Voice detected ✓';
        clarity.style.color = '#10b981';
        const micBadge = document.getElementById('check-mic-badge');
        if (micBadge) {
          micBadge.className = 'badge';
          micBadge.style.background = 'rgba(16, 185, 129, 0.12)';
          micBadge.style.color = '#10b981';
          micBadge.innerHTML = '<i class="bi bi-check-circle-fill"></i> Verified';
        }
        const micCard = document.getElementById('preflight-mic-card');
        if (micCard) micCard.classList.add('verified');
      }

      for (let i = 0; i < 10; i++) {
        const seg = document.getElementById(`vu-${i}`);
        if (seg) {
          const threshold = (i + 1) * 9;
          if (pct >= threshold) {
            seg.style.height = `${Math.max(25, Math.min(100, (pct - threshold + 10) * 10))}%`;
            seg.className = i < 6 ? 'vu-segment active-low' : (i < 8 ? 'vu-segment active-mid' : 'vu-segment active-high');
          } else {
            seg.style.height = '20%';
            seg.className = 'vu-segment';
          }
        }
      }
      preflightVuAnimId = requestAnimationFrame(updateVuBars);
    }
    updateVuBars();
  } catch (err) {
    console.warn('Audio VU meter error:', err);
  }
};

window.runPreflightPingCheck = async function() {
  const pingEl = document.getElementById('ping-latency-text');
  const badge = document.getElementById('check-net-badge');
  const netCard = document.getElementById('preflight-net-card');
  const screenEl = document.getElementById('screen-resolution-text');
  if (screenEl) screenEl.textContent = `${window.screen.width}x${window.screen.height}`;
  if (pingEl) pingEl.textContent = 'Testing...';
  try {
    const t0 = performance.now();
    await fetch('/health', { cache: 'no-store' });
    const rtt = Math.round(performance.now() - t0);
    if (pingEl) pingEl.textContent = `${rtt} ms`;
    if (badge) {
      badge.textContent = rtt < 120 ? 'Optimal Ping' : 'Good';
      badge.style.color = '#10b981';
      badge.style.background = 'rgba(16, 185, 129, 0.12)';
    }
    if (netCard) netCard.classList.add('verified');
  } catch (e) {
    if (pingEl) pingEl.textContent = 'Online';
  }
};

// 2. Mic Check Handlers (Universal Cross-Browser Support with Live Decibel Meter)
let isTestingMic = false;
function stopMicTestCleanly() {
  voice.stopListening();
  restoreInterviewVoiceHandlers();
  if (window._micTestExtraStream) {
    try {
      window._micTestExtraStream.getTracks().forEach(t => t.stop());
    } catch (e) {}
    window._micTestExtraStream = null;
  }
  isTestingMic = false;
  if (btnTestMic) {
    btnTestMic.classList.remove('recording');
    btnTestMic.innerHTML = '<i class="bi bi-mic-fill"></i> Test Microphone Again';
  }
}

btnTestMic.addEventListener('click', async () => {
  if (!isTestingMic) {
    micTestStatus.innerHTML = '<span style="color:var(--accent);"><i class="bi bi-hourglass-split"></i> Initializing microphone stream...</span>';
    voice.onInterimResult = (text) => {
      micTestResult.textContent = `Hearing: "${text}"`;
    };
    voice.onFinalResult = (text) => {
      micTestResult.textContent = `✓ Captured: "${text}"`;
      const micBadge = document.getElementById('check-mic-badge');
      if (micBadge) {
        micBadge.className = 'badge';
        micBadge.style.background = 'rgba(16, 185, 129, 0.12)';
        micBadge.style.color = '#10b981';
        micBadge.innerHTML = '<i class="bi bi-check-circle-fill"></i> Verified';
      }
    };
    const started = await voice.startListening();
    if (!started && !voice.mediaStream) {
      restoreInterviewVoiceHandlers();
      micTestStatus.innerHTML = '<span style="color:#ef4444;"><i class="bi bi-exclamation-triangle"></i> Microphone access denied or unavailable. Please check browser permissions.</span>';
      return;
    }
    isTestingMic = true;
    btnTestMic.classList.add('recording');
    btnTestMic.innerHTML = '<i class="bi bi-stop-circle"></i> Stop Test';
    micTestStatus.innerHTML = '<span style="color:#059669;"><i class="bi bi-broadcast"></i> Microphone active across all browsers (Chrome, Safari, Firefox, iOS, Android)! Speak now.</span>';
    
    // Connect audio stream to reactive decibel VU meter
    if (voice.mediaStream) {
      window.startVuMeter(voice.mediaStream);
    } else {
      try {
        const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        window._micTestExtraStream = testStream;
        window.startVuMeter(testStream);
      } catch(e) {}
    }
  } else {
    stopMicTestCleanly();
    micTestStatus.textContent = 'Mic test verified! Ready to proceed.';
  }
});

// Setup Camera Preview Helper (Mandatory Check)
window.hasCameraVerified = false;

window.verifySetupCamera = async function() {
  const preview = document.getElementById('setup-camera-preview');
  const placeholder = document.getElementById('setup-camera-placeholder');
  const btn = document.getElementById('btn-verify-camera');
  const guide = document.getElementById('camera-face-guide');
  const camBadge = document.getElementById('check-cam-badge');
  const camCard = document.getElementById('preflight-cam-card');
  const allStatus = document.getElementById('preflight-all-status');

  try {
    if (btn) btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Accessing camera...';
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' }
    });
    if (preview) {
      preview.srcObject = stream;
      if (placeholder) placeholder.style.display = 'none';
      if (guide) guide.style.display = 'block';
    }
    window.hasCameraVerified = true;
    if (btn) {
      btn.className = 'btn btn-sm';
      btn.style.backgroundColor = '#16a34a';
      btn.style.borderColor = '#16a34a';
      btn.style.color = '#ffffff';
      btn.innerHTML = '<i class="bi bi-check-circle-fill"></i> Camera Verified &amp; Live';
    }
    if (camBadge) {
      camBadge.className = 'badge';
      camBadge.style.background = 'rgba(16, 185, 129, 0.12)';
      camBadge.style.color = '#10b981';
      camBadge.innerHTML = '<i class="bi bi-check-circle-fill"></i> HD Active';
    }
    if (camCard) {
      camCard.classList.remove('required');
      camCard.classList.add('verified');
    }
    if (allStatus) {
      allStatus.innerHTML = '<i class="bi bi-check-circle-fill" style="color:#10b981;"></i> All Systems Verified • Ready to Begin!';
    }
    const startBtn = document.getElementById('btn-start-interview-voice');
    if (startBtn) {
      startBtn.classList.remove('btn-disabled');
      startBtn.style.opacity = '1';
    }
    return true;
  } catch (err) {
    window.hasCameraVerified = false;
    alert('Camera Access Denied: Continuous camera is MANDATORY for this proctored interview. Please allow camera access in your browser address bar.');
    if (btn) {
      btn.className = 'btn btn-danger btn-sm';
      btn.innerHTML = '<i class="bi bi-exclamation-octagon-fill"></i> Camera Required - Click to Allow';
    }
    return false;
  }
};

async function startProctoredInterview() {
  // Always stop any active mic test and restore interview voice callbacks before starting
  if (isTestingMic) {
    stopMicTestCleanly();
  } else {
    restoreInterviewVoiceHandlers();
  }

  // Enforce Mandatory Camera Check
  if (!window.hasCameraVerified) {
    const verified = await window.verifySetupCamera();
    if (!verified) {
      alert('Camera access is strictly required to proceed with this interview.');
      return;
    }
  }

  // 1. Initialize Proctor Engine
  try {
    proctor = new ProctorEngine({
      token,
      onDisqualify: (reason, violations) => {
        if (countdownTimerId) clearInterval(countdownTimerId);
        voice.stopSpeaking();
        voice.stopListening();
        interviewRoomWrapper.style.display = 'none';
      }
    });

    await proctor.initialize(document.body);
  } catch (err) {
    alert(err.message || 'Camera access is required for proctored interview.');
    return;
  }

  // 2. Show Room & begin Q&A
  micScreen.style.display = 'none';
  showInterviewRoom();
  fetchNextQuestion(null);
}

if (btnStartVoice) {
  btnStartVoice.addEventListener('click', () => {
    startProctoredInterview();
  });
}

function showInterviewRoom() {
  consentScreen.style.display = 'none';
  micScreen.style.display = 'none';
  interviewRoomWrapper.style.display = 'block';

  // Initialize Monaco Editor and load active language / code
  const lang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
  const code = terminalCodeInput ? terminalCodeInput.value : '';
  if (typeof window.initMonacoEditor === 'function') {
    window.initMonacoEditor(code, lang);
  }
  if (typeof window.selectTestCaseTab === 'function') {
    window.selectTestCaseTab(1);
  }

  // Start active countdown timer for configured duration
  const durationMins = parseInt(interviewData?.max_minutes, 10) || 15;
  const showTimer = interviewData?.show_timer !== 0;
  const autoSubmit = interviewData?.auto_submit_timer !== 0;
  startInterviewDurationTimer(durationMins, showTimer, autoSubmit);

  if (window.RoundOneMotion) {
    window.RoundOneMotion.animateHudEntrance('#floating-ai-hud');
  }
}

// 3. Hands-Free Conversational Voice Q&A Loop
async function submitCurrentAnswer() {
  if (isSubmitting) return;
  const answer = candidateAnswerBox ? candidateAnswerBox.value.trim() : '';
  if (!answer) {
    return;
  }

  isSubmitting = true;
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }

  try {
    voice.stopListening();
  } catch (e) {}

  setVoiceBarState('submitting');
  if (btnSubmitAnswer) {
    btnSubmitAnswer.disabled = true;
    btnSubmitAnswer.innerHTML = '<i class="bi bi-hourglass-split"></i> AI Analyzing...';
  }

  await fetchNextQuestion(answer);

  if (candidateAnswerBox) {
    candidateAnswerBox.value = '';
    candidateAnswerBox.placeholder = 'AI is speaking... your answer will be transcribed here when it finishes.';
  }
  isSubmitting = false;

  if (btnSubmitAnswer) {
    btnSubmitAnswer.disabled = false;
    btnSubmitAnswer.innerHTML = 'Submit Answer <i class="bi bi-send-fill"></i>';
  }
}

if (btnSubmitAnswer) {
  btnSubmitAnswer.addEventListener('click', () => {
    const answer = candidateAnswerBox ? candidateAnswerBox.value.trim() : '';
    if (!answer) {
      alert('Please speak or type an answer before submitting.');
      return;
    }
    submitCurrentAnswer();
  });
}

if (btnToggleToolsPanel) {
  btnToggleToolsPanel.addEventListener('click', () => {
    window.toggleInteractiveToolsManual();
  });
}

async function fetchNextQuestion(answerText) {
  if (aiQuestionText) {
    aiQuestionText.textContent = 'AI is preparing the next question...';
  }
  
  try {
    const res = await fetch(`/i/${token}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerText })
    });

    const data = await res.json();

    if (data.isCompleted) {
      finishInterview();
      return;
    }

    if (aiQuestionText) {
      aiQuestionText.textContent = data.question;
      if (window.RoundOneMotion) {
        window.RoundOneMotion.animateQuestionEntrance('.question-box, #ai-question-text');
      }
    }

    // Check question content to dynamically open or close tools
    updateToolVisibilityForQuestion(data.question, data.skill);

    // Speak question aloud using browser speech synthesis
    voice.speak(data.question);
  } catch (err) {
    if (aiQuestionText) {
      aiQuestionText.textContent = 'Network or AI connection error. Please click Repeat Question or Submit again.';
    }
    console.error(err);
    setVoiceBarState('listening');
    try { voice.startListening(); } catch (e) {}
  }
}

if (btnRepeatAudio) {
  btnRepeatAudio.addEventListener('click', () => {
    const currentText = aiQuestionText ? aiQuestionText.textContent : '';
    if (currentText) {
      voice.speak(currentText);
    }
  });
}

if (btnFinishEarly) {
  btnFinishEarly.addEventListener('click', () => {
    if (confirm('Are you sure you want to conclude the interview now? Your answers will be submitted for evaluation.')) {
      finishInterview();
    }
  });
}

async function finishInterview() {
  if (countdownTimerId) clearInterval(countdownTimerId);
  if (proctor) proctor.stop();
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  voice.stopSpeaking();
  voice.stopListening();
  if (interviewRoomWrapper) interviewRoomWrapper.style.display = 'none';
  if (completedScreen) completedScreen.style.display = 'block';

  const candEmailInput = document.getElementById('cand-fb-email');
  if (candEmailInput && !candEmailInput.value && typeof interviewData === 'object' && interviewData) {
    candEmailInput.value = interviewData.candidate_email || interviewData.candidateEmail || interviewData.candidate?.email || '';
  }

  try {
    const codeDraft = terminalCodeInput ? terminalCodeInput.value : '';
    const codeLang = terminalLangSelect ? terminalLangSelect.value : 'javascript';
    await fetch(`/i/${token}/finish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code_draft: codeDraft, code_lang: codeLang })
    });
  } catch (err) {
    console.warn('Finish call error:', err);
  }
}

const candidateFeedbackForm = document.getElementById('candidate-feedback-form');
if (candidateFeedbackForm) {
  candidateFeedbackForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (document.getElementById('cand-fb-email')?.value || '').trim();
    const rating = document.getElementById('cand-fb-rating')?.value || '5';
    const comments = (document.getElementById('cand-fb-message')?.value || '').trim();
    const statusEl = document.getElementById('cand-fb-status');
    const btn = document.getElementById('btn-cand-feedback');
    const defaultHtml = btn ? btn.innerHTML : '';

    // Collect selected issue checkboxes
    const checkedIssues = Array.from(document.querySelectorAll('input[name="reported_issues"]:checked'))
      .map(cb => cb.value);

    let compositeMessage = '';
    if (checkedIssues.length > 0) {
      compositeMessage += `[Reported Issues]: ${checkedIssues.join('; ')}\n`;
    }
    if (comments) {
      compositeMessage += `[Candidate Details]: ${comments}`;
    }
    if (!compositeMessage.trim()) {
      compositeMessage = 'No specific issues reported. Overall smooth session.';
    }

    try {
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Submitting...';
      }
      const candName = (typeof interviewData === 'object' && interviewData)
        ? (interviewData.candidate_name || interviewData.candidateName || interviewData.candidate?.name || 'Candidate')
        : 'Candidate';

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: candName,
          email,
          rating,
          category: checkedIssues.length > 0 ? 'candidate_reported_issues' : 'candidate_experience',
          message: compositeMessage,
          sourcePage: 'candidate_interview'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send feedback');

      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#ecfdf5';
        statusEl.style.border = '1px solid #a7f3d0';
        statusEl.style.color = '#065f46';
        statusEl.innerHTML = '<i class="bi bi-check-circle-fill"></i> Thank you! Your report has been noted and our team will review the session.';
      }
      const msgBox = document.getElementById('cand-fb-message');
      if (msgBox) msgBox.value = '';
    } catch (err) {
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.style.background = '#fef2f2';
        statusEl.style.border = '1px solid #fecaca';
        statusEl.style.color = '#991b1b';
        statusEl.textContent = err.message;
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = defaultHtml || 'Submit Feedback & Issues <i class="bi bi-send-fill"></i>';
      }
    }
  });
}

// Start initialization
init();
