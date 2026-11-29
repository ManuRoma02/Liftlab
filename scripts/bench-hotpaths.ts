import { precompiledExercises } from '../src/data/precompiledExercises.ts';
import { getExerciseSearchScore, fuzzyScore, normalizeSearchText } from '../src/lib/searchUtils.ts';
import {
  buildPersonalRecords,
  calculateStreaks,
  getWorkoutComparisonMetrics,
  type WorkoutLogLike,
} from '../src/lib/workoutUtils.ts';

function main() {
  const catalog = precompiledExercises;

  const queries = [
    'bench',
    'panca piana',
    'rdl',
    'squat',
    'alzate laterali',
    'db curl',
    'triceps pushdown',
    'lat pulldown',
    'spalle manubri',
    'bulgarian split',
    'calf raise',
    'addominali',
    'barbell row',
    'incline chest press',
    'cable fly',
    'deadlift',
    'stacco rumeno',
    'leg extension',
    'biceps',
    'shoulder press',
    'face pull',
    'hip thrust',
    'pullup',
    'dip',
    'plank',
    'xyz_miss',
  ];

  let searchChecksum = 0;
  for (let round = 0; round < 12; round++) {
    for (const q of queries) {
      for (const ex of catalog) {
        searchChecksum += getExerciseSearchScore(q, ex);
        searchChecksum += fuzzyScore(q, ex.title);
      }
    }
  }

  const baseMs = Date.UTC(2025, 0, 1, 10, 0, 0);
  const logs: WorkoutLogLike[] = [];
  for (let i = 0; i < 600; i++) {
    const dayOffset = Math.floor(i * 1.15);
    const exercises = [];
    for (let e = 0; e < 5; e++) {
      const ex = catalog[(i * 7 + e * 13) % catalog.length];
      exercises.push({
        id: ex.id,
        title: ex.title,
        category: ex.category,
        type: ex.type,
        sets: [
          { weight: 60 + (i % 40), reps: 10, completed: true },
          { weight: 70 + (i % 40), reps: 8, completed: true },
          { weight: 80 + (i % 40), reps: 6, completed: true },
        ],
      });
    }
    logs.push({
      id: `log_${i}`,
      name: `Push Pull Legs ${(i % 3) + 1}`,
      date: new Date(baseMs + dayOffset * 86400000).toISOString(),
      duration: 3600 + (i % 900),
      exercises,
    });
  }

  let analyticsChecksum = 0;
  for (let round = 0; round < 30; round++) {
    const prs = buildPersonalRecords(logs, 'epley');
    const streaks = calculateStreaks(logs, new Date(baseMs + 700 * 86400000));
    const cmp = getWorkoutComparisonMetrics(logs[logs.length - 1], logs.slice(0, -1), 'KG');
    analyticsChecksum += prs.length + streaks.bestStreak + cmp.prsEarned;
  }

  const norm = normalizeSearchText('Panca Piana Bilanciere!').length;
  console.log(
    JSON.stringify({
      catalogSize: catalog.length,
      searchChecksum,
      analyticsChecksum,
      norm,
    }),
  );
}

main();
