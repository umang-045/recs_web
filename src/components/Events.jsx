"use client";
import React, { useEffect, useRef, useState } from "react";

/*
  Events: a walk-in corridor.
  Scrolling moves the camera forward through a dark gallery. Each event hangs
  on a wall further down the hall, emerges from fog as you approach, and
  breaks apart (displacement dissolve) as you walk past it.
  A lantern follows the cursor, a liquid colour field shifts with depth,
  and embers speed up with your scroll.
*/

const EVENTS = [
  {
    title: "Hexed Hackathon",
    date: "12 Feb 2027, 10:00",
    desc: "Twenty four hours to build something that should not work and does. Hardware or software, one problem statement revealed at the start.",
    meta: "Main Auditorium. Teams of 3 to 4. Prize pool Rs 50,000.",
    a: "#7a3fd1",
    b: "#f0a64a",
  },
  {
    title: "Cipher Crypt",
    date: "12 Feb 2027, 15:30",
    desc: "A capture-the-flag run through locked doors, broken ciphers and a server that answers only in riddles.",
    meta: "Computer Centre. Solo or pairs. Prize pool Rs 20,000.",
    a: "#38e0c0",
    b: "#4b1a7a",
  },
  {
    title: "Iron Circle",
    date: "13 Feb 2027, 11:00",
    desc: "Combat robots, a bolted-down arena and a weight limit of 8 kg. Last machine still moving takes the round.",
    meta: "Workshop Ground. Teams of up to 5. Prize pool Rs 45,000.",
    a: "#e5533d",
    b: "#f0a64a",
  },
  {
    title: "Solder & Spell",
    date: "13 Feb 2027, 14:00",
    desc: "Given a bag of parts and a faulty schematic, debug the circuit before the timer runs out. Fastest working board wins.",
    meta: "Electronics Lab 2. Teams of 2. Prize pool Rs 15,000.",
    a: "#f0a64a",
    b: "#2a1043",
  },
  {
    title: "Oracle Quiz",
    date: "14 Feb 2027, 10:30",
    desc: "A technology and folklore quiz in three rounds, ending with a visual round where the answers are hidden in plain sight.",
    meta: "Seminar Hall. Teams of 3. Prize pool Rs 12,000.",
    a: "#9b6bff",
    b: "#38e0c0",
  },
  {
    title: "Lantern Night",
    date: "14 Feb 2027, 18:00",
    desc: "Live bands, a fire act and an open mic under strings of lanterns. Bring a friend who has never heard your band.",
    meta: "Central Lawn. Open to all. Entry free with college ID.",
    a: "#f0a64a",
    b: "#e5533d",
  },
  {
    title: "Masquerade",
    date: "15 Feb 2027, 19:30",
    desc: "The closing night. Masks stay on until midnight, when the winners of every event are announced and the doors open.",
    meta: "Open Air Theatre. Entry by registration.",
    a: "#7a3fd1",
    b: "#38e0c0",
  },
];

const N = EVENTS.length;
const GAP = 1000; // distance between plates along the corridor
const START = 2200; // distance of the first plate from the camera
const TRAVEL = START + (N - 1) * GAP + 500;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function Plate({ ev }) {
  return (
    <article className="rx-plate">
      <div
        className="rx-art"
        style={{
          background: `radial-gradient(circle at 68% 24%, ${ev.b}, transparent 52%), conic-gradient(from 140deg at 30% 78%, ${ev.a}, #120720, ${ev.b}, #120720, ${ev.a})`,
        }}
      />
      <div className="rx-body">
        <p className="rx-date">{ev.date}</p>
        <h3 className="rx-title">{ev.title}</h3>
        <p className="rx-desc">{ev.desc}</p>
        <p className="rx-meta">{ev.meta}</p>
        <a className="rx-reg" href="#register">
          Register for {ev.title}
        </a>
      </div>
    </article>
  );
}

export default function Events() {
  const [reduced, setReduced] = useState(false);
  const [active, setActive] = useState(-1);

  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const floorRef = useRef(null);
  const introRef = useRef(null);
  const canvasRef = useRef(null);
  const dispRef = useRef(null);
  const itemRefs = useRef([]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const h = (e) => setReduced(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const section = sectionRef.current;
    const stage = stageRef.current;
    const world = worldRef.current;
    const floor = floorRef.current;
    const intro = introRef.current;
    const canvas = canvasRef.current;
    const disp = dispRef.current;
    const ctx = canvas.getContext("2d");

    let W = 0,
      H = 0,
      dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = stage.clientWidth;
      H = stage.clientHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const embers = Array.from({ length: 80 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.7 + 0.4,
      s: Math.random() * 0.00025 + 0.00008,
      p: Math.random() * 6.28,
    }));

    const onMove = (e) => {
      const r = stage.getBoundingClientRect();
      stage.style.setProperty("--mx", e.clientX - r.left + "px");
      stage.style.setProperty("--my", e.clientY - r.top + "px");
    };
    stage.addEventListener("pointermove", onMove);

    let cur = 0,
      last = 0,
      lastActive = -2,
      raf = 0,
      t0 = performance.now();

    const frame = (now) => {
      const dt = Math.min(now - t0, 50);
      t0 = now;

      const r = section.getBoundingClientRect();
      const range = Math.max(1, r.height - window.innerHeight);
      const target = clamp(-r.top / range, 0, 1) * TRAVEL;
      cur += (target - cur) * 0.085;
      const vel = cur - last;
      last = cur;

      world.style.transform = `translateZ(${cur}px)`;
      floor.style.backgroundPosition = `0 ${cur}px, 0 0`;
      stage.style.setProperty("--hue", (cur / TRAVEL) * 80 + "deg");
      intro.style.opacity = clamp(1 - cur / 1100, 0, 1);
      intro.style.transform = `translate3d(0, ${cur * -0.05}px, 0)`;

      let best = -1,
        bestD = Infinity,
        dissolveScale = 0;

      itemRefs.current.forEach((node, i) => {
        if (!node) return;
        const z = -(START + i * GAP) + cur;
        const fog = clamp((z + 2700) / 1000, 0, 1);
        const d = clamp((z + 150) / 450, 0, 1);
        const op = fog * (1 - d * d);

        if (op < 0.01) {
          node.style.visibility = "hidden";
          return;
        }
        node.style.visibility = "visible";
        node.style.opacity = op;
        node.style.pointerEvents = op > 0.7 ? "auto" : "none";

        if (d > 0) {
          dissolveScale = d * 200;
          node.style.filter = `url(#recs-dis) blur(${d * 5}px)`;
        } else {
          const near = clamp(1 - Math.abs(z + 300) / 1500, 0, 1);
          node.style.filter = `brightness(${0.4 + 0.6 * near})`;
        }

        const dist = Math.abs(z + 300);
        if (dist < bestD) {
          bestD = dist;
          best = i;
        }
      });

      disp.setAttribute("scale", dissolveScale.toFixed(1));
      const a = cur > 900 ? best : -1;
      if (a !== lastActive) {
        lastActive = a;
        setActive(a);
      }

      // embers
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const boost = 1 + Math.min(Math.abs(vel) * 0.35, 14);
      for (const e of embers) {
        e.y -= e.s * dt * boost;
        e.p += dt * 0.0012;
        if (e.y < -0.02) {
          e.y = 1.02;
          e.x = Math.random();
        }
        const x = (e.x + Math.sin(e.p) * 0.015) * W;
        const y = e.y * H;
        const len = Math.min(Math.abs(vel) * 0.6, 22);
        const g = ctx.createRadialGradient(x, y, 0, x, y, e.r * 4);
        g.addColorStop(0, "rgba(255,196,110,.9)");
        g.addColorStop(1, "rgba(255,150,60,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - e.r * 4, y - e.r * 4 - len, e.r * 8, e.r * 8 + len);
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      stage.removeEventListener("pointermove", onMove);
    };
  }, [reduced]);

  // wall placement is done in CSS through custom properties so it can respond to width
  const style = (
    <style>{`
@import url("https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,400..700,0..100,0..1;1,9..144,400..600,0..100,0..1&family=Instrument+Sans:wght@400;500;600&display=swap");

.rx {
  --ink: #0d0614;
  --plum: #2a1043;
  --violet: #7a3fd1;
  --ember: #f0a64a;
  --mist: #38e0c0;
  --bone: #f1e8d8;
  font-family: "Instrument Sans", system-ui, sans-serif;
  color: var(--bone);
  background: var(--ink);
  position: relative;
}
.rx *, .rx *::before, .rx *::after { box-sizing: border-box; }

.rx-track { height: calc(100vh + 5200px); position: relative; }

.rx-stage {
  position: sticky; top: 0;
  height: 100vh; height: 100svh;
  overflow: hidden;
  perspective: 1000px;
  perspective-origin: 50% 45%;
  --mx: 50%; --my: 45%; --hue: 0deg;
  background: var(--ink);
}

/* liquid colour field */
.rx-liquid {
  position: absolute; inset: -20%;
  filter: blur(70px) hue-rotate(var(--hue));
  opacity: .8;
  pointer-events: none;
}
.rx-liquid i {
  position: absolute; border-radius: 50%;
  animation: rx-drift 18s ease-in-out infinite alternate;
}
.rx-liquid i:nth-child(1) { width: 55vw; height: 55vw; left: 5%; top: 10%;
  background: radial-gradient(circle, #5a22a8, transparent 68%); }
.rx-liquid i:nth-child(2) { width: 45vw; height: 45vw; right: 5%; top: 30%;
  background: radial-gradient(circle, #14907d, transparent 68%); animation-duration: 23s; animation-delay: -6s; }
.rx-liquid i:nth-child(3) { width: 50vw; height: 40vw; left: 30%; bottom: 0;
  background: radial-gradient(circle, #b4571c, transparent 68%); animation-duration: 28s; animation-delay: -11s; }
@keyframes rx-drift {
  0%   { transform: translate3d(0, 0, 0) scale(1); border-radius: 50% 42% 58% 46%; }
  50%  { transform: translate3d(8vw, -6vh, 0) scale(1.15); border-radius: 40% 58% 44% 56%; }
  100% { transform: translate3d(-6vw, 7vh, 0) scale(.92); border-radius: 56% 44% 52% 48%; }
}

.rx-floor {
  position: absolute;
  left: 50%; top: 45%;
  width: 4200px; height: 3000px;
  margin-left: -2100px; margin-top: -1500px;
  transform: translate3d(0, 340px, -900px) rotateX(90deg);
  background:
    repeating-linear-gradient(to bottom, rgba(240,166,74,.34) 0 2px, transparent 2px 220px),
    repeating-linear-gradient(to right, rgba(241,232,216,.12) 0 2px, transparent 2px 220px);
  background-size: 100% 220px, 100% 100%;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 55%);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 55%);
  pointer-events: none;
}

.rx-world { position: absolute; inset: 0; transform-style: preserve-3d; }

.rx-item {
  position: absolute; left: 50%; top: 45%;
  width: min(84vw, 440px);
  will-change: transform, opacity, filter;
  visibility: hidden;
}

/* wall placement */
.rx-item { --side: 1; --x: 0px; --y: 0px; --turn: 0deg;
  transform:
    translate3d(calc(-50% + var(--side) * var(--x)), calc(-50% + var(--y)), var(--z))
    rotateY(calc(var(--side) * var(--turn) * -1));
}
@media (min-width: 760px) {
  .rx-item { --x: 330px; --turn: 20deg; }
}
@media (max-width: 759px) {
  .rx-item { --x: 22px; --turn: 6deg; }
}

.rx-plate {
  background: linear-gradient(160deg, rgba(31,14,50,.88), rgba(14,6,22,.92));
  border: 1px solid rgba(240,166,74,.32);
  border-radius: 6px;
  padding: 14px 14px 22px;
  box-shadow: 0 30px 80px rgba(0,0,0,.55), inset 0 0 0 1px rgba(255,255,255,.03);
  text-align: left;
}
.rx-art {
  height: 150px;
  border-radius: 140px 140px 3px 3px;
  margin-bottom: 20px;
  position: relative; overflow: hidden;
}
.rx-art::after {
  content: ""; position: absolute; inset: 0;
  background: repeating-linear-gradient(115deg, rgba(0,0,0,.0) 0 14px, rgba(0,0,0,.14) 14px 15px);
}
.rx-body { padding: 0 8px; }
.rx-date {
  margin: 0 0 6px;
  font-family: "Fraunces", serif; font-style: italic; font-weight: 400;
  font-size: 1rem; color: var(--ember);
  font-variation-settings: "SOFT" 100, "WONK" 1;
}
.rx-title {
  margin: 0 0 12px;
  font-family: "Fraunces", serif; font-weight: 600;
  font-size: clamp(1.8rem, 4.4vw, 2.3rem); line-height: 1.02; letter-spacing: -.015em;
  font-variation-settings: "SOFT" 100, "WONK" 1, "opsz" 96;
}
.rx-desc { margin: 0 0 14px; font-size: .95rem; line-height: 1.55; color: rgba(241,232,216,.8); max-width: 38ch; }
.rx-meta { margin: 0 0 20px; font-size: .84rem; line-height: 1.5; color: rgba(241,232,216,.55); }
.rx-reg {
  display: inline-block;
  padding: 11px 20px; border-radius: 999px;
  background: var(--ember); color: #1a0a24;
  font-weight: 600; font-size: .88rem; text-decoration: none;
  transition: background .25s, transform .25s;
}
.rx-reg:hover { background: var(--bone); transform: translateX(4px); }
.rx-reg:focus-visible { outline: 2px solid var(--mist); outline-offset: 3px; }

/* lantern that follows the cursor */
.rx-lantern {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(circle 360px at var(--mx) var(--my), rgba(255,206,130,.14), transparent 70%),
    radial-gradient(circle 420px at var(--mx) var(--my), transparent 0, rgba(8,3,14,.62) 100%);
}
.rx-embers { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }

.rx-intro {
  position: absolute; left: clamp(20px, 5vw, 72px); bottom: 9vh;
  max-width: 760px; pointer-events: none; will-change: opacity, transform;
}
.rx-intro h2 {
  margin: 0 0 18px;
  font-family: "Fraunces", serif; font-weight: 600;
  font-size: clamp(4.2rem, 15vw, 12rem); line-height: .82; letter-spacing: -.04em;
  font-variation-settings: "SOFT" 100, "WONK" 1, "opsz" 144;
}
.rx-intro p { margin: 0; max-width: 34ch; line-height: 1.55; color: rgba(241,232,216,.75); }

.rx-hud {
  position: absolute; right: clamp(20px, 5vw, 72px); bottom: 6vh;
  text-align: right; pointer-events: none;
  opacity: 0; transform: translateY(10px);
  transition: opacity .5s, transform .5s;
}
.rx-hud[data-on="true"] { opacity: 1; transform: none; }
.rx-hud b {
  display: block; font-family: "Fraunces", serif; font-weight: 500;
  font-size: clamp(1.1rem, 2.4vw, 1.5rem);
}
.rx-hud span { color: rgba(241,232,216,.55); font-size: .9rem; }
.rx-rail { display: flex; gap: 6px; justify-content: flex-end; margin-top: 10px; }
.rx-rail i { width: 22px; height: 2px; background: rgba(241,232,216,.22); transition: background .4s, width .4s; }
.rx-rail i[data-on="true"] { background: var(--ember); width: 38px; }

/* static fallback for reduced motion */
.rx-static { padding: 120px clamp(20px, 5vw, 72px) 80px; }
.rx-static h2 {
  margin: 0 0 40px; font-family: "Fraunces", serif; font-weight: 600;
  font-size: clamp(3rem, 10vw, 7rem); line-height: .9; letter-spacing: -.03em;
}
.rx-static .rx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 24px; }
`}</style>
  );

  if (reduced) {
    return (
      <section id="event" className="rx rx-static">
        {style}
        <h2>Events</h2>
        <div className="rx-grid">
          {EVENTS.map((ev) => (
            <Plate key={ev.title} ev={ev} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section id="event" className="rx" ref={sectionRef}>
      {style}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <filter id="recs-dis" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="2" seed="7" />
          <feDisplacementMap ref={dispRef} in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      <div className="rx-track">
        <div className="rx-stage" ref={stageRef}>
          <div className="rx-liquid" aria-hidden="true">
            <i /><i /><i />
          </div>

          <div className="rx-floor" ref={floorRef} aria-hidden="true" />

          <div className="rx-world" ref={worldRef}>
            {EVENTS.map((ev, i) => (
              <div
                key={ev.title}
                className="rx-item"
                ref={(n) => (itemRefs.current[i] = n)}
                style={{
                  "--side": i % 2 === 0 ? -1 : 1,
                  "--y": i % 2 === 0 ? "-18px" : "26px",
                  "--z": `${-(START + i * GAP)}px`,
                }}
              >
                <Plate ev={ev} />
              </div>
            ))}
          </div>

          <canvas className="rx-embers" ref={canvasRef} aria-hidden="true" />
          <div className="rx-lantern" aria-hidden="true" />

          <div className="rx-intro" ref={introRef}>
            <h2>Events</h2>
            <p>Seven doors along one hall. Scroll to walk through them.</p>
          </div>

          <div className="rx-hud" data-on={active >= 0}>
            <b>{active >= 0 ? EVENTS[active].title : ""}</b>
            <span>
              {active >= 0 ? active + 1 : 0} of {N}
            </span>
            <div className="rx-rail" aria-hidden="true">
              {EVENTS.map((_, i) => (
                <i key={i} data-on={i === active} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
