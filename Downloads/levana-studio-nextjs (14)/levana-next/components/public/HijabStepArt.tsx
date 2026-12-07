"use client";
// Hijab tutorial illustrations for Levana Style AI.
// Every step of every style is drawn from the same "model" (face, inner cap, sweater)
// plus scarf pieces in the recommended shade, pins and motion arrows — so the
// pictures follow the written steps exactly. Pure SVG: no photos, no external assets.

import React, { useId } from "react";

type Props = { styleKey: string; step: number; color?: string; className?: string; title?: string; /** hide arrows, labels & brackets (showcase use) */ clean?: boolean };

/* ── colour helpers ─────────────────────────────────────────────────────── */
function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const SKIN = "#ebc9ad";
const SKIN_SHADOW = "#d9b293";
const CAP = "#3a2f2b";
const SWEATER = "#f6f1ea";
const SWEATER_LINE = "#e2d8cb";
const INK = "#3b2a22";
const ACCENT = "#800500";
const BG = "#f3ede5";

/* ── building blocks (viewBox 0 0 240 300) ─────────────────────────────── */
type Pal = { c: string; d: string; l: string };

const Sweater = () => (
  <>
    <path d="M0 300V252c12-28 44-46 84-55 13-3 20-10 22-21h28c2 11 9 18 22 21 40 9 72 27 84 55v48Z" fill={SWEATER} stroke={SWEATER_LINE} strokeWidth="1.5" />
    <path d="M40 300c2-20 6-36 12-46M200 300c-2-20-6-36-12-46" stroke={SWEATER_LINE} strokeWidth="1.5" fill="none" />
  </>
);
const Jacket = () => (
  <>
    <path d="M0 300V252c12-28 44-46 84-55l36 30 36-30c40 9 72 27 84 55v48Z" fill="#5f625c" />
    <path d="M84 197l36 30 36-30-8 26-28 20-28-20Z" fill="#4c4f4a" />
    <path d="M120 227v73" stroke="#8a8d86" strokeWidth="2" strokeDasharray="3 4" />
  </>
);
const Neck = () => <path d="M104 140h32v44c-8 6-24 6-32 0Z" fill={SKIN_SHADOW} />;

/** Scarf resting on the head, framing the face (sides fall to just under the chin). */
const Hood = ({ p }: { p: Pal }) => (
  <>
    <path d="M120 46c-36 0-56 28-56 66 0 24 6 44 18 58h76c12-14 18-34 18-58 0-38-20-66-56-66Z" fill={p.c} />
    <path d="M76 150c-6-14-8-28-8-40M164 150c6-14 8-28 8-40" stroke={p.d} strokeWidth="2" fill="none" opacity=".5" />
  </>
);

const Face = () => (
  <>
    <ellipse cx="120" cy="117" rx="31" ry="38" fill={SKIN} />
    <path d="M89 106c1-25 61-25 62 0-5-13-57-13-62 0Z" fill={CAP} />
    <path d="M103 109q7-4 13 0M124 109q7-4 13 0" stroke="#5b4136" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path d="M104 117q6 4 11 0M125 117q6 4 11 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M120 120q-2 8 1 11" stroke="#c79b7f" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <path d="M113 138q7 4 14 0" stroke="#b86b62" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    <circle cx="106" cy="130" r="5" fill="#e39a8f" opacity=".22" />
    <circle cx="134" cy="130" r="5" fill="#e39a8f" opacity=".22" />
  </>
);
/** Inner cap only (before the scarf goes on). */
const InnerCap = () => (
  <path d="M120 60c-28 0-42 22-42 46 0 12 3 22 8 28l4-30c2-24 58-24 60 0l4 30c5-6 8-16 8-28 0-24-14-46-42-46Z" fill={CAP} />
);

/** Front panels hanging from the sides of the face. `end` = y where the fabric ends. */
const PanelL = ({ p, end = 300 }: { p: Pal; end?: number }) => {
  const h = end - 168;
  return (
    <>
      <path d={`M82 160L106 168C104 ${168 + h * 0.35} 100 ${168 + h * 0.7} 98 ${end}H58C62 ${end - h * 0.4} 70 ${168 + h * 0.25} 82 160Z`} fill={p.c} />
      <path d={`M92 176C89 ${176 + h * 0.4} 84 ${176 + h * 0.7} 82 ${end}`} stroke={p.d} strokeWidth="2" fill="none" opacity=".6" />
    </>
  );
};
const PanelR = ({ p, end = 300 }: { p: Pal; end?: number }) => (
  <g transform="translate(240 0) scale(-1 1)">
    <PanelL p={p} end={end} />
  </g>
);

/** Fabric gathered under the chin. */
const ChinGather = ({ p }: { p: Pal }) => (
  <>
    <path d="M94 156c8 18 44 18 52 0l8 14c-14 18-54 18-68 0Z" fill={p.c} />
    <path d="M98 168c10 10 34 10 44 0" stroke={p.d} strokeWidth="2" fill="none" opacity=".6" />
  </>
);

/** Long right side brought across the chest and over the left shoulder. */
const Sash = ({ p }: { p: Pal }) => (
  <>
    <path d="M142 164c10 34-10 60-48 64-22 2-40-6-52-18l8-16c14 10 32 14 50 10 22-4 32-20 28-40Z" fill={p.c} />
    <path d="M136 180c0 22-16 34-40 36-14 1-28-3-38-9" stroke={p.d} strokeWidth="2" fill="none" opacity=".55" />
    <path d="M42 210c-6-4-10-10-12-16 8 0 16 2 20 0Z" fill={p.d} />
  </>
);

/** Band around the neck (sides taken behind). */
const NeckWrap = ({ p, loose = false }: { p: Pal; loose?: boolean }) => (
  <>
    <path d={loose ? "M80 164c14 32 66 32 80 0l6 18c-18 34-74 34-92 0Z" : "M84 164c12 26 60 26 72 0l4 16c-16 28-64 28-80 0Z"} fill={p.c} />
    <path d={loose ? "M86 182c14 22 54 22 68 0" : "M90 180c12 16 48 16 60 0"} stroke={p.d} strokeWidth="2" fill="none" opacity=".55" />
  </>
);

/** Band wrapped over the crown from one side to the other. */
const HeadWrap = ({ p, twisted = false }: { p: Pal; twisted?: boolean }) => (
  <>
    <path d="M66 124c-4-46 30-74 74-66 22 4 36 22 36 44l-12 4c-2-18-14-32-30-34-34-4-58 18-56 52Z" fill={twisted ? p.l : p.d} />
    {twisted &&
      [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const t = i / 6;
        const x = 70 + t * 98;
        const y = 116 - Math.sin(t * Math.PI) * 52 - t * 6;
        return <path key={i} d={`M${x - 5} ${y - 6}l10 12`} stroke={p.d} strokeWidth="2.2" strokeLinecap="round" />;
      })}
  </>
);

/** Twisted (rope-like) hanging panel on the left. */
const TwistPanel = ({ p }: { p: Pal }) => (
  <>
    <path d="M84 162l18 6c-2 40-8 84-14 128H66c4-44 10-90 18-134Z" fill={p.l} />
    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const t = (i + 0.5) / 8;
      const cx = 93 - t * 16;
      const cy = 168 + t * 124;
      return <path key={i} d={`M${cx - 7} ${cy - 5}L${cx + 7} ${cy + 5}`} stroke={p.d} strokeWidth="2.4" strokeLinecap="round" />;
    })}
  </>
);

/** Both sides falling straight down over the chest. */
const ChestCover = ({ p }: { p: Pal }) => (
  <>
    <path d="M84 160h72c8 40 16 90 22 140H62c6-50 14-100 22-140Z" fill={p.c} />
    <path d="M120 176v124M98 190c-4 34-8 72-10 110M142 190c4 34 8 72 10 110" stroke={p.d} strokeWidth="2" fill="none" opacity=".5" />
  </>
);

/** Two sides crossed under the chin. */
const CrossUnderChin = ({ p }: { p: Pal }) => (
  <>
    <path d="M88 160l16 6 54 96-18 6Z" fill={p.d} />
    <path d="M152 160l-16 6-54 96 18 6Z" fill={p.c} />
  </>
);

const Knot = ({ p, x = 158, y = 184 }: { p: Pal; x?: number; y?: number }) => (
  <>
    <circle cx={x} cy={y} r="9" fill={p.c} stroke={p.d} strokeWidth="2" />
    <path d={`M${x + 4} ${y + 6}l10 22M${x - 2} ${y + 8}l4 24`} stroke={p.c} strokeWidth="7" strokeLinecap="round" />
    <path d={`M${x + 4} ${y + 6}l10 22M${x - 2} ${y + 8}l4 24`} stroke={p.d} strokeWidth="1.5" strokeLinecap="round" opacity=".6" />
  </>
);

const Pin = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="6.5" fill="#fff" opacity=".9" />
    <circle cx={x} cy={y} r="4" fill="#c9a24b" />
    <circle cx={x - 1.3} cy={y - 1.3} r="1.3" fill="#fff" />
  </g>
);

const Brooch = ({ x, y }: { x: number; y: number }) => (
  <g>
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * 5} cy={y + Math.sin((a * Math.PI) / 180) * 5} r="3.6" fill="#f4e1c1" stroke="#c9a24b" strokeWidth="1" />
    ))}
    <circle cx={x} cy={y} r="3" fill="#c9a24b" />
  </g>
);

const Arrow = ({ d, id }: { d: string; id: string }) => (
  <path className="hsa-guide" d={d} fill="none" stroke={ACCENT} strokeWidth="2.4" strokeDasharray="6 5" strokeLinecap="round" markerEnd={`url(#${id})`} />
);

const Label = ({ x, y, children, anchor = "start" }: { x: number; y: number; children: string; anchor?: "start" | "middle" | "end" }) => (
  <g className="hsa-guide">
    <text x={x} y={y} textAnchor={anchor} fontFamily="'DM Sans Variable','DM Sans',sans-serif" fontSize="12" fontWeight="600" fill={ACCENT} stroke="#fff" strokeWidth="4" paintOrder="stroke">
      {children}
    </text>
  </g>
);

/** Length bracket on the right side (e.g. "+20 cm"). */
const Bracket = ({ x, y1, y2, label }: { x: number; y1: number; y2: number; label: string }) => (
  <g className="hsa-guide">
    <path d={`M${x - 5} ${y1}h10M${x - 5} ${y2}h10M${x} ${y1}v${y2 - y1}`} stroke={ACCENT} strokeWidth="2" />
    <Label x={x - 8} y={(y1 + y2) / 2 + 4} anchor="end">{label}</Label>
  </g>
);

/* ── the scenes ─────────────────────────────────────────────────────────── */
type Scene = (p: Pal, arrow: string) => React.ReactNode;

const model = (p: Pal, back: React.ReactNode, front: React.ReactNode, opts: { jacket?: boolean; noHood?: boolean } = {}) => (
  <>
    {opts.jacket ? <Jacket /> : <Sweater />}
    <Neck />
    {!opts.noHood && <Hood p={p} />}
    {back}
    <Face />
    {front}
  </>
);

const FlatFold = (p: Pal, a: string) => (
  <>
    <rect x="34" y="96" width="172" height="116" rx="6" fill={p.c} />
    <rect x="34" y="96" width="172" height="18" rx="4" fill={p.d} />
    <path d="M34 114h172" stroke="#fff" strokeWidth="1.5" strokeDasharray="4 4" opacity=".8" />
    <path d="M60 140c0 30 120 30 120 0" stroke={p.d} strokeWidth="2" fill="none" opacity=".4" />
    <Arrow id={a} d="M200 150c18-8 18-30 6-40" />
    <Label x={120} y={88} anchor="middle">lipat 2–3 cm ke dalam</Label>
  </>
);

const SCENES: Record<string, Scene[]> = {
  "drape-bahu": [
    () => (
      <>
        <Sweater />
        <Neck />
        <InnerCap />
        <Face />
        <Label x={120} y={44} anchor="middle">inner / ciput</Label>
      </>
    ),
    (p) => model(p, null, <><PanelL p={p} end={246} /><PanelR p={p} end={300} /><Bracket x={226} y1={246} y2={296} label="+20 cm" /></>),
    (p) => model(p, null, <><PanelL p={p} end={246} /><PanelR p={p} end={300} /><ChinGather p={p} /><Pin x={120} y={180} /></>),
    (p, a) => model(p, null, <><PanelL p={p} end={246} /><ChinGather p={p} /><Sash p={p} /><Pin x={120} y={180} /><Arrow id={a} d="M176 268c-10-30-60-56-120-60" /></>),
    (p) => model(p, null, <><PanelL p={p} end={246} /><ChinGather p={p} /><Sash p={p} /><Pin x={120} y={180} /><Pin x={48} y={198} /></>),
  ],
  asimetris: [
    FlatFold,
    (p) => model(p, null, <><PanelL p={p} end={240} /><PanelR p={p} end={300} /><ChinGather p={p} /><Pin x={120} y={180} /><Bracket x={226} y1={240} y2={296} label="+25 cm" /></>),
    (p, a) => model(p, null, <><NeckWrap p={p} /><PanelR p={p} end={300} /><Pin x={84} y={176} /><Arrow id={a} d="M60 250c-14-30-6-60 18-76" /></>),
    (p, a) => model(p, <HeadWrap p={p} />, <><NeckWrap p={p} /><Pin x={120} y={180} /><Pin x={72} y={118} /><Arrow id={a} d="M184 230c12-60 6-120-24-150" /></>),
    (p, a) => model(p, <HeadWrap p={p} />, <><ChestCover p={p} /><NeckWrap p={p} /><Pin x={72} y={118} /><Arrow id={a} d="M200 196v60" /></>),
  ],
  "neat-loop": [
    (p) => model(p, null, <><PanelL p={p} end={292} /><PanelR p={p} end={292} /><Label x={120} y={290} anchor="middle">sama panjang</Label></>),
    (p) => model(p, null, <><PanelL p={p} end={292} /><PanelR p={p} end={292} /><ChinGather p={p} /><Pin x={120} y={180} /></>),
    (p, a) => model(p, null, <><PanelL p={p} end={292} /><ChinGather p={p} /><Sash p={p} /><Pin x={120} y={180} /><Arrow id={a} d="M168 272c-6-34-50-62-112-68" /></>),
    (p, a) => model(p, null, <><PanelL p={p} end={292} /><NeckWrap p={p} loose /><Sash p={p} /><Arrow id={a} d="M98 214l-12 10" /><Arrow id={`${a}b`} d="M142 214l12 10" /><Label x={120} y={250} anchor="middle">longgarkan</Label></>),
  ],
  "tutup-dada": [
    (p) => model(p, null, <><PanelL p={p} end={292} /><PanelR p={p} end={292} /><Label x={120} y={290} anchor="middle">sama panjang</Label></>),
    (p) => model(p, null, <><CrossUnderChin p={p} /><ChinGather p={p} /><Pin x={120} y={180} /></>),
    (p, a) => model(p, null, <><ChestCover p={p} /><ChinGather p={p} /><Pin x={120} y={180} /><Arrow id={a} d="M50 200v64" /><Arrow id={`${a}b`} d="M190 200v64" /></>),
    (p) => model(p, null, <><ChestCover p={p} /><ChinGather p={p} /><Pin x={120} y={180} /><Pin x={80} y={206} /><Pin x={160} y={206} /></>),
  ],
  twist: [
    (p) => model(p, null, <><PanelL p={p} end={300} /><PanelR p={p} end={250} /><ChinGather p={p} /><Pin x={120} y={180} /></>),
    (p, a) => model(p, null, <><TwistPanel p={p} /><PanelR p={p} end={250} /><ChinGather p={p} /><Pin x={120} y={180} /><Arrow id={a} d="M40 236c-10-12 2-26 14-18" /><Label x={30} y={272}>pilin 2–3×</Label></>),
    (p, a) => model(p, <HeadWrap p={p} twisted />, <><NeckWrap p={p} /><Pin x={120} y={180} /><Arrow id={a} d="M60 210c-16-50-6-110 30-140" /></>),
    (p) => model(p, <HeadWrap p={p} twisted />, <><NeckWrap p={p} /><Pin x={120} y={180} /><Brooch x={168} y={104} /></>),
  ],
  sporty: [
    (p) => model(p, null, <><PanelL p={p} end={292} /><PanelR p={p} end={292} /><Label x={120} y={290} anchor="middle">sama panjang</Label></>),
    (p, a) => model(p, null, <><NeckWrap p={p} /><Arrow id={a} d="M84 190c-18 6-30 0-38-10" /><Arrow id={`${a}b`} d="M156 190c18 6 30 0 38-10" /></>),
    (p) => model(p, null, <><NeckWrap p={p} /><Knot p={p} /><Label x={186} y={230} anchor="middle">simpul di tengkuk</Label></>),
    (p, a) => model(p, null, <><NeckWrap p={p} /><Arrow id={a} d="M120 226v26" /></>, { jacket: true }),
  ],
};

export default function HijabStepArt({ styleKey, step, color = "#7a0f12", className, title, clean = false }: Props) {
  const uid = useId().replace(/[:]/g, "");
  const arrowId = `arw-${uid}`;
  const p: Pal = { c: color, d: shade(color, -0.28), l: shade(color, 0.12) };
  const scenes = SCENES[styleKey] || SCENES["drape-bahu"];
  const scene = scenes[Math.min(step, scenes.length - 1)];
  return (
    <svg id={`hsa-${uid}`} viewBox="0 0 240 300" className={className} role="img" aria-label={title || `Ilustrasi langkah ${step + 1}`}>
      <defs>
        <marker id={arrowId} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0L10 5 0 10Z" fill={ACCENT} />
        </marker>
        <marker id={`${arrowId}b`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0L10 5 0 10Z" fill={ACCENT} />
        </marker>
      </defs>
      {clean && <style>{`#hsa-${uid} .hsa-guide{display:none}`}</style>}
      <rect width="240" height="300" fill={BG} />
      {scene(p, arrowId)}
    </svg>
  );
}

export const STEP_ART_STYLES = Object.keys(SCENES);
