"use client";
import { useEffect, useRef } from "react";

/*
  Haunted Sanctum Aquarium: midnight-blue & ice-blue night theme matching
  the bluish scene tone, with a Gothic spire castle, gnarled dead trees,
  flapping bats, and pale ice-blue moon above, and deep midnight-blue/teal
  water below with light shafts, caustics, octopuses, squids, jellyfish,
  ghostly eyes, and a dark seabed.
*/

export const WATER_LINE = 0.50;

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

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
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
  return 0.08 + 0.011 * noise(vec2(x * 3.0, 1.0)) + 0.005 * sin(x * 5.0);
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

/* ---------------- Gothic Spire Castle ---------------- */

vec2 gothicTower(vec2 q, float x, float w, float top, float rh, float hasSlit, float aa2) {
  float b = 1.0 - smoothstep(-aa2, aa2, sdBox(q - vec2(x, top * 0.5), vec2(w, top * 0.5)));
  float cap = 1.0 - smoothstep(-aa2, aa2, sdBox(q - vec2(x, top + 0.03), vec2(w * 1.18, 0.045)));
  float notches = (1.0 - smoothstep(-aa2, aa2, sdBox(q - vec2(x, top + 0.055), vec2(w * 1.18, 0.025))))
                * step(0.45, fract((q.x - x) * (5.5 / max(w, 0.15)) + 0.5));
  float battlement = max(cap - notches * 0.85, 0.0);

  vec2 r = vec2(q.x - x, q.y - (top + 0.06));
  float rw = w * 1.12;
  float cone = (1.0 - smoothstep(-aa2, aa2, abs(r.x) - rw * max(0.0, 1.0 - r.y / rh)))
             * step(0.0, r.y) * step(r.y, rh);
  float finial = (1.0 - smoothstep(-aa2, aa2, abs(r.x) - 0.018 * max(0.0, 1.0 - (r.y - rh * 0.78) / (rh * 0.32))))
               * step(rh * 0.78, r.y) * step(r.y, rh * 1.10);

  float slit = 0.0;
  if (hasSlit > 0.5) {
    slit = (1.0 - smoothstep(0.0, 0.022, abs(q.x - x)))
         * step(top - 0.28, q.y) * (1.0 - step(top + 0.02, q.y));
  }

  return vec2(max(max(b, battlement), max(cone, finial)), slit);
}

vec2 gothicCastle(vec2 q, float aa2) {
  float island = 1.0 - smoothstep(-aa2, aa2, q.y - (0.12 * exp(-pow(q.x / 1.9, 2.0))));

  float lowerHall = 1.0 - smoothstep(-aa2, aa2, sdBox(q - vec2(0.0, 0.45), vec2(1.15, 0.34)));
  float midKeep   = 1.0 - smoothstep(-aa2, aa2, sdBox(q - vec2(0.0, 0.95), vec2(0.58, 0.28)));

  vec2 tLeft  = gothicTower(q, -0.78, 0.17, 1.35, 0.85, 0.0, aa2);
  vec2 tMidL  = gothicTower(q, -0.34, 0.14, 1.05, 0.65, 0.0, aa2);
  vec2 tCenter= gothicTower(q,  0.02, 0.20, 1.85, 1.15, 1.0, aa2);
  vec2 tRight = gothicTower(q,  0.68, 0.18, 1.48, 0.95, 0.0, aa2);

  float body = max(max(lowerHall, midKeep), max(tLeft.x, max(tMidL.x, max(tCenter.x, tRight.x))));
  float slits = max(tLeft.y, max(tMidL.y, max(tCenter.y, tRight.y)));
  float mask = max(body, island);

  return vec2(mask, slits);
}

/* ---------------- Angular Gnarled Dead Trees ---------------- */

float drawDeadTrees(inout vec3 col, vec2 p, float uWaterVal, float asp, float aa) {
  float mask = 0.0;

  // Main gnarled tree (right-center shore)
  {
    vec2 q = (p - vec2(asp * 0.60, uWaterVal - 0.004)) / 0.27;
    if (abs(q.x) < 1.9 && q.y > -0.15 && q.y < 1.75) {
      float px = aa / 0.27;
      float d = 1e5;

      d = min(d, sdSegment(q, vec2(-0.14, -0.04), vec2(0.02, 0.14)) - 0.055);
      d = min(d, sdSegment(q, vec2( 0.16, -0.04), vec2(0.04, 0.14)) - 0.050);
      d = min(d, sdSegment(q, vec2( 0.03,  0.12), vec2(0.06, 0.56)) - 0.054);
      d = min(d, sdSegment(q, vec2( 0.06,  0.56), vec2(0.01, 1.02)) - 0.040);
      d = min(d, sdSegment(q, vec2( 0.01,  1.02), vec2(0.07, 1.42)) - 0.025);

      d = min(d, sdSegment(q, vec2(0.07, 1.42), vec2(-0.12, 1.66)) - 0.016);
      d = min(d, sdSegment(q, vec2(-0.12, 1.66), vec2(-0.22, 1.62)) - 0.010);
      d = min(d, sdSegment(q, vec2(0.07, 1.42), vec2( 0.24, 1.62)) - 0.015);
      d = min(d, sdSegment(q, vec2(0.24, 1.62), vec2( 0.34, 1.54)) - 0.009);

      d = min(d, sdSegment(q, vec2( 0.01, 1.02), vec2(-0.36, 1.24)) - 0.026);
      d = min(d, sdSegment(q, vec2(-0.36, 1.24), vec2(-0.46, 1.44)) - 0.014);
      d = min(d, sdSegment(q, vec2(-0.36, 1.24), vec2(-0.62, 1.22)) - 0.013);
      d = min(d, sdSegment(q, vec2(-0.62, 1.22), vec2(-0.72, 1.32)) - 0.009);

      d = min(d, sdSegment(q, vec2(0.01, 1.02), vec2(0.42, 1.16)) - 0.022);
      d = min(d, sdSegment(q, vec2(0.42, 1.16), vec2(0.58, 1.28)) - 0.012);

      d = min(d, sdSegment(q, vec2( 0.06, 0.56), vec2(-0.56, 0.84)) - 0.032);
      d = min(d, sdSegment(q, vec2(-0.56, 0.84), vec2(-0.88, 0.94)) - 0.018);
      d = min(d, sdSegment(q, vec2(-0.88, 0.94), vec2(-0.98, 1.06)) - 0.010);
      d = min(d, sdSegment(q, vec2(-0.56, 0.84), vec2(-0.78, 0.68)) - 0.014);
      d = min(d, sdSegment(q, vec2(-0.78, 0.68), vec2(-0.92, 0.64)) - 0.009);

      d = min(d, sdSegment(q, vec2( 0.03, 0.24), vec2(-0.42, 0.42)) - 0.026);
      d = min(d, sdSegment(q, vec2(-0.42, 0.42), vec2(-0.64, 0.34)) - 0.013);
      d = min(d, sdSegment(q, vec2( 0.06, 0.56), vec2( 0.44, 0.66)) - 0.024);
      d = min(d, sdSegment(q, vec2( 0.44, 0.66), vec2( 0.64, 0.78)) - 0.013);

      mask = max(mask, 1.0 - smoothstep(-px, px, d));
    }
  }

  // Secondary smaller angular dead tree on the left
  {
    vec2 q = (p - vec2(asp * 0.16, uWaterVal - 0.004)) / 0.17;
    if (abs(q.x) < 1.9 && q.y > -0.15 && q.y < 1.55) {
      float px = aa / 0.17;
      float d = 1e5;
      d = min(d, sdSegment(q, vec2(-0.08, -0.04), vec2(0.02, 0.12)) - 0.042);
      d = min(d, sdSegment(q, vec2( 0.08, -0.04), vec2(0.02, 0.12)) - 0.038);
      d = min(d, sdSegment(q, vec2( 0.02,  0.10), vec2(-0.03, 0.52)) - 0.038);
      d = min(d, sdSegment(q, vec2(-0.03,  0.52), vec2( 0.05, 0.94)) - 0.025);
      d = min(d, sdSegment(q, vec2( 0.05,  0.94), vec2(-0.12, 1.24)) - 0.015);
      d = min(d, sdSegment(q, vec2(-0.12,  1.24), vec2(-0.22, 1.22)) - 0.009);
      d = min(d, sdSegment(q, vec2( 0.05,  0.94), vec2( 0.24, 1.16)) - 0.014);
      d = min(d, sdSegment(q, vec2(-0.03,  0.52), vec2(-0.44, 0.74)) - 0.022);
      d = min(d, sdSegment(q, vec2(-0.44,  0.74), vec2(-0.60, 0.84)) - 0.012);
      d = min(d, sdSegment(q, vec2(-0.03,  0.52), vec2( 0.38, 0.68)) - 0.020);
      d = min(d, sdSegment(q, vec2( 0.38,  0.68), vec2( 0.52, 0.78)) - 0.011);

      mask = max(mask, 1.0 - smoothstep(-px, px, d));
    }
  }

  col = mix(col, vec3(0.002, 0.006, 0.012), mask * 0.98);
  return mask;
}

/* ---------------- Flapping Bats Above Water ---------------- */

void drawBats(inout vec3 col, vec2 p, float t, float asp) {
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 6.1 + 4.0);
    float h2 = hash11(fi * 11.3 + 9.0);
    float h3 = hash11(fi * 19.1 + 2.0);

    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float scale = 0.015 + 0.009 * h3;
    float span = asp + 0.4;
    float sp = 0.06 + 0.05 * h2;
    float bx = fract(t * sp * dir / span + h1 * 6.0) * span - 0.2;
    float by = mix(uWater + 0.09, 0.90, h3) + 0.015 * sin(t * 1.8 + fi * 2.5);

    vec2 q = (p - vec2(bx, by)) / scale;
    q.x *= dir;

    if (abs(q.x) < 2.4 && abs(q.y) < 1.5) {
      float px = 1.5 / (uRes.y * scale);
      float flap = sin(t * 13.0 + fi * 2.7);

      float dBody = length(vec2(q.x * 1.4, q.y * 1.1)) - 0.24;
      float dEarL = sdSegment(q, vec2(-0.08, 0.16), vec2(-0.14, 0.38)) - 0.04;
      float dEarR = sdSegment(q, vec2( 0.08, 0.16), vec2( 0.14, 0.38)) - 0.04;

      float wTipY = flap * 0.34 + 0.12;
      float dWingL1 = sdSegment(q, vec2(-0.14, 0.06), vec2(-0.75, wTipY)) - 0.055;
      float dWingL2 = sdSegment(q, vec2(-0.75, wTipY), vec2(-1.35, wTipY * 0.55 - 0.12)) - 0.045;
      float dWingL3 = sdSegment(q, vec2(-0.12, -0.06), vec2(-0.75, wTipY - 0.18)) - 0.045;

      float dWingR1 = sdSegment(q, vec2( 0.14, 0.06), vec2( 0.75, wTipY)) - 0.055;
      float dWingR2 = sdSegment(q, vec2( 0.75, wTipY), vec2( 1.35, wTipY * 0.55 - 0.12)) - 0.045;
      float dWingR3 = sdSegment(q, vec2( 0.12, -0.06), vec2( 0.75, wTipY - 0.18)) - 0.045;

      float dBat = min(
        min(min(dBody, dEarL), dEarR),
        min(min(min(dWingL1, dWingL2), dWingL3), min(min(dWingR1, dWingR2), dWingR3))
      );
      float batMask = 1.0 - smoothstep(-px, px, dBat);
      col = mix(col, vec3(0.004, 0.011, 0.020), batMask * 0.95);
    }
  }
}

/* ---------------- Octopuses (Deep Blue-Slate & Ice/Amber Eyes) ---------------- */

void drawOctopuses(inout vec3 col, vec2 p, float t, float asp, float dn) {
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 8.3 + 2.0);
    float h2 = hash11(fi * 14.7 + 5.0);
    float h3 = hash11(fi * 21.1 + 9.0);

    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float scale = 0.042 + 0.014 * h3;
    float span = asp + 0.55;
    float sp = 0.022 + 0.016 * h2;
    float ox = fract(t * sp * dir / span + h1 * 4.0) * span - 0.275;
    float oy = mix(0.18, uWater - 0.12, h3) + 0.018 * sin(t * 1.15 + fi * 2.3);

    vec2 q = (p - vec2(ox, oy)) / scale;
    q.x *= dir;

    if (abs(q.x) < 2.8 && abs(q.y) < 2.4) {
      float px = 1.5 / (uRes.y * scale);
      float pulse = sin(t * 3.0 + fi * 2.1);

      vec2 mantleCenter = vec2(-0.22 + pulse * 0.04, 0.34 - pulse * 0.03);
      float dMantle = length((q - mantleCenter) / vec2(0.58, 0.46)) - 1.0;
      float dHead = length((q - vec2(0.08, 0.04)) / vec2(0.42, 0.34)) - 1.0;

      float dArms = 1e5;
      for (int a = 0; a < 6; a++) {
        float fa = float(a);
        float lane = (fa - 2.5) * 0.22;
        float phase = t * 4.2 + fi * 1.7 + fa * 0.95;

        vec2 p0 = vec2(-0.08 + abs(lane) * 0.12, -0.06 + lane * 0.35);
        vec2 p1 = vec2(-0.55, -0.18 + lane * 0.75 + sin(phase) * 0.14);
        vec2 p2 = vec2(-1.05, -0.32 + lane * 1.10 + sin(phase - 1.1) * 0.22);
        vec2 p3 = vec2(-1.42 + cos(phase - 1.8) * 0.14, -0.22 + lane * 1.25 + sin(phase - 2.1) * 0.26);

        dArms = min(dArms, sdSegment(q, p0, p1) - 0.11);
        dArms = min(dArms, sdSegment(q, p1, p2) - 0.085);
        dArms = min(dArms, sdSegment(q, p2, p3) - 0.055);
        dArms = min(dArms, length(q - p3) - 0.028);
      }

      float dOcto = min(min(dMantle, dHead), dArms);
      float octoMask = 1.0 - smoothstep(-px, px, dOcto);

      vec3 bodyCol = mix(vec3(0.06, 0.18, 0.28), vec3(0.14, 0.33, 0.46), clamp(q.y * 0.55 + 0.45, 0.0, 1.0));
      bodyCol *= mix(1.0, 0.74, dn);

      vec2 eye1 = q - vec2(0.24, 0.12);
      vec2 eye2 = q - vec2(0.04, 0.16);
      float eyeMask = max(
        1.0 - smoothstep(-px, px, length(eye1) - 0.085),
        1.0 - smoothstep(-px, px, length(eye2) - 0.075)
      );
      vec3 eyeCol = mod(fi, 2.0) < 0.5 ? vec3(0.76, 0.92, 0.98) : vec3(1.0, 0.78, 0.38);

      vec3 finalCol = mix(bodyCol, eyeCol, eyeMask);
      col = mix(col, finalCol, octoMask * 0.92);
    }
  }
}

/* ---------------- Deep-Sea Squid (Midnight Blue & Ice Glow) ---------------- */

void drawSquids(inout vec3 col, vec2 p, float t, float asp, float dn) {
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 9.1 + 13.0);
    float h2 = hash11(fi * 15.3 + 17.0);
    float h3 = hash11(fi * 23.7 + 21.0);

    float dir = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
    float scale = 0.032 + 0.011 * h3;
    float span = asp + 0.5;
    float sp = 0.034 + 0.024 * h2;
    float sx = fract(t * sp * dir / span + h1 * 5.0) * span - 0.25;
    float sy = mix(0.15, uWater - 0.12, h3) + 0.016 * cos(t * 1.45 + fi * 2.1);

    vec2 q = (p - vec2(sx, sy)) / scale;
    q.x *= dir;

    if (abs(q.x) < 2.8 && abs(q.y) < 1.8) {
      float px = 1.5 / (uRes.y * scale);
      float jet = sin(t * 4.5 + fi * 2.4);

      float mLen = clamp((q.x - 0.10) / 1.25, 0.0, 1.0);
      float mRad = 0.32 * sin(mLen * 3.14159) * (1.0 - 0.25 * mLen) + 0.04 * (1.0 - mLen);
      float dMantle = (abs(q.y) - mRad);
      float mantleMask = (1.0 - smoothstep(-px, px, dMantle)) * step(0.08, q.x) * (1.0 - step(1.36, q.x));

      float finSpan = 0.44 + 0.08 * jet;
      float finX = clamp((q.x - 0.72) / 0.58, 0.0, 1.0);
      float finW = finSpan * sin(finX * 3.14159);
      float dFins = abs(q.y) - finW;
      float finMask = (1.0 - smoothstep(-px, px, dFins)) * step(0.72, q.x) * (1.0 - step(1.30, q.x));

      float dHead = length((q - vec2(-0.04, 0.0)) / vec2(0.24, 0.24)) - 1.0;
      float headMask = 1.0 - smoothstep(-px, px, dHead);

      float dTent = 1e5;
      for (int k = 0; k < 5; k++) {
        float fk = float(k);
        float lane = (fk - 2.0) * 0.11;
        float ph = t * 5.2 + fi * 1.9 + fk * 0.8;
        vec2 t0 = vec2(-0.18, lane * 0.7);
        vec2 t1 = vec2(-0.75, lane * 1.15 + sin(ph) * 0.10);
        vec2 t2 = vec2(-1.38, lane * 1.35 + sin(ph - 1.3) * 0.16);
        dTent = min(dTent, sdSegment(q, t0, t1) - 0.048);
        dTent = min(dTent, sdSegment(q, t1, t2) - 0.026);
      }
      float tentMask = 1.0 - smoothstep(-px, px, dTent);

      float squidMask = clamp(max(max(mantleMask, finMask * 0.85), max(headMask, tentMask)), 0.0, 1.0);

      vec3 squidCol = mix(vec3(0.07, 0.20, 0.31), vec3(0.22, 0.46, 0.60), finMask * 0.5 + 0.25);
      squidCol *= mix(1.0, 0.74, dn);

      float eye = 1.0 - smoothstep(-px, px, length(q - vec2(-0.04, 0.11)) - 0.055);
      squidCol = mix(squidCol, vec3(0.76, 0.93, 0.98), eye);

      col = mix(col, squidCol, squidMask * 0.90);
    }
  }
}

/* ---------------- Bioluminescent Jellyfish (Ice-Blue & Cerulean) ---------------- */

void drawJellyfish(inout vec3 col, vec2 p, float t, float asp, float dn) {
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float h1 = hash11(fi * 7.7 + 31.0);
    float h2 = hash11(fi * 13.3 + 37.0);
    float h3 = hash11(fi * 19.9 + 41.0);

    float scale = 0.028 + 0.011 * h3;
    float jx = mix(0.10, asp - 0.10, h1) + 0.035 * sin(t * 0.45 + fi * 2.2);
    float jy = mix(0.16, uWater - 0.11, h2) + 0.025 * sin(t * 0.95 + fi * 1.8);

    vec2 q = (p - vec2(jx, jy)) / scale;

    if (abs(q.x) < 1.8 && abs(q.y) < 2.6) {
      float px = 1.5 / (uRes.y * scale);
      float pulse = sin(t * 3.4 + fi * 2.0);
      float bellW = 0.68 - 0.12 * pulse;
      float bellH = 0.48 + 0.08 * pulse;

      float scallop = 0.045 * cos(q.x * 11.0 + t * 2.0);
      float dDome = length(vec2(q.x / bellW, max(q.y, 0.0) / bellH)) - 1.0;
      float bellMask = (1.0 - smoothstep(-px, px, dDome)) * step(scallop - 0.04, q.y);

      float dTent = 1e5;
      for (int k = 0; k < 5; k++) {
        float fk = float(k);
        float tx = (fk - 2.0) * 0.22 * (bellW / 0.68);
        float ph = t * 3.2 + fi * 1.5 + fk * 1.1;
        vec2 a0 = vec2(tx, 0.0);
        vec2 a1 = vec2(tx + sin(ph) * 0.14, -0.55);
        vec2 a2 = vec2(tx + sin(ph - 1.2) * 0.22, -1.15);
        vec2 a3 = vec2(tx + sin(ph - 2.4) * 0.28, -1.68);
        dTent = min(dTent, sdSegment(q, a0, a1) - 0.032);
        dTent = min(dTent, sdSegment(q, a1, a2) - 0.022);
        dTent = min(dTent, sdSegment(q, a2, a3) - 0.015);
      }
      float tentMask = 1.0 - smoothstep(-px, px, dTent);

      vec3 jellyTint = mod(fi, 2.0) < 0.5 ? vec3(0.42, 0.78, 0.94) : vec3(0.56, 0.74, 0.96);
      jellyTint *= mix(1.0, 0.78, dn);

      col += jellyTint * exp(-length(q - vec2(0.0, 0.15)) * 1.8) * 0.12;
      float rimGlow = smoothstep(0.65, 1.0, length(vec2(q.x / bellW, max(q.y, 0.0) / bellH)));
      col = mix(col, jellyTint * (0.48 + 0.52 * rimGlow), bellMask * 0.64);
      col = mix(col, jellyTint * 0.74, tentMask * 0.58);
    }
  }
}

/* ---------------- Ghostly Eyes in the Dark Water ---------------- */

float ghostEyes(vec2 p, float t, float idx) {
  float h1 = hash11(idx * 13.7 + 1.0);
  float h2 = hash11(idx * 29.3 + 4.0);
  float h3 = hash11(idx * 41.1 + 7.0);
  float gx = mix(0.12, 0.88, h1) + 0.03 * sin(t * 0.4 + idx * 2.0);
  float gy = mix(0.15, uWater - 0.11, h2) + 0.015 * cos(t * 0.55 + idx * 1.7);
  float sp = 0.015;
  float ang = 0.22 * sin(t * 0.3 + idx * 3.0);
  mat2 r = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 q = r * (p - vec2(gx, gy));
  float e1 = length((q - vec2(-sp, 0.0)) / vec2(0.011, 0.0042));
  float e2 = length((q - vec2( sp, 0.0)) / vec2(0.011, 0.0042));
  float blink = smoothstep(0.04, 0.10, abs(sin(t * (0.45 + 0.5 * h3) + idx * 5.0)));
  return (exp(-e1 * e1 * 3.2) + exp(-e2 * e2 * 3.2)) * blink * 0.42;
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

  float csz = 0.072;
  float ccx = asp * 0.82;

  if (depth < 0.0) {
    /* ---------------- ABOVE THE WATER: midnight-blue night, dead trees & Gothic castle ---------------- */
    float h = -depth;
    float hf = uv.y - uWater;

    col = mix(vec3(0.022, 0.088, 0.142), vec3(0.004, 0.011, 0.024), smoothstep(0.0, 0.55, h));

    // large pale ice-blue moon right behind the castle & dead trees
    vec2 mp = vec2(ccx - 0.04, uWater + 0.21);
    float md = length(p - mp);
    col += vec3(0.12, 0.28, 0.42) * exp(-md * 3.0);
    col += vec3(0.48, 0.76, 0.88) * exp(-md * 9.0) * 0.28;
    col = mix(col, vec3(0.72, 0.88, 0.95), (1.0 - smoothstep(0.125 - aa, 0.125 + aa, md)) * 0.80);

    // twinkling blue-white stars
    vec2 sg = p * 48.0;
    vec2 sid = floor(sg);
    vec2 sf = fract(sg) - 0.5;
    float sh = hash21(sid);
    vec2 sc = (vec2(hash21(sid + 1.0), hash21(sid + 2.0)) - 0.5) * 0.6;
    float star = step(0.93, sh) * (1.0 - smoothstep(0.0, 0.07 + 0.05 * hash21(sid + 4.0), length(sf - sc)));
    star *= 0.5 + 0.5 * sin(t * (0.8 + 2.0 * hash21(sid + 8.0)) + sh * 40.0);
    col += vec3(0.66, 0.86, 0.95) * star * smoothstep(0.04, 0.25, h) * 0.75;

    // Gothic castle
    vec2 cst = gothicCastle(vec2(p.x - ccx, hf) / csz, aa / csz);
    col = mix(col, vec3(0.002, 0.007, 0.014), cst.x);
    col += vec3(1.0, 0.76, 0.34) * cst.y * 0.95;

    // angular gnarled dead trees
    drawDeadTrees(col, p, uWater, asp, aa);

    // bats gliding across the sky
    drawBats(col, p, t, asp);

    // low blue-slate mist along the waterline
    col += vec3(0.12, 0.26, 0.38) * exp(-h * 15.0) * 0.25;
    float mist = noise(vec2(p.x * 2.5 + t * 0.04, h * 9.0 - t * 0.02));
    col += vec3(0.08, 0.18, 0.28) * mist * exp(-h * 7.0) * 0.20;
  } else {
    /* ---------------- UNDER THE WATER: deep midnight-blue & teal depth ---------------- */
    float fl = floorY(p.x);
    float dn = clamp(depth / max(uWater, 0.001), 0.0, 1.0);

    vec3 shallow = vec3(0.028, 0.118, 0.182);
    vec3 mid     = vec3(0.010, 0.044, 0.082);
    vec3 deep    = vec3(0.003, 0.010, 0.022);
    col = mix(shallow, mid, smoothstep(0.0, 0.38, dn));
    col = mix(col, deep, smoothstep(0.30, 1.0, dn));

    // blue-tinted light shafts from the surface
    float slant = p.x + p.y * 0.5;
    float r1 = sin(slant * 5.0 + sin(t * 0.21) * 1.4 + sin(slant * 2.3 - t * 0.14) * 1.6) * 0.5 + 0.5;
    float r2 = sin(slant * 11.0 - t * 0.27 + 1.7) * 0.5 + 0.5;
    float r3 = sin(slant * 2.1 + t * 0.11) * 0.5 + 0.5;
    float shafts = pow(r1 * r2, 2.2) * (0.5 + 0.5 * r3);
    col += vec3(0.32, 0.62, 0.78) * shafts * exp(-depth * 3.0) * 0.24;

    // caustic shimmer in the upper water
    float cs = min(caustic(p * 0.6, t * 0.5), 1.5);
    col += vec3(0.32, 0.60, 0.76) * cs * 0.11 * exp(-depth * 4.4);

    // subtle rim just under the surface
    col += vec3(0.40, 0.70, 0.84) * exp(-depth * 30.0) * 0.22;

    // castle reflection & shadow in the water
    if (depth < 0.18) {
      float rx = p.x + 0.006 * sin(depth * 180.0 - t * 2.5) * (0.3 + depth * 6.0);
      vec2 rf = gothicCastle(vec2(rx - ccx, depth) / csz, aa / csz);
      float rfade = exp(-depth * 20.0) * 0.48;
      col = mix(col, vec3(0.002, 0.008, 0.016), rf.x * rfade);
      col += vec3(1.0, 0.76, 0.34) * rf.y * rfade * 0.45;
    }

    // octopuses, deep-sea squid, and jellyfish
    drawJellyfish(col, p, t, asp, dn);
    drawSquids(col, p, t, asp, dn);
    drawOctopuses(col, p, t, asp, dn);

    // faint ghostly eyes in the depths
    for (int g = 0; g < 3; g++) {
      col += vec3(0.62, 0.86, 0.94) * ghostEyes(p, t, float(g));
    }

    // rising bubbles (6 bubbles)
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float stream = mod(fi, 3.0);
      float bx0 = stream < 1.0 ? asp * 0.16 : (stream < 2.0 ? asp * 0.84 : hash11(fi + 70.0) * asp);
      float bsp = 0.045 + 0.06 * hash11(fi + 80.0);
      float life = fract(t * bsp + hash11(fi + 90.0));
      float r = (0.003 + 0.005 * hash11(fi + 100.0)) * (0.8 + 0.5 * life);
      float by = 0.09 + life * (uWater - 0.11);
      float bx = bx0 + (hash11(fi + 110.0) - 0.5) * 0.03 + sin(t * 1.6 + fi * 2.3) * 0.008 * (0.5 + life);
      vec2 dd = p - vec2(bx, by);
      float d = length(dd);
      if (d < r * 1.6) {
        float fill = 1.0 - smoothstep(r * 0.9, r, d);
        float rim = smoothstep(r * 0.6, r * 0.95, d) * fill;
        float hl = 1.0 - smoothstep(0.0, r * 0.28, length(dd - vec2(-0.3, 0.3) * r));
        float fade = 1.0 - smoothstep(0.92, 1.0, life);
        col += vec3(0.50, 0.78, 0.90) * (rim * 0.38 + hl * 0.58 + fill * 0.04) * fade;
      }
    }

    // dark floor
    if (uv.y < fl + aa) {
      float n = noise(p * 55.0) * 0.5 + noise(p * 17.0) * 0.5;
      vec3 sand = mix(vec3(0.02, 0.05, 0.08), vec3(0.09, 0.13, 0.16), n);
      float cc = min(caustic(p * 1.1, t * 0.6), 1.5);
      sand *= 0.22 + 1.05 * cc;
      sand = mix(sand, deep * 2.0 + vec3(0.005, 0.015, 0.028), 0.45);
      sand *= 0.55 + 0.45 * smoothstep(0.0, 0.07, uv.y);
      col = mix(col, sand, 1.0 - smoothstep(fl - aa, fl + aa, uv.y));
    }
  }

  // moonlit meniscus line along the surface
  col += vec3(0.64, 0.86, 0.95) * (1.0 - smoothstep(0.0, 0.007, abs(depth))) * 0.44;

  // glass edges and vignette
  float ge = min(uv.x, 1.0 - uv.x);
  col += vec3(0.24, 0.48, 0.62) * (1.0 - smoothstep(0.0, 0.012, ge)) * 0.12;
  vec2 c = uv - 0.5;
  col *= 1.0 - 0.92 * dot(c, c);

  // subtle dark atmospheric veil so the timer / foreground text reads cleanly
  col *= 0.84;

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

    let q = window.innerWidth < 700 ? 0.6 : 0.8;
    let time = 0;
    let last = performance.now();
    let slow = 0;
    let rafId = 0;
    let visible = true;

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
      if (ny > waterUv + 0.1) return false;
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
      {/* Dark atmospheric gradient layer behind foreground UI / timer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-black/25 to-black/55"
      />
      <div
        ref={fallbackRef}
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          display: "none",
          background:
            "linear-gradient(180deg, #020810 0%, #071b2b 50%, #1d4c66 52%, #05121e 68%, #010409 100%)",
        }}
      />
    </>
  );
}
