import type { ExerciseData } from "../types/workout";

const CDN_BASE = "https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@main";

type CoreRow = [
  id: string,
  title: string,
  catIdx: number,
  typeIdx: number,
  equipIdx: number,
  targetIdx: number,
  secIdxs: number[],
  slug: string,
];

interface CorePayload {
  c: string[];
  t: string[];
  e: string[];
  m: string[];
  r: CoreRow[];
}

async function decodeGzipBase64<T>(b64: string): Promise<T> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  if (typeof DecompressionStream === "undefined") {
    throw new Error("DecompressionStream is not supported in this runtime");
  }
  const ds = new DecompressionStream("gzip");
  const writer = ds.writable.getWriter();
  void writer.write(bytes);
  void writer.close();
  const json = await new Response(ds.readable).text();
  return JSON.parse(json) as T;
}

let corePromise: Promise<ExerciseData[]> | null = null;
const idToIndex = new Map<string, number>();
const instructionsCache = new Map<string, Promise<string[][]>>();

export function loadPrecompiledCore(): Promise<ExerciseData[]> {
  if (!corePromise) {
    corePromise = import("./exercisesCoreData")
      .then(({ EXERCISES_CORE_GZ }) => decodeGzipBase64<CorePayload>(EXERCISES_CORE_GZ))
      .then(({ c, t, e, m, r }) => {
        idToIndex.clear();
        const result: ExerciseData[] = new Array(r.length);
        for (let i = 0; i < r.length; i++) {
          const [id, title, ci, ti, ei, targetIdx, secIdxs, slug] = r[i];
          idToIndex.set(id, i);
          const targetMuscle = m[targetIdx];
          const secondaryMuscles = secIdxs.map((idx) => m[idx]);
          result[i] = {
            id,
            title,
            category: c[ci],
            type: t[ti],
            equipment: e[ei],
            muscleFocus: [targetMuscle, ...secondaryMuscles],
            targetMuscle,
            secondaryMuscles,
            image: `${CDN_BASE}/images/${slug}.jpg`,
            gifUrl: `${CDN_BASE}/videos/${slug}.gif`,
            notes: "",
            sets: [],
          };
        }
        return result;
      })
      .catch((err) => {
        corePromise = null;
        throw err;
      });
  }
  return corePromise;
}

export async function loadExerciseInstructions(
  exerciseId: string,
  language: string,
): Promise<string[] | null> {
  if (!exerciseId) return null;
  if (idToIndex.size === 0) {
    await loadPrecompiledCore();
  }
  const idx = idToIndex.get(exerciseId);
  if (idx === undefined) return null;

  const langKey = language === "en" ? "en" : "it";
  let loader = instructionsCache.get(langKey);
  if (!loader) {
    loader = (
      langKey === "en"
        ? import("./exercisesInstEnData").then(({ EXERCISES_INST_EN_GZ }) =>
            decodeGzipBase64<string[][]>(EXERCISES_INST_EN_GZ),
          )
        : import("./exercisesInstItData").then(({ EXERCISES_INST_IT_GZ }) =>
            decodeGzipBase64<string[][]>(EXERCISES_INST_IT_GZ),
          )
    ).catch((err) => {
      instructionsCache.delete(langKey);
      throw err;
    });
    instructionsCache.set(langKey, loader);
  }
  const all = await loader;
  const steps = all[idx];
  return Array.isArray(steps) && steps.length > 0 ? steps : null;
}
