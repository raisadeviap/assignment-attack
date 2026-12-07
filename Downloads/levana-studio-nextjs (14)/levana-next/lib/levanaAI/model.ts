// Levana AI — recommendation model (no external services)
// ─────────────────────────────────────────────────────────────────────────────
// Two categorical Naive Bayes classifiers:
//   • style classifier : quiz answers → which drape style
//   • shade classifier : quiz answers → which colour family
//
// Training data
//   1. Curated stylist dataset — every combination of quiz answers, labelled by
//      the Levana stylist knowledge base (SEED_WEIGHT each).
//   2. Visitor feedback — 👍 on a result adds it as a strong positive example
//      (FEEDBACK_WEIGHT); 👎 shifts weight towards the runner-up instead.
// So the model starts with expert knowledge and keeps adapting to what real
// visitors find helpful. It retrains in memory instantly — no restart needed.

const SEED_WEIGHT = 1;
const FEEDBACK_WEIGHT = 40;
const NEGATIVE_WEIGHT = 30;
const TEMPERATURE = 1.8; // softens probabilities so the confidence shown is realistic

export type Sample = Record<string, string>;
export type Feature = { key: string; values: string[] };
export type Scored = { label: string; score: number };

export class NaiveBayes {
  features: Feature[];
  classCount = new Map<string, number>(); // class → weight
  featCount = new Map<string, number>(); // `${class}|${key}|${value}` → weight
  total = 0;

  constructor(features: Feature[]) {
    this.features = features;
  }

  learn(sample: Sample, label: string, weight = 1) {
    this.classCount.set(label, (this.classCount.get(label) || 0) + weight);
    this.total += weight;
    for (const f of this.features) {
      const k = `${label}|${f.key}|${sample[f.key]}`;
      this.featCount.set(k, (this.featCount.get(k) || 0) + weight);
    }
  }

  /** Returns [{ label, p }] sorted by probability (sums to 1). */
  predict(sample: Sample, allowed?: string[]): { label: string; p: number }[] {
    const logs: { label: string; lp: number }[] = [];
    for (const [label, cnt] of this.classCount) {
      if (allowed && !allowed.includes(label)) continue;
      let lp = Math.log(cnt / this.total);
      for (const f of this.features) {
        const c = this.featCount.get(`${label}|${f.key}|${sample[f.key]}`) || 0;
        lp += Math.log((c + 1) / (cnt + f.values.length)); // Laplace smoothing
      }
      logs.push({ label, lp: lp / TEMPERATURE });
    }
    const max = Math.max(...logs.map((l) => l.lp));
    const exps = logs.map((l) => ({ label: l.label, e: Math.exp(l.lp - max) }));
    const sum = exps.reduce((s, x) => s + x.e, 0);
    return exps.map((x) => ({ label: x.label, p: x.e / sum })).sort((a, b) => b.p - a.p);
  }
}

/** Cartesian product of all quiz answers. */
type QuizLike = { key: string; options: { value: string }[] }[];

function* allProfiles(quiz: QuizLike, i = 0, acc: Sample = {}): Generator<Sample> {
  if (i === quiz.length) {
    yield { ...acc };
    return;
  }
  for (const o of quiz[i].options) {
    acc[quiz[i].key] = o.value;
    yield* allProfiles(quiz, i + 1, acc);
  }
}

/** Distributes a weight over tied best labels. */
function learnBest(model: NaiveBayes, sample: Sample, scored: Scored[], weight: number) {
  const top = scored[0].score;
  const winners = scored.filter((s) => s.score === top);
  for (const w of winners) model.learn(sample, w.label, weight / winners.length);
}

export type Feedback = { answers: Sample | null; styleKey: string; shadeKey?: string | null; runnerUpStyle?: string; runnerUpShade?: string; helpful: boolean };
export type Models = { style: NaiveBayes; shade: NaiveBayes; seeds: number; feedbackCount: number; trainedAt: Date };

export function trainModels({ quiz, expertStyle, expertShade, feedback = [] }: { quiz: QuizLike; expertStyle: (a: Sample) => Scored[]; expertShade: (a: Sample) => Scored[]; feedback?: Feedback[] }): Models {
  const features = quiz.map((q) => ({ key: q.key, values: q.options.map((o) => o.value) }));
  const style = new NaiveBayes(features);
  const shade = new NaiveBayes(features);
  let seeds = 0;
  for (const p of allProfiles(quiz)) {
    learnBest(style, p, expertStyle(p), SEED_WEIGHT);
    learnBest(shade, p, expertShade(p), SEED_WEIGHT);
    seeds++;
  }
  const models: Models = { style, shade, seeds, feedbackCount: 0, trainedAt: new Date() };
  for (const f of feedback) applyFeedback(models, f);
  return models;
}

export function applyFeedback(models: Models, f: Feedback) {
  if (!f.answers || !f.styleKey) return;
  if (f.helpful) {
    models.style.learn(f.answers, f.styleKey, FEEDBACK_WEIGHT);
    if (f.shadeKey) models.shade.learn(f.answers, f.shadeKey, FEEDBACK_WEIGHT);
  } else {
    if (f.runnerUpStyle) models.style.learn(f.answers, f.runnerUpStyle, NEGATIVE_WEIGHT);
    if (f.runnerUpShade) models.shade.learn(f.answers, f.runnerUpShade, NEGATIVE_WEIGHT);
  }
  models.feedbackCount++;
}
