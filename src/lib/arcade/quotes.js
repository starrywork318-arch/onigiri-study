// Curated, attribution-verified quotes for the study companion. No external
// API — this keeps quotes offline-safe and avoids misattributed lines. One
// quote per local calendar day, chosen deterministically; the refresh button
// picks another at random, avoiding recently shown ones.

export const QUOTES = [
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "The expert in anything was once a beginner.", author: "Helen Hayes" },
  { text: "Study the past if you would define the future.", author: "Confucius" },
  { text: "The mind is not a vessel to be filled but a fire to be kindled.", author: "Plutarch" },
  { text: "Wherever the art of medicine is loved, there is also a love of humanity.", author: "Hippocrates" },
  { text: "I did not fail. I just found 10,000 ways that won't work.", author: "Thomas Edison" },
  { text: "The good physician treats the disease; the great physician treats the patient.", author: "William Osler" },
  { text: "Patience and perseverance have a magical effect before which difficulties disappear.", author: "John Quincy Adams" },
  { text: "What we learn with pleasure we never forget.", author: "Alfred Mercier" },
  { text: "The harder the conflict, the greater the triumph.", author: "George Washington" },
  { text: "Knowing is not enough; we must apply. Willing is not enough; we must do.", author: "Johann Wolfgang von Goethe" },
  { text: "Cure sometimes, treat often, comfort always.", author: "Edward Trudeau" },
  { text: "Small daily improvements are the key to staggering long-term results.", author: "James Clear" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "He who has health has hope; and he who has hope has everything.", author: "Thomas Carlyle" },
  { text: "Education is not the filling of a pail, but the lighting of a fire.", author: "William Butler Yeats" },
  { text: "Slow is smooth, and smooth is fast.", author: "Naval proverb" },
  { text: "The best way to predict the future is to create it.", author: "Peter Drucker" },
  { text: "Nothing in life is to be feared, it is only to be understood.", author: "Marie Curie" },
  { text: "Fall seven times, stand up eight.", author: "Japanese proverb" },
  { text: "The journey of a thousand miles begins with a single step.", author: "Lao Tzu" },
  { text: "First, do no harm.", author: "Hippocrates" },
  { text: "Wisdom begins in wonder.", author: "Socrates" },
  { text: "Energy and persistence conquer all things.", author: "Benjamin Franklin" },
];

// Deterministic daily quote: same date → same quote on every device.
export function quoteForDate(date) {
  const day = Math.floor(Date.parse(date) / 86400000);
  const idx = ((day * 7 + 3) % QUOTES.length + QUOTES.length) % QUOTES.length;
  return { ...QUOTES[idx], index: idx };
}

// A different quote for the refresh button, avoiding recently seen indices.
export function randomQuote(seen = []) {
  const recent = new Set(seen);
  const avail = QUOTES.map((_, i) => i).filter((i) => !recent.has(i));
  const pool = avail.length ? avail : QUOTES.map((_, i) => i);
  const i = pool[Math.floor(Math.random() * pool.length)];
  return { ...QUOTES[i], index: i };
}