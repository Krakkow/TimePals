// Sub-skills, status and observations (API_SPEC 2.11.1, 2.11.3; PRD 11.2).
import type {
  ClockPart,
  LevelProgress,
  MistakeDiagnosis,
  Minute,
  Observation,
  Progress,
  Question,
  SkillRecord,
  SkillStatus,
  SubSkillId,
  TalliedMistake,
  Time12,
  TutorConfig,
  TutorState,
  TutorStateV1,
} from '../types.ts';

export type Task = 'read' | 'set';

export const DISCRIMINATING: readonly SubSkillId[] = [
  'SK-03',
  'SK-04',
  'SK-05',
  'SK-06',
  'SK-07',
  'SK-08',
  'SK-09',
];

export function initialTutorState(): TutorStateV1 {
  return { skills: {}, mistakeTotals: {} };
}

export const resetTutor = initialTutorState;

export function sessionCount(p: Progress): number {
  return Object.values(p).reduce(
    (s, lp: LevelProgress | undefined) => s + (lp?.sessionsCompleted ?? 0),
    0,
  );
}

export function hydrateTutor(t: TutorStateV1, p: Progress): TutorState {
  return { ...t, sessionNo: sessionCount(p) };
}

export function skillStatus(r: SkillRecord | undefined, cfg: TutorConfig): SkillStatus {
  const n = r?.obs.length ?? 0;
  if (r === undefined || n === 0) {
    return 'notTried';
  }
  if (n <= cfg.tooEarlyMaxN) {
    return 'tooEarly';
  }
  const rate = [...r.obs].filter((c) => c === '1').length / n;
  if (rate <= cfg.practiceMore.maxRate && n >= cfg.practiceMore.minN) {
    return 'practiceMore';
  }
  if (rate >= cfg.strong.minRate && n >= cfg.strong.minN) {
    return 'strong';
  }
  return 'gettingThere';
}

export function skillRate(r: SkillRecord | undefined): number {
  if (r === undefined || r.obs.length === 0) {
    return 1;
  }
  return [...r.obs].filter((c) => c === '1').length / r.obs.length;
}

export function statusRank(s: SkillStatus): number {
  switch (s) {
    case 'practiceMore':
      return 1;
    case 'gettingThere':
      return 2;
    case 'strong':
      return 3;
    default:
      return 0;
  }
}

export function minuteSkill(m: Minute): 'SK-04' | 'SK-05' | 'SK-06' | 'SK-07' | 'SK-08' {
  if (m === 0) {
    return 'SK-04';
  }
  if (m === 30) {
    return 'SK-05';
  }
  if (m === 15 || m === 45) {
    return 'SK-06';
  }
  return m % 5 === 0 ? 'SK-07' : 'SK-08';
}

export function exercisedSkills(t: Time12, task: Task): SubSkillId[] {
  const out: SubSkillId[] = task === 'read' ? ['SK-01', 'SK-02'] : ['SK-01', 'SK-10', 'SK-11'];
  if (task === 'read' && t.m >= 30) {
    out.push('SK-03');
  }
  out.push(minuteSkill(t.m));
  if (t.m !== 0 && t.m !== 30) {
    out.push('SK-09');
  }
  return out;
}

export function taskOf(q: Question): Task | null {
  if (q.kind === 'tapPart') {
    return null;
  }
  return q.kind === 'setClock' ? 'set' : 'read';
}

/** The sub-skill a mistake type points at (PRD 11.2 "Sub-skill hit"). */
export function skillHit(d: MistakeDiagnosis, target: Time12 | null): SubSkillId {
  switch (d.type) {
    case 'MT-1':
    case 'MT-7':
      return 'SK-01';
    case 'MT-5':
      return 'SK-09';
    case 'MT-3':
      return d.late === true ? 'SK-03' : 'SK-02';
    case 'MT-6':
      return 'SK-08';
    case 'MT-2':
    case 'MT-4':
      return target === null ? 'SK-07' : minuteSkill(target.m);
    default:
      return 'SK-02';
  }
}

function isTime(x: Time12 | ClockPart | null): x is Time12 {
  return x !== null && 'h' in x;
}

/** Observations for a FIRST attempt (2.11.3). given/diagnosis are null for a correct answer. */
export function observe(
  q: Question,
  given: Time12 | ClockPart | null,
  diagnosis: MistakeDiagnosis | null,
): Observation[] {
  const correct = diagnosis === null;
  if (q.kind === 'tapPart') {
    if (q.target.kind === 'number') {
      return [];
    }
    return [
      {
        skill: 'SK-01',
        correct: correct || (diagnosis.type !== 'MT-7' && diagnosis.type !== 'MT-1'),
      },
    ];
  }
  return observeTime(q.target, taskOf(q) ?? 'read', isTime(given) ? given : null, diagnosis);
}

export function observeTime(
  target: Time12,
  task: Task,
  given: Time12 | null,
  diagnosis: MistakeDiagnosis | null,
): Observation[] {
  const ok = diagnosis === null || given === null;
  const g = given ?? target;
  const notType = (...types: string[]) => ok || !types.includes(diagnosis.type);
  const out: Observation[] = [{ skill: 'SK-01', correct: notType('MT-1', 'MT-7') }];
  if (task === 'read') {
    out.push({ skill: 'SK-02', correct: ok || g.h === target.h });
    if (target.m >= 30) {
      out.push({
        skill: 'SK-03',
        correct: ok || !(diagnosis.type === 'MT-3' && diagnosis.late === true),
      });
    }
  } else {
    out.push({ skill: 'SK-10', correct: ok || g.h === target.h });
    out.push({ skill: 'SK-11', correct: ok || g.m === target.m });
  }
  out.push({ skill: minuteSkill(target.m), correct: ok || g.m === target.m });
  if (target.m !== 0 && target.m !== 30) {
    out.push({ skill: 'SK-09', correct: notType('MT-5') });
  }
  return out;
}

export function updateSkills(
  t: TutorState,
  obs: readonly Observation[],
  firstDiagnosis: MistakeDiagnosis | null,
  cfg: TutorConfig,
): TutorState {
  const skills = { ...t.skills };
  for (const o of obs) {
    const before = skills[o.skill]?.obs ?? '';
    skills[o.skill] = {
      obs: (before + (o.correct ? '1' : '0')).slice(-cfg.window),
      lastSession: t.sessionNo,
    };
  }
  const mistakeTotals = { ...t.mistakeTotals };
  if (firstDiagnosis !== null && firstDiagnosis.type !== 'MT-0') {
    const key = firstDiagnosis.type as TalliedMistake;
    mistakeTotals[key] = (mistakeTotals[key] ?? 0) + 1;
  }
  return { ...t, skills, mistakeTotals };
}

export function statusesOf(
  t: TutorStateV1,
  skills: readonly SubSkillId[],
  cfg: TutorConfig,
): Partial<Record<SubSkillId, SkillStatus>> {
  const out: Partial<Record<SubSkillId, SkillStatus>> = {};
  for (const s of skills) {
    out[s] = skillStatus(t.skills[s], cfg);
  }
  return out;
}
