"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Rubik_Wet_Paint } from "next/font/google";
import Lenis from "lenis";

const neonFont = Rubik_Wet_Paint({ subsets: ["latin"], weight: "400" });

/* ------------------------------------------------------------------ */
/*  THEME — styles the 3 elements: NAV BAR, TITLE, TIMER               */
/* ------------------------------------------------------------------ */
type NavTheme = {
  accent: string; // "r,g,b" glow colour
  trim: string; // "r,g,b" ornament / edge colour
  rodHi: string; // metal highlight (hex)
  rodMid: string; // metal body (hex)
  rodLo: string; // metal shadow (hex)
  paperTop: string; // scroll body, darker edge (hex)
  paperMid: string; // scroll body, lighter centre (hex)
};

type Theme = {
  label: string;
  font: string;
  // title
  titleColor: string;
  titleStyle: CSSProperties;
  titleGlow: string; // halo behind title/timer/nav ("" = none)
  titleGlow2: string;
  // timer
  timerNumStyle: CSSProperties;
  timerLabelStyle: CSSProperties;
  timerText: string;
  colon: string;
  // nav bar
  nav: NavTheme;
  navText: string;
  navStyle: CSSProperties;
  crestImg: string;
  // misc
  progress: string;
};

const THEME: Theme = {
  label: "Neon",
  font: neonFont.className,
  titleColor: "text-[#eef6f9]",
  titleStyle: {
    WebkitTextStroke: "2px rgba(7, 23, 38, 0.92)",
    textShadow:
      "0 0 18px rgba(45, 212, 191, 0.6), 0 0 40px rgba(34, 211, 238, 0.35), 0 8px 18px rgba(0, 0, 0, 0.95)",
  },
  titleGlow: "bg-teal-400/20 blur-3xl",
  titleGlow2: "bg-cyan-300/15 blur-xl",
  timerNumStyle: {
    WebkitTextStroke: "2px rgba(7, 23, 38, 0.92)",
    textShadow:
      "0 0 18px rgba(45, 212, 191, 0.6), 0 0 40px rgba(34, 211, 238, 0.35), 0 8px 18px rgba(0, 0, 0, 0.95)",
  },
  timerLabelStyle: {
    WebkitTextStroke: "1px rgba(7, 23, 38, 0.92)",
    textShadow: "0 0 14px rgba(45, 212, 191, 0.55), 0 4px 12px rgba(0, 0, 0, 0.95)",
  },
  timerText: "text-[#eef6f9]",
  colon: "bg-[#eef6f9] shadow-[0_0_12px_rgba(45,212,191,0.85)]",
  crestImg: "invert brightness-200 drop-shadow-[0_0_10px_rgba(45,212,191,0.9)]",
  navText: "text-[#eef6f9] hover:text-cyan-200",
  navStyle: {
    WebkitTextStroke: "1.4px rgba(7, 23, 38, 0.92)",
    textShadow:
      "0 0 18px rgba(45, 212, 191, 0.7), 0 0 36px rgba(34, 211, 238, 0.4), 0 5px 14px rgba(0, 0, 0, 0.95)",
  },
  nav: {
    accent: "45,212,191",
    trim: "103,232,249",
    rodHi: "#a6edf7",
    rodMid: "#2a7a94",
    rodLo: "#06131c",
    paperTop: "#061622",
    paperMid: "#0e3247",
  },
  progress: "bg-gradient-to-r from-cyan-400/70 via-amber-200/80 to-cyan-400/70",
};

const TITLE = "RECSTASY";
const LOGO_SRC = "/gymkhana_black.svg";
const NAV_ITEMS = [
  { label: "HOME", href: "#home" },
  { label: "ABOUT", href: "#about" },
  { label: "EVENT", href: "#event" },
  { label: "SPONSER", href: "#sponsor" },
  { label: "CONTACT", href: "#contact" },
];

const FRAME_COUNT = 218;
const REVEAL_FRAME = FRAME_COUNT - 1;
const SMOOTHNESS = 11;
const SCROLL_HEIGHT = "h-[650vh]";
const LETTER_STAGGER_MS = 95;
const LETTER_ANIM_MS = 300;
const TIMER_DELAY_MS = 400;
const NAV_GAP_BELOW_TITLE = 12;
// Update when your final event start date/time is set
const TARGET_TIMESTAMP = new Date("2026-12-25T00:00:00").getTime();

const INITIAL_PARTS = {
  days: "00",
  hours: "00",
  mins: "00",
};

function getCountdownParts(targetMs: number) {
  const diff = Math.max(0, targetMs - Date.now());
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    mins: String(mins).padStart(2, "0"),
  };
}

/* ---------------- TIMER: metal-framed glass plaques ---------------- */
function TimerStyles() {
  return (
    <style>{`
      @keyframes timer-tick {
        0% { transform: translateY(-35%) scale(0.96); opacity: 0; filter: blur(2px); }
        100% { transform: translateY(0) scale(1); opacity: 1; filter: blur(0); }
      }
      @keyframes timer-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
      @media (prefers-reduced-motion: reduce) { .timer-anim { animation: none !important; } }
    `}</style>
  );
}

function TimerPlaque({ value, label, t }: { value: string; label: string; t: Theme }) {
  const n = t.nav;
  return (
    <div className="flex flex-col items-center">
      {/* metal bezel */}
      <div
        className="rounded-xl p-[2px]"
        style={{
          background: `linear-gradient(145deg, ${n.rodHi}, ${n.rodMid} 40%, ${n.rodLo} 70%, ${n.rodMid})`,
          boxShadow: `0 10px 24px rgba(0,0,0,0.7), 0 0 22px rgba(${n.accent},0.35)`,
        }}
      >
        {/* glass face */}
        <div
          className="relative flex min-w-[3.1rem] items-center justify-center overflow-hidden rounded-[10px] px-2 py-1.5 sm:min-w-[4.8rem] sm:px-3 sm:py-3 md:min-w-[5.6rem]"
          style={{
            background: `radial-gradient(ellipse at 50% 40%, rgba(${n.accent},0.22), transparent 70%), linear-gradient(180deg, ${n.paperTop}, ${n.paperMid} 55%, ${n.paperTop})`,
            boxShadow: `inset 0 4px 10px rgba(0,0,0,0.8), inset 0 0 18px rgba(${n.accent},0.2)`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-35 mix-blend-overlay"
            style={{ backgroundImage: NOISE }}
          />
          {/* glass reflection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
            style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.14), transparent)" }}
          />
          {/* flip-clock seam */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-px"
            style={{ background: "rgba(0,0,0,0.65)", boxShadow: "0 1px 0 rgba(255,255,255,0.08)" }}
          />
          {/* rivets */}
          {["left-1 top-1", "right-1 top-1", "left-1 bottom-1", "right-1 bottom-1"].map((pos) => (
            <span
              key={pos}
              aria-hidden="true"
              className={`absolute h-[3px] w-[3px] rounded-full ${pos}`}
              style={{ background: `rgb(${n.trim})`, opacity: 0.7 }}
            />
          ))}
          <span
            key={value}
            style={{ ...t.timerNumStyle, animation: "timer-tick 0.45s cubic-bezier(0.2,0.8,0.2,1)" }}
            className={`${t.font} timer-anim relative inline-block min-h-[1em] min-w-[2ch] select-none text-center tabular-nums text-xl leading-none tracking-[0.04em] sm:text-4xl md:text-5xl ${t.timerText}`}
          >
            {value || "00"}
          </span>
        </div>
      </div>
      <span
        style={t.timerLabelStyle}
        className={`${t.font} mt-1.5 sm:mt-2 select-none text-[10px] uppercase tracking-[0.22em] sm:text-xs ${t.timerText}`}
      >
        {label}
      </span>
    </div>
  );
}

function ColonPair({ t }: { t: Theme }) {
  return (
    <span
      aria-hidden="true"
      className="flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 -translate-y-3 sm:-translate-y-4 select-none"
    >
      <span className={`h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ${t.colon}`} />
      <span className={`h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ${t.colon}`} />
    </span>
  );
}

/* ---------------- NAV: realistic hanging scroll ---------------- */
const NOISE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

function NavStyles() {
  return (
    <style>{`
      @keyframes nav-spin { to { transform: rotate(360deg); } }
      @keyframes nav-sheen { 0% { transform: translateY(-120%); } 60%, 100% { transform: translateY(420%); } }
      @keyframes nav-breathe { 0%, 100% { opacity: 0.45; } 50% { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .nav-anim { animation: none !important; } }
    `}</style>
  );
}

function ScrollRoller({
  onClick,
  title,
  t,
  isBottom = false,
}: {
  onClick: () => void;
  title: string;
  t: Theme;
  isBottom?: boolean;
}) {
  const n = t.nav;
  const rod = `linear-gradient(180deg, ${n.rodLo} 0%, ${n.rodMid} 22%, ${n.rodHi} 42%, ${n.rodMid} 66%, ${n.rodLo} 100%)`;
  const ball = `radial-gradient(circle at 35% 30%, ${n.rodHi} 0%, ${n.rodMid} 45%, ${n.rodLo} 100%)`;
  const collar = `linear-gradient(90deg, ${n.rodLo}, ${n.rodHi}, ${n.rodLo})`;
  const finial: CSSProperties = {
    background: ball,
    border: `1px solid rgba(${n.trim},0.8)`,
    boxShadow: `0 0 14px rgba(${n.accent},0.55), 0 3px 6px rgba(0,0,0,0.7), inset 0 1px 1px rgba(255,255,255,0.4)`,
  };
  const collarStyle: CSSProperties = { background: collar, border: `1px solid rgba(${n.trim},0.55)` };

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="group relative z-20 flex h-5 w-40 shrink-0 cursor-pointer items-center justify-center transition-transform active:scale-[0.98] sm:h-6 sm:w-64"
    >
      {/* cylinder */}
      <span
        className="absolute inset-x-2.5 h-2.5 rounded-full sm:inset-x-3 sm:h-3.5"
        style={{
          background: rod,
          boxShadow: `0 ${isBottom ? 10 : 6}px 16px rgba(0,0,0,0.65), 0 0 16px rgba(${n.accent},0.35), inset 0 1px 0 rgba(255,255,255,0.35)`,
        }}
      />
      {/* collars */}
      <span className="absolute left-[22px] h-4 w-1.5 rounded-[2px] sm:left-[30px] sm:h-[18px]" style={collarStyle} />
      <span className="absolute right-[22px] h-4 w-1.5 rounded-[2px] sm:right-[30px] sm:h-[18px]" style={collarStyle} />
      {/* centre gem */}
      <span
        className="absolute h-2 w-2 rotate-45 transition-all duration-300 group-hover:scale-125 group-hover:brightness-150"
        style={{
          background: `rgb(${n.accent})`,
          border: `1px solid rgba(${n.trim},0.9)`,
          boxShadow: `0 0 10px rgba(${n.accent},0.9)`,
        }}
      />
      {/* finials */}
      <span
        className="absolute left-0 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-[filter] group-hover:brightness-125 sm:h-6 sm:w-6"
        style={finial}
      />
      <span
        className="absolute right-0 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full transition-[filter] group-hover:brightness-125 sm:h-6 sm:w-6"
        style={finial}
      />
    </button>
  );
}

function OrnateDivider({ id, n }: { id: string; n: NavTheme }) {
  const c = `rgb(${n.trim})`;
  return (
    <svg aria-hidden="true" viewBox="0 0 160 16" className="h-3 w-24 overflow-visible sm:h-4 sm:w-40">
      <defs>
        <linearGradient id={`${id}-l`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={c} stopOpacity="0" />
          <stop offset="1" stopColor={c} stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={`${id}-r`} x1="1" x2="0" y1="0" y2="0">
          <stop offset="0" stopColor={c} stopOpacity="0" />
          <stop offset="1" stopColor={c} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <path d="M2 8 H60" stroke={`url(#${id}-l)`} strokeWidth="1" />
      <path d="M158 8 H100" stroke={`url(#${id}-r)`} strokeWidth="1" />
      <path d="M62 8 q6 -6 12 0 M98 8 q-6 -6 -12 0" fill="none" stroke={c} strokeOpacity="0.75" strokeWidth="1" />
      <rect
        x="76"
        y="4"
        width="8"
        height="8"
        transform="rotate(45 80 8)"
        fill={`rgb(${n.accent})`}
        stroke={c}
        strokeWidth="1"
        style={{ filter: `drop-shadow(0 0 4px rgba(${n.accent},0.9))` }}
      />
      <circle cx="62" cy="8" r="1.4" fill={c} />
      <circle cx="98" cy="8" r="1.4" fill={c} />
    </svg>
  );
}

function Corner({ className, n }: { className: string; n: NavTheme }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className={`absolute h-4 w-4 ${className}`}>
      <path d="M1 15 V4 Q1 1 4 1 H15" stroke={`rgb(${n.trim})`} strokeOpacity="0.85" strokeWidth="1.2" />
      <circle cx="4.2" cy="4.2" r="1.1" fill={`rgb(${n.trim})`} />
    </svg>
  );
}

function NavRune() {
  return (
    <span
      aria-hidden="true"
      className="h-1 w-1 rotate-45 border border-[color:rgba(var(--nav-trim),0.6)] transition-all duration-300 group-hover:scale-125 group-hover:border-[color:rgb(var(--nav-accent))] group-hover:bg-[rgb(var(--nav-accent))] group-hover:shadow-[0_0_10px_rgba(var(--nav-accent),0.95)] sm:h-1.5 sm:w-1.5"
    />
  );
}

export default function HomeScrollReveal() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const titleContainerRef = useRef<HTMLDivElement>(null);

  const t = THEME;

  const [revealed, setRevealed] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [showTimer, setShowTimer] = useState(false);
  const [showMakimono, setShowMakimono] = useState(false);
  const [scrollOpen, setScrollOpen] = useState(true);
  const [scrollTopPx, setScrollTopPx] = useState<number>(185);
  const [parts, setParts] = useState(INITIAL_PARTS);

  const syncScrollTopBelowTitle = () => {
    const titleEl = titleContainerRef.current;
    if (!titleEl) return;
    const rect = titleEl.getBoundingClientRect();
    if (rect.bottom > 0) {
      setScrollTopPx(Math.round(rect.bottom + NAV_GAP_BELOW_TITLE));
    }
  };

  useEffect(() => {
    if (!revealed) return;
    const raf = requestAnimationFrame(syncScrollTopBelowTitle);
    window.addEventListener("resize", syncScrollTopBelowTitle, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", syncScrollTopBelowTitle);
    };
  }, [revealed, visibleCount]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    if (href === "#home") {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(0, { duration: 1.35 });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    const target = document.querySelector(href);
    if (target) {
      if (lenisRef.current) {
        lenisRef.current.scrollTo(target as HTMLElement, { duration: 1.25 });
      } else {
        target.scrollIntoView({ behavior: "smooth" });
      }
    } else if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { duration: 1.35 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  useEffect(() => {
    setParts({ ...INITIAL_PARTS, ...getCountdownParts(TARGET_TIMESTAMP) });
    const interval = window.setInterval(() => {
      setParts({ ...INITIAL_PARTS, ...getCountdownParts(TARGET_TIMESTAMP) });
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!revealed) {
      setVisibleCount(0);
      setShowTimer(false);
      setShowMakimono(false);
      setScrollOpen(true);
      return;
    }

    let count = 0;
    let timerTimeout: number | undefined;
    let navTimeout: number | undefined;

    const interval = window.setInterval(() => {
      count += 1;
      setVisibleCount(count);
      if (count >= TITLE.length) {
        window.clearInterval(interval);
        timerTimeout = window.setTimeout(() => {
          setShowTimer(true);
        }, LETTER_ANIM_MS);
        navTimeout = window.setTimeout(() => {
          syncScrollTopBelowTitle();
          setShowMakimono(true);
          setScrollOpen(true);
        }, LETTER_ANIM_MS + TIMER_DELAY_MS);
      }
    }, LETTER_STAGGER_MS);

    return () => {
      window.clearInterval(interval);
      if (timerTimeout) window.clearTimeout(timerTimeout);
      if (navTimeout) window.clearTimeout(navTimeout);
    };
  }, [revealed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;

    const frames: (ImageBitmap | HTMLImageElement | null)[] = new Array(FRAME_COUNT).fill(null);
    const loading = new Set<number>();

    let targetFrame = 0;
    let currentFrame = 0;
    let lastDrawnIndex = -1;
    let scrollable = 1;
    let lastTime = performance.now();
    let isMounted = true;
    let rafId = 0;

    const frameUrl = (index: number) =>
      `/frames/frame_${String(index + 1).padStart(4, "0")}.webp`;

    const measureScrollBounds = () => {
      const el = containerRef.current;
      if (!el) return;
      scrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
    };

    const drawFrame = (index: number) => {
      const clamped = Math.max(0, Math.min(FRAME_COUNT - 1, index));
      if (clamped === lastDrawnIndex) return;

      let frame = frames[clamped];
      if (!frame) {
        for (let offset = 1; offset <= 25; offset++) {
          if (frames[clamped - offset]) {
            frame = frames[clamped - offset];
            break;
          }
          if (frames[clamped + offset]) {
            frame = frames[clamped + offset];
            break;
          }
        }
      }
      if (!frame) return;

      const isBitmap = typeof ImageBitmap !== "undefined" && frame instanceof ImageBitmap;
      const w = isBitmap ? frame.width : (frame as HTMLImageElement).naturalWidth;
      const h = isBitmap ? frame.height : (frame as HTMLImageElement).naturalHeight;
      if (!w || !h) return;

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.drawImage(frame, 0, 0, w, h);
      lastDrawnIndex = clamped;
    };

    const loadFrame = async (index: number) => {
      if (index < 0 || index >= FRAME_COUNT) return;
      if (frames[index] || loading.has(index)) return;
      loading.add(index);

      const img = new Image();
      img.decoding = "async";
      img.src = frameUrl(index);

      img.onload = async () => {
        loading.delete(index);
        if (!isMounted) return;
        try {
          const bitmap = await createImageBitmap(img);
          if (!isMounted) {
            bitmap.close();
            return;
          }
          frames[index] = bitmap;
        } catch {
          frames[index] = img;
        }

        if (index === 0 && lastDrawnIndex === -1) {
          drawFrame(0);
        }
      };

      img.onerror = () => {
        loading.delete(index);
      };
    };

    loadFrame(0).then(() => {
      for (let i = 1; i < FRAME_COUNT; i++) {
        loadFrame(i);
      }
    });

    const updateTargetFromScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const progress = Math.min(Math.max(-rect.top / scrollable, 0), 1);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }

      targetFrame = progress * (FRAME_COUNT - 1);
    };

    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", updateTargetFromScroll);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      lenis.raf(now);

      const factor = 1 - Math.exp(-SMOOTHNESS * dt);
      currentFrame += (targetFrame - currentFrame) * factor;

      if (Math.abs(targetFrame - currentFrame) < 0.025) {
        currentFrame = targetFrame;
      }

      const rounded = Math.round(currentFrame);
      drawFrame(rounded);

      const reachedEnd = rounded >= REVEAL_FRAME;
      setRevealed((prev) => (prev !== reachedEnd ? reachedEnd : prev));

      rafId = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      measureScrollBounds();
      updateTargetFromScroll();
      syncScrollTopBelowTitle();
    };

    measureScrollBounds();
    updateTargetFromScroll();
    window.addEventListener("resize", handleResize, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      isMounted = false;
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
      frames.forEach((f) => {
        if (f && "close" in f) f.close();
      });
    };
  }, []);

  const isExpanded = showMakimono && scrollOpen;
  const timerCells = [
    { value: parts.days, label: "DAYS" },
    { value: parts.hours, label: "HOURS" },
    { value: parts.mins, label: "MINS" },
  ];

  return (
    <main id="home" className="relative bg-[#050b14]">
      <div className="fixed top-0 left-0 z-50 h-[2px] w-full bg-white/5 pointer-events-none">
        <div
          ref={progressBarRef}
          className={`h-full w-full origin-left will-change-transform ${t.progress}`}
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Navbar — hanging scroll */}
      <nav
        aria-label="Primary Navigation"
        style={
          {
            top: `${scrollTopPx}px`,
            ["--nav-accent" as string]: t.nav.accent,
            ["--nav-trim" as string]: t.nav.trim,
          } as CSSProperties
        }
        className={`fixed left-3 sm:left-10 z-40 flex flex-col items-center transition-opacity duration-500 ${
          showMakimono ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <NavStyles />
        <div className="relative flex flex-col items-center">
          {t.titleGlow && (
            <div
              aria-hidden="true"
              className={`absolute -inset-x-6 -inset-y-4 rounded-full ${t.titleGlow} transition-all duration-[1600ms] ${
                isExpanded ? "opacity-100 scale-100" : "opacity-0 scale-50"
              }`}
            />
          )}

          <ScrollRoller
            t={t}
            onClick={() => setScrollOpen(true)}
            title={scrollOpen ? "RECSTASY Scroll" : "Unroll scroll"}
          />

          {/* scroll body */}
          <div
            className={`relative z-10 -my-1.5 sm:-my-2 w-36 sm:w-56 overflow-hidden transition-[height,opacity] duration-[1700ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isExpanded ? "h-[245px] sm:h-[420px] opacity-100" : "h-0 opacity-0"
            }`}
            style={{
              background: `radial-gradient(ellipse at 50% 45%, rgba(${t.nav.accent},0.16), transparent 65%), linear-gradient(180deg, ${t.nav.paperTop}, ${t.nav.paperMid} 50%, ${t.nav.paperTop})`,
              boxShadow: `0 22px 44px rgba(0,0,0,0.85), 0 0 34px rgba(${t.nav.accent},0.28), inset 0 0 0 1px rgba(${t.nav.trim},0.4), inset 0 0 36px rgba(${t.nav.accent},0.18)`,
            }}
          >
            {/* grain + aged edges */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-40 mix-blend-overlay"
              style={{ backgroundImage: NOISE }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%), linear-gradient(180deg, rgba(0,0,0,0.6), transparent 8%, transparent 92%, rgba(0,0,0,0.6))",
              }}
            />

            {/* fixed-size content per breakpoint so the scroll reveals rather than squashes */}
            <div className="absolute inset-x-0 top-0 h-[245px] sm:h-[420px]">
              {/* sheen */}
              <div
                aria-hidden="true"
                className="nav-anim pointer-events-none absolute inset-x-0 top-0 h-1/4"
                style={{
                  background: `linear-gradient(180deg, transparent, rgba(${t.nav.accent},0.13), transparent)`,
                  animation: "nav-sheen 7s ease-in-out infinite",
                }}
              />

              {/* frame */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[6px] sm:inset-[7px] border"
                style={{ borderColor: `rgba(${t.nav.trim},0.35)` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[9px] sm:inset-[11px] border"
                style={{ borderColor: `rgba(${t.nav.trim},0.12)` }}
              />
              <Corner n={t.nav} className="left-[5px] top-[5px]" />
              <Corner n={t.nav} className="right-[5px] top-[5px] rotate-90" />
              <Corner n={t.nav} className="bottom-[5px] right-[5px] rotate-180" />
              <Corner n={t.nav} className="bottom-[5px] left-[5px] -rotate-90" />

              {/* edge ticks */}
              {["left-[13px] sm:left-[16px]", "right-[13px] sm:right-[16px]"].map((pos) => (
                <div
                  key={pos}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-7 sm:inset-y-9 w-[2px] opacity-40 ${pos}`}
                  style={{
                    background: `repeating-linear-gradient(180deg, rgb(${t.nav.trim}) 0 2px, transparent 2px 8px)`,
                  }}
                />
              ))}

              <div className="relative flex h-full flex-col items-center justify-between px-4 py-3 sm:px-6 sm:py-7">
                {/* crest medallion */}
                <a
                  href="#home"
                  onClick={(e) => handleNavClick(e, "#home")}
                  style={{ transitionDelay: isExpanded ? "200ms" : "0ms" }}
                  className={`group flex flex-col items-center gap-1 sm:gap-2.5 transition-all duration-600 ${
                    isExpanded ? "opacity-100 scale-100" : "opacity-0 scale-75"
                  }`}
                >
                  <div className="relative flex h-11 w-11 items-center justify-center transition-transform group-hover:scale-105 sm:h-20 sm:w-20">
                    <span
                      aria-hidden="true"
                      className="nav-anim absolute -inset-2 rounded-full blur-md"
                      style={{
                        background: `rgba(${t.nav.accent},0.35)`,
                        animation: "nav-breathe 4s ease-in-out infinite",
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full"
                      style={{
                        background: `conic-gradient(from 210deg, ${t.nav.rodLo}, ${t.nav.rodHi}, ${t.nav.rodMid}, ${t.nav.rodHi}, ${t.nav.rodLo})`,
                        boxShadow: `0 0 26px rgba(${t.nav.accent},0.55), 0 6px 14px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(255,255,255,0.2)`,
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-[4px] sm:inset-[5px] rounded-full"
                      style={{
                        background: `radial-gradient(circle at 50% 35%, rgba(${t.nav.accent},0.45), ${t.nav.paperTop} 70%)`,
                        boxShadow: "inset 0 3px 8px rgba(0,0,0,0.8)",
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="nav-anim absolute inset-[7px] sm:inset-[9px] rounded-full border border-dashed"
                      style={{
                        borderColor: `rgba(${t.nav.trim},0.55)`,
                        animation: "nav-spin 38s linear infinite",
                      }}
                    />
                    {["left-1/2 top-0 -translate-x-1/2 -translate-y-1/2", "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2", "top-1/2 left-0 -translate-x-1/2 -translate-y-1/2", "top-1/2 right-0 translate-x-1/2 -translate-y-1/2"].map((pos) => (
                      <span
                        key={pos}
                        aria-hidden="true"
                        className={`absolute h-1.5 w-1.5 rounded-full ${pos}`}
                        style={{
                          background: `rgb(${t.nav.accent})`,
                          boxShadow: `0 0 8px rgba(${t.nav.accent},0.95)`,
                        }}
                      />
                    ))}
                    <img
                      src={LOGO_SRC}
                      alt="Gymkhana logo"
                      className={`relative z-10 h-6 w-6 object-contain sm:h-10 sm:w-10 ${t.crestImg}`}
                    />
                  </div>
                  <OrnateDivider id="nav-div-top" n={t.nav} />
                </a>

                {/* links */}
                <ul className="flex w-full flex-1 flex-col items-center justify-evenly pb-0.5 pt-0.5 sm:pb-1 sm:pt-1">
                  {NAV_ITEMS.map((item, idx) => (
                    <li
                      key={item.label}
                      style={{ transitionDelay: isExpanded ? `${380 + idx * 140}ms` : "0ms" }}
                      className={`flex w-full flex-col items-center transition-all duration-600 ease-out ${
                        isExpanded
                          ? "opacity-100 translate-y-0 scale-100"
                          : "opacity-0 -translate-y-3 scale-90"
                      }`}
                    >
                      <a
                        href={item.href}
                        onClick={(e) => handleNavClick(e, item.href)}
                        className="group relative flex w-full cursor-pointer items-center justify-center gap-2 py-0.5 sm:gap-3 sm:py-1.5"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 inset-y-0 rounded-sm opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                          style={{
                            background: `linear-gradient(90deg, transparent, rgba(${t.nav.accent},0.2), transparent)`,
                          }}
                        />
                        <NavRune />
                        <span
                          style={t.navStyle}
                          className={`${t.font} relative text-xs tracking-[0.12em] transition-all duration-300 group-hover:tracking-[0.16em] sm:text-xl sm:tracking-[0.14em] sm:group-hover:tracking-[0.18em] ${t.navText}`}
                        >
                          {item.label}
                        </span>
                        <NavRune />
                      </a>
                      {idx < NAV_ITEMS.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="mt-0.5 block h-px w-4/5 sm:mt-1"
                          style={{
                            background: `linear-gradient(90deg, transparent, rgba(${t.nav.trim},0.4), transparent)`,
                          }}
                        />
                      )}
                    </li>
                  ))}
                </ul>

                <div className={`transition-opacity duration-700 ${isExpanded ? "opacity-100" : "opacity-0"}`} style={{ transitionDelay: isExpanded ? "1100ms" : "0ms" }}>
                  <OrnateDivider id="nav-div-bot" n={t.nav} />
                </div>
              </div>
            </div>
          </div>

          <ScrollRoller
            t={t}
            isBottom
            onClick={() => setScrollOpen((prev) => !prev)}
            title={scrollOpen ? "Click to close scroll" : "Click to open scroll"}
          />
        </div>
      </nav>

      <section ref={containerRef} className={`relative ${SCROLL_HEIGHT}`}>
        <div className="sticky top-0 h-screen w-full overflow-hidden">
          <canvas ref={canvasRef} className="h-full w-full object-cover" />

          {/* Timer */}
          <div
            className={`pointer-events-none fixed bottom-4 left-3 sm:bottom-12 sm:left-10 z-30 transition-all duration-500 ease-out ${
              showTimer ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-4 scale-95"
            }`}
          >
            <TimerStyles />
            <div className="relative flex flex-col items-center">
              {t.titleGlow && (
                <div aria-hidden="true" className={`absolute -inset-x-8 -inset-y-6 rounded-full ${t.titleGlow}`} />
              )}
              {t.titleGlow2 && (
                <div aria-hidden="true" className={`absolute -inset-x-5 -inset-y-3 rounded-full ${t.titleGlow2}`} />
              )}

              {/* caption */}
              <div className="relative mb-1.5 flex w-full items-center gap-2 sm:mb-2.5 sm:gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-px flex-1"
                  style={{ background: `linear-gradient(90deg, transparent, rgba(${t.nav.trim},0.7))` }}
                />
                <span
                  style={t.timerLabelStyle}
                  className={`${t.font} select-none text-[10px] tracking-[0.28em] sm:text-xs sm:tracking-[0.32em] ${t.timerText}`}
                >
                  COUNTDOWN
                </span>
                <span
                  aria-hidden="true"
                  className="h-px flex-1"
                  style={{ background: `linear-gradient(270deg, transparent, rgba(${t.nav.trim},0.7))` }}
                />
              </div>

              <div className="relative flex items-start gap-1.5 sm:gap-3">
                {timerCells.map((cell, i) => (
                  <div key={cell.label} className="flex items-start gap-1.5 sm:gap-3">
                    {i > 0 && (
                      <div className="timer-anim flex h-full items-center pt-2.5 sm:pt-5" style={{ animation: "timer-blink 1s steps(1) infinite" }}>
                        <ColonPair t={t} />
                      </div>
                    )}
                    <TimerPlaque value={cell.value} label={cell.label} t={t} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Title */}
          <div
            ref={titleContainerRef}
            className={`pointer-events-none fixed inset-x-0 top-8 sm:top-14 z-30 flex justify-center px-4 transition-opacity duration-500 ${
              revealed ? "opacity-100" : "opacity-0"
            }`}
          >
            <div className="relative flex items-center justify-center">
              {t.titleGlow && (
                <div
                  aria-hidden="true"
                  className={`absolute -inset-x-12 -inset-y-7 rounded-full ${t.titleGlow} transition-all duration-700 ${
                    revealed ? "scale-100 opacity-100" : "scale-75 opacity-0"
                  }`}
                />
              )}
              {t.titleGlow2 && (
                <div
                  aria-hidden="true"
                  className={`absolute -inset-x-7 -inset-y-4 rounded-full ${t.titleGlow2} transition-all duration-700 ${
                    revealed ? "scale-100 opacity-100" : "scale-75 opacity-0"
                  }`}
                />
              )}

              <h1
                aria-label={TITLE}
                className={`${t.font} relative select-none text-center font-black text-5xl sm:text-8xl md:text-[7.5rem] leading-none tracking-[0.14em] ${t.titleColor}`}
              >
                {TITLE.split("").map((char, idx) => {
                  const isShown = idx < visibleCount;
                  return (
                    <span
                      key={`${char}-${idx}`}
                      style={t.titleStyle}
                      className={`inline-block transition-all duration-300 ease-out ${
                        isShown ? "opacity-100 translate-y-0 scale-100" : "opacity-0 -translate-y-5 scale-75"
                      }`}
                    >
                      {char}
                    </span>
                  );
                })}
              </h1>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
