// Qads liquid look — the mercury itself (WebGL2 fragment shader). Input: the liquid field of the
// text (field.ts), a few beads and ripples (motion.ts) and a studio to reflect. For every pixel it
// finds the liquid's height (a round shoulder at the outline, a low dome over thick strokes, beads
// fused in, slow swell on top), takes the surface normal from it and mirrors the studio in it.
// No lighting model beyond that: liquid metal is its reflections.

export const MAX_BANDS = 6

export const LIQUID_VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`

export const LIQUID_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D uField;   // R liquid field, G wide field, B tinted share
uniform sampler2D uPrev;    // the field before the text changed
uniform vec2 uRes;          // canvas, device px
uniform vec3 uTex;          // texel size (xy), texels per device px (z)
uniform vec3 uPrevTex;
uniform vec2 uPrevShift;    // device px: where the old field sits against the new one
uniform float uTime;
uniform float uDpr;
uniform int uSamples;
uniform int uBands;
uniform vec4 uBand[6];      // x: y where this line takes over from the one above · y: edge sigma · z: cap middle · w: half cap height (device px)
uniform vec4 uBandB[6];     // x: poured in 0–1 · y: swell · z: horizon offset · w: morph 0–1
uniform int uDrops;
uniform vec4 uDrop[12];     // x, y, radius, weight
uniform int uRipples;
uniform vec4 uRipple[6];    // x, y, age (s), strength
uniform vec2 uTilt;
uniform vec3 uSky, uLow, uGlow, uGround, uDeep, uRim, uTint, uCool;
uniform vec4 uShade;        // shadow under the liquid: rgb + strength
uniform vec4 uHalo;         // light it throws on a dark page: rgb + strength
out vec4 o;

struct Band { float sig; float mid; float hf; float fill; float swell; float hor; float morph; };

Band bandAt(float y) {
  Band b = Band(uBand[0].y, uBand[0].z, uBand[0].w, uBandB[0].x, uBandB[0].y, uBandB[0].z, uBandB[0].w);
  for (int i = 1; i < 6; i++) {
    if (i >= uBands) break;
    float k = smoothstep(-5., 5., (y - uBand[i].x) / uDpr);
    b.sig = mix(b.sig, uBand[i].y, k); b.mid = mix(b.mid, uBand[i].z, k); b.hf = mix(b.hf, uBand[i].w, k);
    b.fill = mix(b.fill, uBandB[i].x, k); b.swell = mix(b.swell, uBandB[i].y, k);
    b.hor = mix(b.hor, uBandB[i].z, k); b.morph = mix(b.morph, uBandB[i].w, k);
  }
  return b;
}

float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}

// Bicubic (B-spline) lookup in four bilinear taps: the height it gives has continuous normals,
// which a mirror needs — bilinear heights reflect as facets.
vec4 cubic(float v) {
  vec4 n = vec4(1., 2., 3., 4.) - v; vec4 s = n * n * n;
  float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x;
  return vec4(x, y, z, 6. - x - y - z) * (1. / 6.);
}
vec3 bicubic(sampler2D tex, vec2 q, vec2 texel) {
  q -= .5;
  vec2 f = fract(q); q -= f;
  vec4 xc = cubic(f.x), yc = cubic(f.y);
  vec4 c = q.xxyy + vec2(-.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) * texel.xxyy;
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(texture(tex, off.yw).rgb, texture(tex, off.xw).rgb, sx), mix(texture(tex, off.yz).rgb, texture(tex, off.xz).rgb, sx), sy);
}

// Melted: the letters run together into the fat shape of the wide field.
vec3 melt(vec3 f, float k) { return vec3(mix(f.r, min(1., f.g * 1.3), k), f.g, f.b); }

// The text's own field here: the new text, or on the way to it from the old one (melt, flow, set).
vec3 textField(vec2 p, Band b) {
  vec3 f = bicubic(uField, p * uTex.z, uTex.xy);
  if (b.morph < .999) {
    vec3 old = bicubic(uPrev, (p + uPrevShift) * uPrevTex.z, uPrevTex.xy);
    float m = b.morph;
    f = mix(melt(old, smoothstep(0., .45, m)), melt(f, 1. - smoothstep(.55, 1., m)), smoothstep(.28, .72, m));
  }
  if (b.fill < .999) {
    // pouring in: from the left, in tongues
    vec2 u = (p - vec2(0., b.mid)) / b.hf;
    float n = .62 * (p.x / uRes.x) + .38 * vnoise(u * .8 + 3.7);
    float g = smoothstep(n, n + .3, b.fill * 1.35);
    f.rg *= g;
  }
  return f;
}

// The liquid at a point: x field (.5 = outline), y height above the page (px), z tinted share, w wide field.
vec4 liquid(vec2 p, Band b) {
  vec3 f = textField(p, b);
  float B = f.r, dome = 0.;
  for (int i = 0; i < 12; i++) {
    if (i >= uDrops) break;
    vec4 d = uDrop[i];
    float rho = length(p - d.xy);
    float e = d.w / (1. + exp(min(1.702 * (rho - d.z) / min(b.sig, d.z * .4), 30.)));
    B = 1. - (1. - B) * (1. - e);
    dome += d.w * sqrt(max(d.z * d.z - rho * rho, 0.));
  }
  float t = clamp((B - .5) / .44, 0., 1.);
  // The round shoulder surface tension makes. Big type gets the full quarter circle (its rim turns
  // away and mirrors the page); small type a gentler one, or its few pixels of edge would have to
  // carry the whole studio and turn to noise.
  float big = smoothstep(1.3, 3.4, b.sig / uDpr);
  float h = b.sig * mix(1.05 * t * (2. - t), 1.75 * sqrt(t * (2. - t)), big);
  h += b.sig * mix(1., 2.2, big) * f.g * f.g * t;        // a low dome over thick strokes
  h += dome * .6 * t;                                    // beads stand taller
  // slow swell: three crossing wave trains, in units of the line's own size
  vec2 u = (p - vec2(.5 * uRes.x, b.mid)) / b.hf;
  float w = sin(dot(u, vec2(.62, .34)) * 1.9 + uTime * .9)
          + .8 * sin(dot(u, vec2(-.38, .71)) * 2.6 - uTime * 1.25 + 1.7)
          + .6 * sin(dot(u, vec2(.85, -.2)) * 3.7 + uTime * 1.6 + 4.1);
  h += w * b.hf * b.swell * mix(.4, 1., big) * t * t;
  // rings running out from where something touched it
  for (int i = 0; i < 6; i++) {
    if (i >= uRipples) break;
    vec4 r = uRipple[i];
    float x = length(p - r.xy) / b.hf - r.z * 5.2;
    h += r.w * exp(-x * x * 1.5 - r.z * 1.5) * sin(x * 6.5) * b.hf * .05 * t * t;
  }
  return vec4(B, h, f.b, f.g);
}

// What lies under the liquid a little down-right of it: its soft shadow.
float below(vec2 p, Band b) {
  float w = textField(p, b).g;
  for (int i = 0; i < 12; i++) {
    if (i >= uDrops) break;
    vec4 d = uDrop[i];
    float e = d.w / (1. + exp(min(1.702 * (length(p - d.xy) - d.z) / (b.sig * 2.4), 30.)));
    w = 1. - (1. - w) * (1. - e);
  }
  return w;
}

// The studio the liquid mirrors. r: x right, y up, z towards the viewer.
vec3 env(vec3 r) {
  float e = r.y;
  // the wall in front: bright above, a lit horizon, a dark floor
  vec3 sky = mix(uLow, uSky, smoothstep(0., .36, e));
  vec3 gnd = mix(uGlow, uGround, smoothstep(0., .14, -e));
  gnd = mix(gnd, uDeep, smoothstep(.1, .7, -e));
  vec3 c = mix(gnd, sky, smoothstep(-.012, .012, e));
  // a black flag high on the wall: the dark line every polished edge carries
  c *= 1. - .6 * smoothstep(.5, .58, e) * (1. - smoothstep(.66, .76, e));
  // the softbox overhead
  if (e > 0.) {
    vec2 q = r.xz / e;
    float box = (1. - smoothstep(.8, 1.1, abs(q.x))) * smoothstep(-.75, -.45, q.y) * (1. - smoothstep(.5, .8, q.y));
    c = mix(c, vec3(1.), box);
  }
  // strip lights left and right, one in each accent
  float side = smoothstep(.7, .9, abs(r.x)) * (1. - smoothstep(.2, .65, abs(e - .05)));
  c += (r.x < 0. ? uCool : uTint) * side * .85;
  // behind the page there is only the page, a little lit
  c = mix(uRim, c, smoothstep(-.6, .1, r.z));
  // the sun: one small hard light, upper left
  c += vec3(1.) * pow(max(dot(r, normalize(vec3(-.5, .72, .48))), 0.), 160.) * 1.4;
  return c;
}

vec4 shade(vec2 p) {
  Band b = bandAt(p.y);
  vec4 c = liquid(p, b);
  float under = below(p - vec2(.3, 1.) * b.sig * 1.6, b);
  float a = 0.;
  vec3 col = vec3(0.);
  if (c.x > .02) {
    vec4 cx = liquid(p + vec2(1., 0.), b);
    vec4 cy = liquid(p + vec2(0., 1.), b);
    float aa = max((abs(cx.x - c.x) + abs(cy.x - c.x)) * .7, 1e-4);
    a = smoothstep(.5 - aa, .5 + aa, c.x);
    if (a > 0.) {
      vec3 n = normalize(vec3(c.y - cx.y, cy.y - c.y, 1.));
      vec3 v = normalize(vec3((p.x / uRes.x - .5) * .5 + uTilt.x, ((b.mid - p.y) / b.hf + b.hor) * .42 + uTilt.y, -1.));
      col = env(reflect(v, n));
      // tinted liquid: coloured metal, its brightest lights stay white
      vec3 tinted = col * (uTint * 1.12 + .05);
      tinted = mix(tinted, col, smoothstep(.8, 1.05, dot(col, vec3(.3, .6, .1))) * .45);
      col = mix(col, tinted, clamp(c.z / max(c.x, .001), 0., 1.) * .94);
    }
  }
  float sh = uShade.a * smoothstep(.1, .85, under) * (1. - a);
  vec3 rgb = col * a + uShade.rgb * sh + uHalo.rgb * uHalo.a * smoothstep(0., .9, under) * (1. - a);
  return vec4(rgb, a + sh);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  if (uSamples <= 1) { o = shade(p); return; }
  // rotated-grid supersampling for 1× screens, where a mirror's edges would crawl
  o = (shade(p + vec2(-.125, -.375)) + shade(p + vec2(.375, -.125)) + shade(p + vec2(-.375, .125)) + shade(p + vec2(.125, .375))) * .25;
}`
