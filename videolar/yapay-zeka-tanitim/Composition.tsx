import React from "react";
import {
  AbsoluteFill,
  CalculateMetadataFunction,
  Easing,
  Sequence,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { continueRender, delayRender, staticFile } from "remotion";

// ATELIER — hand-authored for "yapay-zeka-tanitim". See art-direction.md.

// Fonts are served locally from public/fonts (variable woff2 files downloaded from
// Google Fonts) because the render browser cannot reach fonts.gstatic.com here.
const LATIN =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF";
const DISPLAY = "OM Unbounded";
const BODY = "OM Inter";
const MONO = "OM JetBrains Mono";
const FONT_FILES: [string, string][] = [
  [DISPLAY, "Unbounded-900"],
  [BODY, "Inter-400"],
  [MONO, "JetBrainsMono-500"],
];
if (typeof document !== "undefined") {
  const handle = delayRender("Loading local fonts", { timeoutInMilliseconds: 120000 });
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      continueRender(handle);
    }
  };
  setTimeout(release, 15000);
  Promise.all(
    FONT_FILES.flatMap(([family, file]) =>
      [
        [`${file}-latin.woff2`, LATIN],
        [`${file}-latin-ext.woff2`, LATIN_EXT],
      ].map(([name, range]) => {
        const face = new FontFace(family, `url(${staticFile(`fonts/${name}`)}) format("woff2")`, {
          weight: "100 900",
          unicodeRange: range,
        });
        document.fonts.add(face);
        return face.load();
      })
    )
  )
    .then(release)
    .catch((e) => {
      console.error(e);
      release();
    });
}

const C = {
  ink: "#060A17",
  paper: "#EEF2F8",
  cyan: "#38F0DC",
  amber: "#FFB547",
  slate: "#26304D",
  mute: "#7D88A8",
};

const FPS = 30;
const TOTAL = 900;

// Scene timing (frames) — derived from the scene plan in art-direction.md
const S = {
  hook: { from: 0, dur: 120 },
  data: { from: 120, dur: 180 },
  people: { from: 300, dur: 165 },
  what: { from: 465, dur: 210 },
  myth: { from: 675, dur: 120 },
  close: { from: 795, dur: 105 },
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = (f: number, a: number, b: number, from = 0, to = 1, e = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, b], [from, to], { ...clamp, easing: e });

const useSpring = (delay: number, damping = 16, mass = 0.9) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass, stiffness: 140 } });
};

// Exit envelope shared by scenes: 1 → 0 over the last `len` frames.
const exitOf = (f: number, dur: number, len = 10) =>
  interpolate(f, [dur - len, dur], [1, 0], { ...clamp, easing: Easing.in(Easing.cubic) });

// ── Background: drifting dot field + vignette ─────────────────────────────
const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const dots: React.ReactNode[] = [];
  const step = 64;
  const drift = (frame * 0.35) % step;
  for (let y = -step; y < 1080 + step; y += step) {
    for (let x = -step; x < 1920 + step; x += step) {
      const seed = `${x}:${y}`;
      const tw = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(frame / 22 + random(seed) * 6.28));
      dots.push(
        <circle key={seed} cx={x + drift} cy={y + drift * 0.4} r={1.6} fill={C.mute} opacity={tw} />
      );
    }
  }
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <svg width={1920} height={1080}>{dots}</svg>
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse at 50% 45%, rgba(56,240,220,0.06) 0%, rgba(6,10,23,0) 45%, rgba(3,5,12,0.85) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

// ── Person figure (signature device) ──────────────────────────────────────
const Person: React.FC<{ lit: number; size?: number }> = ({ lit, size = 1 }) => {
  const fill = interpolateColor(lit, C.slate, C.amber);
  return (
    <svg
      width={80 * size}
      height={170 * size}
      viewBox="0 0 80 170"
      style={{
        overflow: "visible",
        filter: lit > 0.01 ? `drop-shadow(0 0 ${18 * lit}px rgba(255,181,71,${0.55 * lit}))` : undefined,
      }}
    >
      <circle cx={40} cy={30} r={22} fill={fill} />
      <path d="M8,170 L8,100 Q8,62 40,62 Q72,62 72,100 L72,170 Z" fill={fill} />
    </svg>
  );
};

function interpolateColor(t: number, a: string, b: string) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ── Scene 1: Hook slam ────────────────────────────────────────────────────
const Hook: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const lead = useSpring(2, 18);
  const slam = useSpring(26, 11, 0.7);
  const shake = f > 26 && f < 38 ? Math.sin(f * 2.7) * (38 - f) * 0.9 : 0;
  const line = ease(f, 40, 70, 0, 1, Easing.inOut(Easing.cubic));
  const out = exitOf(f, dur, 12);
  const outScale = interpolate(out, [0, 1], [1.18, 1]);
  return (
    <AbsoluteFill
      style={{
        justifyContent: "center",
        alignItems: "center",
        opacity: out,
        transform: `scale(${outScale}) translate(${shake}px, ${shake * 0.4}px)`,
      }}
    >
      <div
        style={{
          fontFamily: BODY,
          fontWeight: 600,
          fontSize: 64,
          color: C.mute,
          letterSpacing: 2,
          opacity: lead,
          transform: `translateY(${(1 - lead) * 40}px)`,
          marginBottom: 46,
        }}
      >
        Bir yılda
      </div>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 900,
          fontSize: 210,
          lineHeight: 1,
          color: C.paper,
          opacity: Math.min(1, slam * 1.5),
          transform: `scale(${interpolate(slam, [0, 1], [1.7, 1])})`,
        }}
      >
        İKİ KAT<span style={{ color: C.cyan }}>.</span>
      </div>
      <div style={{ width: 1300, height: 10, marginTop: 34, position: "relative" }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            height: 10,
            width: `${line * 100}%`,
            background: C.cyan,
            borderRadius: 5,
            boxShadow: `0 0 30px ${C.cyan}`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 2: Counter + year bars ──────────────────────────────────────────
const fmt = (v: number) => `%${v.toFixed(1).replace(".", ",")}`;

const Data: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const label = useSpring(0, 18);
  const value = interpolate(f, [18, 95], [19.2, 37.6], { ...clamp, easing: Easing.out(Easing.exp) });
  const numColor = interpolateColor(ease(f, 18, 95), C.paper, C.cyan);
  const bar25 = ease(f, 8, 40, 0, 1, Easing.out(Easing.quad));
  const bar26 = ease(f, 30, 100, 0, 1, Easing.out(Easing.exp));
  const badge = useSpring(102, 10, 0.6);
  const src = ease(f, 110, 130);
  const out = exitOf(f, dur, 12);
  const MAX = 1150 / 40; // px per percentage point
  const Bar: React.FC<{ year: string; pct: number; t: number; color: string; glow?: boolean }> = ({
    year,
    pct,
    t,
    color,
    glow,
  }) => (
    <div style={{ display: "flex", alignItems: "center", height: 70, marginBottom: 26 }}>
      <div style={{ width: 150, fontFamily: MONO, fontSize: 34, color: C.mute }}>{year}</div>
      <div
        style={{
          height: 46,
          width: pct * MAX * t,
          background: color,
          borderRadius: 6,
          boxShadow: glow ? `0 0 34px rgba(56,240,220,0.45)` : undefined,
        }}
      />
      <div style={{ marginLeft: 24, fontFamily: DISPLAY, fontWeight: 500, fontSize: 38, color: C.paper, opacity: t }}>
        {fmt(pct)}
      </div>
    </div>
  );
  return (
    <AbsoluteFill
      style={{
        padding: "0 170px",
        justifyContent: "center",
        opacity: out,
        transform: `translateX(${(1 - out) * -120}px)`,
      }}
    >
      <div
        style={{
          fontFamily: MONO,
          fontSize: 30,
          letterSpacing: 4,
          color: C.cyan,
          opacity: label,
          transform: `translateY(${(1 - label) * 20}px)`,
        }}
      >
        ÜRETKEN YAPAY ZEKÂ KULLANIMI · TÜRKİYE
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", marginTop: 10 }}>
        <div
          style={{
            fontFamily: DISPLAY,
            fontWeight: 900,
            fontSize: 290,
            lineHeight: 1.05,
            color: numColor,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {fmt(value)}
        </div>
        <div
          style={{
            marginLeft: 50,
            marginBottom: 60,
            padding: "14px 30px",
            borderRadius: 999,
            background: C.amber,
            color: C.ink,
            fontFamily: DISPLAY,
            fontWeight: 800,
            fontSize: 64,
            opacity: Math.min(1, badge * 1.4),
            transform: `scale(${interpolate(badge, [0, 1], [0.3, 1])}) rotate(${(1 - badge) * -12}deg)`,
          }}
        >
          ×2
        </div>
      </div>
      <div style={{ marginTop: 40 }}>
        <Bar year="2025" pct={19.2} t={bar25} color={C.slate} />
        <Bar year="2026" pct={37.6} t={bar26} color={C.cyan} glow />
      </div>
      <div style={{ fontFamily: MONO, fontSize: 24, color: C.mute, opacity: src, marginTop: 6 }}>
        Kaynak: TÜİK, 2026 · 16–74 yaş
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 3: Ten people, four light up (signature) ────────────────────────
const LIT = [1, 3, 6, 8];
const PeopleRow: React.FC<{ litAt: (i: number) => number; rise: (i: number) => number; size: number; gap: number }> = ({
  litAt,
  rise,
  size,
  gap,
}) => (
  <div style={{ display: "flex", gap, alignItems: "flex-end" }}>
    {Array.from({ length: 10 }).map((_, i) => (
      <div key={i} style={{ transform: `translateY(${(1 - rise(i)) * 220}px)`, opacity: rise(i) }}>
        <Person lit={litAt(i)} size={size} />
      </div>
    ))}
  </div>
);

const People: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = (i: number) => spring({ frame: f - i * 2, fps, config: { damping: 15, stiffness: 120 } });
  const litAt = (i: number) => {
    const k = LIT.indexOf(i);
    return k < 0 ? 0 : ease(f, 26 + k * 12, 38 + k * 12, 0, 1, Easing.out(Easing.back(2)));
  };
  // positions of heads for the signal line (row centered; figure 80*1.25=100 wide, gap 52)
  const size = 1.25;
  const w = 80 * size;
  const gap = 52;
  const rowW = 10 * w + 9 * gap;
  const x0 = (1920 - rowW) / 2;
  const headY = 330;
  const pts = LIT.map((i) => [x0 + i * (w + gap) + w / 2, headY - 70] as const);
  const path = `M${pts[0][0]},${pts[0][1]} ` + pts.slice(1).map((p, k) => {
    const prev = pts[k];
    const mx = (prev[0] + p[0]) / 2;
    return `Q${mx},${prev[1] - 120} ${p[0]},${p[1]}`;
  }).join(" ");
  const draw = ease(f, 78, 112, 0, 1, Easing.inOut(Easing.sin));
  const text = useSpring(40, 18);
  const out = exitOf(f, dur, 14);
  return (
    <AbsoluteFill style={{ opacity: out, transform: `translateY(${(1 - out) * 60}px)` }}>
      <div style={{ position: "absolute", top: 330, left: x0 }}>
        <PeopleRow litAt={litAt} rise={rise} size={size} gap={gap} />
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <path
          d={path}
          fill="none"
          stroke={C.cyan}
          strokeWidth={5}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - draw}
          style={{ filter: `drop-shadow(0 0 10px ${C.cyan})` }}
        />
        {pts.map(([x, y], k) => (
          <circle key={k} cx={x} cy={y} r={9 * ease(f, 80 + k * 9, 92 + k * 9)} fill={C.cyan} />
        ))}
      </svg>
      <div
        style={{
          position: "absolute",
          top: 640,
          width: "100%",
          textAlign: "center",
          opacity: text,
          transform: `translateY(${(1 - text) * 30}px)`,
        }}
      >
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 92, color: C.paper, lineHeight: 1.15 }}>
          Her 10 kişiden <span style={{ color: C.amber }}>yaklaşık 4'ü</span>
        </div>
        <div style={{ fontFamily: BODY, fontWeight: 400, fontSize: 54, color: C.mute, marginTop: 18 }}>
          artık yapay zekâ kullanıyor.
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 4: What is it — data → network → outputs ────────────────────────
const INPUTS = ["Metin", "Görsel", "Ses", "Sayı"];
const OUTPUTS = ["Yazar", "Çevirir", "Çizer", "Önerir"];
const colY = (n: number, spacing: number, center = 640) =>
  Array.from({ length: n }).map((_, i) => center + (i - (n - 1) / 2) * spacing);

const What: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const q = ease(f, 0, 14) * (1 - ease(f, 40, 52, 0, 1, Easing.in(Easing.cubic)));
  const qScale = interpolate(f, [0, 52], [1.05, 0.96], clamp);
  const header = useSpring(52, 18);
  const X = { inp: 520, h1: 820, h2: 1120, out: 1420 };
  const yi = colY(4, 125);
  const yh = colY(5, 100);
  const yo = colY(4, 125);
  const inAt = (i: number) => ease(f, 58 + i * 6, 74 + i * 6);
  const outAt = (i: number) => useSpringRaw(f, 128 + i * 8);
  const L1 = ease(f, 78, 100);
  const L2 = ease(f, 96, 118);
  const L3 = ease(f, 114, 134);
  const nodesOn = ease(f, 62, 84);
  const grid = ease(f, 50, 72);
  const out = exitOf(f, dur, 14);
  const outScale = interpolate(out, [0, 1], [1.25, 1]);

  const lines: React.ReactNode[] = [];
  const layer = (xa: number, ya: number[], xb: number, yb: number[], t: number, key: string) => {
    ya.forEach((a, i) =>
      yb.forEach((b, j) => {
        const lit = t * (0.25 + 0.75 * random(`${key}${i}${j}`));
        lines.push(
          <line key={`${key}${i}-${j}`} x1={xa} y1={a} x2={xb} y2={b} stroke={C.slate} strokeWidth={2} opacity={0.9 * grid} />,
          <line
            key={`${key}${i}-${j}c`}
            x1={xa}
            y1={a}
            x2={xa + (xb - xa) * t}
            y2={a + (b - a) * t}
            stroke={C.cyan}
            strokeWidth={2}
            opacity={lit * 0.7}
          />
        );
      })
    );
  };
  layer(X.inp, yi, X.h1, yh, L1, "a");
  layer(X.h1, yh, X.h2, yh, L2, "b");
  layer(X.h2, yh, X.out, yo, L3, "c");

  // travelling pulses after the network is lit
  const pulses: React.ReactNode[] = [];
  for (let p = 0; p < 18; p++) {
    const seg = Math.floor(random(`seg${p}`) * 3);
    const xs = [X.inp, X.h1, X.h2, X.out];
    const ya = [yi, yh, yh][seg];
    const yb = [yh, yh, yo][seg];
    const a = ya[Math.floor(random(`pa${p}`) * ya.length)];
    const b = yb[Math.floor(random(`pb${p}`) * yb.length)];
    const period = 28;
    const t = ((f - 120 + random(`ph${p}`) * period) % period) / period;
    if (f < 120) continue;
    pulses.push(
      <circle
        key={`p${p}`}
        cx={xs[seg] + (xs[seg + 1] - xs[seg]) * t}
        cy={a + (b - a) * t}
        r={5}
        fill={C.cyan}
        opacity={Math.sin(t * Math.PI)}
      />
    );
  }

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: q, transform: `scale(${qScale})` }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 110, color: C.paper, textAlign: "center", lineHeight: 1.1 }}>
          Peki yapay zekâ
          <br />
          <span style={{ color: C.cyan }}>nedir?</span>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: out, transform: `scale(${outScale})` }}>
        <div
          style={{
            position: "absolute",
            top: 110,
            width: "100%",
            textAlign: "center",
            opacity: header,
            transform: `translateY(${(1 - header) * -30}px)`,
          }}
        >
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 66, color: C.paper }}>
            Veriden <span style={{ color: C.cyan }}>örüntü öğrenen</span> yazılım.
          </div>
        </div>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {lines}
          {pulses}
          {[...yh.map((y) => [X.h1, y]), ...yh.map((y) => [X.h2, y])].map(([x, y], k) => (
            <circle key={`h${k}`} cx={x} cy={y} r={14 * nodesOn} fill={C.ink} stroke={C.cyan} strokeWidth={3} />
          ))}
          {yi.map((y, i) => (
            <circle key={`i${i}`} cx={X.inp} cy={y} r={12 * inAt(i)} fill={C.paper} />
          ))}
          {yo.map((y, i) => (
            <circle key={`o${i}`} cx={X.out} cy={y} r={16 * outAt(i)} fill={C.amber} />
          ))}
        </svg>
        {yi.map((y, i) => (
          <div
            key={`il${i}`}
            style={{
              position: "absolute",
              top: y - 26,
              right: 1920 - X.inp + 34,
              fontFamily: MONO,
              fontSize: 40,
              color: C.paper,
              opacity: inAt(i),
              transform: `translateX(${(1 - inAt(i)) * -30}px)`,
            }}
          >
            {INPUTS[i]}
          </div>
        ))}
        {yo.map((y, i) => (
          <div
            key={`ol${i}`}
            style={{
              position: "absolute",
              top: y - 34,
              left: X.out + 40,
              fontFamily: DISPLAY,
              fontWeight: 800,
              fontSize: 52,
              color: C.amber,
              opacity: Math.min(1, outAt(i) * 1.3),
              transform: `translateX(${(1 - outAt(i)) * 40}px)`,
            }}
          >
            {OUTPUTS[i]}
          </div>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// spring without hooks (safe inside loops/callbacks)
function useSpringRaw(f: number, delay: number) {
  return spring({ frame: f - delay, fps: FPS, config: { damping: 12, mass: 0.7, stiffness: 150 } });
}

// ── Scene 5: Myth / reality split ─────────────────────────────────────────
const Myth: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const left = useSpringRaw(f, 0);
  const strike = ease(f, 26, 40, 0, 1, Easing.inOut(Easing.quad));
  const dim = interpolate(strike, [0, 1], [1, 0.35]);
  const right = useSpringRaw(f, 44);
  const sub = ease(f, 62, 80);
  const wipe = interpolate(f, [dur - 12, dur], [0, 100], { ...clamp, easing: Easing.in(Easing.cubic) });
  return (
    <AbsoluteFill style={{ clipPath: `inset(0 0 ${wipe}% 0)` }}>
      <div style={{ position: "absolute", left: 960, top: 230, width: 3, height: 620, background: C.slate, opacity: right }} />
      <div
        style={{
          position: "absolute",
          left: 150,
          top: 380,
          width: 700,
          opacity: left,
          transform: `translateY(${(1 - left) * 40}px)`,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 6, color: C.mute }}>YANLIŞ</div>
        <div style={{ position: "relative", display: "inline-block", marginTop: 16 }}>
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, color: C.paper, opacity: dim }}>Düşünür.</div>
          <div
            style={{
              position: "absolute",
              left: -10,
              top: "52%",
              height: 12,
              width: `${strike * 104}%`,
              background: C.amber,
              borderRadius: 6,
              transform: "rotate(-4deg)",
            }}
          />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 1040,
          top: 380,
          width: 760,
          opacity: Math.min(1, right * 1.3),
          transform: `translateX(${(1 - right) * 60}px)`,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 6, color: C.cyan }}>DOĞRU</div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 112, color: C.cyan, marginTop: 16 }}>
          Tahmin eder.
        </div>
        <div style={{ fontFamily: BODY, fontSize: 40, color: C.paper, opacity: sub, marginTop: 24, lineHeight: 1.35 }}>
          Milyonlarca örnekten
          <br />
          en olası cevabı bulur.
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ── Scene 6: Close — echo of the signature ────────────────────────────────
const Close: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = (i: number) => spring({ frame: f - i * 1.5, fps, config: { damping: 16 } });
  const litAt = (i: number) => (LIT.includes(i) ? ease(f, 14 + LIT.indexOf(i) * 5, 24 + LIT.indexOf(i) * 5) : 0);
  const title = useSpringRaw(f, 18);
  const four = useSpringRaw(f, 34);
  const fade = interpolate(f, [dur - 14, dur], [1, 0], clamp);
  const size = 0.6;
  const gap = 26;
  const rowW = 10 * 80 * size + 9 * gap;
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <div style={{ position: "absolute", top: 210, left: (1920 - rowW) / 2 }}>
        <PeopleRow litAt={litAt} rise={rise} size={size} gap={gap} />
      </div>
      <div
        style={{
          position: "absolute",
          top: 470,
          width: "100%",
          textAlign: "center",
          opacity: title,
          transform: `translateY(${(1 - title) * 40}px)`,
        }}
      >
        <div style={{ fontFamily: DISPLAY, fontWeight: 900, fontSize: 118, color: C.paper, lineHeight: 1.12 }}>
          Sen o{" "}
          <span
            style={{
              display: "inline-block",
              color: C.amber,
              transform: `scale(${interpolate(four, [0, 1], [0.4, 1])})`,
              textShadow: `0 0 40px rgba(255,181,71,0.6)`,
            }}
          >
            4
          </span>{" "}
          kişiden
          <br />
          biri misin?
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ── Root scene ────────────────────────────────────────────────────────────
export interface SceneProps {}

export const Scene: React.FC<SceneProps> = () => (
  <AbsoluteFill style={{ background: C.ink }}>
    <Backdrop />
    <Sequence from={S.hook.from} durationInFrames={S.hook.dur}>
      <Hook dur={S.hook.dur} />
    </Sequence>
    <Sequence from={S.data.from} durationInFrames={S.data.dur}>
      <Data dur={S.data.dur} />
    </Sequence>
    <Sequence from={S.people.from} durationInFrames={S.people.dur}>
      <People dur={S.people.dur} />
    </Sequence>
    <Sequence from={S.what.from} durationInFrames={S.what.dur}>
      <What dur={S.what.dur} />
    </Sequence>
    <Sequence from={S.myth.from} durationInFrames={S.myth.dur}>
      <Myth dur={S.myth.dur} />
    </Sequence>
    <Sequence from={S.close.from} durationInFrames={S.close.dur}>
      <Close dur={S.close.dur} />
    </Sequence>
  </AbsoluteFill>
);

export const calculateMetadata: CalculateMetadataFunction<SceneProps> = async () => ({
  durationInFrames: TOTAL,
  fps: FPS,
  width: 1920,
  height: 1080,
});
