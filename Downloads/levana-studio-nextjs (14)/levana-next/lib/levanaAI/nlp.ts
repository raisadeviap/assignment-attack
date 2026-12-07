// Levana AI — lightweight Indonesian NLP (no external services)
// Normalises informal Indonesian, stems words, and scores text similarity with TF-IDF + cosine.

// informal / abbreviated words → standard form
const SLANG: Record<string, string> = {
  gak: 'tidak', ga: 'tidak', nggak: 'tidak', ngga: 'tidak', enggak: 'tidak', gk: 'tidak', tdk: 'tidak', kagak: 'tidak',
  gmn: 'bagaimana', gimana: 'bagaimana', gmna: 'bagaimana', bgmn: 'bagaimana',
  brp: 'berapa', brapa: 'berapa', yg: 'yang', bgt: 'banget', bngt: 'banget', aja: 'saja', aj: 'saja',
  pake: 'pakai', pke: 'pakai', make: 'pakai', dipake: 'pakai', makenya: 'pakai', pakenya: 'pakai',
  biar: 'agar', supaya: 'agar', krn: 'karena', karna: 'karena', klo: 'kalau', kalo: 'kalau', kl: 'kalau',
  utk: 'untuk', buat: 'untuk', bwt: 'untuk', dgn: 'dengan', sm: 'sama', sma: 'sama', jg: 'juga', jgn: 'jangan',
  udh: 'sudah', udah: 'sudah', sdh: 'sudah', blm: 'belum', blom: 'belum', bs: 'bisa', bisa2: 'bisa',
  cewe: 'perempuan', cewek: 'perempuan', tp: 'tapi', tpi: 'tapi', trs: 'terus', trus: 'terus',
  ngampus: 'kampus', kuliahan: 'kuliah', ootd: 'outfit', baju2: 'baju', bajunya: 'baju',
  mksh: 'terima kasih', makasih: 'terima kasih', thx: 'terima kasih', thanks: 'terima kasih', tq: 'terima kasih',
  hijabnya: 'hijab', jilbab: 'hijab', kerudung: 'hijab', pashminanya: 'pashmina', pasmina: 'pashmina',
  nyuci: 'cuci', nyucinya: 'cuci', nyucii: 'cuci', dicuci: 'cuci', nyetrika: 'setrika', disetrika: 'setrika', ngerawat: 'rawat', ngejemur: 'jemur',
  pakein: 'pakai', makein: 'pakai', masangnya: 'pasang', masang: 'pasang', gerahh: 'gerah', adem: 'adem',
  coklat: 'cokelat', pink: 'mawar', maroon: 'burgundy', hijau: 'sage', olive: 'sage',
};

const STOP = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'aku', 'saya', 'kamu', 'ku', 'mu', 'nya', 'apa', 'ya', 'sih', 'dong',
  'deh', 'kok', 'nih', 'tuh', 'kak', 'min', 'admin', 'ada', 'atau', 'juga', 'saja', 'lagi', 'kah', 'lah', 'pun', 'akan',
  'sudah', 'bisa', 'mau', 'ingin', 'pengen', 'pingin', 'harus', 'perlu', 'gitu', 'begitu', 'banget', 'sangat', 'agak',
  'the', 'a', 'is',
]);

/** Very light Indonesian stemmer: strips common particles, suffixes and prefixes. */
export function stem(w: string): string {
  let s = w;
  if (s.length > 5) s = s.replace(/(nya|lah|kah|pun)$/, '');
  if (s.length > 6) s = s.replace(/^(meng|meny|mem|men|me|di|ber|ter|pen|pem|pe|se|ke)/, '');
  if (s.length > 5) s = s.replace(/(kan|an)$/, '');
  return s;
}

export function tokenize(text: string): string[] {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s×]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (SLANG[w] || w).split(' '))
    .filter((w) => !STOP.has(w))
    .map(stem)
    .filter((w) => w.length > 1);
}

/** TF-IDF index over labelled documents; query() returns the best label with a similarity score. */
type Vec = { v: Map<string, number>; norm: number };

export class TfIdfIndex {
  docs: { label: string; tokens: string[] }[];
  idf: Map<string, number>;
  vectors: Vec[];

  constructor(docs: { label: string; text: string }[]) {
    this.docs = docs.map((d) => ({ label: d.label, tokens: tokenize(d.text) }));
    const df = new Map<string, number>();
    for (const d of this.docs) for (const t of new Set(d.tokens)) df.set(t, (df.get(t) || 0) + 1);
    const N = this.docs.length;
    this.idf = new Map([...df].map(([t, n]) => [t, Math.log((N + 1) / (n + 1)) + 1]));
    this.vectors = this.docs.map((d) => this.vectorize(d.tokens));
  }

  vectorize(tokens: string[]): Vec {
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, n] of tf) {
      const w = (1 + Math.log(n)) * (this.idf.get(t) || 0);
      if (w) {
        v.set(t, w);
        norm += w * w;
      }
    }
    return { v, norm: Math.sqrt(norm) || 1 };
  }

  query(text: string): { label: string; score: number }[] {
    const q = this.vectorize(tokenize(text));
    const best = new Map<string, number>(); // label → best score among its examples
    this.vectors.forEach((d, i) => {
      let dot = 0;
      for (const [t, w] of q.v) dot += w * (d.v.get(t) || 0);
      const score = dot / (q.norm * d.norm);
      const label = this.docs[i].label;
      if (score > (best.get(label) || 0)) best.set(label, score);
    });
    return [...best].map(([label, score]) => ({ label, score })).sort((a, b) => b.score - a.score);
  }
}
