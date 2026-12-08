"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Manrope, Rubik_Wet_Paint } from "next/font/google";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import AquariumScene, { WATER_LINE } from "./AquariumScene";

const displayFont = Rubik_Wet_Paint({ subsets: ["latin"], weight: "400" });
const sans = Manrope({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

/* ------------------------------------------------------------------ */
/*  CONTENT                                                            */
/* ------------------------------------------------------------------ */
const TITLE = "RECSTASY";
const LOGO_SRC = "/gymkhana_black.svg";

const NAV_ITEMS = [
  { label: "Home", href: "#home" },
  { label: "About", href: "#about" },
  { label: "Events", href: "/events" },
  { label: "Sponsors", href: "#sponsor" },
  { label: "Contact", href: "#contact" },
];

// Text over the video. a / b = start / end as a fraction of the video (0 = first frame, 1 = last).
// exit: false keeps the beat on screen until the page falls.
const BEATS = [
  {
    eyebrow: "NIT Durgapur",
    text: "One fest. The whole campus.",
    a: 0.04,
    b: 0.22,
    exit: true,
    big: false,
    pos: "items-end justify-start text-left pb-[16vh]",
  },
  {
    eyebrow: "The tradition",
    text: "Every year, the campus waits for this.",
    a: 0.25,
    b: 0.47,
    exit: true,
    big: false,
    pos: "items-center justify-end text-right",
  },
  {
    eyebrow: "Introducing",
    text: "The biggest fest of NIT Durgapur",
    a: 0.5,
    b: 0.75,
    exit: true,
    big: false,
    pos: "items-center justify-center text-center",
  },
  {
    eyebrow: "Get ready",
    text: "Recstasy is almost here.",
    a: 0.78,
    b: 1,
    exit: false,
    big: true,
    pos: "items-center justify-center text-center",
  },
];

const HERO_EYEBROW = "NIT Durgapur presents";
const HERO_SUBTITLE = "The biggest fest on campus";

// Update when the final event start date/time is set
const TARGET_TIMESTAMP = new Date("2026-12-25T00:00:00").getTime();

/* ------------------------------------------------------------------ */
/*  TUNING                                                             */
/* ------------------------------------------------------------------ */
const FRAME_COUNT = 218;
const END_TRIM = 0; // frames to drop from the end if the last frames look soft
const LAST_FRAME = FRAME_COUNT - 1 - END_TRIM;
const SHARPNESS = 0.6; // GPU sharpening: 0 = off, 1 = strongest
const SCRUB = 0.5; // seconds the scrubbed timeline takes to catch up with scroll
const SCROLL_HEIGHT = "h-[620vh]";

// Scroll timeline (0 to 1 across the whole pinned section)
const VIDEO_END = 0.72; // video finishes here
const FALL_START = 0.72; // the silk page starts to fall
const FALL_END = 0.93; // the silk page has fully fallen
const REVEAL_AT = 0.84; // heading, countdown and nav animate in

// Silk look
const RIPPLE_POINTS = 32; // resolution of the cloth edge
const RIPPLE_HEIGHT = 0.17; // max edge ripple as a fraction of viewport height
const FALL_POWER = 1.7; // >1 accelerates like a falling cloth

// Frame loading
const FRAME_DIR = "/frames";
const START_READY_FRAMES = 8;
const FETCH_CONCURRENCY = 8;
const DECODE_CONCURRENCY = 4;
const KEEP_AHEAD = 24;
const KEEP_BEHIND = 6;
const MAX_CANVAS_SIDE = 3840;

// Underwater scene
const SIM_SIZE = 384; // wave-simulation grid (cells per side)
const SIM_DOMAIN = 44; // metres covered by the simulation
const CAM_DEPTH = 4; // camera depth below the surface (m)
const CAM_PITCH = 0.42; // camera tilt upward (rad)
const CAM_FOV = 1.15; // vertical field of view (rad)
const SEA_Y = -9; // seabed height (m)
const WAVE_K = 0.5; // wave speed squared, in cells per step
const WAVE_DAMP = 0.994; // energy loss per simulation step
const PICK_MIN_Y = 0.28; // lowest ray elevation that still stirs the surface
const WATER_EXPOSURE = 1.1;
const SUN_ELEVATION = 0.61; // rad above the horizon
const SUN_AZIMUTH = 0.42; // rad, positive = right of view

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */
function getCountdownParts(targetMs: number) {
  const diff = Math.max(0, targetMs - Date.now());
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return { days: pad(days), hours: pad(hours), mins: pad(mins), secs: pad(secs) };
}

const INITIAL_PARTS = { days: "00", hours: "00", mins: "00", secs: "00" };

const BEAT_SHADOW: CSSProperties = {
  textShadow: "0 2px 0 rgba(0,0,0,0.85), 0 10px 34px rgba(0,0,0,0.85)",
};

const HEADING_SHADOW: CSSProperties = {
  textShadow:
    "0 2px 0 rgba(0,0,0,0.5), 0 0 40px rgba(255,236,200,0.22), 0 14px 34px rgba(0,0,0,0.65)",
};

// Vertical fabric folds, visible only while the silk page is falling
const SILK_FOLDS =
  "repeating-linear-gradient(90deg, rgba(0,0,0,0.55) 0px, rgba(255,244,225,0.14) 55px, rgba(0,0,0,0.12) 95px, rgba(255,244,225,0.1) 140px, rgba(0,0,0,0.55) 190px)";

const STYLES = `
  @keyframes cd-tick {
    from { opacity: 0; transform: translateY(-25%); }
    to { opacity: 1; transform: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .cd-num { animation: none !important; }
  }
`;

const HIDDEN: CSSProperties = { visibility: "hidden" };

/* ------------------------------------------------------------------ */
/*  UNDERWATER SHADERS                                                 */
/*                                                                     */
/*  1. SIM     height-field wave equation (mouse ripples, damping,     */
/*             absorbing edges), ping-pong on the GPU                  */
/*  2. DERIVE  height, slope and curvature of the simulated surface    */
/*  3. RENDER  the view from below the surface:                        */
/*             - dispersive ambient waves (w = sqrt(gk + (s/p)k^3))    */
/*             - Snell refraction, exact Fresnel, total internal       */
/*               reflection (the mirror and the bright window)         */
/*             - Beer-Lambert absorption (red dies first)              */
/*             - caustics from the surface curvature, light shafts     */
/*               by raymarching, drifting particles                    */
/* ------------------------------------------------------------------ */
const f = (n: number) => n.toFixed(6);

const WATER_VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const SIM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform vec4 uDrops[8];
uniform int uDropCount;
void main() {
  vec4 c = texture(uState, vUv);
  float l = texture(uState, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uState, vUv + vec2(uTexel.x, 0.0)).x;
  float d = texture(uState, vUv - vec2(0.0, uTexel.y)).x;
  float u = texture(uState, vUv + vec2(0.0, uTexel.y)).x;
  float h = c.x;
  float v = c.y;
  v += ((l + r + d + u) * 0.25 - h) * ${f(WAVE_K)};
  v *= ${f(WAVE_DAMP)};
  h += v;
  // absorbing border so waves leave the domain instead of bouncing back
  float e = min(min(vUv.x, vUv.y), min(1.0 - vUv.x, 1.0 - vUv.y));
  float k = smoothstep(0.0, 0.12, e);
  v *= mix(0.82, 1.0, k);
  h *= mix(0.9, 1.0, k);
  for (int i = 0; i < 8; i++) {
    if (i >= uDropCount) break;
    vec4 dr = uDrops[i];
    float q = length(vUv - dr.xy) / dr.z;
    if (q < 1.0) h -= dr.w * (0.5 + 0.5 * cos(q * 3.14159265));
  }
  if (abs(h) < 1e-5 && abs(v) < 1e-5) { h = 0.0; v = 0.0; }
  o = vec4(h, v, 0.0, 1.0);
}`;

const DERIVE_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uCell;
void main() {
  float c = texture(uState, vUv).x;
  float l = texture(uState, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uState, vUv + vec2(uTexel.x, 0.0)).x;
  float d = texture(uState, vUv - vec2(0.0, uTexel.y)).x;
  float u = texture(uState, vUv + vec2(0.0, uTexel.y)).x;
  float dx = (r - l) / (2.0 * uCell);
  float dz = (u - d) / (2.0 * uCell);
  float lap = (l + r + d + u - 4.0 * c) / (uCell * uCell);
  o = vec4(c, dx, dz, lap);
}`;

const RENDER_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uDeriv;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uLook;
uniform float uPixAng;
uniform vec3 uSunDir;   // towards the sun, in air
uniform vec3 uSunW;     // towards the sun, after refraction into water

const float PI = 3.14159265;
const float DOM = ${f(SIM_DOMAIN)};
const float CAM_DEPTH = ${f(CAM_DEPTH)};
const float SEA = ${f(SEA_Y)};
const float ETA = 1.333;
const float FOCAL = ${f(1 / Math.tan(CAM_FOV / 2))};
const float EXPOSURE = ${f(WATER_EXPOSURE)};
// absorption per metre: red goes first, green survives longest
const vec3 ABSORB = vec3(0.42, 0.058, 0.075);
const vec3 SCAT = vec3(0.002, 0.012, 0.010);
const vec3 SUN_COL = vec3(1.9, 1.65, 1.25);
const vec3 SKY_LIGHT = vec3(0.25, 0.35, 0.34);

const float WANG[7] = float[7](0.35, 0.95, 0.10, 0.80, 0.55, 1.15, 0.20);
const float WPH[7] = float[7](1.3, 4.2, 2.7, 5.5, 0.4, 3.3, 6.0);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}

// Ambient sea: a sum of travelling waves using the real dispersion relation
// w^2 = g k + (sigma/rho) k^3. Returns (height, d/dx, d/dz, laplacian).
vec4 ambientWaves(vec2 p, float t, float foot, int nw) {
  vec4 r = vec4(0.0);
  for (int i = 0; i < 7; i++) {
    if (i >= nw) break;
    float fi = float(i);
    float lam = 6.0 * pow(0.6, fi);
    float k = 2.0 * PI / lam;
    vec2 dir = vec2(cos(WANG[i]), sin(WANG[i]));
    float w = sqrt(9.81 * k + 7.3e-5 * k * k * k);
    float amp = 0.095 / k * pow(0.88, fi);
    amp *= smoothstep(2.0 * foot, 7.0 * foot, lam);   // no aliasing in the distance
    float ph = k * dot(dir, p) - w * t + WPH[i];
    float s = sin(ph);
    float c = cos(ph);
    r.x += amp * s;
    r.yz += amp * k * c * dir;
    r.w -= amp * k * k * s;
  }
  return r;
}

// Full surface = ambient waves + the waves the mouse made
vec4 surfaceHG(vec2 xz, float dist, int nw) {
  float foot = dist * uPixAng;
  vec4 a = ambientWaves(xz, uTime, foot, nw);
  vec2 uv = xz / DOM + 0.5;
  float e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  float m = smoothstep(0.0, 0.06, e);
  return a + texture(uDeriv, uv) * m;
}

// Exact unpolarised Fresnel reflectance; 1.0 when total internal reflection applies
float fresnel(float cosi, float n1, float n2) {
  float sint = n1 / n2 * sqrt(max(0.0, 1.0 - cosi * cosi));
  if (sint >= 1.0) return 1.0;
  float cost = sqrt(1.0 - sint * sint);
  float rs = (n1 * cosi - n2 * cost) / (n1 * cosi + n2 * cost);
  float rp = (n1 * cost - n2 * cosi) / (n1 * cost + n2 * cosi);
  return 0.5 * (rs * rs + rp * rp);
}

vec3 sky(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  vec3 horizon = vec3(1.0, 0.80, 0.58);
  vec3 zenith = vec3(0.55, 0.66, 0.66);
  vec3 c = mix(horizon, zenith, pow(y, 0.55));
  float cl = fbm(d.xz / (d.y + 0.25) * 1.4 + uTime * 0.01);
  c *= 0.82 + 0.45 * cl;
  float sd = max(dot(d, uSunDir), 0.0);
  c += vec3(1.0, 0.86, 0.62) * (pow(sd, 900.0) * 40.0 + pow(sd, 24.0) * 0.9 + pow(sd, 4.0) * 0.15);
  return c * 1.35;
}

float henyey(float c, float g) {
  float gg = g * g;
  return (1.0 - gg) / (4.0 * PI * pow(1.0 + gg - 2.0 * g * c, 1.5));
}

// Volumetric light shafts: sunlight is focused by the surface, so brightness
// at a point depends on the curvature of the surface directly above it.
vec3 scatterAlong(vec3 o, vec3 d, float tmax, float jit) {
  const int N = 12;
  float dt = tmax / float(N);
  float phase = henyey(dot(d, uSunW), 0.6) * 4.0 * PI;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    float t = (float(i) + jit) * dt;
    vec3 P = o + d * t;
    float depth = max(-P.y, 0.05);
    float tS = depth / uSunW.y;
    vec2 xz = P.xz + uSunW.xz * tS;
    vec4 s = surfaceHG(xz, 20.0, 4);
    float J = 1.0 + 0.125 * depth * s.w;
    float inten = min(1.0 / max(J * J, 0.12), 5.0);
    vec3 sun = SUN_COL * inten * exp(-ABSORB * tS) * phase;
    vec3 amb = SKY_LIGHT * exp(-ABSORB * depth);
    acc += SCAT * (sun + amb) * exp(-ABSORB * t) * dt;
  }
  return acc;
}

vec3 seabed(vec3 P) {
  vec2 q = P.xz;
  float n1 = fbm(q * 0.35);
  float rip = sin(q.x * 1.3 + q.y * 0.6 + fbm(q * 0.25) * 7.0);
  vec3 alb = mix(vec3(0.34, 0.29, 0.21), vec3(0.60, 0.52, 0.38), n1) * (0.82 + 0.18 * rip);
  alb *= 0.92 + 0.16 * noise(q * 14.0);

  float D = -P.y;
  float tS = D / uSunW.y;
  vec2 xz = P.xz + uSunW.xz * tS;
  vec4 s = surfaceHG(xz, 14.0, 7);
  // caustics: ray density = 1 / Jacobian of the refracted ray map
  float cD = 0.25 * D;
  vec3 J = 1.0 + 0.5 * cD * s.w * vec3(0.985, 1.0, 1.02);   // faint dispersion
  vec3 caus = min(1.0 / max(J * J, vec3(0.1)), vec3(7.0));
  vec3 light = SUN_COL * caus * exp(-ABSORB * tS) * (0.75 + 0.1 * rip) + SKY_LIGHT * 0.3 * exp(-ABSORB * D);
  return alb * light;
}

vec3 underwater(vec3 o, vec3 d, float jit) {
  const float MAXT = 55.0;
  float tFloor = d.y < -0.001 ? (SEA - o.y) / d.y : 1.0e9;
  float t = min(tFloor, MAXT);
  vec3 base = vec3(0.0);
  if (tFloor < MAXT) base = seabed(o + d * tFloor);
  return base * exp(-ABSORB * t) + scatterAlong(o, d, t, jit);
}

float snowLayer(vec2 p, float scale, float speed, float seed) {
  vec2 q = p * scale + vec2(seed * 13.7, 0.0);
  q.y += uTime * speed;
  q.x += sin(q.y * 0.7 + seed) * 0.25;
  vec2 id = floor(q);
  vec2 fr = fract(q);
  float r = hash12(id + seed);
  vec2 c = vec2(hash12(id + seed + 1.7), hash12(id + seed + 5.3));
  float rad = 0.03 + 0.035 * r;
  float vis = step(0.62, hash12(id + seed + 9.1));
  float tw = 0.6 + 0.4 * sin(uTime * (0.5 + r * 1.5) + r * 20.0);
  return smoothstep(rad, rad * 0.2, length(fr - c)) * vis * tw;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  float yaw = uLook.x;
  float pitch = ${f(CAM_PITCH)} + uLook.y;
  vec3 fwd = vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = cross(fwd, right);
  vec3 rd = normalize(fwd * FOCAL + right * p.x + up * p.y);
  vec3 ro = vec3(0.0, -CAM_DEPTH, 0.0);

  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 col;

  if (rd.y > 0.08) {
    // looking up at the surface from below
    float tS = CAM_DEPTH / rd.y;
    vec3 hit = ro + rd * tS;
    vec4 s = surfaceHG(hit.xz, tS, 7);
    vec3 n = normalize(vec3(-s.y, 1.0, -s.z));
    float cosi = clamp(dot(rd, n), 0.0, 1.0);
    float R = fresnel(cosi, ETA, 1.0);

    vec3 trans = vec3(0.0);
    vec3 refr = refract(rd, -n, ETA);          // Snell: water to air
    if (dot(refr, refr) > 0.0) trans = sky(refr);

    vec3 rr = reflect(rd, n);                  // mirror: total internal reflection
    rr.y = min(rr.y, -0.03);
    rr = normalize(rr);
    vec3 refl = underwater(hit, rr, fract(jit + 0.5));

    vec3 T1 = exp(-ABSORB * tS);
    col = (refl * R + trans * (1.0 - R)) * T1 + scatterAlong(ro, rd, tS, jit);
  } else {
    col = underwater(ro, rd, jit);
  }

  // drifting particles at three depths, with slight parallax from the camera
  float sn = snowLayer(p - uLook * vec2(1.2, 2.0), 9.0, 0.05, 1.0) * 0.5
           + snowLayer(p - uLook * vec2(2.0, 3.0), 16.0, 0.08, 2.0) * 0.35
           + snowLayer(p - uLook * vec2(3.0, 4.5), 28.0, 0.12, 3.0) * 0.25;
  col += sn * vec3(0.75, 0.85, 0.8) * 0.2;

  col = aces(col * EXPOSURE);
  float vg = smoothstep(1.7, 0.35, length(p * vec2(0.7, 1.0)));
  col *= mix(0.62, 1.0, vg);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;

/* ------------------------------------------------------------------ */
/*  UNDERWATER COMPONENT                                               */
/* ------------------------------------------------------------------ */
function WaterScene({ activeRef }: { activeRef: { current: boolean } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const showFallback = () => {
      if (fallbackRef.current) fallbackRef.current.style.display = "block";
    };

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
 
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) {
      showFallback();
      return;
    }

    type Uniforms = Record<string, WebGLUniformLocation | null>;
    const resources: { tex: WebGLTexture[]; fbo: WebGLFramebuffer[]; progs: WebGLProgram[] } = {
      tex: [],
      fbo: [],
      progs: [],
    };

    let simP: WebGLProgram;
    let deriveP: WebGLProgram;
    let renderP: WebGLProgram;
    let su: Uniforms;
    let du: Uniforms;
    let ru: Uniforms;
    const tex: WebGLTexture[] = [];
    const fbo: WebGLFramebuffer[] = [];
    let derivTex: WebGLTexture;
    let derivFbo: WebGLFramebuffer;

    try {
      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
        return s;
      };
      const program = (fs: string) => {
        const p = gl.createProgram()!;
        gl.attachShader(p, compile(gl.VERTEX_SHADER, WATER_VERT));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
        resources.progs.push(p);
        return p;
      };
      const uni = (p: WebGLProgram, names: string[]): Uniforms => {
        const out: Uniforms = {};
        names.forEach((n) => (out[n] = gl.getUniformLocation(p, n)));
        return out;
      };
      const makeTarget = () => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SIM_SIZE, SIM_SIZE, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const fb = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("fbo");
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        resources.tex.push(t);
        resources.fbo.push(fb);
        return { t, fb };
      };

      simP = program(SIM_FRAG);
      deriveP = program(DERIVE_FRAG);
      renderP = program(RENDER_FRAG);
      su = uni(simP, ["uState", "uTexel", "uDrops", "uDropCount"]);
      du = uni(deriveP, ["uState", "uTexel", "uCell"]);
      ru = uni(renderP, ["uDeriv", "uRes", "uTime", "uLook", "uPixAng", "uSunDir", "uSunW"]);

      for (let i = 0; i < 2; i++) {
        const { t, fb } = makeTarget();
        tex.push(t);
        fbo.push(fb);
      }
      const d = makeTarget();
      derivTex = d.t;
      derivFbo = d.fb;
      gl.bindVertexArray(gl.createVertexArray());
    
    } catch (err) {
      console.warn("[water] setup failed", err);
      showFallback();
      return;
    }

    /* ---------- sun: refract the sunlight into the water (Snell) ---------- */
    const sunAir = [
      Math.sin(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
      Math.sin(SUN_ELEVATION),
      Math.cos(SUN_AZIMUTH) * Math.cos(SUN_ELEVATION),
    ];
    const sunW = (() => {
      const eta = 1 / 1.333;
      const sy = sunAir[1];
      const k = -eta * sy + Math.sqrt(1 - eta * eta * (1 - sy * sy));
      const t = [-eta * sunAir[0], -eta * sunAir[1] - k, -eta * sunAir[2]];
      const l = Math.hypot(t[0], t[1], t[2]);
      return [-t[0] / l, -t[1] / l, -t[2] / l];
    })();

    /* ---------- state ---------- */
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const look = { x: 0, y: 0 };
    const lookTarget = { x: 0, y: 0 };
    const drops = new Float32Array(32);
    const queue: number[] = []; // flat groups of 4: u, v, radius, strength
    let visible = true;
    let prev: { x: number; y: number } | null = null;
    let q = window.innerWidth < 700 ? 0.5 : 0.6; // render resolution scale
    let read = 0;
    let write = 1;
    let time = 0;
    let acc = 0;
    let last = performance.now();
    let rain = 1.5;
    let slow = 0;
    let rafId = 0;
    const FOCAL = 1 / Math.tan(CAM_FOV / 2);
    const STEP = 1 / 60;

    const resize = () => {
      const w = Math.max(2, Math.round(canvas.clientWidth * q));
      const h = Math.max(2, Math.round(canvas.clientHeight * q));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    /* ---------- mouse -> point on the surface (same camera as the shader) ---------- */
    const pick = (cx: number, cy: number) => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const px = (cx * 2 - W) / H;
      const py = (H - cy * 2) / H;
      const pitch = CAM_PITCH + look.y;
      const fx = Math.sin(look.x) * Math.cos(pitch);
      const fy = Math.sin(pitch);
      const fz = Math.cos(look.x) * Math.cos(pitch);
      const rl = Math.hypot(fz, fx) || 1;
      const rx = fz / rl;
      const rz = -fx / rl;
      const ux = fy * rz;
      const uy = fz * rx - fx * rz;
      const uz = -fy * rx;
      let dx = fx * FOCAL + rx * px + ux * py;
      let dy = fy * FOCAL + uy * py;
      let dz = fz * FOCAL + rz * px + uz * py;
      const l = Math.hypot(dx, dy, dz);
      dx /= l;
      dy /= l;
      dz /= l;
      let x: number;
      let z: number;
      let dist: number;
      if (dy < PICK_MIN_Y) {
        // pointer is below the surface horizon: stir the nearest reachable water
        const h = Math.hypot(dx, dz) || 1;
        dist = CAM_DEPTH / PICK_MIN_Y;
        x = (dx / h) * dist * 0.96;
        z = (dz / h) * dist * 0.96;
      } else {
        dist = CAM_DEPTH / dy;
        x = dx * dist;
        z = dz * dist;
      }
      return { u: x / SIM_DOMAIN + 0.5, v: z / SIM_DOMAIN + 0.5, dist };
    };

    const addDrop = (cx: number, cy: number, strength: number) => {
      if (queue.length >= 32) return;
      const p = pick(cx, cy);
      const rWorld = Math.min(1.6, Math.max(0.35, 0.085 * p.dist));
      queue.push(p.u, p.v, rWorld / SIM_DOMAIN, strength);
    };

    const onMove = (e: PointerEvent) => {
      if (!activeRef.current || !visible) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      lookTarget.x = (e.clientX / W - 0.5) * 0.1;
      lookTarget.y = -(e.clientY / H - 0.5) * 0.04;
      if (prev) {
        const dpx = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
        if (dpx > 1) {
          const n = Math.min(4, Math.ceil(dpx / 14));
          const s = 0.085 * Math.min(1, dpx / 45) / Math.sqrt(n);
          for (let i = 1; i <= n; i++) {
            const k = i / n;
            addDrop(prev.x + (e.clientX - prev.x) * k, prev.y + (e.clientY - prev.y) * k, s);
          }
        }
      }
      prev = { x: e.clientX, y: e.clientY };
    };
    const onDown = (e: PointerEvent) => {
      if (!activeRef.current || !visible) return;
      addDrop(e.clientX, e.clientY, 0.26);
      prev = { x: e.clientX, y: e.clientY };
    };
    const onLeave = () => {
      prev = null;
      lookTarget.x = 0;
      lookTarget.y = 0;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    /* ---------- passes ---------- */
    const bindRead = (t: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t);
    };

    const runSim = (dropCount: number) => {
      gl.useProgram(simP);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[write]);
      gl.viewport(0, 0, SIM_SIZE, SIM_SIZE);
      bindRead(tex[read]);
      gl.uniform1i(su.uState, 0);
      gl.uniform2f(su.uTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
      gl.uniform1i(su.uDropCount, dropCount);
      gl.uniform4fv(su.uDrops, drops);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const s = read;
      read = write;
      write = s;
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      if (!activeRef.current || !visible || document.hidden) {
        last = now;
        return;
      }
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      // adapt render resolution to the GPU
      if (dt > 0.026) slow++;
      else slow = Math.max(0, slow - 1);
      if (slow > 40 && q > 0.36) {
        q *= 0.86;
        slow = 0;
        resize();
      }

      time += dt * (reduceMotion ? 0.35 : 1);
      acc += dt;
      const k = 1 - Math.exp(-3 * dt);
      look.x += (lookTarget.x - look.x) * k;
      look.y += (lookTarget.y - look.y) * k;

      // occasional raindrops so the surface is alive without the mouse
      rain -= dt;
      if (rain <= 0 && !reduceMotion) {
        rain = 1.2 + Math.random() * 2.4;
        const W = window.innerWidth;
        const H = window.innerHeight;
        addDrop(W * (0.12 + Math.random() * 0.76), H * (0.08 + Math.random() * 0.5), 0.02 + Math.random() * 0.025);
      }

      let steps = 0;
      while (acc >= STEP && steps < 3) {
        let n = 0;
        if (steps === 0) {
          n = Math.min(8, Math.floor(queue.length / 4));
          for (let i = 0; i < n * 4; i++) drops[i] = queue[i];
          queue.splice(0, n * 4);
        }
        runSim(n);
        acc -= STEP;
        steps++;
      }
      if (steps === 3) acc = 0;

      // height, slope and curvature for the renderer
      gl.useProgram(deriveP);
      gl.bindFramebuffer(gl.FRAMEBUFFER, derivFbo);
      gl.viewport(0, 0, SIM_SIZE, SIM_SIZE);
      bindRead(tex[read]);
      gl.uniform1i(du.uState, 0);
      gl.uniform2f(du.uTexel, 1 / SIM_SIZE, 1 / SIM_SIZE);
      gl.uniform1f(du.uCell, SIM_DOMAIN / SIM_SIZE);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // the scene
      gl.useProgram(renderP);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      bindRead(derivTex);
      gl.uniform1i(ru.uDeriv, 0);
      gl.uniform2f(ru.uRes, canvas.width, canvas.height);
      gl.uniform1f(ru.uTime, time);
      gl.uniform2f(ru.uLook, look.x, look.y);
      gl.uniform1f(ru.uPixAng, CAM_FOV / canvas.height);
      gl.uniform3f(ru.uSunDir, sunAir[0], sunAir[1], sunAir[2]);
      gl.uniform3f(ru.uSunW, sunW[0], sunW[1], sunW[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
      resources.tex.forEach((t) => gl.deleteTexture(t));
      resources.fbo.forEach((b) => gl.deleteFramebuffer(b));
      resources.progs.forEach((p) => gl.deleteProgram(p));
    };
  }, [activeRef]);

  return (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div
        ref={fallbackRef}
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          display: "none",
          background: "radial-gradient(ellipse at 50% 15%, #2a5550 0%, #0e2624 52%, #030708 100%)",
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  PAGE                                                               */
/* ------------------------------------------------------------------ */
export default function HomeScrollReveal() {
  const router = useRouter();

  const mainRef = useRef<HTMLElement>(null);
  const containerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loaderRef = useRef<HTMLDivElement>(null);
  const loaderBarRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const beatRefs = useRef<(HTMLDivElement | null)[]>([]);
  const fallRef = useRef<HTMLDivElement>(null); // translates down
  const clothRef = useRef<HTMLDivElement>(null); // clipped with the rippling edge
  const foldsRef = useRef<HTMLDivElement>(null);
  const newPageRef = useRef<HTMLDivElement>(null);
  const waterActive = useRef(false);

  const [parts, setParts] = useState(INITIAL_PARTS);
  const [menuOpen, setMenuOpen] = useState(false);

  /* ---------------- countdown ---------------- */
  useEffect(() => {
    const update = () => setParts({ ...INITIAL_PARTS, ...getCountdownParts(TARGET_TIMESTAMP) });
    const first = window.setTimeout(update, 0); // client-only first value keeps SSR hydration safe
    const interval = window.setInterval(update, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  /* ---------------- navigation ---------------- */
  const scrollToHero = () => {
    const el = containerRef.current;
    if (!el) return;
    const y = (el.offsetHeight - window.innerHeight) * 0.97;
    if (lenisRef.current) lenisRef.current.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMenuOpen(false);
    if (href.startsWith("/")) {
      router.push(href);
      return;
    }
    if (href === "#home") {
      scrollToHero();
      return;
    }
    const target = document.querySelector(href);
    if (!target) return; // section not on the page yet
    if (lenisRef.current) lenisRef.current.scrollTo(target as HTMLElement, { duration: 1.25 });
    else target.scrollIntoView({ behavior: "smooth" });
  };

  /* ------------------------------------------------------------------ */
  /*  FRAME PLAYER + GSAP TIMELINE                                       */
  /*  - Lenis smooths the scroll and feeds ScrollTrigger                 */
  /*  - one scrubbed GSAP timeline drives frames, text and the silk fall */
  /*  - a second, triggered timeline reveals heading / countdown / nav   */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    const canvas = canvasRef.current;
    const section = containerRef.current;
    if (!canvas || !section) return;

    gsap.registerPlugin(ScrollTrigger);

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    document.documentElement.style.overflow = "hidden"; // locked until the first frames are ready

    const blobs: (Blob | null)[] = new Array(FRAME_COUNT).fill(null);
    const bitmaps: (ImageBitmap | null)[] = new Array(FRAME_COUNT).fill(null);
    const fetching = new Set<number>();
    const decoding = new Set<number>();
    const failed = new Set<number>();
    const abort = new AbortController();

    const state = { frame: 0 }; // tweened by GSAP
    let srcW = 0;
    let srcH = 0;
    let cw = 1;
    let ch = 1;
    let vh = window.innerHeight;
    let lastBitmap: ImageBitmap | null = null;
    let lastPumpFrame = -1;
    let isMounted = true;
    let loaded = false;
    let revealedLocal = false;

    const frameUrl = (i: number) => `${FRAME_DIR}/frame_${String(i + 1).padStart(4, "0")}.webp`;
    const inWindow = (i: number, cur: number) => i >= cur - KEEP_BEHIND && i <= cur + KEEP_AHEAD;

    /* ---------- renderer: WebGL (GPU scaling + sharpening), 2D fallback ---------- */
    const VERT = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
    `;
    // Contrast-adaptive sharpening
    const FRAG = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uCover;
      uniform vec2 uTexel;
      uniform float uSharp;
      void main() {
        vec2 uv = (vUv - 0.5) * uCover + 0.5;
        uv.y = 1.0 - uv.y;
        vec3 e = texture2D(uTex, uv).rgb;
        vec3 b = texture2D(uTex, uv + vec2(0.0, -uTexel.y)).rgb;
        vec3 d = texture2D(uTex, uv + vec2(-uTexel.x, 0.0)).rgb;
        vec3 f = texture2D(uTex, uv + vec2(uTexel.x, 0.0)).rgb;
        vec3 h = texture2D(uTex, uv + vec2(0.0, uTexel.y)).rgb;
        vec3 mn = min(min(min(d, e), min(f, b)), h);
        vec3 mx = max(max(max(d, e), max(f, b)), h);
        vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0));
        vec3 w = amp * (-1.0 / mix(8.0, 5.0, uSharp));
        vec3 col = (b * w + d * w + f * w + h * w + e) / (1.0 + 4.0 * w);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `;

    let gl: WebGLRenderingContext | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;
    let program: WebGLProgram | null = null;
    let texture: WebGLTexture | null = null;
    let uCover: WebGLUniformLocation | null = null;
    let uTexel: WebGLUniformLocation | null = null;
    let glLost = false;
    let maxTex = 16384;

    const compile = (g: WebGLRenderingContext, type: number, src: string) => {
      const sh = g.createShader(type)!;
      g.shaderSource(sh, src);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) {
        throw new Error(g.getShaderInfoLog(sh) || "shader compile failed");
      }
      return sh;
    };

    const initGL = (g: WebGLRenderingContext) => {
      const prog = g.createProgram()!;
      g.attachShader(prog, compile(g, g.VERTEX_SHADER, VERT));
      g.attachShader(prog, compile(g, g.FRAGMENT_SHADER, FRAG));
      g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error("program link failed");
      g.useProgram(prog);

      const buf = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, buf);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      const loc = g.getAttribLocation(prog, "aPos");
      g.enableVertexAttribArray(loc);
      g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);

      const tex = g.createTexture();
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, tex);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);

      g.uniform1i(g.getUniformLocation(prog, "uTex"), 0);
      g.uniform1f(g.getUniformLocation(prog, "uSharp"), SHARPNESS);
      uCover = g.getUniformLocation(prog, "uCover");
      uTexel = g.getUniformLocation(prog, "uTexel");
      maxTex = g.getParameter(g.MAX_TEXTURE_SIZE) as number;
      program = prog;
      texture = tex;
    };

    try {
      gl = canvas.getContext("webgl", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
      }) as WebGLRenderingContext | null;
      if (gl) initGL(gl);
    } catch (err) {
      console.warn("[frames] WebGL init failed", err);
    }
    if (!gl) ctx2d = canvas.getContext("2d", { alpha: false });
    if (!gl && !ctx2d) {
      document.documentElement.style.overflow = "";
      return;
    }

    const onGlLost = (e: Event) => {
      e.preventDefault();
      glLost = true;
    };
    const onGlRestored = () => {
      glLost = false;
      try {
        if (gl) initGL(gl);
      } catch {
        /* ignore */
      }
      lastBitmap = null;
    };
    canvas.addEventListener("webglcontextlost", onGlLost);
    canvas.addEventListener("webglcontextrestored", onGlRestored);

    // canvas sized to the viewport (DPR aware, up to 4K) so every frame is drawn ~1:1
    const sizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let w = Math.round(window.innerWidth * dpr);
      let h = Math.round(window.innerHeight * dpr);
      const k = Math.min(1, MAX_CANVAS_SIDE / Math.max(w, h));
      w = Math.round(w * k);
      h = Math.round(h * k);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      cw = w;
      ch = h;
      vh = window.innerHeight;
      lastBitmap = null;
      if (ctx2d) {
        ctx2d.imageSmoothingEnabled = true;
        ctx2d.imageSmoothingQuality = "high";
      }
    };

    const drawFrame = (index: number) => {
      const i = Math.max(0, Math.min(LAST_FRAME, index));
      let bmp = bitmaps[i];
      if (!bmp) {
        for (let o = 1; o <= 30 && !bmp; o++) bmp = bitmaps[i - o] ?? bitmaps[i + o] ?? null;
      }
      if (!bmp || bmp === lastBitmap) return;

      const scale = Math.max(cw / bmp.width, ch / bmp.height); // "cover"
      const g = gl;
      if (g && program && texture) {
        if (glLost) return;
        g.viewport(0, 0, cw, ch);
        g.bindTexture(g.TEXTURE_2D, texture);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, bmp);
        g.uniform2f(uCover, cw / (bmp.width * scale), ch / (bmp.height * scale));
        g.uniform2f(uTexel, 1 / bmp.width, 1 / bmp.height);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      } else if (ctx2d) {
        const dw = bmp.width * scale;
        const dh = bmp.height * scale;
        ctx2d.drawImage(bmp, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      }
      lastBitmap = bmp;
    };

    /* ---------- loading: limited fetches + small decoded window ---------- */
    const decode = async (i: number) => {
      const blob = blobs[i];
      if (!blob) return;
      decoding.add(i);
      try {
        let bmp: ImageBitmap;
        if (srcW) {
          const w = Math.min(srcW, maxTex, Math.ceil(Math.max(cw, ch * (srcW / srcH))));
          try {
            bmp = await createImageBitmap(blob, { resizeWidth: w, resizeQuality: "high" });
          } catch {
            bmp = await createImageBitmap(blob);
          }
        } else {
          bmp = await createImageBitmap(blob);
          srcW = bmp.width;
          srcH = bmp.height;
        }
        if (!isMounted || !inWindow(i, Math.round(state.frame))) bmp.close();
        else bitmaps[i] = bmp;
      } catch {
        failed.add(i);
      } finally {
        decoding.delete(i);
        pump();
      }
    };

    const fetchFrame = async (i: number) => {
      fetching.add(i);
      try {
        const res = await fetch(frameUrl(i), { signal: abort.signal });
        if (!res.ok) throw new Error("bad response");
        blobs[i] = await res.blob();
      } catch {
        if (!abort.signal.aborted) failed.add(i);
      } finally {
        fetching.delete(i);
      }
      pump();
    };

    const pump = () => {
      if (!isMounted) return;
      const cur = Math.round(state.frame);

      while (fetching.size < FETCH_CONCURRENCY) {
        let next = -1;
        for (let d = 0; d < FRAME_COUNT; d++) {
          const i = (cur + d) % FRAME_COUNT;
          if (!blobs[i] && !fetching.has(i) && !failed.has(i)) {
            next = i;
            break;
          }
        }
        if (next < 0) break;
        fetchFrame(next);
      }

      const from = Math.max(0, cur - KEEP_BEHIND);
      const to = Math.min(FRAME_COUNT - 1, cur + KEEP_AHEAD);
      for (let i = from; i <= to; i++) {
        // decode one frame first so we learn the source size, then resize the rest
        if (decoding.size >= DECODE_CONCURRENCY || (!srcW && decoding.size >= 1)) break;
        if (blobs[i] && !bitmaps[i] && !decoding.has(i) && !failed.has(i)) decode(i);
      }
      for (let i = 0; i < FRAME_COUNT; i++) {
        if (bitmaps[i] && !inWindow(i, cur)) {
          bitmaps[i]!.close();
          bitmaps[i] = null;
        }
      }
    };

    /* ---------- Lenis, wired into GSAP's ticker and ScrollTrigger ---------- */
    const lenis = new Lenis({ duration: 1.15, smoothWheel: !reduceMotion });
    lenisRef.current = lenis;
    lenis.stop(); // locked until the first frames are ready
    lenis.on("scroll", ScrollTrigger.update);

    const onTick = (time: number) => {
      lenis.raf(time * 1000);

      if (!loaded) {
        let n = 0;
        for (let i = 0; i < START_READY_FRAMES; i++) if (bitmaps[i] || failed.has(i)) n++;
        if (loaderBarRef.current) loaderBarRef.current.style.transform = `scaleX(${n / START_READY_FRAMES})`;
        if (n >= START_READY_FRAMES) {
          loaded = true;
          document.documentElement.style.overflow = "";
          lenis.start();
          gsap.to(loaderRef.current, { autoAlpha: 0, duration: 0.7, ease: "power2.out" });
        }
      }

      const rounded = Math.round(state.frame);
      if (rounded !== lastPumpFrame) {
        lastPumpFrame = rounded;
        pump();
      }
      drawFrame(rounded);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    /* ---------- silk page: the whole page falls, edge rippling like cloth ---------- */
    const applySilk = (c: number) => {
      const fall = fallRef.current;
      const cloth = clothRef.current;
      const folds = foldsRef.current;
      if (!fall || !cloth) return;

      if (c <= 0) {
        fall.style.visibility = "visible";
        fall.style.transform = "none";
        fall.style.filter = "none";
        cloth.style.clipPath = "none";
        if (folds) folds.style.opacity = "0";
        return;
      }
      if (c >= 1) {
        fall.style.visibility = "hidden"; // fully gone, stop painting it
        return;
      }

      fall.style.visibility = "visible";
      const e = Math.pow(c, FALL_POWER);
      fall.style.transform = `translate3d(0, ${(e * vh).toFixed(1)}px, 0)`;
      fall.style.filter = "drop-shadow(0 -16px 26px rgba(0,0,0,0.6))";

      // ripples are strongest mid-fall and flatten out as the cloth leaves the screen
      const amp = vh * RIPPLE_HEIGHT * Math.pow(Math.sin(Math.PI * c), 0.85);
      const pts: string[] = [];
      for (let k = 0; k <= RIPPLE_POINTS; k++) {
        const xp = k / RIPPLE_POINTS;
        const w =
          Math.sin(xp * Math.PI * 3.2 + c * 10) * 0.5 + Math.sin(xp * Math.PI * 7.1 - c * 14) * 0.25;
        const y = amp * (((w + 0.75) / 1.5) * 0.7 + 0.3 * Math.sin(xp * Math.PI));
        pts.push(`${(xp * 100).toFixed(2)}% ${y.toFixed(1)}px`);
      }
      cloth.style.clipPath = `polygon(${pts.join(",")},100% 110%,0% 110%)`;
      if (folds) folds.style.opacity = (Math.sin(Math.PI * c) * 0.9).toFixed(3);
    };

    sizeCanvas();
    pump();

    /* ---------- GSAP ---------- */
    const ctx = gsap.context(() => {
      // 1) reveal timeline: plays once the silk page has mostly fallen, reverses on the way back
      const reveal = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
      reveal
        .fromTo(".rv-eyebrow", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.05)
        .fromTo(
          ".rv-letter",
          { autoAlpha: 0, y: 44, filter: "blur(8px)" },
          { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 0.85, stagger: 0.07 },
          0.15
        )
        .fromTo(".rv-sub", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.8)
        .fromTo(".rv-count", { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.95)
        .fromTo(
          ".rv-card",
          { y: 18, scale: 0.94 },
          { y: 0, scale: 1, duration: 0.6, stagger: 0.08 },
          1.0
        )
        .fromTo(".rv-cta", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 1.15)
        .fromTo(".rv-reflect", { autoAlpha: 0 }, { autoAlpha: 0.22, duration: 1.4 }, 0.6)
        .fromTo(
          ".rv-header",
          { autoAlpha: 0, yPercent: -100 },
          { autoAlpha: 1, yPercent: 0, duration: 0.8 },
          0.45
        );

      // 2) scrubbed master timeline (0 to 1 = top to bottom of the pinned section)
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom bottom",
          scrub: reduceMotion ? true : SCRUB,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressBarRef.current) progressBarRef.current.style.transform = `scaleX(${self.progress})`;
            waterActive.current = self.progress > FALL_START - 0.03; // only simulate when it can be seen
            const isRevealed = self.progress >= REVEAL_AT;
            if (isRevealed !== revealedLocal) {
              revealedLocal = isRevealed;
              if (isRevealed) reveal.timeScale(1).play();
              else reveal.timeScale(1.8).reverse();
            }
          },
        },
      });

      // video frames
      tl.to(state, { frame: LAST_FRAME, duration: VIDEO_END }, 0);

      // text beats
      const fade = 0.05 * VIDEO_END;
      BEATS.forEach((beat, i) => {
        const el = beatRefs.current[i];
        if (!el) return;
        tl.fromTo(
          el,
          { opacity: 0, y: 36, filter: "blur(10px)" },
          { opacity: 1, y: 0, filter: "blur(0px)", duration: fade, ease: "power2.out" },
          beat.a * VIDEO_END
        );
        if (beat.exit) {
          tl.to(
            el,
            { opacity: 0, y: -36, filter: "blur(10px)", duration: fade, ease: "power2.in" },
            beat.b * VIDEO_END - fade
          );
        }
      });

      // silk fall
      const cloth = { c: 0 };
      tl.to(cloth, { c: 1, duration: FALL_END - FALL_START, onUpdate: () => applySilk(cloth.c) }, FALL_START);
      tl.fromTo(
        newPageRef.current,
        { scale: 1.07 },
        { scale: 1, duration: FALL_END - FALL_START, ease: "power2.out" },
        FALL_START
      );

      // hold the final state until the end of the scroll range
      tl.to({}, { duration: 1 - FALL_END }, FALL_END);
    }, mainRef);

    const handleResize = () => {
      sizeCanvas();
      bitmaps.forEach((b, i) => {
        if (b) b.close();
        bitmaps[i] = null;
      });
      pump();
    };
    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      isMounted = false;
      abort.abort();
      window.removeEventListener("resize", handleResize);
      ctx.revert();
      gsap.ticker.remove(onTick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      lenisRef.current = null;
      document.documentElement.style.overflow = "";
      bitmaps.forEach((b) => b?.close());
      canvas.removeEventListener("webglcontextlost", onGlLost);
      canvas.removeEventListener("webglcontextrestored", onGlRestored);
      if (gl) {
        if (texture) gl.deleteTexture(texture);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  /* ---------------- render ---------------- */
  const timerCells = [
    { value: parts.days, label: "Days" },
    { value: parts.hours, label: "Hours" },
    { value: parts.mins, label: "Minutes" },
    { value: parts.secs, label: "Seconds" },
  ];

  return (
    <main ref={mainRef} id="home" className={`${sans.className} relative bg-[#050808] text-[#fff4d6]`}>
      <style>{STYLES}</style>

      {/* Loader */}
      <div
        ref={loaderRef}
        className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-[#050808]"
      >
        <span className={`${displayFont.className} text-3xl tracking-[0.12em] text-[#fff4d6]`}>{TITLE}</span>
        <div className="h-px w-40 overflow-hidden bg-white/15">
          <div
            ref={loaderBarRef}
            className="h-full w-full origin-left bg-[#f1d9a8] transition-transform duration-300"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </div>

      {/* Scroll progress */}
      <div className="pointer-events-none fixed left-0 top-0 z-[55] h-[2px] w-full bg-white/5">
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left bg-gradient-to-r from-white/70 via-[#f1d9a8]/80 to-white/70 will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Navigation (animates in with the reveal) */}
      <header
        className="rv-header fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-black/60 to-transparent"
        style={HIDDEN}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-10 sm:py-6">
          <a
            href="#home"
            onClick={(e) => handleNavClick(e, "#home")}
            aria-label="Home"
            className="transition-opacity hover:opacity-80"
          >
            <Image
              src={LOGO_SRC}
              alt="Gymkhana logo"
              width={44}
              height={44}
              priority
              className="h-9 w-9 object-contain invert sm:h-11 sm:w-11"
            />
          </a>

          <nav aria-label="Primary navigation" className="hidden md:block">
            <ul className="flex items-center gap-10">
              {NAV_ITEMS.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={(e) => handleNavClick(e, item.href)}
                    className="group relative text-[11px] font-semibold uppercase tracking-[0.28em] text-[#fff4d6]/80 transition-colors hover:text-[#fff4d6]"
                  >
                    {item.label}
                    <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-[#f1d9a8] transition-transform duration-300 group-hover:scale-x-100" />
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <button
            type="button"
            className="relative flex h-10 w-10 items-center justify-center md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span
              className={`absolute h-px w-6 bg-[#fff4d6] transition-transform duration-300 ${
                menuOpen ? "rotate-45" : "-translate-y-1.5"
              }`}
            />
            <span
              className={`absolute h-px w-6 bg-[#fff4d6] transition-transform duration-300 ${
                menuOpen ? "-rotate-45" : "translate-y-1.5"
              }`}
            />
          </button>
        </div>

        {/* Mobile menu */}
        <div
          className={`absolute inset-x-0 top-full bg-[#0a0f10]/95 backdrop-blur-md transition-all duration-300 md:hidden ${
            menuOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          }`}
        >
          <ul className="flex flex-col px-6 py-4">
            {NAV_ITEMS.map((item) => (
              <li key={item.label} className="border-b border-[#fff4d6]/10 last:border-0">
                <a
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className="block py-4 text-sm font-semibold uppercase tracking-[0.28em] text-[#fff4d6]/90"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </header>

      {/* Pinned scroll section */}
      <section ref={containerRef} className={`relative ${SCROLL_HEIGHT}`}>
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#050808]">
          {/* ---------- NEW PAGE: underwater, revealed as the silk page falls ---------- */}
          <div ref={newPageRef} className="absolute inset-0 z-0 overflow-hidden will-change-transform">
            <AquariumScene activeRef={waterActive} />

            {/* ripple that bends everything living under the water */}
            <svg aria-hidden="true" width="0" height="0" className="absolute">
              <defs>
                <filter id="aq-refract" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
                  <feTurbulence type="fractalNoise" baseFrequency="0.006 0.02" numOctaves="2" seed="5" result="n">
                    <animate
                      attributeName="baseFrequency"
                      dur="12s"
                      values="0.006 0.02;0.011 0.03;0.006 0.02"
                      repeatCount="indefinite"
                    />
                  </feTurbulence>
                  <feDisplacementMap in="SourceGraphic" in2="n" scale="8" xChannelSelector="R" yChannelSelector="G" />
                </filter>
              </defs>
            </svg>

            {/* ABOVE THE WATER */}
            <div
              className="absolute inset-x-0 top-0 flex flex-col items-center justify-end px-5 pb-[1.2vh] pt-20 text-center"
              style={{ height: `${WATER_LINE * 100}%` }}
            >
              <p
                className="rv-eyebrow relative mb-3 text-[11px] font-semibold uppercase tracking-[0.38em] text-[#f1d9a8] sm:text-xs"
                style={HIDDEN}
              >
                {HERO_EYEBROW}
              </p>
              <h1
                aria-label={TITLE}
                className={`${displayFont.className} relative select-none text-[clamp(3.1rem,13.5vw,10rem)] leading-none tracking-[0.06em] text-[#fff4d6]`}
                style={HEADING_SHADOW}
              >
                {TITLE.split("").map((char, idx) => (
                  <span key={`${char}-${idx}`} aria-hidden="true" className="rv-letter inline-block" style={HIDDEN}>
                    {char}
                  </span>
                ))}
              </h1>
            </div>

            {/* UNDER THE WATER */}
            <div
              className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center px-5 pb-[10vh] pt-[3vh] text-center"
              style={{ top: `${WATER_LINE * 100}%`, filter: "url(#aq-refract)" }}
            >
              {/* the heading's reflection on the underside of the surface */}
              <div
                aria-hidden="true"
                className="rv-reflect pointer-events-none absolute inset-x-0 top-0 flex h-[15vh] justify-center overflow-hidden pt-[1.2vh]"
                style={{
                  ...HIDDEN,
                  maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.9), transparent)",
                  WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.9), transparent)",
                }}
              >
                <span
                  className={`${displayFont.className} inline-block select-none text-[clamp(3.1rem,13.5vw,10rem)] leading-none tracking-[0.06em] text-[#fff4d6]`}
                  style={{ transform: "scaleY(-1)", filter: "blur(1.5px)" }}
                >
                  {TITLE}
                </span>
              </div>

              <p
                className="rv-sub relative text-base font-medium text-[#fff4d6]/90 sm:text-xl"
                style={{ ...HIDDEN, textShadow: "0 2px 12px rgba(0,0,0,0.7)" }}
              >
                {HERO_SUBTITLE}
              </p>

              {/* Countdown */}
              <div className="rv-count relative mt-8 sm:mt-10" style={HIDDEN}>
                <p
                  className="mb-3 text-[10px] font-semibold uppercase tracking-[0.35em] text-[#fff4d6]/75 sm:mb-4 sm:text-xs"
                  style={{ textShadow: "0 2px 10px rgba(0,0,0,0.7)" }}
                >
                  Begins in
                </p>
                <div className="flex items-stretch justify-center gap-2 sm:gap-4">
                  {timerCells.map((cell) => (
                    <div
                      key={cell.label}
                      className="rv-card w-[4.3rem] rounded-2xl border border-white/25 bg-black/30 py-3 sm:w-28 sm:py-5"
                    >
                      <span
                        key={cell.value}
                        className="cd-num block text-3xl font-semibold tabular-nums leading-none sm:text-5xl"
                        style={{ animation: "cd-tick 0.4s cubic-bezier(0.2,0.8,0.2,1)", textShadow: "0 2px 10px rgba(0,0,0,0.6)" }}
                      >
                        {cell.value}
                      </span>
                      <span className="mt-2 block text-[9px] font-semibold uppercase tracking-[0.22em] text-[#fff4d6]/70 sm:mt-3 sm:text-[11px]">
                        {cell.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <a
                href="/events"
                onClick={(e) => handleNavClick(e, "/events")}
                className="rv-cta relative mt-8 rounded-full bg-[#fff4d6] px-8 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[#0a0f10] transition-colors duration-300 hover:bg-[#f1d9a8] sm:mt-10"
                style={HIDDEN}
              >
                Explore events
              </a>
            </div>
          </div>
          {/* ---------- SILK PAGE (video + text), falls down like cloth ---------- */}
          <div ref={fallRef} className="pointer-events-none absolute inset-0 z-20 will-change-transform">
            <div ref={clothRef} className="relative h-full w-full overflow-hidden bg-[#050808]">
              <canvas ref={canvasRef} className="block h-full w-full" />

              {/* Legibility overlay */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(4,6,8,0.55) 0%, rgba(4,6,8,0.2) 30%, rgba(4,6,8,0.2) 65%, rgba(4,6,8,0.6) 100%)",
                }}
              />

              {/* Text beats */}
              {BEATS.map((beat, i) => (
                <div key={beat.text} className={`absolute inset-0 flex px-6 sm:px-[6vw] ${beat.pos}`}>
                  <div
                    ref={(el) => {
                      beatRefs.current[i] = el;
                    }}
                    className="max-w-[min(92vw,52rem)] will-change-transform"
                    style={{ opacity: 0 }}
                  >
                    <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.35em] text-[#f1d9a8] sm:text-xs">
                      {beat.eyebrow}
                    </p>
                    <p
                      style={BEAT_SHADOW}
                      className={`${displayFont.className} leading-[1.08] tracking-[0.02em] text-[#fff4d6] ${
                        beat.big ? "text-[clamp(2.6rem,8vw,7rem)]" : "text-[clamp(2.1rem,5.6vw,5rem)]"
                      }`}
                    >
                      {beat.text}
                    </p>
                  </div>
                </div>
              ))}

              {/* Fabric folds, visible only while the page is in motion */}
              <div
                ref={foldsRef}
                aria-hidden="true"
                className="absolute inset-0 mix-blend-multiply"
                style={{ background: SILK_FOLDS, opacity: 0 }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Add the About, Sponsors and Contact sections here (ids: about, sponsor, contact) */}
    </main>
  );
}