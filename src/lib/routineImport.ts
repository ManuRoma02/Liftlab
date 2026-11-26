import { isTimedExercise } from "./workoutUtils";

export type ImportedSet = {
  weight?: number | string;
  reps?: number | string;
  seconds?: number | string;
  time?: number | string;
  technique?: string;
  dropSet?: boolean;
  cluster?: boolean;
  rpe?: number | string;
};

export type ImportedExercise = {
  title?: string;
  category?: string;
  type?: string;
  image?: string;
  notes?: string;
  restTimer?: number | string;
  superset?: string;
  supersetGroup?: string;
  group?: string;
  sets?: ImportedSet[];
};

export type ImportedRoutinePayload = {
  schema?: string;
  routine?: {
    name?: string;
    duration?: number | string;
    tags?: string[];
    scheduledDay?: number | string;
    exercises?: ImportedExercise[];
  };
  name?: string;
  duration?: number | string;
  tags?: string[];
  scheduledDay?: number | string;
  exercises?: ImportedExercise[];
};

export type CatalogExercise = {
  title: string;
  category?: string;
  type?: string;
  image?: string;
};

type SetData = {
  id: string;
  weight: number | "";
  reps: number | "";
  completed: boolean;
  technique?: string;
  rpe?: number | "";
};

type ExerciseData = {
  id: string;
  title: string;
  category: string;
  type: string;
  sets: SetData[];
  notes: string;
  image?: string;
  technique?: string;
  supersetId?: string;
  restTimer?: number;
};

export type ImportedRoutine = {
  id: string;
  name: string;
  duration: number;
  tags: string[];
  scheduledDay?: number;
  exercises: ExerciseData[];
};

const dayMap: Record<string, number> = Object.assign(Object.create(null), {
  // English
  monday: 0,
  mon: 0,
  mo: 0,
  tuesday: 1,
  tue: 1,
  tu: 1,
  wednesday: 2,
  wed: 2,
  we: 2,
  thursday: 3,
  thu: 3,
  th: 3,
  friday: 4,
  fri: 4,
  fr: 4,
  saturday: 5,
  sat: 5,
  sa: 5,
  sunday: 6,
  sun: 6,
  su: 6,
  // Italian
  lunedi: 0,
  lun: 0,
  martedi: 1,
  mar: 1,
  mercoledi: 2,
  mer: 2,
  giovedi: 3,
  gio: 3,
  venerdi: 4,
  ven: 4,
  sabato: 5,
  sab: 5,
  domenica: 6,
  dom: 6,
  // Spanish
  lunes: 0,
  martes: 1,
  miercoles: 2,
  mie: 2,
  jueves: 3,
  jue: 3,
  viernes: 4,
  vie: 4,
  domingo: 6,
});

export const normalizeRoutineImportText = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const toNumberOrEmpty = (value: unknown): number | "" => {
  if (typeof value !== "number" && typeof value !== "string") return "";
  const normalized = typeof value === "string" ? value.trim() : value;
  if (normalized === "") return "";
  const numberValue = Number(normalized);
  return Number.isFinite(numberValue) ? numberValue : "";
};

const toPositiveInt = (value: unknown, fallback: number): number => {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < 0) return fallback;
  return Math.round(numberValue);
};

const normalizeSetTechnique = (set: ImportedSet, setIndex?: number): string | undefined => {
  const technique = normalizeRoutineImportText(set.technique);
  if (set.cluster || technique.includes("cluster")) {
    return "cluster";
  }
  if (set.dropSet || technique.includes("drop")) {
    // If it is the first set of an exercise, it cannot be a child drop set of nothing
    if (setIndex === 0) return undefined;
    return "dropset";
  }
  return undefined;
};

const normalizeGroup = (exercise: ImportedExercise) => {
  const group = exercise.superset ?? exercise.supersetGroup ?? exercise.group;
  const normalized = typeof group === "string" || typeof group === "number" ? String(group).trim() : "";
  return normalized.length > 0 ? normalized : undefined;
};

const normalizeDay = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) return value;
  const asNumber = Number(value);
  if (Number.isInteger(asNumber) && asNumber >= 0 && asNumber <= 6) return asNumber;
  const normalized = normalizeRoutineImportText(value);
  return Object.hasOwn(dayMap, normalized) ? dayMap[normalized] : undefined;
};

const defaultIdFactory = () => crypto.randomUUID();

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_RELATIVE_IMAGE_RE = /^(?:\/(?!\/)|)(?:images|assets)\/[^\s<>"']*$/i;

export function sanitizeExerciseImage(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length >= 65_536) return undefined;
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  if (SAFE_RELATIVE_IMAGE_RE.test(trimmed) && !trimmed.includes("..")) return trimmed;
  if (trimmed.length <= 2048 && /^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:") return trimmed;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

type PreparedCatalogEntry = {
  exercise: CatalogExercise;
  normalized: string;
  tokens: Set<string>;
};

const prepareCatalogIndex = (catalog: CatalogExercise[]): PreparedCatalogEntry[] =>
  catalog.map((exercise) => {
    const normalized = normalizeRoutineImportText(exercise.title);
    const tokens = new Set(normalized.split(" ").filter((token) => token.length > 2));
    return { exercise, normalized, tokens };
  });

function findRoutineCatalogMatchIndexed(title: string, indexedCatalog: PreparedCatalogEntry[]) {
  const target = normalizeRoutineImportText(title);
  if (!target) return undefined;

  const exact = indexedCatalog.find((entry) => entry.normalized === target);
  if (exact) return exact.exercise;

  const contains = indexedCatalog.find(
    (entry) => entry.normalized.length >= 4 && (entry.normalized.includes(target) || target.includes(entry.normalized)),
  );
  if (contains) return contains.exercise;

  const targetTokens = new Set(target.split(" ").filter((token) => token.length > 2));
  if (targetTokens.size === 0) return undefined;
  let best: { exercise: CatalogExercise; score: number } | undefined;
  for (const entry of indexedCatalog) {
    if (entry.tokens.size === 0) continue;
    let overlap = 0;
    for (const token of targetTokens) {
      if (entry.tokens.has(token)) overlap++;
    }
    const score = overlap / Math.max(targetTokens.size, entry.tokens.size);
    if (!best || score > best.score) best = { exercise: entry.exercise, score };
  }
  return best && best.score >= 0.66 ? best.exercise : undefined;
}

export function findRoutineCatalogMatch(title: string, catalog: CatalogExercise[]) {
  return findRoutineCatalogMatchIndexed(title, prepareCatalogIndex(catalog));
}

function parseSingleRoutine(
  payload: ImportedRoutinePayload,
  catalog: CatalogExercise[],
  idFactory: () => string,
): ImportedRoutine {
  const rawPayload = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
  const routine = rawPayload?.routine && typeof rawPayload.routine === "object" && !Array.isArray(rawPayload.routine)
    ? rawPayload.routine
    : rawPayload;
  const rawExercises = routine?.exercises;
  if (!Array.isArray(rawExercises) || rawExercises.length === 0) {
    throw new Error("Import failed. JSON needs routine.exercises with at least one exercise.");
  }
  // Enforce safe upper ceiling on exercises per routine (CWE-400 resource exhaustion protection)
  const exercisesInput = rawExercises
    .filter((ex): ex is ImportedExercise => Boolean(ex) && typeof ex === "object" && !Array.isArray(ex))
    .slice(0, 100);
  if (exercisesInput.length === 0) {
    throw new Error("Import failed. JSON needs routine.exercises with at least one exercise.");
  }

  const catalogIndex = prepareCatalogIndex(catalog);
  const groupCounts = new Map<string, number>();
  for (const exercise of exercisesInput) {
    const group = normalizeGroup(exercise);
    if (group) groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
  }

  const supersetIds = new Map<string, string>();
  for (const [group, count] of groupCounts.entries()) {
    if (count > 1) supersetIds.set(group, idFactory());
  }

  const exercises = exercisesInput.map((exercise, index) => {
    const title = typeof exercise.title === "string"
      ? exercise.title.trim()
      : (typeof exercise.title === "number" ? String(exercise.title).trim() : "");
    if (!title) throw new Error(`Import failed. Exercise ${index + 1} has no title.`);

    const matched = findRoutineCatalogMatchIndexed(title, catalogIndex);
    const group = normalizeGroup(exercise);
    const supersetId = group ? supersetIds.get(group) : undefined;
    const filteredSets = Array.isArray(exercise.sets)
      ? exercise.sets.filter((s): s is ImportedSet => Boolean(s) && typeof s === "object" && !Array.isArray(s)).slice(0, 50)
      : [];
    const setsInput = filteredSets.length > 0 ? filteredSets : [{}];
    const restTimer = toPositiveInt(exercise.restTimer, 90);

    const rawCategory = typeof exercise.category === "string" ? exercise.category.trim() : "";
    const rawType = typeof exercise.type === "string" ? exercise.type.trim() : "";
    const rawNotes = typeof exercise.notes === "string" ? exercise.notes.trim() : "";

    const resolvedCategory = rawCategory || matched?.category || "Strength";
    const isTimed = isTimedExercise({ title: matched?.title ?? title, type: rawType || undefined, category: resolvedCategory });
    const resolvedType = rawType || (isTimed ? "Duration" : (matched?.type || "Strength"));

    return {
      id: idFactory(),
      title: matched?.title ?? title,
      category: resolvedCategory,
      type: resolvedType,
      image: sanitizeExerciseImage(exercise.image) || sanitizeExerciseImage(matched?.image),
      notes: rawNotes,
      restTimer,
      technique: supersetId ? "superset" : undefined,
      supersetId,
      sets: setsInput.map((set, setIdx) => {
        const hasVal = (v: unknown) => v !== undefined && v !== null && (typeof v !== "string" || v.trim() !== "");
        const repsVal = hasVal(set.reps)
          ? set.reps
          : (hasVal(set.seconds) ? set.seconds : set.time);
        return {
          id: idFactory(),
          weight: toNumberOrEmpty(set.weight),
          reps: toNumberOrEmpty(repsVal),
          completed: false,
          technique: normalizeSetTechnique(set, setIdx),
          rpe: toNumberOrEmpty(set.rpe),
        };
      }),
    };
  });

  const tags = Array.isArray(routine.tags)
    ? routine.tags
        .map((tag) => (typeof tag === "string" || typeof tag === "number" ? String(tag).trim() : ""))
        .filter(Boolean)
        .slice(0, 6)
    : ["imported"];

  const rawDuration = toPositiveInt(routine.duration, Math.max(30, exercises.length * 8));
  const normalizedDuration = rawDuration > 300 ? Math.max(15, Math.round(rawDuration / 60)) : rawDuration;

  return {
    id: idFactory(),
    name: (typeof routine.name === "string" ? routine.name.trim() : "") || "Imported Routine",
    duration: normalizedDuration,
    tags,
    scheduledDay: normalizeDay(routine.scheduledDay),
    exercises,
  };
}

function parseFreeTextRoutine(
  text: string,
  catalog: CatalogExercise[],
  idFactory: () => string,
): ImportedRoutine {
  const boundedText = text.length > 50_000 ? text.slice(0, 50_000) : text;
  const lines = boundedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[=\-_*~#]{3,}$/.test(l))
    .slice(0, 300);

  if (lines.length === 0) {
    throw new Error("Import failed. Text is empty.");
  }

  const catalogIndex = prepareCatalogIndex(catalog);
  let routineName = "Imported Routine";
  let scheduledDay: number | undefined;
  const exercises: ExerciseData[] = [];
  let startIndex = 0;

  // Check if first line is a title / header (no set patterns like 3x10 or 3 x 8)
  const setNotationPattern = /(\d+)\s*[xX*×]\s*(\d+)/;
  const isFirstLineHeader = !setNotationPattern.test(lines[0]);

  if (isFirstLineHeader) {
    routineName = lines[0].replace(/^[#*\-•\s]+/, "").trim() || "Imported Routine";
    // Check if line mentions a day of the week
    const words = normalizeRoutineImportText(lines[0]).split(" ");
    for (const w of words) {
      if (Object.hasOwn(dayMap, w)) {
        scheduledDay = dayMap[w];
        break;
      }
    }
    startIndex = 1;
  }

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i];
    // Clean bullet points, numbering (e.g. "1. ", "1) ", "- ")
    const line = rawLine.replace(/^(?:\d+[\.\)\-:]|\-|\*|•)\s*/, "").trim();
    if (!line) continue;

    // Detect sets x reps pattern: e.g. "4x10", "4 x 10", "4X10", "4*10", "4x8-10", "3x6/8"
    const matchSetsReps = line.match(/(?:(\d+)\s*[xX*×]\s*(\d+)(?:\s*[-/]\s*(\d+))?)/);
    // Detect timed pattern: e.g. "3x60s", "3 x 45 sec", "60s"
    const matchTimed = line.match(/(?:(\d+)\s*[xX*×]\s*)?(\d+)\s*(?:s|sec|secs|secondi|seconds)\b/i);

    let setsCount = 3;
    let repsCount: number | "" = "";
    let weightVal: number | "" = "";
    let exerciseTitle = "";
    let technique: string | undefined;
    let repRangeNote = "";

    // Check 3-way pattern: e.g. "Panca 3x10x80kg", "3x10x80 Panca", "3 x 10 @ 80kg Panca", "3x8-10x80kg"
    const matchThreeWay = line.match(/(?:(\d+)\s*[xX*×]\s*(\d+)(?:\s*[-/]\s*(\d+))?\s*(?:[xX*×@]|at)\s*(\d+(?:[.,]\d+)?)\s*(?:kg|lbs|kilos|kg\.)?)/i);
    // Check leading weight pattern: e.g. "80kg 3x10 Panca", "80 kg 4x8 Squat", "80kg 4x8-10 Squat"
    const matchLeadingWeight = line.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg|lbs|kilos|kg\.)\s+(?:(\d+)\s*[xX*×]\s*(\d+)(?:\s*[-/]\s*(\d+))?)\s*(.*)$/i);

    if (matchTimed) {
      setsCount = matchTimed[1] ? Number(matchTimed[1]) : 3;
      repsCount = Number(matchTimed[2]);
      exerciseTitle = line.replace(matchTimed[0], "").trim();
    } else if (matchThreeWay) {
      setsCount = Number(matchThreeWay[1]);
      repsCount = Number(matchThreeWay[2]);
      if (matchThreeWay[3]) {
        repRangeNote = `Target: ${matchThreeWay[2]}-${matchThreeWay[3]} reps`;
      }
      weightVal = parseFloat(matchThreeWay[4].replace(",", "."));
      exerciseTitle = line.replace(matchThreeWay[0], "").trim();
    } else if (matchLeadingWeight) {
      weightVal = parseFloat(matchLeadingWeight[1].replace(",", "."));
      setsCount = Number(matchLeadingWeight[2]);
      repsCount = Number(matchLeadingWeight[3]);
      if (matchLeadingWeight[4]) {
        repRangeNote = `Target: ${matchLeadingWeight[3]}-${matchLeadingWeight[4]} reps`;
      }
      exerciseTitle = matchLeadingWeight[5].trim();
    } else if (matchSetsReps) {
      setsCount = Number(matchSetsReps[1]);
      repsCount = Number(matchSetsReps[2]);
      if (matchSetsReps[3]) {
        repRangeNote = `Target: ${matchSetsReps[2]}-${matchSetsReps[3]} reps`;
      }
      let prefix = line.slice(0, matchSetsReps.index).trim();
      const remainder = line.slice((matchSetsReps.index ?? 0) + matchSetsReps[0].length).trim();

      // Check weight in remainder (e.g. "@ 80kg", "80kg", "80 kg", "80.5", "80")
      const weightMatch = remainder.match(/@?\s*(\d+(?:[.,]\d+)?)\s*(?:kg|lbs|kilos|kg\.)?\b/i);
      if (weightMatch) {
        const parsedWeight = parseFloat(weightMatch[1].replace(",", "."));
        if (Number.isFinite(parsedWeight) && parsedWeight > 0) {
          weightVal = parsedWeight;
        }
      }

      // If weight not in remainder, check if prefix had leading weight (e.g. "80kg Panca")
      if (weightVal === "") {
        const prefixWeightMatch = prefix.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg|lbs|kilos|kg\.)\s*(.*)$/i);
        if (prefixWeightMatch) {
          const parsedWeight = parseFloat(prefixWeightMatch[1].replace(",", "."));
          if (Number.isFinite(parsedWeight) && parsedWeight > 0) {
            weightVal = parsedWeight;
            prefix = prefixWeightMatch[2].trim();
          }
        }
      }

      exerciseTitle = prefix || remainder.replace(/@?\s*(\d+(?:[.,]\d+)?)\s*(?:kg|lbs|kilos|kg\.)?\b/i, "").trim();
    } else {
      // Fallback: line might just be an exercise name
      exerciseTitle = line;
    }

    // Clean up title punctuation and technique tags
    exerciseTitle = exerciseTitle
      .replace(/\s*\((?:drop\s*set|dropset|cluster|superserie?|superset)\)/gi, "")
      .replace(/\b(?:drop\s*set|dropset|cluster)\b/gi, "")
      .replace(/^[#*\-•\s@]+/, "")
      .replace(/[:\-–—]+$/, "")
      .trim();
    if (!exerciseTitle) continue;

    // Check for drop set / cluster in line
    const lowerLine = line.toLowerCase();
    if (lowerLine.includes("drop") || lowerLine.includes("dropset") || lowerLine.includes("cluster")) {
      technique = "dropset";
    }

    const matched = findRoutineCatalogMatchIndexed(exerciseTitle, catalogIndex);
    const resolvedTitle = matched?.title ?? exerciseTitle;
    const resolvedCategory = matched?.category || "Strength";
    const isTimed = isTimedExercise({ title: resolvedTitle, category: resolvedCategory });
    const resolvedType = isTimed ? "Duration" : (matched?.type || "Strength");

    const sets: SetData[] = Array.from({ length: Math.min(12, Math.max(1, setsCount)) }).map(() => ({
      id: idFactory(),
      weight: weightVal,
      reps: repsCount,
      completed: false,
      technique,
    }));

    exercises.push({
      id: idFactory(),
      title: resolvedTitle,
      category: resolvedCategory,
      type: resolvedType,
      image: sanitizeExerciseImage(matched?.image),
      notes: repRangeNote,
      restTimer: 90,
      sets,
    });
  }

  if (exercises.length === 0) {
    throw new Error("Import failed. Could not recognize any valid exercise in the text.");
  }

  return {
    id: idFactory(),
    name: routineName,
    duration: Math.max(30, exercises.length * 8),
    tags: ["imported", "text"],
    scheduledDay,
    exercises,
  };
}

export function parseLiftLabRoutineText(
  text: string,
  catalog: CatalogExercise[] = [],
  idFactory: () => string = defaultIdFactory,
): ImportedRoutine[] {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("Import failed. Input text is empty.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // If not JSON, parse as free text (e.g. pasted from WhatsApp, notes, or coach messages)
    return [parseFreeTextRoutine(trimmed, catalog, idFactory)];
  }

  if (Array.isArray(parsed)) {
    return parsed.slice(0, 50).map((item, index) => {
      try {
        return parseSingleRoutine(item as ImportedRoutinePayload, catalog, idFactory);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Import failed for routine at index ${index + 1}: ${message}`);
      }
    });
  }

  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.routines)) {
      if (obj.routines.length === 0) {
        throw new Error("Import failed. routines array is empty.");
      }
      return obj.routines.slice(0, 50).map((item, index) => {
        try {
          return parseSingleRoutine(item as ImportedRoutinePayload, catalog, idFactory);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          throw new Error(`Import failed for routine at index ${index + 1}: ${message}`);
        }
      });
    }
    return [parseSingleRoutine(parsed as ImportedRoutinePayload, catalog, idFactory)];
  }

  throw new Error("Import failed. Invalid JSON structure.");
}

