// Genuine FSRS-5 (Free Spaced Repetition Scheduler).
// Reference: open-spaced-repetition/fsrs4anki wiki + py-fsrs.
// Ratings: 1 = again, 2 = hard, 3 = good, 4 = easy.
// Memory state: Stability S (days, R=90% at t=S) and Difficulty D in [1,10].

export const FSRS_WEIGHTS = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046,
  1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315,
  2.9898, 0.51655, 0.6621,
];

const DECAY = -0.5;
const FACTOR = 19 / 81;
export const TARGET_RETENTION = 0.9;

function clampD(d) {
  return Math.min(10, Math.max(1, d));
}

export function initStability(rating) {
  return Math.max(0.1, FSRS_WEIGHTS[rating - 1] || 1);
}

export function initDifficulty(rating) {
  const d = FSRS_WEIGHTS[4] - Math.exp(FSRS_WEIGHTS[5] * (rating - 1)) + 1;
  return clampD(d);
}

// Power forgetting curve (FSRS-4.5 form, reused by FSRS-5).
export function retrievability(stability, elapsedDays) {
  if (!stability || stability <= 0) return 0;
  return Math.pow(1 + FACTOR * (elapsedDays / stability), DECAY);
}

// Next interval (days) that holds retention `retention`: I = (S/FACTOR)*(r^(1/DECAY) - 1).
export function nextInterval(stability, retention = TARGET_RETENTION) {
  if (!stability || stability <= 0) return 1;
  const interval = (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
  return Math.max(1, Math.round(interval));
}

function nextDifficulty(d, rating) {
  const delta = -FSRS_WEIGHTS[6] * (rating - 3);
  const damped = d + (delta * (10 - d)) / 9;
  const target = initDifficulty(4); // FSRS-5 mean-reverts toward D0(4)
  return clampD(FSRS_WEIGHTS[7] * target + (1 - FSRS_WEIGHTS[7]) * damped);
}

function nextRecallStability(d, s, r, rating) {
  const hardPenalty = rating === 2 ? FSRS_WEIGHTS[15] : 1;
  const easyBonus = rating === 4 ? FSRS_WEIGHTS[16] : 1;
  const inc =
    Math.exp(FSRS_WEIGHTS[8]) * (11 - d) *
    Math.pow(s, -FSRS_WEIGHTS[9]) *
    (Math.exp(FSRS_WEIGHTS[10] * (1 - r)) - 1) *
    hardPenalty * easyBonus;
  return s * (1 + inc);
}

function nextLapseStability(d, s, r) {
  const lapse =
    FSRS_WEIGHTS[11] *
    Math.pow(d, -FSRS_WEIGHTS[12]) *
    (Math.pow(s + 1, FSRS_WEIGHTS[13]) - 1) *
    Math.exp(FSRS_WEIGHTS[14] * (1 - r));
  const cap = s / Math.exp(FSRS_WEIGHTS[17] * FSRS_WEIGHTS[18]);
  return Math.min(lapse, cap);
}

// Apply one review to a memory state.
// state = { s, d } (omit for a first review). elapsedDays = days since last review.
export function review(state, rating, elapsedDays = 0) {
  const s = Number(state && state.s);
  const d = Number(state && state.d);
  const hasState = Number.isFinite(s) && s > 0 && Number.isFinite(d);

  if (!hasState) {
    return { s: initStability(rating), d: initDifficulty(rating) };
  }

  let newS;
  if (elapsedDays <= 0) {
    // same-day review: S' = S * e^(w17*(G-3+w18))
    newS = s * Math.exp(FSRS_WEIGHTS[17] * (rating - 3 + FSRS_WEIGHTS[18]));
  } else if (rating === 1) {
    newS = nextLapseStability(d, s, retrievability(s, elapsedDays));
  } else {
    newS = nextRecallStability(d, s, retrievability(s, elapsedDays), rating);
  }

  return { s: Math.max(0.1, newS), d: nextDifficulty(d, rating) };
}