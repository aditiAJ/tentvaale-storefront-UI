// Run with `npm test`. Node's own test runner reads the TypeScript module directly.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CACHE_KEY,
  CACHE_MAX_AGE_MS,
  FALLBACK_QUOTE,
  HANDOFF_GRACE_MS,
  QUOTE_MAX_COUNT,
  QUOTE_MAX_LENGTH,
  ROTATE_EVERY_MS,
  chooseCollection,
  createQuoteRotator,
  pickQuote,
  readCachedQuotes,
  sanitiseQuotes,
  writeCachedQuotes,
} from "./logic.ts";

// ---- helpers --------------------------------------------------------------------------------------

/** A browser's storage in memory; `broken` makes every call throw, as a refusing browser does. */
function memoryStorage({ broken = false } = {}) {
  const data = new Map();
  const guard = () => {
    if (broken) throw new Error("storage refused");
  };
  return {
    data,
    getItem: (k) => (guard(), data.has(k) ? data.get(k) : null),
    setItem: (k, v) => (guard(), void data.set(k, v)),
    removeItem: (k) => (guard(), void data.delete(k)),
  };
}

/** Time under the test's control: intervals and timeouts that only fire when `advance` is called. */
function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const scheduler = {
    setInterval: (run, ms) => (timers.set(nextId, { run, ms, at: now + ms, every: true }), nextId++),
    setTimeout: (run, ms) => (timers.set(nextId, { run, ms, at: now + ms, every: false }), nextId++),
    clearInterval: (id) => void timers.delete(id),
    clearTimeout: (id) => void timers.delete(id),
  };
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, timer] = due;
      now = timer.at;
      if (timer.every) timer.at += timer.ms;
      else timers.delete(id);
      timer.run();
    }
    now = end;
  }
  return { scheduler, advance, timerCount: () => timers.size };
}

/** A random source that returns the given numbers in turn. */
const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const quotes = (...texts) => texts.map((text, id) => ({ id: id + 1, text }));

// ---- what a valid quote is ---------------------------------------------------------------------------

test("the limits match the back office's", () => {
  assert.equal(QUOTE_MAX_LENGTH, 200);
  assert.equal(QUOTE_MAX_COUNT, 100);
  assert.equal(ROTATE_EVERY_MS, 5000);
});

test("only usable quotes are kept: text, tidied, not too long, each set of words once", () => {
  const cleaned = sanitiseQuotes([
    { id: 1, text: "  Plan   well.  " },
    { id: 2, text: "plan well." },
    { id: 3, text: "" },
    { id: 4, text: "   " },
    { id: 5, text: 42 },
    { id: 6 },
    null,
    "just a string",
    { id: 7, text: "x".repeat(201) },
    { id: 8, text: "x".repeat(200) },
    { text: "No id, still fine." },
  ]);
  assert.deepEqual(
    cleaned.map((q) => q.text),
    ["Plan well.", "x".repeat(200), "No id, still fine."],
  );
  assert.ok(cleaned.every((q) => typeof q.id === "number"));
});

test("a reply that is not a list gives nothing, and no more than the most allowed are kept", () => {
  assert.deepEqual(sanitiseQuotes(undefined), []);
  assert.deepEqual(sanitiseQuotes({ quotes: [] }), []);
  const many = Array.from({ length: 150 }, (_, i) => ({ id: i, text: `Quote number ${i}` }));
  assert.equal(sanitiseQuotes(many).length, 100);
});

test("markup in a quote stays plain text for React to escape", () => {
  assert.equal(sanitiseQuotes([{ id: 1, text: "<img src=x onerror=alert(1)>" }])[0].text, "<img src=x onerror=alert(1)>");
});

// ---- which quote next ----------------------------------------------------------------------------

test("a quote is never followed by itself when there is another", () => {
  const texts = ["A", "B", "C"];
  for (let step = 0; step < 300; step++) {
    const r = (step % 10) / 10;
    assert.notEqual(pickQuote(texts, "B", () => r), "B");
  }
  assert.equal(pickQuote(["A", "B"], "A", () => 0), "B");
  assert.equal(pickQuote(["A", "B"], "B", () => 0.99), "A");
});

test("one quote stays, none gives the fallback, and a first pick may be any", () => {
  assert.equal(pickQuote(["Only"], "Only", () => 0.5), "Only");
  assert.equal(pickQuote([], null, () => 0.5), FALLBACK_QUOTE);
  assert.equal(pickQuote(["A", "B", "C"], null, () => 0), "A");
  assert.equal(pickQuote(["A", "B", "C"], null, () => 0.999), "C");
  assert.equal(pickQuote(["A", "A"], "A", () => 0.5), "A", "a list of the same words has nothing else to offer");
});

test("every quote gets shown over many picks", () => {
  const seen = new Set();
  let current = null;
  for (let i = 0; i < 400; i++) {
    current = pickQuote(["A", "B", "C", "D"], current, Math.random);
    seen.add(current);
  }
  assert.equal(seen.size, 4);
});

// ---- the browser's saved copy ----------------------------------------------------------------------

test("a saved collection is read back when it is good", () => {
  const storage = memoryStorage();
  writeCachedQuotes(storage, quotes("One.", "Two."), 1000);
  assert.deepEqual(readCachedQuotes(storage, 2000), quotes("One.", "Two."));
});

test("a saved copy that is missing, malformed, the wrong shape, too old or empty is not used", () => {
  const storage = memoryStorage();
  assert.equal(readCachedQuotes(storage), null, "nothing saved");
  assert.equal(readCachedQuotes(null), null, "no storage at all");

  for (const bad of [
    "not json at all",
    "null",
    "42",
    JSON.stringify({ v: 2, savedAt: 1000, quotes: quotes("One.") }),
    JSON.stringify({ v: 1, quotes: quotes("One.") }),
    JSON.stringify({ v: 1, savedAt: "yesterday", quotes: quotes("One.") }),
    JSON.stringify({ v: 1, savedAt: 1000, quotes: "One." }),
    JSON.stringify({ v: 1, savedAt: 1000, quotes: [] }),
    JSON.stringify({ v: 1, savedAt: 1000, quotes: [{ id: 1, text: 5 }] }),
  ]) {
    storage.setItem(CACHE_KEY, bad);
    assert.equal(readCachedQuotes(storage, 2000), null, bad);
  }

  storage.setItem(CACHE_KEY, JSON.stringify({ v: 1, savedAt: 1000, quotes: quotes("Old one.") }));
  assert.equal(readCachedQuotes(storage, 1000 + CACHE_MAX_AGE_MS + 1), null, "outdated");
  assert.equal(readCachedQuotes(storage, 1000 + CACHE_MAX_AGE_MS)?.length, 1, "just inside the age limit");
  storage.setItem(CACHE_KEY, JSON.stringify({ v: 1, savedAt: 10_000_000, quotes: quotes("From the future.") }));
  assert.equal(readCachedQuotes(storage, 1000), null, "a copy dated well in the future is not trusted");
});

test("bad entries inside a good saved copy are dropped, the rest used", () => {
  const storage = memoryStorage();
  storage.setItem(CACHE_KEY, JSON.stringify({ v: 1, savedAt: 1000, quotes: [{ id: 1, text: "Good." }, { id: 2, text: 7 }, null] }));
  assert.deepEqual(readCachedQuotes(storage, 2000), [{ id: 1, text: "Good." }]);
});

test("an empty collection removes the saved copy, so switched-off quotes cannot return from it", () => {
  const storage = memoryStorage();
  writeCachedQuotes(storage, quotes("One."), 1000);
  assert.ok(storage.data.has(CACHE_KEY));
  writeCachedQuotes(storage, [], 2000);
  assert.equal(storage.data.has(CACHE_KEY), false);
  assert.equal(readCachedQuotes(storage, 3000), null);
});

test("a browser that refuses storage never breaks anything", () => {
  const refusing = memoryStorage({ broken: true });
  assert.doesNotThrow(() => writeCachedQuotes(refusing, quotes("One."), 1000));
  assert.doesNotThrow(() => writeCachedQuotes(refusing, [], 1000));
  assert.equal(readCachedQuotes(refusing, 2000), null);
  assert.doesNotThrow(() => writeCachedQuotes(null, quotes("One."), 1000));
});

// ---- which collection is in use ----------------------------------------------------------------------

test("the server's active quotes win, even over a saved copy", () => {
  const result = chooseCollection({ fetched: quotes("Server."), failed: false, saved: quotes("Saved.") });
  assert.deepEqual(result, { texts: ["Server."], source: "server" });
});

test("an empty answer from the server means the fallback, never the saved copy", () => {
  const result = chooseCollection({ fetched: [], failed: false, saved: quotes("Stale.") });
  assert.deepEqual(result, { texts: [FALLBACK_QUOTE], source: "fallback" });
});

test("when the server cannot be reached the saved copy is used, else the fallback", () => {
  assert.deepEqual(chooseCollection({ fetched: undefined, failed: true, saved: quotes("Saved.", "Two.") }), {
    texts: ["Saved.", "Two."],
    source: "saved",
  });
  assert.deepEqual(chooseCollection({ fetched: undefined, failed: true, saved: null }), { texts: [FALLBACK_QUOTE], source: "fallback" });
  assert.deepEqual(chooseCollection({ fetched: undefined, failed: true, saved: [] }), { texts: [FALLBACK_QUOTE], source: "fallback" });
});

test("while nothing has come back yet the fallback is used, whatever is saved", () => {
  assert.deepEqual(chooseCollection({ fetched: undefined, failed: false, saved: quotes("Saved.") }), {
    texts: [FALLBACK_QUOTE],
    source: "fallback",
  });
});

// ---- the shared rotator -------------------------------------------------------------------------------

test("the server render and the first browser render show the same, fixed, quote", () => {
  const rotator = createQuoteRotator({ random: () => 0.7 });
  assert.equal(rotator.getServerSnapshot(), FALLBACK_QUOTE);
  assert.equal(rotator.getSnapshot(), FALLBACK_QUOTE, "nothing is chosen before a loader mounts");
});

test("a loader chooses a quote when it mounts and the quote changes every five seconds", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: sequence(0.0, 0.0, 0.0, 0.0) });
  rotator.setCollection(["A", "B", "C"]);
  assert.equal(rotator.getSnapshot(), "A", "the fallback is not one of these, so one is chosen at once");
  const release = rotator.acquire();
  const seen = [rotator.getSnapshot()];
  for (let i = 0; i < 6; i++) {
    clock.advance(ROTATE_EVERY_MS);
    seen.push(rotator.getSnapshot());
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], "never the same quote twice running");
  clock.advance(ROTATE_EVERY_MS - 1);
  const before = rotator.getSnapshot();
  clock.advance(1);
  assert.notEqual(rotator.getSnapshot(), before, "it moves on exactly at five seconds");
  release();
});

test("nothing changes between ticks", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B", "C"]);
  const release = rotator.acquire();
  let notified = 0;
  rotator.subscribe(() => notified++);
  const shown = rotator.getSnapshot();
  clock.advance(ROTATE_EVERY_MS - 10);
  assert.equal(rotator.getSnapshot(), shown);
  assert.equal(notified, 0, "nothing re-renders in between");
  release();
});

test("one quote stays put and nobody is told it changed", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.3 });
  let notified = 0;
  rotator.subscribe(() => notified++);
  rotator.setCollection(["Only one."]);
  const release = rotator.acquire();
  const shown = rotator.getSnapshot();
  clock.advance(ROTATE_EVERY_MS * 5);
  assert.equal(rotator.getSnapshot(), shown);
  assert.equal(shown, "Only one.");
  assert.equal(notified, 1, "only the move from the fallback to the real quote");
  release();
});

test("no quotes means the fallback, every time", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.9 });
  rotator.setCollection([]);
  const release = rotator.acquire();
  clock.advance(ROTATE_EVERY_MS * 3);
  assert.equal(rotator.getSnapshot(), FALLBACK_QUOTE);
  release();
});

test("many loaders at once share one timer and one quote", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B", "C"]);
  const releases = [rotator.acquire(), rotator.acquire(), rotator.acquire()];
  assert.equal(clock.timerCount(), 1, "one interval, however many loaders");
  assert.equal(rotator.inspect().holders, 3);
  const shown = rotator.getSnapshot();
  releases[0]();
  releases[1]();
  clock.advance(HANDOFF_GRACE_MS * 3);
  assert.equal(rotator.inspect().running, true, "one loader still holds it");
  assert.equal(rotator.getSnapshot(), shown);
  releases[2]();
  clock.advance(HANDOFF_GRACE_MS);
  assert.equal(rotator.inspect().running, false);
  assert.equal(clock.timerCount(), 0, "no timer is left behind");
});

test("the timer stops once the last loader has gone, and is not left running", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B", "C"]);
  const release = rotator.acquire();
  assert.equal(clock.timerCount(), 1);
  release();
  assert.equal(rotator.inspect().graceWaiting, true);
  clock.advance(HANDOFF_GRACE_MS);
  assert.equal(clock.timerCount(), 0);
  assert.deepEqual(rotator.inspect(), { holders: 0, running: false, graceWaiting: false, listeners: 0 });
  clock.advance(ROTATE_EVERY_MS * 10);
  assert.equal(clock.timerCount(), 0, "and it stays stopped");
});

test("releasing twice does no harm", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B"]);
  const first = rotator.acquire();
  const second = rotator.acquire();
  first();
  first();
  first();
  clock.advance(HANDOFF_GRACE_MS * 2);
  assert.equal(rotator.inspect().holders, 1);
  assert.equal(rotator.inspect().running, true, "the second loader still holds the timer");
  second();
});

test("a page handing over to the next page's loader keeps the quote and the timer", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: sequence(0.0, 0.5, 0.9) });
  rotator.setCollection(["A", "B", "C"]);
  const leaving = rotator.acquire();
  clock.advance(ROTATE_EVERY_MS - 1000);
  const shown = rotator.getSnapshot();
  leaving();
  clock.advance(100); // the next page's loader appears a moment later
  const arriving = rotator.acquire();
  assert.equal(rotator.getSnapshot(), shown, "no new quote on the handover");
  assert.equal(clock.timerCount(), 1, "the same single timer");
  clock.advance(900);
  assert.notEqual(rotator.getSnapshot(), shown, "and it still changes on schedule (five seconds since the start)");
  arriving();
});

test("a strict-mode style mount, unmount, mount leaves one timer and one holder", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B", "C"]);
  const firstMount = rotator.acquire();
  firstMount();
  const secondMount = rotator.acquire();
  assert.equal(clock.timerCount(), 1);
  assert.equal(rotator.inspect().holders, 1);
  clock.advance(HANDOFF_GRACE_MS * 2);
  assert.equal(rotator.inspect().running, true);
  secondMount();
  clock.advance(HANDOFF_GRACE_MS);
  assert.equal(clock.timerCount(), 0);
});

test("a later visit to loading starts with a quote that is not the one last shown", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: sequence(0.0, 0.0, 0.0, 0.0, 0.0) });
  rotator.setCollection(["A", "B", "C"]);
  const first = rotator.acquire();
  const lastOfFirst = rotator.getSnapshot();
  first();
  clock.advance(HANDOFF_GRACE_MS);
  const ready = rotator.getSnapshot();
  assert.notEqual(ready, lastOfFirst, "the next visit's opener is already chosen before any loader renders");
  const second = rotator.acquire();
  assert.equal(rotator.getSnapshot(), ready, "and mounting does not change it");
  second();
});

test("when the real quotes arrive while the fallback is showing, one of them replaces it at once", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  const release = rotator.acquire();
  assert.equal(rotator.getSnapshot(), FALLBACK_QUOTE);
  let notified = 0;
  rotator.subscribe(() => notified++);
  rotator.setCollection(["A", "B", "C"]);
  assert.ok(["A", "B", "C"].includes(rotator.getSnapshot()));
  assert.equal(notified, 1);
  release();
});

test("a quote already showing stays when the collection is refreshed and still contains it", () => {
  const clock = fakeClock();
  const rotator = createQuoteRotator({ scheduler: clock.scheduler, random: () => 0.5 });
  rotator.setCollection(["A", "B", "C"]);
  const release = rotator.acquire();
  const shown = rotator.getSnapshot();
  const others = ["A", "B", "C"].filter((t) => t !== shown);
  rotator.setCollection([shown, ...others, "D"]);
  assert.equal(rotator.getSnapshot(), shown);
  rotator.setCollection(["A", "B", "C"].filter((t) => t !== shown));
  assert.notEqual(rotator.getSnapshot(), shown, "a quote taken off the list is not shown again");
  release();
});

test("the same collection again changes nothing", () => {
  const rotator = createQuoteRotator({ random: () => 0.5 });
  rotator.setCollection(["A", "B"]);
  let notified = 0;
  rotator.subscribe(() => notified++);
  rotator.setCollection(["A", "B"]);
  assert.equal(notified, 0);
});

test("unsubscribing leaves no listener behind", () => {
  const rotator = createQuoteRotator();
  const off = rotator.subscribe(() => {});
  assert.equal(rotator.inspect().listeners, 1);
  off();
  assert.equal(rotator.inspect().listeners, 0);
});
