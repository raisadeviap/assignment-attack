"use client";
// Levana Style AI — chat-style quiz → personalised hijab style + tutorial + follow-up chat.
// The AI engine runs in the browser (lib/levanaAI), so no API key or backend is needed.
import React, { useEffect, useRef, useState } from 'react';
import HijabStepArt from '@/components/public/HijabStepArt';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BarChart3, Bot, Check, ChevronLeft, ChevronRight, Clock, Lightbulb, Pin, RotateCcw, Send, Shirt, ShoppingBag, Smile, Sparkles, ThumbsDown, ThumbsUp, Wand2 } from 'lucide-react';
import clsx from 'clsx';
import { supabase } from '@/lib/supabase';
import { rupiah, useCatalog } from '@/lib/public/catalog';
import { usePublicSession } from '@/lib/public/session';
import { Spinner } from '@/components/public/ui';
import { QUIZ, chatAnswer, initStyleAI, learnFromFeedback, modelInfo, recommend, type QuizQuestion, type Recommendation, type Step } from '@/lib/levanaAI/styleAi';
import type { Feedback, Sample } from '@/lib/levanaAI/model';

type Result = Recommendation & { id: string; answers: Sample };
const RESULTS_TABLE = 'style_match_results'; // optional — see README

const SAVE_KEY = 'levana_style_ai_result';
const load = (): Result | null => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } };
const save = (v: Result | null) => { try { v ? localStorage.setItem(SAVE_KEY, JSON.stringify(v)) : localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ } };

function AiAvatar({ size = 32 }: { size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-sm" style={{ width: size, height: size }}>
      <span className="text-[0.95em] leading-none">L</span>
    </span>
  );
}

function Bubble({ from, children }: { from: 'ai' | 'user'; children: React.ReactNode }) {
  const ai = from === 'ai';
  return (
    <div className={clsx('animate-float-in flex items-end gap-2.5', !ai && 'flex-row-reverse')}>
      {ai ? <AiAvatar /> : <span className="size-8 shrink-0" />}
      <div className={clsx('max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6', ai ? 'rounded-bl-sm bg-subtle text-ink' : 'rounded-br-sm bg-brand text-white')}>{children}</div>
    </div>
  );
}

function Typing() {
  return (
    <div className="flex items-end gap-2.5">
      <AiAvatar />
      <div className="flex gap-1 rounded-2xl rounded-bl-sm bg-subtle px-4 py-4">
        {[0, 1, 2].map((i) => <span key={i} className="size-2 animate-bounce rounded-full bg-brand/60" style={{ animationDelay: `${i * 150}ms` }} />)}
      </div>
    </div>
  );
}

// ───────────── Quiz conversation ─────────────
function Quiz({ quiz, onDone, loading }: { quiz: { questions: QuizQuestion[] }; onDone: (answers: Sample, note: string) => void; loading: boolean }) {
  const [answers, setAnswers] = useState<Sample>({});
  const [step, setStep] = useState(0);
  const [typing, setTyping] = useState(true);
  const [note, setNote] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const total = quiz.questions.length;
  const atNote = step === total;

  useEffect(() => {
    setTyping(true);
    const t = setTimeout(() => setTyping(false), 650);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [step, typing]);

  const choose = (key: string, value: string) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    setStep((s) => s + 1);
  };
  const back = () => setStep((s) => Math.max(0, s - 1));
  const current = quiz.questions[step];

  return (
    <div className="flex h-full flex-col">
      <div className="scrollbar-none flex-1 space-y-4 overflow-y-auto pr-1" style={{ maxHeight: 520 }}>
        {quiz.questions.slice(0, step).map((q) => {
          const opt = q.options.find((o) => o.value === answers[q.key]);
          return (
            <div key={q.key} className="space-y-3">
              <Bubble from="ai">{q.question}</Bubble>
              <Bubble from="user">{opt?.label}</Bubble>
            </div>
          );
        })}
        {typing ? (
          <Typing />
        ) : atNote ? (
          <Bubble from="ai">Sip, hampir selesai! Mau cerita sedikit tentang aktivitas harianmu? (opsional — makin detail, makin personal hasilnya)</Bubble>
        ) : (
          <Bubble from="ai">
            {current.question}
            {current.hint && <span className="mt-1 block text-xs text-ink-2"><Lightbulb size={12} className="mr-1 inline" />{current.hint}</span>}
          </Bubble>
        )}
        <div ref={endRef} />
      </div>

      <div className="mt-5 border-t border-line pt-5">
        {!typing && !atNote && (
          <div className="animate-float-in flex flex-wrap gap-2">
            {current.options.map((o) => (
              <button key={o.value} onClick={() => choose(current.key, o.value)}
                className={clsx('flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm transition hover:border-brand hover:bg-subtle', answers[current.key] === o.value ? 'border-brand bg-subtle' : 'border-line bg-surface')}>
                {o.label}
              </button>
            ))}
          </div>
        )}
        {!typing && atNote && (
          <div className="animate-float-in">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} rows={3}
              placeholder="Contoh: aku sering naik KRL ke kampus, kelas pagi jam 7, dan suka foto OOTD di kafe…" className="input resize-none text-sm" />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button className="btn-secondary" disabled={loading} onClick={() => onDone(answers, '')}>Lewati</button>
              <button className="btn-primary" disabled={loading} onClick={() => onDone(answers, note)}>
                {loading && <Spinner size={15} className="text-white" />} Racik Gayaku
              </button>
            </div>
          </div>
        )}
        <div className="mt-4 flex items-center justify-between text-xs">
          <button onClick={back} disabled={step === 0 || loading} className="flex items-center gap-1 font-semibold text-ink-2 disabled:opacity-30"><ArrowLeft size={13} /> Kembali</button>
          <span>Pertanyaan {Math.min(step + 1, total + 1)} dari {total + 1}</span>
        </div>
      </div>
    </div>
  );
}

const THINKING = ['Membaca profil gayamu…', 'Mencocokkan bentuk wajah & undertone…', 'Memilih shade dari katalog Levana…', 'Menyusun cara pakai personal…'];

function Thinking() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(x + 1, THINKING.length - 1)), 700);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
      <span className="relative flex size-20 items-center justify-center">
        <AiAvatar size={64} />
      </span>
      <p className="mt-6 text-2xl text-ink">Levana AI sedang meracik gayamu</p>
      <ul className="mt-5 space-y-2 text-left text-sm">
        {THINKING.map((t, k) => (
          <li key={t} className={clsx('flex items-center gap-2 transition', k <= i ? 'text-ink' : 'text-ink-2/40')}>
            {k < i ? <Check size={15} className="text-success" /> : k === i ? <Spinner size={15} /> : <span className="size-[15px]" />} {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────────── Result ─────────────
function ScoreRing({ value }: { value: number }) {
  const r = 28;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-20 shrink-0">
      <svg viewBox="0 0 70 70" className="size-full -rotate-90">
        <circle cx="35" cy="35" r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="6" />
        <circle cx="35" cy="35" r={r} fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset 1.2s ease' }} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <b className="text-xl text-white">{value}%</b>
        <span className="text-2xs tracking-caps text-white/80 uppercase">cocok</span>
      </span>
    </div>
  );
}

function Tutorial({ steps, styleKey, color, colorName, minutes, pins }: { steps: Step[]; styleKey: string; color: string; colorName?: string; minutes: number; pins: string }) {
  const [active, setActive] = useState(0);
  const s = steps[active];
  return (
    <div id="cara-pakai" className="scroll-mt-28 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-xl font-semibold"><Shirt size={18} className="text-brand-hover" /> Cara Pakai Step-by-Step</h4>
        <div className="flex gap-2 text-xs">
          <span className="flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1"><Clock size={12} /> ±{minutes} menit</span>
          <span className="flex items-center gap-1 rounded-full bg-subtle px-2.5 py-1"><Pin size={12} /> {pins}</span>
        </div>
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-[200px_1fr]">
        <div className="relative mx-auto w-full max-w-[220px] self-start overflow-hidden rounded-xl border border-line md:max-w-none">
          <HijabStepArt key={active} styleKey={styleKey} step={active} color={color} title={`Langkah ${active + 1}: ${s.title}${colorName ? ` (warna ${colorName})` : ''}`} className="animate-float-in block aspect-[3/4] w-full" />
          <span className="absolute bottom-2 left-2 rounded-full bg-surface/90 px-2.5 py-1 text-2xs font-semibold text-brand-hover">Langkah {active + 1}/{steps.length}</span>
        </div>
        <div>
          <ol className="flex gap-1.5" aria-label="Langkah">
            {steps.map((st, i) => (
              <li key={i} className="flex-1">
                <button onClick={() => setActive(i)} aria-label={`Langkah ${i + 1}: ${st.title}`} className={clsx('h-1.5 w-full rounded-full transition', i <= active ? 'bg-brand' : 'bg-line')} />
              </li>
            ))}
          </ol>
          <div key={active} className="animate-float-in mt-5 flex gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand text-lg text-white">{active + 1}</span>
            <div>
              <p className="text-xl font-medium text-ink">{s.title}</p>
              <p className="mt-2 text-base leading-7">{s.detail}</p>
            </div>
          </div>
          <ul className="mt-5 space-y-1.5 border-t border-line pt-4">
            {steps.map((st, i) => (
              <li key={i}>
                <button onClick={() => setActive(i)} className={clsx('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition', i === active ? 'bg-subtle font-semibold text-brand-hover' : 'hover:bg-subtle')}>
                  {i < active ? <Check size={14} className="text-success" /> : <span className="w-3.5 text-center text-xs">{i + 1}</span>} {st.title}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex justify-between">
            <button className="btn-secondary btn-sm" disabled={active === 0} onClick={() => setActive(active - 1)}><ChevronLeft size={14} /> Sebelumnya</button>
            {active < steps.length - 1 ? (
              <button className="btn-primary btn-sm" onClick={() => setActive(active + 1)}>Lanjut <ChevronRight size={14} /></button>
            ) : (
              <span className="flex items-center gap-1.5 text-sm font-semibold text-success"><Check size={16} /> Selesai, kamu siap tampil!</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Fallback swatches when the recommended shade isn't in the catalogue (or is out of stock).
const SHADE_HEX: Record<string, string> = { Burgundy: '#7a0f12', Mawar: '#d49a9a', Sage: '#8fa48a', Espresso: '#4a3328' };

const SUGGESTED = ['Butuh jarum berapa?', 'Cocok buat naik motor?', 'Outfit apa yang pas?', 'Cara biar nggak gerah?'];

function FollowUpChat({ result }: { result: Result }) {
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [q, setQ] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, thinking]);
  const send = (text: string) => {
    const t = text.trim();
    if (!t || thinking) return;
    const history = messages;
    setMessages((m) => [...m, { role: 'user', content: t }]);
    setQ('');
    setThinking(true);
    const shadeKw = ['Burgundy', 'Mawar', 'Sage', 'Espresso'].find((k) => `${result.variant?.color} ${result.variant?.name}`.toLowerCase().includes(k.toLowerCase())) || null;
    const ctx = {
      styleName: result.style.name, styleKey: result.styleKey, pins: result.style.pins, minutes: result.style.minutes,
      color: result.variant?.color || 'pilihanmu', altColor: result.altVariant?.color, shadeKey: shadeKw,
      steps: result.steps, outfit: result.outfit, faceTip: result.faceTip,
    };
    setTimeout(() => {
      const { answer } = chatAnswer(ctx, t, history);
      setMessages((m) => [...m, { role: 'assistant', content: answer }]);
      setThinking(false);
    }, 650);
  };
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h4 className="flex items-center gap-2 text-xl font-semibold"><Bot size={18} className="text-brand-hover" /> Tanya Levana AI</h4>
      <p className="mt-1 text-sm">Masih bingung? Tanyakan apa saja soal gaya ini.</p>
      <div className="mt-4 max-h-72 space-y-3 overflow-y-auto">
        {messages.map((m, i) => <Bubble key={i} from={m.role === 'user' ? 'user' : 'ai'}>{m.content}</Bubble>)}
        {thinking && <Typing />}
        <div ref={endRef} />
      </div>
      {!messages.length && (
        <div className="mt-2 flex flex-wrap gap-2">
          {SUGGESTED.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-line bg-subtle px-3 py-1.5 text-xs text-ink hover:border-brand">{s}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="mt-4 flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Tulis pertanyaanmu…" className="input flex-1 py-2.5 text-sm" aria-label="Pertanyaan untuk Levana AI" />
        <button className="btn-primary" disabled={!q.trim() || thinking} aria-label="Kirim"><Send size={15} /></button>
      </form>
    </div>
  );
}

function Alternatives({ items }: { items: Result['alternatives'] }) {
  if (!items?.length) return null;
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <p className="eyebrow flex items-center gap-1.5"><BarChart3 size={13} /> Analisis Kecocokan Gaya</p>
      <ul className="mt-4 space-y-3">
        {items.map((a, i) => (
          <li key={a.key}>
            <div className="flex justify-between text-sm"><span className={i === 0 ? 'font-semibold text-ink' : ''}>{a.name}</span><b className={i === 0 ? 'text-brand-hover' : 'text-ink-2'}>{a.percent}%</b></div>
            <div className="mt-1.5 h-2 rounded-full bg-subtle"><div className={clsx('h-full rounded-full transition-all duration-1000', i === 0 ? 'bg-brand' : 'bg-ink-3/40')} style={{ width: `${a.percent}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const RATED_KEY = 'levana_style_ai_rated';
function FeedbackBar({ result }: { result: Result }) {
  const read = () => { try { return JSON.parse(localStorage.getItem(RATED_KEY) || '{}')[result.id] as boolean | undefined; } catch { return undefined; } };
  const [rated, setRated] = useState<boolean | undefined>(undefined);
  useEffect(() => { setRated(read()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [result.id]);
  const send = { isPending: false, mutate: (helpful: boolean) => {
    const fb: Feedback = { answers: result.answers, styleKey: result.styleKey, shadeKey: result.shadeKey, runnerUpStyle: result.runnerUp.style, runnerUpShade: result.runnerUp.shade, helpful };
    learnFromFeedback(fb); // re-trains the model immediately
    setRated(helpful);
    try { localStorage.setItem(RATED_KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(RATED_KEY) || '{}'), [result.id]: helpful })); } catch { /* ignore */ }
    // share with all visitors when the optional Supabase table exists
    supabase.from(RESULTS_TABLE).update({ feedback: helpful ? 1 : 0 }).eq('client_id', result.id).then(() => undefined, () => undefined);
  } };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-line bg-subtle px-5 py-4">
      {rated === undefined ? (
        <>
          <p className="text-sm text-ink"><b>Apakah rekomendasi ini cocok untukmu?</b> <span className="text-ink-2">Jawabanmu melatih Levana AI agar makin pintar.</span></p>
          <div className="flex gap-2">
            <button className="btn-secondary btn-sm bg-surface" disabled={send.isPending} onClick={() => send.mutate(true)}><ThumbsUp size={14} /> Cocok</button>
            <button className="btn-secondary btn-sm bg-surface" disabled={send.isPending} onClick={() => send.mutate(false)}><ThumbsDown size={14} /> Kurang cocok</button>
          </div>
        </>
      ) : (
        <p className="animate-float-in flex items-center gap-2 text-sm text-ink"><Check size={16} className="text-success" /> Terima kasih! {rated ? 'Levana AI mencatat bahwa gaya ini cocok untuk profil sepertimu.' : 'Levana AI akan menyesuaikan rekomendasi untuk profil sepertimu.'}</p>
      )}
    </div>
  );
}

function ResultView({ result, onRestart }: { result: Result; onRestart: () => void }) {
  const { addToCart } = usePublicSession();
  const [isPending, setPending] = useState(false);
  const add = async () => { if (!v) return; setPending(true); await addToCart(v, 1, v.color); setPending(false); };
  const v = result.variant;
  const alt = result.altVariant;
  return (
    <div className="space-y-5">
      <div className="animate-float-in flex flex-wrap items-center gap-5 rounded-2xl bg-brand p-6 text-white sm:p-8">
        <ScoreRing value={result.matchScore} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-2xs tracking-caps uppercase opacity-85">
            Gaya Personalmu
            <span className="rounded-full bg-surface/15 px-2 py-0.5 normal-case tracking-normal">Dianalisis Levana AI</span>
          </p>
          <h3 className="mt-2 text-3xl leading-tight text-white">{result.headline}</h3>
          <p className="mt-2 text-sm leading-6 opacity-90">{result.summary}</p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        {v && (
          <div className="animate-float-in rounded-2xl border border-line bg-surface p-5" style={{ animationDelay: '100ms' }}>
            <p className="eyebrow">Shade Rekomendasi</p>
            <div className="mt-3 flex gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={v.imageUrl} alt={v.color} className="h-36 w-28 rounded-xl object-cover" />
              <div className="flex flex-col">
                <p className="flex items-center gap-2 text-xl font-medium text-ink"><span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: v.colorHex }} /> {v.color}</p>
                <p className="text-xs">{v.name} • {v.sizeText}</p>
                <p className="mt-2 text-lg font-medium text-brand-hover">{rupiah(v.price)}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <button className="btn-primary btn-sm" disabled={isPending || v.stock < 1} onClick={add}><ShoppingBag size={13} /> Keranjang</button>
                  <Link href={`/product/${encodeURIComponent(v.id)}`} className="btn-secondary btn-sm">Lihat</Link>
                </div>
              </div>
            </div>
            {alt && (
              <Link href={`/product/${encodeURIComponent(alt.id)}`} className="mt-4 flex items-center gap-3 rounded-xl bg-subtle px-3 py-2.5 text-xs hover:bg-subtle">
                <span className="size-4 rounded-full ring-1 ring-black/10" style={{ background: alt.colorHex }} />
                <span className="flex-1">Alternatif untuk hari lain: <b className="text-ink">{alt.color}</b></span>
                <ArrowRight size={13} />
              </Link>
            )}
          </div>
        )}
        <div className="animate-float-in rounded-2xl border border-line bg-surface p-5" style={{ animationDelay: '200ms' }}>
          <p className="eyebrow">Kenapa Cocok Untukmu</p>
          <ul className="mt-3 space-y-2.5 text-sm leading-6">
            {result.reasons.map((r, i) => <li key={i} className="flex gap-2"><Check size={16} className="mt-1 shrink-0 text-success" /> {r}</li>)}
          </ul>
          <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm leading-6">
            <p className="flex gap-2"><Smile size={16} className="mt-1 shrink-0 text-brand-hover" /> {result.faceTip}</p>
            <p className="flex gap-2"><Shirt size={16} className="mt-1 shrink-0 text-brand-hover" /> <span><b className="text-ink">Padu-padan:</b> {result.outfit}</span></p>
            {result.tips.map((t, i) => <p key={i} className="flex gap-2"><Lightbulb size={16} className="mt-1 shrink-0 text-brand-hover" /> {t}</p>)}
          </div>
        </div>
      </div>

      <Alternatives items={result.alternatives} />
      <Tutorial steps={result.steps} styleKey={result.style.key} color={result.variant?.colorHex || SHADE_HEX[result.topShade ?? ''] || '#7a0f12'} colorName={result.variant?.color || result.topShade || undefined} minutes={result.style.minutes} pins={result.style.pins} />
      <FeedbackBar key={`fb-${result.id}`} result={result} />
      <FollowUpChat key={result.id} result={result} />

      <div className="flex flex-wrap justify-center gap-3">
        <button className="btn-secondary" onClick={onRestart}><RotateCcw size={14} /> Ulangi Quiz</button>
        <Link href="/shop" className="btn-secondary">Lihat Semua Warna</Link>
      </div>
    </div>
  );
}

export default function StyleAI() {
  const { products } = useCatalog();
  const quiz = { questions: QUIZ, model: modelInfo() };
  const [info, setInfo] = useState(quiz.model);
  const [result, setResult] = useState<Result | null>(null);
  const [started, setStarted] = useState(false);
  const [quizKey, setQuizKey] = useState(0);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setResult(load());
    // load feedback shared by all visitors (only if the optional table exists)
    supabase.from(RESULTS_TABLE).select('answers, style_key, shade_key, runner_up, feedback').not('feedback', 'is', null).limit(2000)
      .then(({ data, error }) => {
        if (error || !Array.isArray(data)) return;
        const shared: Feedback[] = data.map((r) => {
          let runner: { style?: string; shade?: string } = {};
          try { runner = JSON.parse(String(r.runner_up || '{}')); } catch { /* ignore */ }
          let answers: Sample | null = null;
          try { answers = typeof r.answers === 'string' ? JSON.parse(r.answers) : (r.answers as Sample); } catch { /* ignore */ }
          return { answers, styleKey: String(r.style_key || ''), shadeKey: r.shade_key ? String(r.shade_key) : null, runnerUpStyle: runner.style, runnerUpShade: runner.shade, helpful: Number(r.feedback) === 1 };
        });
        setInfo(initStyleAI(shared));
      }, () => undefined);
  }, []);

  const run = {
    isPending: pending,
    isError: false,
    error: null as Error | null,
    reset: () => undefined,
    mutate: ({ answers, note }: { answers: Sample; note: string }) => {
      setPending(true);
      // short "thinking" pause so the analysis animation is visible
      setTimeout(() => {
        const rec = recommend(answers, products, note);
        const d: Result = { ...rec, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, answers };
        setResult(d);
        save(d);
        setPending(false);
        supabase.from(RESULTS_TABLE).insert({
          client_id: d.id, occasion: answers.occasion, style_preference: answers.vibe, color_preference: answers.undertone,
          style_key: d.styleKey, shade_key: d.shadeKey, runner_up: JSON.stringify(d.runnerUp), answers: JSON.stringify({ ...answers, note: note || undefined }),
          source: d.source, result_product_id: d.variantId,
        }).then(() => undefined, () => undefined);
        document.getElementById('style-ai')?.scrollIntoView({ behavior: 'smooth' });
      }, 2600);
    },
  };
  const restart = () => { setResult(null); save(null); setStarted(true); setQuizKey((k) => k + 1); };

  return (
    <section id="style-ai" className="scroll-mt-32">
      <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr]">
          <aside className="relative overflow-hidden bg-brand p-8 text-white">
            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full bg-surface/15 px-3 py-1 text-2xs tracking-caps uppercase">Levana Style AI</span>
              <h2 className="mt-5 text-4xl leading-tight text-white">Stylist Hijab Pribadimu</h2>
              <p className="mt-4 text-sm leading-6 opacity-90">Jawab 7 pertanyaan singkat. Levana AI meracik gaya mini pashmina yang paling cocok dengan wajah, undertone, dan aktivitasmu — lengkap dengan cara pakainya.</p>
              <ul className="mt-6 space-y-3 text-sm">
                {['Rekomendasi shade dari katalog', 'Tutorial step-by-step personal', 'Tips bentuk wajah & padu-padan', 'Tanya-jawab lanjutan dengan AI'].map((t) => (
                  <li key={t} className="flex items-center gap-2.5"><span className="flex size-5 items-center justify-center rounded-full bg-surface/20"><Check size={12} /></span>{t}</li>
                ))}
              </ul>
              {info && (
                <p className="mt-8 flex items-start gap-2 rounded-xl bg-surface/10 px-3 py-2.5 text-xs leading-4 opacity-90">
                  <Sparkles size={14} className="mt-0.5 shrink-0" />
                  <span>Diracik oleh Style AI buatan Levana Studio dari {info.trainingProfiles.toLocaleString('id-ID')} profil gaya{info.feedbackLearned ? ` dan ${info.feedbackLearned} masukan pengguna` : ''} — makin pintar setiap kali kamu memberi masukan.</span>
                </p>
              )}
            </div>
          </aside>

          <div className="min-h-[560px] min-w-0 p-5 sm:p-8">
            {run.isPending ? (
              <Thinking />
            ) : result ? (
              <ResultView result={result} onRestart={restart} />
            ) : started && quiz ? (
              <Quiz key={quizKey} quiz={quiz} loading={run.isPending} onDone={(answers, note) => run.mutate({ answers, note })} />
            ) : (
              <div className="flex h-full min-h-[480px] flex-col items-center justify-center text-center">
                <div className="relative">
                  <div className="flex -space-x-6">
                    {['/images/product-burgundy.png', '/images/product-mawar.png', '/images/product-sage.png', '/images/product-espresso.png'].map((src, i) => (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img key={src} src={src} alt="" className="size-20 rounded-full border-4 border-white object-cover shadow-md transition" style={{ zIndex: 4 - i }} />
                    ))}
                  </div>
                  <span className="absolute -right-3 -bottom-2"><AiAvatar size={40} /></span>
                </div>
                <h3 className="mt-8 text-3xl">Temukan gaya hijab yang paling <em className="text-brand-hover">kamu banget</em></h3>
                <p className="mt-3 max-w-md text-sm leading-6">Hanya butuh sekitar 1 menit. Hasilnya bisa langsung kamu praktikkan besok pagi sebelum kelas.</p>
                <button className="btn-primary mt-7 btn-lg" onClick={() => setStarted(true)}>Mulai Konsultasi Gaya</button>
                
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
