# Port `src.lib.searchUtils.getExerciseSearchScore` to Rust

You're in a Rust crate (napi-rs) fast-anything generated for this: `C:\Users\manue\Dropbox\gym app\.fast\ports\src.lib.searchUtils.getExerciseSearchScore`.
Write `getExerciseSearchScore` in `src/lib.rs` so it behaves **exactly** like the JavaScript below, and runs fast.
Only edit files in this folder. Don't touch the JavaScript project.

## The original (src/lib/searchUtils.ts:167)

```ts
export const getExerciseSearchScore = (
  query: string,
  ex: ExerciseData,
  t?: (key: string) => string
): number => {
  const q = normalizeSearchText(query);
  if (!q) return 1;

  const title = normalizeSearchText(ex.title);
  const translatedTitle = t ? normalizeSearchText(t(ex.title)) : "";
  const haystack = buildExerciseSearchHaystack(ex, t);

  // 1. Exact title match (English or Translated)
  if (title === q || (translatedTitle && translatedTitle === q)) return 100;

  // 2. Title starts with query
  if (title.startsWith(q) || (translatedTitle && translatedTitle.startsWith(q))) return 92;

  // 3. Any word in title starts with query (e.g. "bench" in "Barbell Bench Press")
  const titleWords = title.split(" ");
  if (titleWords.some((w) => w.startsWith(q))) return 88;
  if (translatedTitle && translatedTitle.split(" ").some((w) => w.startsWith(q))) return 86;

  // 4. Acronym or mapped keyword exact lookup (e.g. "rdl", "panca", "stacco", "addominali")
  if (Object.hasOwn(TOKEN_TRANSLATIONS, q)) {
    const expansion = TOKEN_TRANSLATIONS[q];
    if (title.includes(expansion) || (translatedTitle && translatedTitle.includes(expansion))) return 85;
    const expansionTokens = expansion.split(" ");
    if (expansionTokens.every((tok) => title.includes(tok))) return 82;
    if (expansionTokens.some((tok) => title.includes(tok))) return 78;
    if (expansionTokens.some((tok) => haystack.includes(tok))) return 70;
  }

  // 5. Title contains query substring
  if (title.includes(q) || (translatedTitle && translatedTitle.includes(q))) return 78;

  // 6. Token-based expansion for multi-word or Italian queries (e.g. "alzate laterali", "panca piana", "db bench")
  const qTokens = q.split(" ").filter(Boolean);
  if (qTokens.length > 0) {
    const tokenMatchedTitle = qTokens.every((tok) => {
      if (title.includes(tok) || (translatedTitle && translatedTitle.includes(tok))) return true;
      const exp = Object.hasOwn(TOKEN_TRANSLATIONS, tok) ? TOKEN_TRANSLATIONS[tok] : undefined;
      if (exp && exp.split(" ").some((alt) => title.includes(alt) || (translatedTitle && translatedTitle.includes(alt)))) return true;
      return false;
    });
    if (tokenMatchedTitle) return 76;

    const tokenMatchedHaystack = qTokens.every((tok) => {
      if (haystack.includes(tok)) return true;
      const exp = Object.hasOwn(TOKEN_TRANSLATIONS, tok) ? TOKEN_TRANSLATIONS[tok] : undefined;
      if (exp && exp.split(" ").some((alt) => haystack.includes(alt))) return true;
      return false;
    });
    if (tokenMatchedHaystack) return 68;
  }

  // 7. Standard full haystack match
  const rawScore = fuzzyScore(q, haystack);
  if (rawScore > 0) return rawScore;

  return 0;
}
```

## Helpers it calls

Port these as private Rust functions in the same crate (they stay in JavaScript for everyone else).

```js
export const normalizeSearchText = (value = "") =>

```

```js
export const buildExerciseSearchHaystack = (
  ex: ExerciseData,
  t?: (key: string) => string
): string => {
  const parts: string[] = [
    ex.title || "",
    ex.category || "",
    ex.type || "",
    ex.equipment || "",
    ex.targetMuscle || "",
    ...(ex.muscleFocus || []),
    ...(ex.secondaryMuscles || []),
  ];

  if (t) {
    const translatedTitle = t(ex.title);
    if (translatedTitle && translatedTitle !== ex.title) {
      parts.push(translatedTitle);
    }
    if (ex.category) {
      const translatedCat = t(ex.category.toLowerCase());
      if (translatedCat && translatedCat !== ex.category) parts.push(translatedCat);
    }
    if (ex.equipment) {
      const translatedEq = t(ex.equipment.toLowerCase());
      if (translatedEq && translatedEq !== ex.equipment) parts.push(translatedEq);
    }
  }

  return normalizeSearchText(parts.join(" "));
}
```

```js
export const fuzzyScore = (query: string, target: string): number => {
  const q = normalizeSearchText(query);
  const t = normalizeSearchText(target);
  if (!q) return 1;
  if (!t) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;
  const tokens = q.split(" ").filter(Boolean);
  if (tokens.length > 1 && tokens.every((token) => t.includes(token))) return 50;

  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti += 1) {
    if (t[ti] === q[qi]) qi += 1;
  }
  return qi === q.length ? 20 : 0;
}
```

## Real calls

fast-anything recorded 400 real calls (out of 413,088 while the app ran). A few:

```
getExerciseSearchScore("bulgarian split", { id: "e_0494", title: "Incline Reverse Grip Push-up", category: "C…  ->  0
getExerciseSearchScore("deadlift", { id: "e_0527", title: "Kettlebell Double Jerk", category: "Shoulders", ty…  ->  0
getExerciseSearchScore("db curl", { id: "e_0079", title: "Barbell Revers Wrist Curl V. 2", category: "Arms", …  ->  0
getExerciseSearchScore("alzate laterali", { id: "e_0416", title: "Dumbbell Standing Biceps Curl", category: "…  ->  0
getExerciseSearchScore("xyz_miss", { id: "e_1709", title: "Assisted Lying Glutes Stretch", category: "Legs", …  ->  0
getExerciseSearchScore("deadlift", { id: "e_3204", title: "Arms Overhead Full Sit-up (male)", category: "Core…  ->  0
getExerciseSearchScore("xyz_miss", { id: "e_0554", title: "Kettlebell Windmill", category: "Core", type: "Com…  ->  0
getExerciseSearchScore("cable fly", { id: "e_0326", title: "Dumbbell Incline Rear Lateral Raise", category: "…  ->  0
```

100 more recorded calls are held out: verify checks them too and reports a mismatch there without the values.

## Rules

- Same result for every input, edge cases included: empty input, zero, negatives, NaN and infinity, non-ASCII text, very long input. verify tests these too.
- JavaScript strings are UTF-16: `.length`, indexing and `charCodeAt` count UTF-16 code units. Use `s.encode_utf16()` for anything index- or length-based (bytes are fine after checking `is_ascii()`).
- JavaScript numbers are f64. Integer math is exact only up to 2^53; use `f64` unless the values are clearly small integers.
- Numbers must match within 1e-9 of their size (or of the largest value in the same array), and zeros keep their sign: -0 is not 0. Keep the same order of float operations.
- `.sum()` of an empty float iterator is -0.0 in Rust: start float sums with `fold(0.0, |a, x| a + x)`.
- Where JavaScript throws, return `Err(Error::from_reason(...))`.
- Each call crosses from JavaScript into Rust: keep conversions cheap, don't clone big inputs.
- Make it fast: no needless allocation, borrow, `with_capacity`, fast paths for common cases.
- Keep `#[napi(js_name = "getExerciseSearchScore", catch_unwind)]` as it is.
- Note: declared with const, it's declared with let while the port is switched on.
- Note: calls normalizeSearchText, buildExerciseSearchHaystack, fuzzyScore, they get ported together with it.

## Check

Run `cargo check` here. Then fast-anything builds the crate in release mode and replays all 500 recorded calls against it
(`fast-anything verify src.lib.searchUtils.getExerciseSearchScore`).
