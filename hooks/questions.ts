export type Question = {
  id: string
  topic: string
  ask: string
  hint: string
  answer: string
  cost: string
  /**
   * The topic filter this question was generated under, lower-cased. Used for
   * matching so a model-chosen sub-topic (e.g. "Thread-safe counter") still
   * shows under the topic the user asked for (e.g. "concurrency"). Absent on
   * the hand-written seed questions, which match by their own topic.
   */
  forTopic?: string
}

// To add your own, copy a block and give it a new id.
export const QUESTIONS: readonly Question[] = [
  {
    id: 'two-sum',
    topic: 'Hash map',
    ask: 'Given an array and a target, return the indices of two numbers that add up to the target.',
    hint: 'For each number, you know exactly which other number you need. How can you check if you have already seen it?',
    answer: 'Walk the array once, keeping a map from value to index. For each x, look up target - x in the map. If it is there, return both indices; if not, store x.',
    cost: 'O(n) time, O(n) space',
  },
  {
    id: 'longest-unique-substring',
    topic: 'Sliding window',
    ask: 'Find the length of the longest substring with no repeated characters.',
    hint: 'Grow a window to the right. When a character repeats, where should the left edge jump to?',
    answer: 'Store the last index of each character. When s[r] was last seen at or after the left edge, move left to lastSeen + 1. Track the largest r - left + 1.',
    cost: 'O(n) time, O(alphabet) space',
  },
  {
    id: 'valid-brackets',
    topic: 'Stack',
    ask: 'Given a string of ()[]{} characters, decide whether every bracket is closed in the right order.',
    hint: 'The most recently opened bracket must be closed first.',
    answer: 'Push each opening bracket. On a closing one, pop and check that it matches. It is valid if nothing mismatches and the stack ends empty.',
    cost: 'O(n) time, O(n) space',
  },
  {
    id: 'cycle-in-list',
    topic: 'Linked list',
    ask: 'Detect whether a linked list has a cycle, using O(1) extra space.',
    hint: 'Two runners on a circular track, one faster than the other.',
    answer: 'Move slow by 1 and fast by 2. If they ever meet there is a cycle; if fast reaches the end there is not. The gap shrinks by 1 per step inside a cycle, so they must meet.',
    cost: 'O(n) time, O(1) space',
  },
  {
    id: 'max-subarray',
    topic: 'Dynamic programming',
    ask: 'Find the largest sum of any non-empty contiguous subarray. Numbers may be negative.',
    hint: 'At each element: extend the previous subarray, or start fresh?',
    answer: "Kadane's algorithm: here = max(x, here + x) and best = max(best, here). Start both from the first element so all-negative arrays work.",
    cost: 'O(n) time, O(1) space',
  },
  {
    id: 'rotated-search',
    topic: 'Binary search',
    ask: 'A sorted array of distinct numbers was rotated at an unknown point. Find a target in O(log n).',
    hint: 'Cut it in half anywhere. What is always true about at least one of the halves?',
    answer: 'At least one half is always sorted. Compare a[lo] with a[mid] to find which, check whether the target lies inside its range, then keep that half or the other.',
    cost: 'O(log n) time, O(1) space',
  },
  {
    id: 'islands',
    topic: 'Graph search',
    ask: 'Given a grid of land and water, count the islands. Land connects up, down, left and right.',
    hint: 'Each time you find unvisited land, how do you make sure the whole island is counted only once?',
    answer: 'Scan every cell. On unvisited land, add 1 and use BFS or DFS to mark everything connected to it as visited.',
    cost: 'O(rows x cols) time and space',
  },
  {
    id: 'course-schedule',
    topic: 'Topological sort',
    ask: 'Given courses and prerequisite pairs, decide whether all the courses can be finished.',
    hint: 'Draw it as a directed graph. What shape makes it impossible?',
    answer: "It is possible only if there is no cycle. Kahn's algorithm: repeatedly take a course with in-degree 0 and lower its neighbours' in-degrees. If you take them all, the answer is yes.",
    cost: 'O(V + E) time and space',
  },
  {
    id: 'kth-largest',
    topic: 'Heap',
    ask: 'Find the k-th largest element in an unsorted array without fully sorting it.',
    hint: 'You only ever need to remember k numbers. Which of them do you want to throw away quickly?',
    answer: 'Keep a min-heap of size k: push each number and pop when the size passes k. The top is the answer. Quickselect is the alternative, at O(n) on average and O(n^2) at worst.',
    cost: 'O(n log k) time, O(k) space',
  },
  {
    id: 'merge-intervals',
    topic: 'Sorting',
    ask: 'Given a list of intervals, merge all the ones that overlap.',
    hint: 'What order would let you compare each interval with only the last merged one?',
    answer: 'Sort by start. If the next start is <= the last merged end, set that end to the max of both ends. Otherwise add a new interval.',
    cost: 'O(n log n) time, O(n) space',
  },
  {
    id: 'lru-cache',
    topic: 'Design',
    ask: 'Design an LRU cache with get and put both in O(1).',
    hint: 'One structure gives fast lookup, another gives fast reordering. Combine them.',
    answer: 'A hash map from key to node, plus a doubly linked list ordered by use. On get or put, move the node to the front. When over capacity, remove the tail and delete its key from the map.',
    cost: 'O(1) per operation, O(capacity) space',
  },
  {
    id: 'coin-change',
    topic: 'Dynamic programming',
    ask: 'Given coin values and an amount, find the fewest coins that make it. Coins can be reused.',
    hint: 'If the last coin you used was c, what smaller problem is left? Why can greedy fail?',
    answer: 'dp[0] = 0 and dp[a] = 1 + min(dp[a - c]) over all coins c <= a. Greedy fails for coins 1, 3, 4 and amount 6: it gives 4+1+1, but 3+3 is better.',
    cost: 'O(amount x coins) time, O(amount) space',
  },
  {
    id: 'validate-bst',
    topic: 'Trees',
    ask: 'Check whether a binary tree is a valid binary search tree.',
    hint: 'Comparing a node only with its direct children is a classic trap. Why?',
    answer: 'Pass down an allowed range (low, high). Every node must lie strictly inside it; going left lowers high, going right raises low. Or check that an in-order walk is strictly increasing.',
    cost: 'O(n) time, O(height) space',
  },
  {
    id: 'lowest-common-ancestor',
    topic: 'Trees',
    ask: 'Find the lowest common ancestor of two nodes that are both in a binary tree (not a BST).',
    hint: 'Ask each subtree: did you find p or q? What if both sides say yes?',
    answer: 'Recurse: return the node if it is null, p or q. If left and right both return something, this node is the answer. Otherwise return whichever is not null.',
    cost: 'O(n) time, O(height) space',
  },
  {
    id: 'subarray-sum-k',
    topic: 'Prefix sums',
    ask: 'Count the subarrays whose sum is exactly k. Numbers may be negative.',
    hint: 'A sliding window breaks with negatives. What does the difference of two prefix sums give you?',
    answer: 'Keep a running sum and a map of how often each prefix sum occurred, starting with {0: 1}. At each step, add count[sum - k] to the answer, then record sum.',
    cost: 'O(n) time, O(n) space',
  },
  {
    id: 'product-except-self',
    topic: 'Arrays',
    ask: 'For each index, return the product of all the other elements, without using division.',
    hint: 'Everything except i is everything to its left times everything to its right.',
    answer: 'First pass: store the product of everything to the left of i. Second pass from the right: multiply in a running product of everything to the right.',
    cost: 'O(n) time, O(1) space besides the output',
  },
  {
    id: 'container-water',
    topic: 'Two pointers',
    ask: 'Given wall heights, pick two walls that hold the most water between them.',
    hint: 'Start with the widest pair. Which wall is pointless to keep as you move inward?',
    answer: 'Pointers at both ends. Record min(h[l], h[r]) * (r - l), then move the shorter wall: keeping it can never do better, because the width shrinks and it still limits the height.',
    cost: 'O(n) time, O(1) space',
  },
  {
    id: 'daily-temperatures',
    topic: 'Monotonic stack',
    ask: 'For each day, find how many days until a warmer temperature (0 if never).',
    hint: 'Keep the days that are still waiting for an answer. What order are their temperatures in?',
    answer: 'Keep a stack of waiting day indices with non-increasing temperatures. While today is warmer than the top, pop it and set its answer to today - popped. Then push today.',
    cost: 'O(n) time, O(n) space',
  },
  {
    id: 'dijkstra-negative',
    topic: 'Graphs',
    ask: "Why can Dijkstra's algorithm fail with negative edge weights, and what would you use instead?",
    hint: 'What does Dijkstra assume at the moment it finalises a node?',
    answer: 'It assumes that a finalised distance can never improve, but a later negative edge could lower it. Use Bellman-Ford, which also detects negative cycles reachable from the source.',
    cost: 'Dijkstra O((V + E) log V) with a heap, Bellman-Ford O(V x E)',
  },
  {
    id: 'rate-limiter',
    topic: 'System design',
    ask: 'Design a rate limiter that allows each user 100 requests a minute across many servers.',
    hint: 'Where do the counts live? What happens at the boundary between two fixed one-minute windows?',
    answer: 'Keep counts in a shared store such as Redis, updated atomically. Fixed windows can let through nearly 2x at a boundary, so use a token bucket or sliding window. Decide whether to allow or block when the store is down.',
    cost: 'O(1) per request with a token bucket',
  },
]
