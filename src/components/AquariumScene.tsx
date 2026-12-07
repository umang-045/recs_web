"use client";
import { useEffect, useRef } from "react";

/*
  Aquarium: a side-on cross-section of a fish tank, drawn in one fragment shader.
  Above the surface is the dark room (the heading lives here); below it is the
  water: light shafts, caustics, swimming fish, kelp, rising bubbles, drifting
  particles and a sandy floor. The pointer disturbs the surface.
*/

// Where the water surface sits, as a fraction of the height measured from the TOP.
// The page layout uses the same number, so the heading always sits above the water.
export const WATER_LINE = 0.42;

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform float uTime;
uniform float uWater;   // surface height, 0 = bottom, 1 = top
uniform vec3 uPoke;     // x (aspect units), start time, amplitude

float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

// water surface height offset at horizontal position x
float surf(float x) {
  float t = uTime;
  float h = 0.0045 * sin(x * 7.0 + t * 1.1)
          + 0.0030 * sin(x * 15.0 - t * 1.7 + 1.3)
          + 0.0015 * sin(x * 31.0 + t * 2.6);
  float age = t - uPoke.y;
  float r = abs(x - uPoke.x);
  float front = 1.0 - smoothstep(age * 0.45, age * 0.45 + 0.06, r);
  h += uPoke.z * sin(r * 38.0 - age * 7.0) * exp(-r * 2.5) * exp(-age * 1.1) * front;
  return h;
}

float floorY(float x) {
  return 0.085 + 0.012 * noise(vec2(x * 3.0, 1.0)) + 0.006 * sin(x * 5.0);
}

// tileable water caustics
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  const float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

// slowly sinking particles
float snow(vec2 p, float scale, float speed, float seed) {
  vec2 q = p * scale + vec2(seed * 13.7, 0.0);
  q.y += uTime * speed;
  q.x += sin(q.y * 0.7 + seed) * 0.25;
  vec2 id = floor(q);
  vec2 fr = fract(q);
  float r = hash21(id + seed);
  vec2 c = vec2(hash21(id + seed + 1.7), hash21(id + seed + 5.3));
  float rad = 0.03 + 0.035 * r;
  float vis = step(0.6, hash21(id + seed + 9.1));
  float tw = 0.6 + 0.4 * sin(uTime * (0.5 + r * 1.5) + r * 20.0);
  return (1.0 - smoothstep(rad * 0.3, rad, length(fr - c))) * vis * tw;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  float t = uTime;
  float aa = 1.5 / uRes.y;

  float sy = uWater + surf(p.x);
  float depth = sy - uv.y;   // > 0 means underwater
  vec3 col;

  if (depth < 0.0) {
    /* ---------------- ABOVE THE WATER: the dark room ---------------- */
    float h = -depth;
    col = mix(vec3(0.06, 0.20, 0.22), vec3(0.008, 0.03, 0.045), smoothstep(0.0, 0.5, h));
    vec2 lampD = (p - vec2(asp * 0.78, 1.02)) * vec2(1.0, 1.5);
    col += vec3(0.10, 0.15, 0.13) * exp(-length(lampD) * 2.2);       // tank lamp
    col += vec3(0.10, 0.30, 0.30) * exp(-h * 16.0) * 0.55;           // glow hugging the surface
  } else {
    /* ---------------- UNDER THE WATER ---------------- */
    float fl = floorY(p.x);
    float dn = clamp(depth / max(uWater, 0.001), 0.0, 1.0);

    vec3 shallow = vec3(0.13, 0.66, 0.64);
    vec3 mid = vec3(0.03, 0.34, 0.45);
    vec3 deep = vec3(0.006, 0.075, 0.15);
    col = mix(shallow, mid, smoothstep(0.0, 0.38, dn));
    col = mix(col, deep, smoothstep(0.30, 1.0, dn));

    // light shafts from the surface
    float slant = p.x + p.y * 0.5;
    float r1 = sin(slant * 5.0 + sin(t * 0.21) * 1.4 + sin(slant * 2.3 - t * 0.14) * 1.6) * 0.5 + 0.5;
    float r2 = sin(slant * 11.0 - t * 0.27 + 1.7) * 0.5 + 0.5;
    float r3 = sin(slant * 2.1 + t * 0.11) * 0.5 + 0.5;
    float shafts = pow(r1 * r2, 2.2) * (0.5 + 0.5 * r3);
    col += vec3(0.55, 0.95, 0.85) * shafts * exp(-depth * 2.6) * 0.55;

    // caustic shimmer in the upper water
    float cs = min(caustic(p * 0.6, t * 0.5), 1.5);
    col += vec3(0.45, 0.90, 0.80) * cs * 0.16 * exp(-depth * 4.0);

    // brighter band just under the surface
    col += vec3(0.40, 0.85, 0.80) * exp(-depth * 28.0) * 0.35;

    // kelp
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float x0 = (fi + 0.5) / 7.0 * asp + (hash11(fi + 50.0) - 0.5) * 0.12;
      float hk = 0.16 + 0.22 * hash11(fi + 60.0);
      float yr = (uv.y - floorY(x0)) / hk;
      if (yr > 0.0 && yr < 1.0) {
        for (int j = 0; j < 2; j++) {
          float fj = float(j);
          float sway = sin(t * 0.7 + fi * 1.9 + fj * 1.3 + yr * 3.5) * 0.025 * yr * yr;
          float w = 0.007 * (1.0 - 0.75 * yr) + 0.0015 * sin(yr * 12.0 + fi);
          float d = abs(p.x - x0 - fj * 0.013 - sway);
          float m = 1.0 - smoothstep(w - aa, w + aa, d);
          vec3 kc = mix(vec3(0.02, 0.18, 0.12), vec3(0.12, 0.46, 0.26), yr);
          kc *= mix(1.0, 0.55, dn);
          col = mix(col, kc, m * 0.9);
        }
      }
    }

    // fish
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float h1 = hash11(fi + 1.0);
      float h2 = hash11(fi + 11.0);
      float h3 = hash11(fi + 21.0);
      float dir = h1 > 0.5 ? 1.0 : -1.0;
      float size = 0.020 + 0.020 * h3;
      float span = asp + 0.4;
      float sp = 0.03 + 0.04 * h2;
      float fx = fract(t * sp * dir / span + h1 * 7.0) * span - 0.2;
      float fy = mix(0.20, uWater - 0.09, h3) + 0.012 * sin(t * 1.1 + fi * 2.3);
      vec2 q = (p - vec2(fx, fy)) / size;
      q.x *= dir;   // the head always points along +x in local space
      if (abs(q.x) < 3.2 && abs(q.y) < 2.0) {
        float px = 1.5 / (uRes.y * size);
        float bodyD = length(vec2(q.x, q.y / 0.55)) - 1.0;
        float body = 1.0 - smoothstep(-px, px, bodyD);
        float tt = -q.x - 0.75;
        float wag = sin(t * 7.0 + fi * 3.0) * 0.18 * max(tt, 0.0);
        float tailHalf = tt * 0.7;
        float tail = step(0.0, tt) * (1.0 - step(1.0, tt))
                   * (1.0 - smoothstep(tailHalf - px, tailHalf + px, abs(q.y - wag)));
        float fish = max(body, tail);
        vec3 base = 0.55 + 0.45 * cos(6.28318 * (h1 + vec3(0.0, 0.33, 0.67)));
        base = mix(base, vec3(1.0, 0.55, 0.2), step(0.5, h2) * 0.6);
        vec3 fc = base * mix(1.15, 0.6, smoothstep(-0.5, 0.6, q.y));
        fc *= 0.85 + 0.15 * step(0.5, fract(q.x * 1.3 + 0.2));
        float eye = 1.0 - smoothstep(0.10 - px, 0.10 + px, length(q - vec2(0.62, 0.12)));
        fc = mix(fc, vec3(0.02), eye);
        fc *= mix(1.0, 0.45, dn);
        fc = mix(fc, deep, 0.15);
        col = mix(col, fc, fish);
      }
    }

    // bubbles: two aerator streams plus a few strays
    for (int i = 0; i < 18; i++) {
      float fi = float(i);
      float stream = mod(fi, 3.0);
      float bx0 = stream < 1.0 ? asp * 0.14 : (stream < 2.0 ? asp * 0.86 : hash11(fi + 70.0) * asp);
      float bsp = 0.05 + 0.07 * hash11(fi + 80.0);
      float life = fract(t * bsp + hash11(fi + 90.0));
      float r = (0.0035 + 0.006 * hash11(fi + 100.0)) * (0.8 + 0.5 * life);
      float by = 0.09 + life * (uWater - 0.11);
      float bx = bx0 + (hash11(fi + 110.0) - 0.5) * 0.03 + sin(t * 1.6 + fi * 2.3) * 0.008 * (0.5 + life);
      vec2 dd = p - vec2(bx, by);
      float d = length(dd);
      if (d < r * 1.6) {
        float fill = 1.0 - smoothstep(r * 0.9, r, d);
        float rim = smoothstep(r * 0.6, r * 0.95, d) * fill;
        float hl = 1.0 - smoothstep(0.0, r * 0.28, length(dd - vec2(-0.3, 0.3) * r));
        float fade = 1.0 - smoothstep(0.92, 1.0, life);
        col += vec3(0.70, 0.95, 1.0) * (rim * 0.55 + hl * 0.8 + fill * 0.06) * fade;
      }
    }

    // drifting particles
    float sn = snow(p, 14.0, 0.05, 1.0) * 0.6 + snow(p, 26.0, 0.08, 2.0) * 0.4;
    col += vec3(0.70, 0.95, 0.90) * sn * 0.30 * (1.0 - 0.6 * dn);

    // sandy floor
    if (uv.y < fl + aa) {
      float n = noise(p * 55.0) * 0.5 + noise(p * 17.0) * 0.5;
      vec3 sand = mix(vec3(0.40, 0.34, 0.24), vec3(0.74, 0.66, 0.50), n);
      float cc = min(caustic(p * 1.1, t * 0.6), 1.5);
      sand *= 0.28 + 1.35 * cc;
      sand = mix(sand, deep * 2.0 + vec3(0.02, 0.06, 0.07), 0.4);
      sand *= 0.55 + 0.45 * smoothstep(0.0, 0.07, uv.y);
      col = mix(col, sand, 1.0 - smoothstep(fl - aa, fl + aa, uv.y));
    }
  }

  // the bright meniscus line along the surface
  col += vec3(0.75, 1.0, 0.95) * (1.0 - smoothstep(0.0, 0.007, abs(depth))) * 0.55;

  // glass edges and vignette
  float ge = min(uv.x, 1.0 - uv.x);
  col += vec3(0.5, 0.8, 0.8) * (1.0 - smoothstep(0.0, 0.012, ge)) * 0.18;
  vec2 c = uv - 0.5;
  col *= 1.0 - 0.9 * dot(c, c);

  col += (hash21(gl_FragCoord.xy + fract(t) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export default function AquariumScene({ activeRef }: { activeRef: { current: boolean } }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const showFallback = () => {
      if (fallbackRef.current) fallbackRef.current.style.display = "block";
    };

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    }) as WebGLRenderingContext | null;
    if (!gl) {
      showFallback();
      return;
    }

    let prog: WebGLProgram;
    let buf: WebGLBuffer;
    let uRes: WebGLUniformLocation | null;
    let uTime: WebGLUniformLocation | null;
    let uWater: WebGLUniformLocation | null;
    let uPoke: WebGLUniformLocation | null;

    try {
      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
        return s;
      };
      prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || "link");
      gl.useProgram(prog);

      buf = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      uRes = gl.getUniformLocation(prog, "uRes");
      uTime = gl.getUniformLocation(prog, "uTime");
      uWater = gl.getUniformLocation(prog, "uWater");
      uPoke = gl.getUniformLocation(prog, "uPoke");
    } catch (err) {
      console.warn("[aquarium] setup failed", err);
      showFallback();
      return;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const waterUv = 1 - WATER_LINE;

    let q = window.innerWidth < 700 ? 0.6 : 0.8; // render resolution scale
    let time = 0;
    let last = performance.now();
    let slow = 0;
    let rafId = 0;
    let visible = true;

    // surface disturbance from the pointer
    let pokeX = 0;
    let pokeT = -100;
    let pokeAmp = 0;
    let lastPokeAt = 0;
    let prev: { x: number; y: number } | null = null;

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

    const poke = (clientX: number, clientY: number, amp: number) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (clientX - rect.left) / rect.width;
      const ny = 1 - (clientY - rect.top) / rect.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return false;
      if (ny > waterUv + 0.1) return false; // only when the pointer is in or just above the water
      pokeX = nx * (rect.width / rect.height);
      pokeT = time;
      pokeAmp = amp;
      return true;
    };

    const onMove = (e: PointerEvent) => {
      if (!activeRef.current || !visible) return;
      const now = performance.now();
      if (prev && now - lastPokeAt > 70) {
        const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
        if (dist > 8 && poke(e.clientX, e.clientY, Math.min(0.007, dist * 0.00008))) lastPokeAt = now;
      }
      prev = { x: e.clientX, y: e.clientY };
    };
    const onDown = (e: PointerEvent) => {
      if (!activeRef.current || !visible) return;
      poke(e.clientX, e.clientY, 0.014);
    };
    const onLeave = () => {
      prev = null;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);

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
      if (slow > 40 && q > 0.4) {
        q *= 0.86;
        slow = 0;
        resize();
      }

      time += dt * (reduceMotion ? 0.3 : 1);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, time);
      gl.uniform1f(uWater, waterUv);
      gl.uniform3f(uPoke, pokeX, pokeT, pokeAmp);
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
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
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
          background:
            "linear-gradient(180deg, #03090c 0%, #0a2a2e 40%, #1a7a78 42%, #0a4a5c 60%, #03182a 100%)",
        }}
      />
    </>
  );
}