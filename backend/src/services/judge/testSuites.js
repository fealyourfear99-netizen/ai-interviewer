export const LEETCODE_TEST_SUITES = {
  1: {
    id: '1',
    title: 'LeetCode #1: Two Sum',
    difficulty: 'Easy',
    functionName: { js: 'twoSum', py: 'two_sum' },
    cases: [
      { id: 1, type: 'Public', input: { nums: [2, 7, 11, 15], target: 9 }, expected: [0, 1] },
      { id: 2, type: 'Hidden', input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2] },
      { id: 3, type: 'Hidden', input: { nums: [3, 3], target: 6 }, expected: [0, 1] },
      {
        id: 4,
        type: 'Hidden Edge',
        input: { nums: [1, 5, 8, 12, 19, 25], target: 24 },
        expected: [1, 4],
      },
    ],
  },
  20: {
    id: '20',
    title: 'LeetCode #20: Valid Parentheses',
    difficulty: 'Easy',
    functionName: { js: 'isValid', py: 'is_valid' },
    cases: [
      { id: 1, type: 'Public', input: { s: '()[]{}' }, expected: true },
      { id: 2, type: 'Hidden', input: { s: '(]' }, expected: false },
      { id: 3, type: 'Hidden', input: { s: '([{}])' }, expected: true },
      { id: 4, type: 'Hidden Edge', input: { s: '(((' }, expected: false },
      { id: 5, type: 'Hidden Edge', input: { s: '' }, expected: true },
    ],
  },
  21: {
    id: '21',
    title: 'LeetCode #21: Merge Two Sorted Lists',
    difficulty: 'Easy',
    functionName: { js: 'mergeTwoLists', py: 'merge_two_lists' },
    cases: [
      {
        id: 1,
        type: 'Public',
        input: { list1: [1, 2, 4], list2: [1, 3, 4] },
        expected: [1, 1, 2, 3, 4, 4],
      },
      { id: 2, type: 'Hidden', input: { list1: [], list2: [0] }, expected: [0] },
      { id: 3, type: 'Hidden', input: { list1: [], list2: [] }, expected: [] },
      {
        id: 4,
        type: 'Hidden',
        input: { list1: [5, 10, 15], list2: [2, 3, 20] },
        expected: [2, 3, 5, 10, 15, 20],
      },
    ],
  },
  53: {
    id: '53',
    title: 'LeetCode #53: Maximum Subarray',
    difficulty: 'Medium',
    functionName: { js: 'maxSubArray', py: 'max_sub_array' },
    cases: [
      { id: 1, type: 'Public', input: { nums: [-2, 1, -3, 4, -1, 2, 1, -5, 4] }, expected: 6 },
      { id: 2, type: 'Hidden', input: { nums: [1] }, expected: 1 },
      { id: 3, type: 'Hidden', input: { nums: [5, 4, -1, 7, 8] }, expected: 23 },
      { id: 4, type: 'Hidden Edge', input: { nums: [-5, -2, -8, -1] }, expected: -1 },
    ],
  },
  3: {
    id: '3',
    title: 'LeetCode #3: Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    functionName: { js: 'lengthOfLongestSubstring', py: 'length_of_longest_substring' },
    cases: [
      { id: 1, type: 'Public', input: { s: 'abcabcbb' }, expected: 3 },
      { id: 2, type: 'Hidden', input: { s: 'bbbbb' }, expected: 1 },
      { id: 3, type: 'Hidden', input: { s: 'pwwkew' }, expected: 3 },
      { id: 4, type: 'Hidden Edge', input: { s: '' }, expected: 0 },
      { id: 5, type: 'Hidden', input: { s: 'au' }, expected: 2 },
    ],
  },
  206: {
    id: '206',
    title: 'LeetCode #206: Reverse Linked List',
    difficulty: 'Easy',
    functionName: { js: 'reverseList', py: 'reverse_list' },
    cases: [
      { id: 1, type: 'Public', input: { head: [1, 2, 3, 4, 5] }, expected: [5, 4, 3, 2, 1] },
      { id: 2, type: 'Hidden', input: { head: [1, 2] }, expected: [2, 1] },
      { id: 3, type: 'Hidden Edge', input: { head: [] }, expected: [] },
    ],
  },
  70: {
    id: '70',
    title: 'LeetCode #70: Climbing Stairs',
    difficulty: 'Easy',
    functionName: { js: 'climbStairs', py: 'climb_stairs' },
    cases: [
      { id: 1, type: 'Public', input: { n: 2 }, expected: 2 },
      { id: 2, type: 'Hidden', input: { n: 3 }, expected: 3 },
      { id: 3, type: 'Hidden', input: { n: 5 }, expected: 8 },
      { id: 4, type: 'Hidden', input: { n: 8 }, expected: 34 },
    ],
  },
  121: {
    id: '121',
    title: 'LeetCode #121: Best Time to Buy and Sell Stock',
    difficulty: 'Easy',
    functionName: { js: 'maxProfit', py: 'max_profit' },
    cases: [
      { id: 1, type: 'Public', input: { prices: [7, 1, 5, 3, 6, 4] }, expected: 5 },
      { id: 2, type: 'Hidden', input: { prices: [7, 6, 4, 3, 1] }, expected: 0 },
      { id: 3, type: 'Hidden', input: { prices: [2, 4, 1] }, expected: 2 },
      { id: 4, type: 'Hidden', input: { prices: [1, 2, 3, 4, 5] }, expected: 4 },
    ],
  },
  15: {
    id: '15',
    title: 'LeetCode #15: 3Sum',
    difficulty: 'Medium',
    functionName: { js: 'threeSum', py: 'three_sum' },
    cases: [
      {
        id: 1,
        type: 'Public',
        input: { nums: [-1, 0, 1, 2, -1, -4] },
        expected: [
          [-1, -1, 2],
          [-1, 0, 1],
        ],
      },
      { id: 2, type: 'Hidden', input: { nums: [0, 1, 1] }, expected: [] },
      { id: 3, type: 'Hidden', input: { nums: [0, 0, 0] }, expected: [[0, 0, 0]] },
    ],
  },
  200: {
    id: '200',
    title: 'LeetCode #200: Number of Islands',
    difficulty: 'Medium',
    functionName: { js: 'numIslands', py: 'num_islands' },
    cases: [
      {
        id: 1,
        type: 'Public',
        input: {
          grid: [
            ['1', '1'],
            ['0', '1'],
          ],
        },
        expected: 1,
      },
      {
        id: 2,
        type: 'Hidden',
        input: {
          grid: [
            ['0', '0'],
            ['0', '0'],
          ],
        },
        expected: 0,
      },
      {
        id: 3,
        type: 'Hidden',
        input: {
          grid: [
            ['1', '0', '1'],
            ['0', '1', '0'],
            ['1', '0', '1'],
          ],
        },
        expected: 5,
      },
    ],
  },
};
