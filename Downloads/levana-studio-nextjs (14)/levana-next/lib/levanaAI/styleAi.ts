// Levana Style AI — runs entirely in the visitor's browser (no API key, no external AI service)
// ─────────────────────────────────────────────────────────────────────────────
// • Recommendation: Naive Bayes models trained on the Levana stylist dataset and
//   continuously re-trained from visitor feedback (see levanaAI/model.js).
// • Chat: Indonesian NLP intent engine (TF-IDF + cosine similarity, slang
//   normalisation, entity detection) answering from the Levana knowledge base.
import { applyFeedback, trainModels, type Feedback, type Models, type Sample } from './model';
import { TfIdfIndex, tokenize } from './nlp';
import type { CatalogProduct } from '@/lib/public/catalog';

export type QuizOption = { value: string; label: string; emoji: string };
export type QuizQuestion = { key: string; question: string; hint?: string; options: QuizOption[] };
export type Step = { title: string; detail: string };
export type Style = {
  key: string; name: string; tagline: string; image: string; minutes: number; pins: string;
  occasions: string[]; vibes: string[]; priorities: string[]; steps: Step[]; outfit: string; tips: string[];
};

// ───────────── Quiz (sent to the frontend so there's one source of truth) ─────────────
export const QUIZ: QuizQuestion[] = [
  {
    key: 'occasion',
    question: 'Hai! Aku Levana Style AI Biasanya kamu pakai hijab untuk aktivitas apa?',
    options: [
      { value: 'KULIAH', label: 'Kuliah harian', emoji: '📚' },
      { value: 'PRESENTASI', label: 'Presentasi / sidang', emoji: '🎤' },
      { value: 'MAGANG', label: 'Magang / kerja', emoji: '💼' },
      { value: 'HANGOUT', label: 'Hangout & nugas di kafe', emoji: '☕' },
      { value: 'ACARA', label: 'Acara / kondangan', emoji: '🌸' },
    ],
  },
  {
    key: 'faceShape',
    question: 'Bentuk wajahmu paling mirip yang mana?',
    hint: 'Lihat cermin dan perhatikan bagian terlebar wajahmu: dahi, pipi, atau rahang.',
    options: [
      { value: 'BULAT', label: 'Bulat', emoji: '🟠' },
      { value: 'OVAL', label: 'Oval', emoji: '🥚' },
      { value: 'KOTAK', label: 'Kotak', emoji: '🟫' },
      { value: 'HATI', label: 'Hati', emoji: '💗' },
      { value: 'LONJONG', label: 'Lonjong', emoji: '📏' },
      { value: 'TIDAK_TAHU', label: 'Belum tahu', emoji: '🤔' },
    ],
  },
  {
    key: 'vibe',
    question: 'Vibe gaya seperti apa yang paling kamu banget?',
    options: [
      { value: 'MINIMAL', label: 'Simpel & minimalis', emoji: '🤍' },
      { value: 'FEMININ', label: 'Feminin & manis', emoji: '🎀' },
      { value: 'ELEGAN', label: 'Tegas & elegan', emoji: '✨' },
      { value: 'SPORTY', label: 'Sporty & aktif', emoji: '👟' },
    ],
  },
  {
    key: 'undertone',
    question: 'Undertone kulitmu cenderung ke mana?',
    hint: 'Cek urat nadi di pergelangan tangan: kehijauan = warm, kebiruan/ungu = cool, campuran = netral.',
    options: [
      { value: 'WARM', label: 'Warm (urat kehijauan)', emoji: '🌅' },
      { value: 'COOL', label: 'Cool (urat kebiruan)', emoji: '🌊' },
      { value: 'NEUTRAL', label: 'Netral (campuran)', emoji: '🌗' },
      { value: 'TIDAK_TAHU', label: 'Belum tahu', emoji: '🤔' },
    ],
  },
  {
    key: 'outfit',
    question: 'Warna outfit apa yang paling sering ada di lemarimu?',
    options: [
      { value: 'NETRAL', label: 'Netral (putih, krem, abu)', emoji: '🤎' },
      { value: 'EARTH', label: 'Earth tone (cokelat, olive)', emoji: '🍂' },
      { value: 'PASTEL', label: 'Pastel', emoji: '🍬' },
      { value: 'GELAP', label: 'Gelap (hitam, navy)', emoji: '🖤' },
      { value: 'CERAH', label: 'Cerah & bermotif', emoji: '🌈' },
    ],
  },
  {
    key: 'priority',
    question: 'Terakhir, apa yang paling penting buat kamu saat berhijab?',
    options: [
      { value: 'CEPAT', label: 'Cepat dipakai (< 2 menit)', emoji: '⚡' },
      { value: 'ADEM', label: 'Adem & nggak gerah', emoji: '🍃' },
      { value: 'RAPI', label: 'Rapi seharian', emoji: '📐' },
      { value: 'TUTUP_DADA', label: 'Menutup dada', emoji: '🤲' },
    ],
  },
];

export const QUIZ_KEYS = QUIZ.map((q) => q.key);

const labelOf = (key: string, value: string): string => QUIZ.find((q) => q.key === key)?.options.find((o) => o.value === value)?.label || value;

// ───────────── Style library ─────────────
export const STYLES: Style[] = [
  {
    key: 'drape-bahu',
    name: 'Drape Bahu Santai',
    tagline: 'Effortless untuk hari kuliah yang padat',
    image: '/images/look-drape-bahu.png',
    minutes: 2,
    pins: '2 jarum pentul',
    occasions: ['KULIAH', 'HANGOUT'],
    vibes: ['MINIMAL', 'SPORTY'],
    priorities: ['CEPAT', 'ADEM'],
    steps: [
      { title: 'Pasang inner', detail: 'Pakai inner/ciput rajut yang menutup dahi agar pashmina tidak mudah bergeser.' },
      { title: 'Bentangkan asimetris', detail: 'Letakkan pashmina di kepala dengan sisi kanan ±20 cm lebih panjang dari sisi kiri.' },
      { title: 'Kunci di bawah dagu', detail: 'Pertemukan kedua sisi di bawah dagu dan sematkan jarum pentul pertama.' },
      { title: 'Selempang ke bahu', detail: 'Ambil sisi yang panjang, bawa melewati dada lalu selempangkan santai ke bahu kiri.' },
      { title: 'Rapikan & kunci', detail: 'Rapikan lipatan di sekitar wajah, lalu sematkan jarum kedua di bahu agar tidak turun saat jalan cepat.' },
    ],
    outfit: 'Oversized shirt, celana kulot, dan sneakers putih.',
    tips: ['Biarkan drape jatuh longgar — bahan modal viscose yang ringan tetap di tempat tanpa perlu ditarik kencang.'],
  },
  {
    key: 'asimetris',
    name: 'Lilitan Asimetris Rapi',
    tagline: 'Profesional untuk presentasi & magang',
    image: '/images/look-asimetris.png',
    minutes: 4,
    pins: '3 jarum pentul',
    occasions: ['PRESENTASI', 'MAGANG'],
    vibes: ['ELEGAN', 'MINIMAL'],
    priorities: ['RAPI', 'TUTUP_DADA'],
    steps: [
      { title: 'Lipat tepi depan', detail: 'Lipat sisi panjang pashmina 2–3 cm ke dalam agar bingkai wajah terlihat tegas dan rapi.' },
      { title: 'Atur panjang', detail: 'Letakkan di kepala, sisi kanan dibuat lebih panjang ±25 cm. Sematkan jarum di bawah dagu.' },
      { title: 'Lilit ke belakang', detail: 'Bawa sisi pendek ke belakang leher dan kunci dengan jarum di sisi kiri.' },
      { title: 'Lilit sisi panjang', detail: 'Lilitkan sisi panjang ke atas kepala dengan tarikan ringan, lalu kunci di sisi kiri kepala.' },
      { title: 'Rapikan dada', detail: 'Tarik lipatan yang turun ke depan hingga menutup dada atas dengan rapi.' },
    ],
    outfit: 'Blazer krem atau kemeja polos, celana bahan lurus, loafers.',
    tips: ['Setrika uap sebentar sebelum dipakai agar lipatan tepi depan tajam saat presentasi.'],
  },
  {
    key: 'neat-loop',
    name: 'Clean Neat Loop',
    tagline: 'Super cepat untuk jadwal padat',
    image: '/images/product-sage.png',
    minutes: 1,
    pins: '1 peniti kecil',
    occasions: ['HANGOUT', 'KULIAH'],
    vibes: ['MINIMAL', 'FEMININ', 'SPORTY'],
    priorities: ['CEPAT'],
    steps: [
      { title: 'Bentangkan sama panjang', detail: 'Letakkan pashmina di kepala dengan kedua sisi sama panjang.' },
      { title: 'Peniti di dagu', detail: 'Satukan kedua sisi di bawah dagu dengan satu peniti kecil.' },
      { title: 'Loop ke belakang', detail: 'Lempar sisi kanan ke belakang melewati bahu kiri, biarkan sisi kiri jatuh lurus.' },
      { title: 'Atur volume', detail: 'Longgarkan sedikit loop di leher supaya tetap adem dan terlihat natural.' },
    ],
    outfit: 'Cardigan rajut, kaos polos, dan rok plisket.',
    tips: ['Cocok dipakai ulang di toilet kampus — tidak perlu cermin besar.'],
  },
  {
    key: 'tutup-dada',
    name: 'Simple Tutup Dada',
    tagline: 'Santun, sederhana, tetap ringan',
    image: '/images/pdp-burgundy-main.png',
    minutes: 3,
    pins: '2 jarum pentul',
    occasions: ['KULIAH', 'MAGANG', 'ACARA'],
    vibes: ['MINIMAL', 'ELEGAN'],
    priorities: ['TUTUP_DADA', 'RAPI'],
    steps: [
      { title: 'Bentangkan simetris', detail: 'Letakkan pashmina di kepala dengan kedua sisi sama panjang.' },
      { title: 'Silang di dagu', detail: 'Silangkan kedua sisi di bawah dagu dan kunci dengan jarum pentul.' },
      { title: 'Jatuhkan ke depan', detail: 'Biarkan kedua sisi jatuh lurus ke depan menutup dada — jangan dililit.' },
      { title: 'Kunci di bahu', detail: 'Sematkan masing-masing sisi di bahu dengan jarum kecil agar rapi dan tidak tersingkap.' },
    ],
    outfit: 'Tunik atau gamis polos, sling bag kecil.',
    tips: ['Lebar 60 cm sudah cukup menutup dada tanpa menumpuk di leher.'],
  },
  {
    key: 'twist',
    name: 'Twist Samping Feminin',
    tagline: 'Manis untuk acara dan foto',
    image: '/images/product-mawar.png',
    minutes: 5,
    pins: '3 jarum + 1 bros (opsional)',
    occasions: ['ACARA', 'HANGOUT'],
    vibes: ['FEMININ', 'ELEGAN'],
    priorities: ['RAPI'],
    steps: [
      { title: 'Atur asimetris', detail: 'Letakkan pashmina dengan sisi kiri sedikit lebih panjang, sematkan jarum di bawah dagu.' },
      { title: 'Pilin sisi panjang', detail: 'Pilin (twist) sisi panjang 2–3 kali dengan lembut sampai membentuk tekstur.' },
      { title: 'Bawa ke samping kepala', detail: 'Lingkarkan pilinan ke atas kepala dan berhenti di sisi kanan.' },
      { title: 'Kunci & hias', detail: 'Kunci dengan jarum tersembunyi, tambahkan bros kecil di titik twist bila ingin lebih manis.' },
    ],
    outfit: 'Dress midi atau blouse ruffle, flat shoes.',
    tips: ['Twist jangan terlalu kencang agar kain tidak meninggalkan bekas lipatan.'],
  },
  {
    key: 'sporty',
    name: 'Tuck-in Sporty Ringkas',
    tagline: 'Praktis untuk naik ojek, KRL, dan olahraga ringan',
    image: '/images/hero-campus-walk.png',
    minutes: 2,
    pins: '1 jarum pentul',
    occasions: ['KULIAH', 'HANGOUT'],
    vibes: ['SPORTY', 'MINIMAL'],
    priorities: ['ADEM', 'CEPAT'],
    steps: [
      { title: 'Bentangkan sama panjang', detail: 'Letakkan pashmina di kepala dengan kedua sisi sama panjang.' },
      { title: 'Silang ke belakang', detail: 'Silangkan kedua sisi di bawah dagu lalu bawa keduanya ke belakang leher.' },
      { title: 'Ikat simpul kecil', detail: 'Ikat simpul longgar di tengkuk — tidak perlu banyak jarum.' },
      { title: 'Selipkan ujung', detail: 'Selipkan ujung kain ke dalam kerah jaket/kaos supaya tidak berkibar saat naik motor.' },
    ],
    outfit: 'Jaket windbreaker, kaos, jogger pants, sneakers.',
    tips: ['Ideal dipakai di bawah helm — tidak ada jarum di area kepala.'],
  },
];

export const FACE_TIPS: Record<string, string> = {
  BULAT: 'Wajah bulat: beri sedikit volume di atas kepala dan biarkan sisi kain jatuh vertikal di samping pipi agar wajah terlihat lebih jenjang.',
  OVAL: 'Wajah oval: hampir semua gaya cocok — kamu bebas bereksperimen dengan lilitan maupun drape.',
  KOTAK: 'Wajah kotak: lembutkan garis rahang dengan lipatan kain yang jatuh menyamping di sekitar dagu.',
  HATI: 'Wajah hati: buat sisi kain sedikit longgar di bawah dagu untuk menyeimbangkan dahi yang lebih lebar.',
  LONJONG: 'Wajah lonjong: buat lipatan menyamping di area pipi dan hindari tarikan terlalu tinggi di atas kepala.',
  TIDAK_TAHU: 'Belum tahu bentuk wajah? Mulai dari lipatan tepi depan yang rapi — aman untuk semua bentuk wajah.',
};

// colour keyword → affinity scores per answer
const SHADE_RULES: Record<string, Record<string, Record<string, number>>> = {
  undertone: { WARM: { Burgundy: 2, Mawar: 2 }, COOL: { Sage: 3, Mawar: 1 }, NEUTRAL: { Espresso: 2, Burgundy: 1, Sage: 1, Mawar: 1 } },
  outfit: { NETRAL: { Burgundy: 2, Sage: 1 }, EARTH: { Sage: 2, Espresso: 1 }, PASTEL: { Mawar: 2, Sage: 1 }, GELAP: { Mawar: 2, Burgundy: 1 }, CERAH: { Espresso: 2, Sage: 1 } },
  vibe: { ELEGAN: { Burgundy: 2, Espresso: 1 }, FEMININ: { Mawar: 2 }, MINIMAL: { Espresso: 1, Sage: 1 }, SPORTY: { Espresso: 2, Sage: 1 } },
  occasion: { PRESENTASI: { Burgundy: 1, Espresso: 1 }, MAGANG: { Espresso: 1, Burgundy: 1 }, ACARA: { Burgundy: 2, Mawar: 1 }, HANGOUT: { Mawar: 1, Sage: 1 }, KULIAH: { Sage: 1 } },
};

const SHADE_WHY: Record<string, string> = {
  Burgundy: 'memberi kesan tegas dan percaya diri, serta kontras cantik dengan outfit netral',
  Mawar: 'lembut dan menghangatkan wajah, manis dipadukan dengan outfit gelap maupun pastel',
  Sage: 'sejuk dan menenangkan, cocok dengan kulit ber-undertone cool dan outfit earth tone',
  Espresso: 'netral serbaguna yang menyeimbangkan outfit bermotif dan terlihat profesional',
};

const keywordOf = (variant: { color: string; name?: string }) => Object.keys(SHADE_WHY).find((k) => `${variant.color} ${variant.name || ''}`.toLowerCase().includes(k.toLowerCase())) || null;

function scoreStyles(a: Sample) {
  return STYLES.map((s) => {
    let score = 0;
    if (s.occasions.includes(a.occasion)) score += 3;
    if (s.vibes.includes(a.vibe)) score += 2;
    if (s.priorities.includes(a.priority)) score += 3;
    if (a.priority === 'TUTUP_DADA' && s.key === 'tutup-dada') score += 2;
    if (a.faceShape === 'BULAT' && ['drape-bahu', 'tutup-dada'].includes(s.key)) score += 1;
    if (a.faceShape === 'LONJONG' && ['twist', 'neat-loop'].includes(s.key)) score += 1;
    return { style: s, score };
  }).sort((x, y) => y.score - x.score);
}

const SHADES = Object.keys(SHADE_WHY); // colour families the model predicts

// ───────────── Expert labels used to build the training dataset ─────────────
const expertStyle = (a: Sample) => scoreStyles(a).map((s) => ({ label: s.style.key, score: s.score }));
const expertShade = (a: Sample) =>
  SHADES.map((kw) => ({
    label: kw,
    score: ['undertone', 'outfit', 'vibe', 'occasion'].reduce((sum, k) => sum + (SHADE_RULES[k][a[k]]?.[kw] || 0), 0),
  })).sort((x, y) => y.score - x.score);

// ───────────── Model lifecycle ─────────────
let MODELS: Models | null = null;
const FEEDBACK_KEY = 'levana_style_ai_feedback';
const safeJson = <T,>(v: string | null | undefined): T | null => { try { return v ? (JSON.parse(v) as T) : null; } catch { return null; } };

export function readLocalFeedback(): Feedback[] {
  if (typeof window === 'undefined') return [];
  return safeJson<Feedback[]>(window.localStorage.getItem(FEEDBACK_KEY)) || [];
}

/**
 * Trains the models from the curated dataset + feedback.
 * `sharedFeedback` comes from Supabase (all visitors) when that table exists;
 * this browser's own feedback is always included.
 */
export function initStyleAI(sharedFeedback: Feedback[] = []) {
  MODELS = trainModels({ quiz: QUIZ, expertStyle, expertShade, feedback: [...sharedFeedback, ...readLocalFeedback()] });
  return modelInfo();
}

const models = () => (MODELS ||= trainModels({ quiz: QUIZ, expertStyle, expertShade, feedback: readLocalFeedback() }));

export const modelInfo = () => {
  const m = models();
  return { engine: 'Levana AI (Naive Bayes + NLP)', trainingProfiles: m.seeds, feedbackLearned: m.feedbackCount, trainedAt: m.trainedAt };
};

export function learnFromFeedback(f: Feedback) {
  applyFeedback(models(), f);
  if (typeof window !== 'undefined') {
    const list = readLocalFeedback();
    list.push(f);
    window.localStorage.setItem(FEEDBACK_KEY, JSON.stringify(list.slice(-200)));
  }
}

// ───────────── Understanding the free-text story ─────────────
const NOTE_SIGNALS = [
  { re: /motor|ojek|ojol|helm|gojek|grab/i, style: 'sporty', boost: 1.6, tip: 'Karena kamu sering naik motor/ojek, selipkan ujung kain ke kerah jaket dan hindari jarum di area kepala supaya nyaman di bawah helm.' },
  { re: /krl|kereta|busway|transjakarta|bus|commuter|desak/i, style: 'neat-loop', boost: 1.25, tip: 'Untuk perjalanan KRL yang padat, pilih lilitan yang tidak menjuntai panjang agar tidak tersangkut atau terinjak.' },
  { re: /panas|gerah|terik|keringat|outdoor|lapangan/i, style: 'drape-bahu', boost: 1.3, tip: 'Kamu sering beraktivitas di tempat panas — biarkan bagian leher sedikit longgar dan pakai inner rajut tipis agar tetap adem.' },
  { re: /pagi|telat|buru|subuh|jam 7|jam tujuh/i, style: 'neat-loop', boost: 1.3, tip: 'Untuk kelas pagi, siapkan jarum dan peniti di satu pouch sejak malam supaya bisa siap dalam 2 menit.' },
  { re: /foto|ootd|konten|instagram|tiktok|kamera/i, style: 'twist', boost: 1.2, tip: 'Untuk foto OOTD, rapikan lipatan dagu tepat sebelum difoto dan pilih sudut 3/4 agar drape terlihat bervolume.' },
  { re: /presentasi|sidang|interview|wawancara|magang|kantor|kerja/i, style: 'asimetris', boost: 1.35, tip: 'Untuk momen formal, setrika uap tepi depan pashmina agar bingkai wajah terlihat tajam dan profesional.' },
  { re: /olahraga|gym|lari|futsal|badminton|organisasi|lapangan|aktif/i, style: 'sporty', boost: 1.3, tip: 'Saat banyak bergerak, gunakan simpul di tengkuk daripada banyak jarum — lebih aman dan tetap rapi.' },
  { re: /syar.?i|menutup dada|tertutup|longgar/i, style: 'tutup-dada', boost: 1.5, tip: 'Biarkan kedua sisi jatuh lurus menutup dada; lebar 60 cm sudah cukup tanpa perlu dilipat ganda.' },
  { re: /kacamata/i, style: null, boost: 1, tip: 'Pakai kacamata? Sematkan jarum sedikit di atas telinga sebelum memasang kacamata supaya gagangnya tidak menekan kain.' },
  { re: /kondangan|nikah|wisuda|lamaran|acara/i, style: 'twist', boost: 1.3, tip: 'Untuk acara spesial, tambahkan bros kecil di titik twist agar tampilan lebih manis.' },
];

const readNote = (note: string) => (note ? NOTE_SIGNALS.filter((s) => s.re.test(note)) : []);

// ───────────── Recommendation ─────────────
const pickVariant = (kw: string, variants: CatalogProduct[], exclude?: string): CatalogProduct | undefined =>
  variants.find((v) => v.stock > 0 && v.id !== exclude && `${v.color} ${v.name}`.toLowerCase().includes(kw.toLowerCase())) ||
  variants.find((v) => v.stock > 0 && v.id !== exclude && v.tone === ({ Burgundy: 'WARM', Mawar: 'WARM', Sage: 'COOL', Espresso: 'NEUTRAL' } as Record<string, string>)[kw]);

const OUTFIT_PAIR: Record<string, string> = {
  NETRAL: 'warna netral di outfitmu akan membuat shade hijab jadi titik fokus yang anggun',
  EARTH: 'outfit earth tone-mu akan menyatu harmonis dengan nuansa hijab ini',
  PASTEL: 'outfit pastel-mu akan terlihat makin lembut dan segar',
  GELAP: 'outfit gelapmu akan memberi kontras yang membuat wajah tampak lebih cerah',
  CERAH: 'shade ini menyeimbangkan outfit cerah dan bermotif agar tidak terlalu ramai',
};

const pctText = (p: number) => `${Math.round(p * 100)}%`;
const pickOne = <T,>(arr: T[], seed: number) => arr[seed % arr.length];

export type Recommendation = ReturnType<typeof recommend>;

export function recommend(answers: Sample, variants: CatalogProduct[], note = '') {
  const m = models();
  const signals = readNote(note);

  // 1) style probabilities from the model, nudged by what the visitor wrote
  let styleProbs = m.style.predict(answers).map((s) => ({ ...s, p: s.p * signals.filter((x) => x.style === s.label).reduce((b, x) => b * x.boost, 1) }));
  const sum = styleProbs.reduce((s, x) => s + x.p, 0);
  styleProbs = styleProbs.map((s) => ({ ...s, p: s.p / sum })).sort((a, b) => b.p - a.p);
  const top = styleProbs[0];
  const style = STYLES.find((s) => s.key === top.label) as Style;

  // 2) shade probabilities → map to in-stock catalogue variants
  const shadeProbs = m.shade.predict(answers);
  let main: CatalogProduct | undefined;
  let mainProb = 0;
  for (const s of shadeProbs) {
    main = pickVariant(s.label, variants);
    if (main) { mainProb = s.p; break; }
  }
  let alt: CatalogProduct | undefined;
  for (const s of shadeProbs) {
    alt = pickVariant(s.label, variants, main?.id);
    if (alt) break;
  }
  const mainKw = main ? keywordOf(main) : null;

  // 3) confidence → match score
  const matchScore = Math.min(98, Math.round(70 + 20 * Math.sqrt(top.p) + 8 * Math.sqrt(mainProb)));

  // 4) write the personal result
  const seed = Object.values(answers).join('').length + (note?.length || 0);
  const occ = labelOf('occasion', answers.occasion).toLowerCase();
  const vibe = labelOf('vibe', answers.vibe).toLowerCase();
  const prio = labelOf('priority', answers.priority).toLowerCase();
  const opener = pickOne(['Dari jawabanmu, Levana AI melihat', 'Hasil analisis Levana AI menunjukkan', 'Profil gayamu menunjukkan'], seed);
  const summary = `${opener} kamu paling sering berhijab untuk ${occ} dengan vibe ${vibe}, dan yang terpenting bagimu adalah ${prio}. ` +
    `Karena itu gaya ${style.name} (${style.tagline.toLowerCase()}) paling cocok — ${pctText(top.p)} kecocokan dibanding gaya lain` +
    (main ? `, dipadukan dengan shade ${main.color}.` : '.');

  const reasons = [
    `${style.name} cocok untuk ${occ} dan selaras dengan gaya ${vibe}.`,
    `Prioritas "${prio}" terpenuhi — cukup ±${style.minutes} menit dengan ${style.pins}.`,
  ];
  if (main && !mainKw) reasons.push(`Shade ${main.color} dipilih karena nuansa ${({ WARM: 'hangat', COOL: 'sejuk', NEUTRAL: 'netral' } as Record<string, string>)[main.tone]}-nya paling serasi dengan undertone dan warna outfitmu.`);
  if (main && mainKw) reasons.push(`Shade ${main.color} ${SHADE_WHY[mainKw]}${answers.undertone !== 'TIDAK_TAHU' ? `, serasi dengan undertone ${labelOf('undertone', answers.undertone).split(' (')[0].toLowerCase()}-mu` : ''}.`);
  if (signals.length) reasons.push(`Ceritamu soal aktivitas harian ikut dipertimbangkan dalam pemilihan gaya dan tips.`);

  const steps = style.steps.map((s, i) => (i === style.steps.length - 1 && answers.faceShape !== 'TIDAK_TAHU'
    ? { ...s, detail: `${s.detail} ${FACE_TIPS[answers.faceShape].split(': ')[1] || ''}`.trim() }
    : s));

  return {
    source: 'levana-ai',
    styleKey: style.key,
    shadeKey: mainKw,
    topShade: (shadeProbs[0]?.label as string | undefined) ?? null,
    variantId: main?.id ?? null,
    altVariantId: alt?.id ?? null,
    variant: main ?? null,
    altVariant: alt ?? null,
    style: { key: style.key, name: style.name, tagline: style.tagline, image: style.image, minutes: style.minutes, pins: style.pins },
    matchScore,
    alternatives: styleProbs.slice(0, 3).map((s) => ({ key: s.label, name: STYLES.find((x) => x.key === s.label)?.name || s.label, percent: Math.round(s.p * 100) })),
    runnerUp: { style: styleProbs[1]?.label, shade: shadeProbs.find((s) => s.label !== mainKw)?.label },
    headline: `${style.name} dengan ${main?.color || 'Mini Pashmina'}`,
    summary,
    reasons,
    faceTip: FACE_TIPS[answers.faceShape] || FACE_TIPS.TIDAK_TAHU,
    steps,
    outfit: `${style.outfit} ${main ? `Dengan ${main.color}, ${OUTFIT_PAIR[answers.outfit]}.` : ''}`.trim(),
    tips: [...signals.map((s) => s.tip), ...style.tips].slice(0, 4),
  };
}

// ───────────── Chat: intent knowledge base ─────────────
const ENTITY: Record<string, Record<string, RegExp>> = {
  face: { BULAT: /bulat|chubby|tembem|pipi besar/, OVAL: /oval/, KOTAK: /kotak|persegi|rahang tegas/, HATI: /hati|dahi lebar|dagu runcing/, LONJONG: /lonjong|panjang wajah|tirus/ },
  shade: { Burgundy: /burgundy|maroon|merah/, Mawar: /mawar|pink|dusty|rose/, Sage: /sage|hijau|olive|mint/, Espresso: /espresso|cokelat|coklat|brown|gelap/ },
  occasion: { ACARA: /kondangan|nikah|wisuda|lamaran|acara|pesta/, PRESENTASI: /presentasi|sidang|seminar/, MAGANG: /magang|kerja|kantor|interview|wawancara/, HANGOUT: /hangout|nongkrong|kafe|cafe|jalan/, KULIAH: /kuliah|kampus|kelas/ },
};
const detect = (text: string, group: string): string | undefined => Object.entries(ENTITY[group]).find(([, re]) => re.test(text.toLowerCase()))?.[0];

const STYLE_FOR_OCCASION: Record<string, string> = { ACARA: 'twist', PRESENTASI: 'asimetris', MAGANG: 'asimetris', HANGOUT: 'neat-loop', KULIAH: 'drape-bahu' };

export type ChatContext = { styleName: string; styleKey: string; pins: string; minutes: number; color: string; altColor?: string; shadeKey?: string | null; steps: Step[]; outfit: string; faceTip: string };
type Intent = { id: string; examples: string[]; reply: (c: ChatContext, q: string) => string };

const INTENTS: Intent[] = [
  { id: 'greet', examples: ['halo', 'hai kak', 'hi levana', 'selamat pagi', 'assalamualaikum', 'permisi kak'],
    reply: (c) => `Halo! Aku Levana AI. Kamu sudah dapat gaya ${c.styleName}. Mau tanya soal cara pakai, warna, outfit, atau perawatan kain?` },
  { id: 'thanks', examples: ['terima kasih', 'makasih banyak', 'thank you', 'oke siap', 'mantap membantu banget'],
    reply: () => 'Sama-sama! Semoga gaya barumu bikin hari kuliah makin nyaman dan percaya diri.' },
  { id: 'pins', examples: ['butuh jarum berapa', 'pakai peniti atau jarum', 'jarum pentul yang bagus', 'perlu bros tidak', 'pakai jarum di mana saja', 'tanpa jarum bisa tidak'],
    reply: (c) => `Untuk gaya ${c.styleName} kamu butuh ${c.pins}. Pakai jarum pentul berujung tajam dan anti karat supaya serat kain tidak tertarik. Jarum pertama selalu di bawah dagu sebagai pengunci utama.` },
  { id: 'steps', examples: ['cara pakainya bagaimana', 'tutorial lengkap', 'langkah langkahnya apa saja', 'ulangi caranya', 'step by step pakai hijab', 'cara memakai pashmina ini'],
    reply: (c) => `Cara pakai ${c.styleName}: ${c.steps.map((s, i) => `${i + 1}) ${s.title}`).join(', ')}. Kamu bisa klik tiap langkah di panel tutorial untuk penjelasan detailnya.` },
  { id: 'time', examples: ['berapa lama pakainya', 'bisa cepat tidak', 'butuh waktu berapa menit', 'kalau buru buru', 'telat kelas pagi'],
    reply: (c) => `Gaya ${c.styleName} butuh sekitar ${c.minutes} menit. Kalau sedang buru-buru, Clean Neat Loop bisa selesai dalam 1 menit dengan satu peniti.` },
  { id: 'hot', examples: ['biar tidak gerah', 'panas tidak', 'adem tidak bahannya', 'cara agar tidak keringetan', 'sumuk kalau siang'],
    reply: () => 'Bahannya ringan (65–70 GSM). Supaya makin adem: pakai inner rajut tipis, biarkan area leher sedikit longgar, dan hindari lilitan berlapis. Gaya drape dan tuck-in paling sejuk.' },
  { id: 'slip', examples: ['licin tidak', 'gampang melorot', 'sering geser', 'berantakan kalau jalan', 'biar tetap rapi seharian'],
    reply: () => 'Kalau kainnya bergeser, pakai inner rajut (bukan satin) dan tambahkan satu jarum di bahu sebagai pengunci.' },
  { id: 'care', examples: ['cara mencuci', 'boleh dicuci mesin', 'cara merawat kain', 'perlu disetrika', 'kusut tidak', 'luntur tidak warnanya', 'cara menjemur'],
    reply: () => 'Cuci dengan tangan memakai deterjen cair lembut, rendam maksimal 10 menit, jangan diperas kuat, lalu angin-anginkan di tempat teduh. Setrika suhu rendah dari sisi dalam atau cukup di-steam. Simpan dengan digulung agar tidak ada bekas lipatan.' },
  { id: 'material', examples: ['bahannya apa', 'modal viscose itu apa', 'gsm berapa', 'tipis tidak', 'nerawang tidak', 'transparan atau tidak', 'bahannya jatuh'],
    reply: () => 'Bahannya Modal Viscose (100% viscose) by AirTechnology dengan berat 65–70 GSM — ringan dan lembut, dengan finishing double stitch di tepinya. Untuk warna terang, pakai inner senada supaya tampilannya tetap rapi.' },
  { id: 'size', examples: ['ukurannya berapa', 'panjangnya cukup tidak', 'lebar kainnya', 'bisa menutup dada tidak', 'ukuran 155 x 60'],
    reply: () => 'Ukurannya 155 × 60 cm — pas untuk menutup dada dengan gaya simpel, tapi tetap ringkas dilipat ke dalam totebag tanpa menumpuk tebal di leher.' },
  { id: 'shade', examples: ['warna apa yang cocok', 'cocok tidak warna ini', 'alternatif warna lain', 'kalau warna sage bagaimana', 'warna burgundy cocok untukku', 'shade yang bagus'],
    reply: (c, q) => {
      const kw = detect(q, 'shade');
      if (kw && SHADE_WHY[kw]) return `Shade ${kw} ${SHADE_WHY[kw]}. ${kw === c.shadeKey ? 'Ini memang rekomendasi utama untukmu!' : `Rekomendasi utamamu tetap ${c.color}, tapi ${kw} bisa jadi variasi di hari lain.`}`;
      return `Shade paling cocok untuk profilmu adalah ${c.color}${c.altColor ? `, dengan ${c.altColor} sebagai alternatif` : ''}. Semua warna Levana sudah dikurasi agar mudah dipadukan dengan outfit kuliah.`;
    } },
  { id: 'outfit', examples: ['outfit apa yang pas', 'padu padan baju', 'cocok pakai baju apa', 'atasan dan bawahan apa', 'mix and match', 'sepatu apa yang cocok'],
    reply: (c) => `Saran padu-padan untuk gaya ini: ${c.outfit.charAt(0).toLowerCase() + c.outfit.slice(1)}` },
  { id: 'face', examples: ['bentuk wajahku', 'cocok untuk wajah bulat', 'pipi chubby', 'wajah kotak bagaimana', 'wajah lonjong', 'biar wajah terlihat tirus'],
    reply: (c, q) => { const f = detect(q, 'face'); return f ? FACE_TIPS[f] : c.faceTip; } },
  { id: 'ride', examples: ['naik motor aman tidak', 'pakai helm', 'naik ojek', 'naik krl desak desakan', 'naik kendaraan umum'],
    reply: () => 'Untuk naik motor, gaya Tuck-in Sporty paling aman: tanpa jarum di area kepala dan ujung kain diselipkan ke kerah jaket. Untuk KRL, hindari ujung kain yang menjuntai panjang.' },
  { id: 'occasion', examples: ['untuk kondangan bagaimana', 'cocok untuk wisuda', 'kalau buat sidang', 'untuk interview kerja', 'gaya untuk hangout', 'acara formal'],
    reply: (c, q) => {
      const o = detect(q, 'occasion');
      const s = STYLES.find((x) => x.key === (STYLE_FOR_OCCASION[o || ''] || c.styleKey)) || STYLES[0];
      return `Untuk ${o ? labelOf('occasion', o).toLowerCase() : 'acara itu'}, coba gaya ${s.name} — ${s.tagline.toLowerCase()}. Butuh ±${s.minutes} menit dengan ${s.pins}.${s.key === c.styleKey ? ' Kebetulan ini gaya rekomendasimu juga!' : ''}`;
    } },
  { id: 'inner', examples: ['pakai inner apa', 'perlu ciput tidak', 'dalaman hijab', 'inner yang cocok'],
    reply: () => 'Pakai inner/ciput rajut yang menutup dahi — teksturnya membantu pashmina tidak bergeser. Hindari inner satin karena licin.' },
  { id: 'glasses', examples: ['pakai kacamata', 'kacamata menekan hijab', 'kacamata bagaimana'],
    reply: () => 'Pasang hijab dulu, lalu sematkan jarum sedikit di atas telinga sebelum memakai kacamata. Gagang kacamata masuk ke dalam lipatan supaya tidak menekan dan tetap rapi.' },
  { id: 'price', examples: ['harganya berapa', 'ada promo tidak', 'kode diskon', 'voucher apa', 'beli di mana', 'ongkir berapa'],
    reply: () => 'Harga terbaru tiap warna bisa kamu lihat di halaman Belanja. Pakai kode HELLOMINI untuk diskon 10% saat checkout. Ongkir dihitung otomatis sesuai alamat dan kurir (JNE, SiCepat, atau J&T), dikirim dari Jakarta Selatan.' },
  { id: 'shipping', examples: ['berapa lama pengiriman', 'kapan sampai', 'kirim pakai apa', 'nomor resi', 'lacak paket'],
    reply: () => 'Pesanan dikemas setelah pembayaran terverifikasi, lalu dikirim lewat JNE, SiCepat, atau J&T. Estimasi sampai mengikuti layanan kurir (biasanya 1–3 hari kerja), dan nomor resi muncul di Pesanan Saya.' },
];

const INDEX = new TfIdfIndex(INTENTS.flatMap((it) => it.examples.map((e) => ({ label: it.id, text: e }))));
const CONFIDENCE = 0.22;

/** Answers a follow-up question about the visitor's result. */
export function chatAnswer(ctx: ChatContext, question: string, history: { role: string; content: string }[] = []) {
  let text = question;
  // short follow-ups ("kalau yang sage?") inherit the topic of the previous question
  if (tokenize(question).length <= 2) {
    const prev = [...history].reverse().find((h) => h.role === 'user');
    if (prev) text = `${prev.content} ${question}`;
  }
  // entity-only questions route straight to the right intent
  let [best] = INDEX.query(text);
  if ((!best || best.score < CONFIDENCE) && detect(question, 'shade')) best = { label: 'shade', score: 1 };
  if ((!best || best.score < CONFIDENCE) && detect(question, 'face')) best = { label: 'face', score: 1 };
  if ((!best || best.score < CONFIDENCE) && detect(question, 'occasion')) best = { label: 'occasion', score: 1 };

  if (best && best.score >= CONFIDENCE) {
    const intent = INTENTS.find((i) => i.id === best.label) as Intent;
    return { answer: intent.reply(ctx, question), source: 'levana-ai', intent: intent.id, confidence: Number(best.score.toFixed(2)) };
  }
  return {
    source: 'levana-ai',
    intent: 'unknown',
    confidence: Number((best?.score || 0).toFixed(2)),
    answer: `Hmm, aku belum yakin maksud pertanyaanmu. Aku bisa bantu soal cara pakai ${ctx.styleName}, jarum yang dibutuhkan, warna, padu-padan outfit, tips bentuk wajah, perawatan kain, atau pengiriman. Coba tanyakan salah satunya ya!`,
  };
}
