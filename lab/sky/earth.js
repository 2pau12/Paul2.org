// The Earth you can turn and zoom, from space down to your street, with everything that moves above it.
// The map underneath is MapLibre with OpenStreetMap data; the Earth's face, the satellites, planes and lines are drawn here.
import * as ML from '/vendor/map/maplibre-gl.mjs'; // from the top, because this file has another address in every version (own_address in server/p2sky.py)
import { loader, ODD } from './tiles.mjs';
import * as S from './lib/satellite.js';
import * as A from './lib/astronomy.js';
import { RAD, DEG, EARTH_KM, clamp, onGlobe, offGlobe } from './ground.js';
import { insist } from './things.js';

const gst = (date) => S.gstime(date) * DEG; // how far the Earth has turned
const STEP = 8000; // ms: so long the graphics card moves the many planes on by itself
const TURN = 1150; // ms: in this time all planes turn into pigs (pigs.js)
// The point of the Earth right under the Sun, Moon or a planet, and how far away it is.
export function under(name, date) {
  const e = A.Equator(name, date, new A.Observer(0, 0, 0), true, false);
  return { lat: e.dec, lon: ((e.ra * 15 - gst(date) + 540) % 360 + 360) % 360 - 180, km: e.dist * 149597870.7 };
}

/* ---------- drawing ---------- */
const HID = `
uniform vec3 u_cam;
bool behind(vec3 p){ // is the Earth in between?
  vec3 d = p - u_cam; float L = length(d); d /= L;
  float b = -dot(u_cam, d), q = dot(u_cam, u_cam) - b*b;
  return q < 1. && b > 0. && L > b - sqrt(max(0., 1. - q)) + 3e-5; // what lies on the ground is not behind it
}`;
const FACE_V = `#version 300 es
in vec2 a_p; uniform mat4 u_inv; out vec4 v_far;
void main(){ v_far = u_inv * vec4(a_p, 1., 1.); gl_Position = vec4(a_p, 0., 1.); }`;
// What the Earth looks like at one point. l: how high the Sun stands there, up: how straight one looks down at it
const LOOK = `
uniform float u_a, u_shade, u_light;
vec4 face(vec3 day, float lights, float l, float up){
  day *= day;                                                 // work in linear light
  float grey = dot(day, vec3(.3, .59, .11));
  float edge = 1. - up; edge *= edge; edge *= edge;           // air: a thin veil that thickens towards the edge
  float night = 1. - smoothstep(-.16, .05, l), g = lights * lights;
  vec3 rgb;
  if (u_light > .5) { // like a page of an atlas: pale land, pale sea, the night side a shade darker
    vec3 pic = sqrt(clamp(day * 1.5, 0., 1.));
    // water is where blue wins, also in the deep sea, which is almost black in the picture
    float sum = day.r + day.g + day.b, ice = smoothstep(.34, .62, grey), wet = max(smoothstep(.38, .47, day.b / (sum + 1e-4)), 1. - smoothstep(.0004, .0012, sum)) * (1. - ice);
    vec3 p = mix(mix(vec3(.955, .955, .94), pic * .5 + .46, .6), mix(vec3(.705, .81, .90), vec3(.765, .865, .935), smoothstep(.006, .05, sum)), wet); p = mix(p, vec3(1.), ice * .8);
    p *= mix(vec3(.79, .83, .91), vec3(1.), smoothstep(-.14, .16, l));
    p = mix(p, vec3(1., .78, .36), clamp(g * 1.1 + lights * .12, 0., .85) * night);
    rgb = mix(p, vec3(.56, .68, .82), edge * .6);
  } else {
    vec3 land = mix(vec3(grey), day, .86) * 1.5;
    // daylight, then the long soft edge of dusk
    float sunlit = smoothstep(-.05, .30, l) * (.42 + .58 * clamp(l, 0., 1.));
    float dusk = smoothstep(-.28, .06, l) * (1. - smoothstep(.02, .30, l));
    vec3 c = land * sunlit * 1.55;
    c += (land * vec3(.10, .11, .15) + vec3(.0020, .0030, .0060)) * dusk;
    c += mix(vec3(grey), day, .45) * vec3(.040, .044, .052) + vec3(.0016, .0018, .0023); // the night side is dark, but not a hole
    c += vec3(1., .72, .40) * (g * .95 + lights * .10) * night;
    c = mix(c, vec3(.30, .47, .78) * smoothstep(-.12, .35, l), edge * .62 + .05 * smoothstep(0., .4, l));
    rgb = sqrt(c / (1. + c * .22));
  }
  // over the detailed map only the night is laid on, no picture
  float s = (1. - u_a) * u_shade * (1. - smoothstep(-.20, .06, l));
  return vec4(rgb * u_a + (u_light > .5 ? vec3(.36, .42, .58) * s * (1. - u_a) : vec3(0.)), u_a + s * (1. - u_a));
}`;
const DISC_F = `#version 300 es
precision highp float; precision mediump sampler2D; in vec2 v_uv; in vec2 v_l; out vec4 o; uniform sampler2D u_day, u_lights;
${LOOK}
void main(){ o = face(texture(u_day, v_uv).rgb, texture(u_lights, v_uv).r, v_l.x, max(0., v_l.y)); }`;
const FACE_F = `#version 300 es
precision highp float; precision highp sampler2D;
in vec4 v_far; out vec4 o;
uniform vec3 u_cam, u_sun; uniform sampler2D u_day, u_lights;
${LOOK}
void main(){
  vec3 d = normalize(v_far.xyz / v_far.w - u_cam);
  float b = -dot(u_cam, d), cc = dot(u_cam, u_cam), q = sqrt(max(0., cc - b*b));
  float px = max(fwidth(q), 1e-6);
  float in_ = b > 0. ? clamp((1. - q) / px + .5, 0., 1.) : 0.;
  vec3 near = u_cam + d * b;                                  // where this line of sight passes closest
  float t = b - sqrt(max(0., 1. - q*q));
  vec3 n = normalize(u_cam + d * t);
  float u = atan(n.x, n.z) / 6.28318530718, v = .5 - asin(clamp(n.y, -1., 1.)) / 3.14159265359;
  float u2 = fract(u + 1.) - .5;                              // the same, with its seam on the other side
  vec2 gx = vec2(abs(dFdx(u)) < abs(dFdx(u2)) ? dFdx(u) : dFdx(u2), dFdx(v)), gy = vec2(abs(dFdy(u)) < abs(dFdy(u2)) ? dFdy(u) : dFdy(u2), dFdy(v));
  vec2 uv = vec2(u + .5, v);
  vec4 col = face(textureGrad(u_day, uv, gx, gy).rgb, textureGrad(u_lights, uv, gx, gy).r, dot(n, u_sun), max(0., dot(n, -d))) * in_;
  // the glow just outside the edge
  float ln = dot(near / max(length(near), 1e-6), u_sun);
  float ring = (1. - in_) * step(0., b) * exp(-max(0., q - 1.) / .011), out_ = ring * smoothstep(-.20, .35, ln);
  if (u_light > .5) { ring *= u_a * .8; col += vec4(ring); } else { col.rgb += vec3(.36, .55, .92) * out_ * .85; col.a += out_ * .55; }
  o = col;
}`;
// The same face, the quick way. Working all of that out for every single point is too much for a PC without a good graphics card, so the screen is cut into small squares, see squares() below.
// On the Earth's disc only the corners of a square are worked out, and the points in between follow from them. Only the squares at its very edge are done point by point, as above.
const SQUARE = `
in vec4 a_q; uniform mat4 u_inv; uniform vec3 u_cam, u_sun;
vec2 spot(){ return vec2((gl_VertexID & 1) == 0 ? a_q.x : a_q.z, gl_VertexID < 2 ? a_q.y : a_q.w); }
vec3 look(vec2 p){ vec4 f = u_inv * vec4(p, 1., 1.); return normalize(f.xyz / f.w - u_cam); } // the line of sight through a point of the screen
vec3 hit(vec3 d){ float b = -dot(u_cam, d); return normalize(u_cam + d * (b - sqrt(max(0., 1. - dot(u_cam, u_cam) + b * b)))); } // and the place on the Earth that it meets`;
const EDGE_V = `#version 300 es
precision highp float; out vec4 v_far;
${SQUARE}
void main(){ vec2 p = spot(); v_far = u_inv * vec4(p, 1., 1.); gl_Position = vec4(p, 0., 1.); }`;
const DISC_V = `#version 300 es
precision highp float; out vec2 v_uv; out vec2 v_l;
${SQUARE}
void main(){
  vec2 p = spot(); vec3 d = look(p), n = hit(d), m = hit(look(a_q.xy));
  float u = atan(m.x, m.z) / 6.28318530718; u += fract(atan(n.x, n.z) / 6.28318530718 - u + .5) - .5; // no jump inside a square where the picture meets its own other end
  v_uv = vec2(u + .5, .5 - asin(clamp(n.y, -1., 1.)) / 3.14159265359); v_l = vec2(dot(n, u_sun), dot(n, -d)); gl_Position = vec4(p, 0., 1.);
}`;
// Over the detailed map only the night is laid on, no picture
const NIGHT_V = `#version 300 es
precision highp float; uniform float u_shade; out float v_s;
${SQUARE}
void main(){ vec2 p = spot(); v_s = u_shade * (1. - smoothstep(-.20, .06, dot(hit(look(p)), u_sun))); gl_Position = vec4(p, 0., 1.); }`;
const NIGHT_F = `#version 300 es
precision mediump float; in float v_s; uniform float u_light; out vec4 o;
void main(){ o = vec4(vec3(.36, .42, .58) * v_s * u_light, v_s); }`;
// The glow around it: how far from the Earth a line of sight passes, and how high the Sun stands there
const GLOW_V = `#version 300 es
precision highp float; out vec2 v_g;
${SQUARE}
void main(){ vec2 p = spot(); vec3 d = look(p), near = u_cam - d * dot(u_cam, d); float q = length(near); v_g = vec2((q - 1.) / .011, dot(near / q, u_sun)); gl_Position = vec4(p, 0., 1.); }`;
const GLOW_F = `#version 300 es
precision highp float; in vec2 v_g; uniform float u_a, u_light; out vec4 o;
void main(){ float ring = exp(-max(0., v_g.x)), lit = ring * smoothstep(-.20, .35, v_g.y); o = u_light > .5 ? vec4(ring * u_a * .8) : vec4(vec3(.36, .55, .92) * lit * .85, lit * .55); }`;
// For somebody who looks up from their own spot: the sky behind everything, and the haze that swallows the ground in the distance.
// A tile of soft noise for the clouds that fits to itself on all sides. Worked out once here, so that weak phones needn't do it for every point of every picture.
function puffs(gl) {
  const n = 128, a = new Uint8Array(n * n), dice = (i, j, c) => { const v = Math.sin((i % c) * 127.1 + (j % c) * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); }, soft = (f) => f * f * (3 - 2 * f), sum = new Float32Array(n * n);
  for (const [c, k] of [[8, .5 / .875], [16, .25 / .875], [32, .125 / .875]]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * c, v = y / n * c, i = Math.floor(u), j = Math.floor(v), f = soft(u - i), g = soft(v - j); sum[y * n + x] += k * ((dice(i, j, c) * (1 - f) + dice(i + 1, j, c) * f) * (1 - g) + (dice(i, j + 1, c) * (1 - f) + dice(i + 1, j + 1, c) * f) * g); }
  for (let i = 0; i < a.length; i++) a[i] = Math.round(sum[i] * 255); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, a); gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'REPEAT'], ['WRAP_T', 'REPEAT']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]); return t;
}
const SKY_F = `#version 300 es
precision highp float;
in vec4 v_far; out vec4 o;
uniform vec3 u_cam, u_sun, u_top, u_low, u_away, u_glow, u_white; uniform mat3 u_me; uniform float u_haze, u_dim, u_cover, u_drift, u_show; uniform sampler2D u_puffs;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float puffs(vec2 p){ return .875 * texture(u_puffs, p / 8.).r + .115 * texture(u_puffs, mat2(.8, .6, -.6, .8) * p + .37).r; }
void main(){
  vec3 g = normalize(v_far.xyz / v_far.w - u_cam), d = g * u_me;             // d: how far it points north, east and up
  float up = asin(clamp(d.z, -1., 1.)) * 57.29578, s = max(0., dot(d, u_sun)), side = dot(normalize(d.xy + 1e-6), normalize(u_sun.xy + 1e-6)) * .5 + .5;
  vec3 low = mix(u_away, u_low, side * side), c = mix(low, u_top, pow(clamp(up / 62., 0., 1.), .62)), glow = u_glow * (.34 * pow(s, 12.) + .66 * pow(s, 160.)); c += glow;
  // Clouds: as many as the forecast says, not where they really are.
  if (up > 0. && u_cover > .04) {
    vec2 p = d.xy / (d.z + .16) * 1.5 + u_drift; float n = puffs(p), k = smoothstep(.80 - u_cover * .74, 1.02 - u_cover * .74, n) * smoothstep(1., 13., up), thick = puffs(p * 1.7 + 3.);
    c = mix(c, (u_white + glow * .5) * (.80 + .34 * thick), k * (.62 + .33 * u_cover));
  }
  float b = -dot(u_cam, g), cc = dot(u_cam, u_cam) - 1., q = b * b - cc, a;
  c += (hash(gl_FragCoord.xy) - .5) / 255.;                                   // a little noise, or a dark sky shows steps
  if (q > 0. && b > 0.) { a = (1. - exp(-cc / (b + sqrt(q)) * 6371. / u_haze)) * .94; o = vec4(low * a, a + (1. - a) * u_dim); } else o = vec4(c, 1.); o *= u_show; // the ground: the farther away, the less of it; when the Sun goes down it gets darker
}`;
const DOT_F = `#version 300 es
precision mediump float; in vec4 v_c; in float v_r; out vec4 o;
void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = v_c.a * (1. - smoothstep(mix(.55, .84, v_r), 1., r)); o = vec4(mix(v_c.rgb, vec3(.05, .055, .07), v_r * smoothstep(.54, .70, r)) * a, a); }`;
// Where a satellite is at this very moment: between two exact positions, or, during the opening, back along its orbit.
const MOVE = `
uniform float u_f, u_back, u_step, u_reach; uniform vec3 u_sun, u_you; uniform float u_flat;
vec3 where(vec3 a, vec3 b){
  vec3 p = mix(a, b, u_f);
  if (u_back != 0.) { vec3 v = (b - a) / u_step; float r = length(p); v -= p * dot(p, v) / (r*r); float s = length(v); float w = s / r * u_back; p = p * cos(w) - v / max(s, 1e-9) * r * sin(w); }
  float r = length(p); return p / r * mix(min(r, u_reach), 1., u_flat);
}
// How high something stands in your sky: 0 at the horizon or below, 1 from halfway up (45 degrees) on. That is what we call over your head.
float head(vec3 p){ return clamp((dot(p, u_you) - 1.) / max(1e-6, length(p - u_you)) / .70710678, 0., 1.); }
bool dark(vec3 p){ float s = dot(p, u_sun); return s < 0. && length(p - s * u_sun) < 1.; }`;
// How wide a satellite is drawn, in pixels: as wide as the room it has among the others at its height, up to u_most. Below 13 pixels it turns into a dot.
const WIDE = `
uniform float u_km, u_most; // pixels for a kilometre
float wide(float r){ return min(u_most, u_km * (r < 1.32 ? 112. : r < 5.6 ? 3000. : 300.)); }
// What is over your head is a picture, and so is every satellite of a kind that somebody picked. The others: only the high ones seen from far away, where they have room,
// and all of them close to the ground. In between they stay dots, and next to a single one that somebody picked (u_al goes down) they all do.
float pic(float r, bool over, float only, float flat_, float al){
  float w = wide(r) * smoothstep(.6, .95, al); if (over || only >= 0.) return w; float near = smoothstep(1., 1.5, u_km);
  return w * (r < 1.32 ? near : max(near, 1. - step(.5, flat_)));
}`;
const SAT_V = `#version 300 es
precision highp float;
in vec3 a_a, a_b; in float a_k; in vec2 a_s; uniform mat4 u_m; uniform float u_dpr, u_size, u_only, u_light, u_al, u_pics; out vec4 v_c; out float v_r;
${HID}${MOVE}${WIDE}
void main(){
  if (dot(a_a, a_a) < .5 || a_s.y == 0.) { gl_Position = vec4(9., 9., 0., 1.); return; }
  float kind = mod(a_k, 16.); bool big = a_k > 127.;
  vec3 p = where(a_a, a_b);
  gl_Position = u_m * vec4(p, 1.); gl_Position.z = 0.;
  float h = head(mix(a_a, a_b, u_f));
  bool night = dark(mix(a_a, a_b, u_f));
  vec3 c = u_light > .5 ? (night ? vec3(.40, .46, .56) : vec3(.12, .14, .18)) : night ? vec3(.50, .56, .66) : vec3(1., .97, .90);
  float al = u_light > .5 ? (night ? .42 : .56) : night ? .36 : .62, s = u_size; v_r = 0.;
  if (h >= 1.) { c = vec3(1., .776, .16); al = 1.; s = s * 1.9 + 2.2; v_r = 1.; }
  al *= h >= 1. ? max(u_al, .7) : u_al; if (u_only >= 0. && kind != u_only) { al = 0.; }
  al *= 1. - u_pics * smoothstep(8., 13., pic(length(mix(a_a, a_b, u_f)), h >= 1., u_only, u_flat, u_al));
  v_c = vec4(c, al); gl_PointSize = max(1.6, s) * u_dpr;
  if (al == 0. || gl_Position.w <= 0. || behind(p)) gl_Position = vec4(9., 9., 0., 1.);
}`;
// The same satellites as little pictures, seen from above, turned the way they fly.
const BIRD_V = `#version 300 es
precision highp float;
in vec3 a_a, a_b; in float a_k; in vec2 a_s; uniform mat4 u_m; uniform vec2 u_px, u_grid; uniform float u_only, u_light, u_al, u_over; uniform int u_pick; out vec2 v_uv; flat out vec4 v_rim; flat out vec2 v_x;
${HID}${MOVE}${WIDE}
void main(){
  gl_Position = vec4(9., 9., 0., 1.); if (dot(a_a, a_a) < .5 || a_s.y == 0. || gl_InstanceID == u_pick || (u_only >= 0. && mod(a_k, 16.) != u_only)) return;
  vec3 e = mix(a_a, a_b, u_f); bool over = head(e) >= 1.; if (over != (u_over > .5)) return;
  float w = pic(length(e), over, u_only, u_flat, u_al); if (w < 8.) return;
  vec3 p = where(a_a, a_b); vec4 A = u_m * vec4(p, 1.); if (A.w <= 0. || behind(p)) return;
  vec3 v = a_b - a_a; v -= p * dot(p, v) / dot(p, p); vec4 B = u_m * vec4(p + v / max(length(v), 1e-9) * length(p) * .004, 1.);
  vec2 d = (B.xy / B.w - A.xy / A.w) / u_px, q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; d = length(d) > 1e-5 ? normalize(d) : vec2(0., 1.);
  gl_Position = vec4(A.xy + (q.x * vec2(d.y, -d.x) + q.y * d) * w * a_s.y * .5 * u_px * A.w, 0., A.w);
  v_uv = (vec2(mod(a_s.x, u_grid.x), floor(a_s.x / u_grid.x)) + vec2(q.x * .5 + .5, .5 - q.y * .5)) / u_grid;
  v_rim = over ? vec4(1., .776, .16, 1.) : u_light > .5 ? vec4(1., 1., 1., .9) : vec4(.86, .9, .96, .42);
  v_x = vec2((over ? max(u_al, .7) : u_al) * smoothstep(8., 13., w), dark(e) ? .86 : 1.);
}`;
const TRAIL_V = `#version 300 es
precision highp float;
in vec3 a_a, a_b; in float a_k; uniform mat4 u_m; uniform float u_len, u_only, u_al, u_light; out vec4 v_c; out vec3 v_p;
${HID}${MOVE}
void main(){
  float e = float(gl_VertexID & 1); vec3 p = where(a_a, a_b); vec3 v = (a_b - a_a) / u_step; float r = length(p);
  v -= p * dot(p, v) / (r*r); float s = length(v), w = s / r * u_len * e; p = p * cos(w) - v / max(s, 1e-9) * r * sin(w);
  float kind = mod(a_k, 16.);
  float h = head(mix(a_a, a_b, u_f)); bool night = dark(p);
  float al = (night ? .16 : .34) * (1. - e) * u_al; vec3 c = u_light > .5 ? (h >= 1. ? vec3(.10, .11, .13) : vec3(.30, .35, .44)) : h >= 1. ? vec3(1., .776, .16) : night ? vec3(.5, .56, .66) : vec3(1., .97, .90);
  if (h >= 1.) al = .7 * (1. - e) * u_al; else if (u_flat > .5) al = .3 * (1. - e) * u_al;
  if (u_only >= 0. && kind != u_only) al = 0.;
  v_c = vec4(c, al); v_p = p; gl_Position = u_m * vec4(p, 1.); gl_Position.z = 0.;
  if (al * (1. - e) + al == 0. && e == 0. || dot(a_a, a_a) < .5 || gl_Position.w <= 0.) gl_Position = vec4(9., 9., 0., 1.);
}`;
const TRAIL_F = `#version 300 es
precision highp float; in vec4 v_c; in vec3 v_p; out vec4 o;
${HID}
void main(){ if (behind(v_p)) discard; o = vec4(v_c.rgb * v_c.a, v_c.a); }`;
const LINE_V = `#version 300 es
precision highp float;
in vec3 a_a, a_b; in vec2 a_f; uniform mat4 u_m; uniform vec2 u_px; uniform float u_w, u_flat; out float v_s, v_al; out vec3 v_p;
vec3 low(vec3 p){ float r = length(p); return p / r * mix(r, 1., u_flat); }
void main(){
  vec3 a = low(a_a), b = low(a_b);
  float e = float(gl_VertexID >> 1), s = float(gl_VertexID & 1) * 2. - 1.;
  vec4 A = u_m * vec4(a, 1.), B = u_m * vec4(b, 1.);
  if (A.w <= 1e-6 || B.w <= 1e-6) { gl_Position = vec4(9., 9., 0., 1.); return; }
  vec2 d = (B.xy / B.w - A.xy / A.w) / u_px; float L = length(d); d = L > 0. ? d / L : vec2(1., 0.);
  vec4 P = mix(A, B, e); float h = u_w * .5 + 1.;
  P.xy += (vec2(-d.y, d.x) * s + d * (e * 2. - 1.) * .3) * h * u_px * P.w; P.z = 0.;
  v_s = s * h; v_al = mix(a_f.x, a_f.y, e); v_p = mix(a, b, e); gl_Position = P;
}`;
const LINE_F = `#version 300 es
precision highp float; in float v_s, v_al; in vec3 v_p; uniform vec4 u_c; uniform float u_w; out vec4 o;
${HID}
void main(){ if (behind(v_p * max(1., 1. / length(v_p)))) discard; float a = clamp(u_w * .5 + .5 - abs(v_s), 0., 1.) * v_al * u_c.a; o = vec4(u_c.rgb * a, a); }`;
const SHIP_V = `#version 300 es
precision highp float;
in vec3 a_a, a_b; in vec4 a_i; uniform mat4 u_m; uniform vec2 u_px, u_grid; uniform vec3 u_all; uniform float u_light, u_turn; uniform vec4 u_ink; out vec2 v_uv; flat out vec4 v_rim; flat out vec2 v_x; // u_all: how far on the way from a to b, half the width, how solid. a_i: which picture and, behind the point, when it turns into a pig; half the width, the line around it, how solid
${HID}
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; vec3 p = mix(a_a, a_b, u_all.x);
  vec4 A = u_m * vec4(p, 1.), B = u_m * vec4(p + a_b - a_a, 1.);
  if (A.w <= 0. || behind(p)) { gl_Position = vec4(9., 9., 0., 1.); return; }
  vec2 d = (B.xy / B.w - A.xy / A.w) / u_px; d = length(d) > 0. ? normalize(d) : vec2(0., 1.);
  float k = floor(a_i.x), gone = a_i.z == 0. || a_i.z > 1.5 ? clamp((u_turn - (a_i.x - k) * .75) * 10., 0., 1.) : 0.;
  gl_Position = vec4(A.xy + (q.x * vec2(d.y, -d.x) + q.y * d) * a_i.y * (1. - gone) * u_all.y * u_px * A.w, 0., A.w);
  v_uv = (vec2(mod(k, u_grid.x), floor(k / u_grid.x)) + vec2(q.x * .5 + .5, .5 - q.y * .5)) / u_grid;
  bool gold = a_i.z > 1.5 && u_light > .5; // a yellow edge around a white plane is lost on the light map: there the plane itself is yellow
  v_rim = a_i.z > .5 && !gold ? vec4(1., .776, .16, 1.) : a_i.z < -.5 ? (u_light > .5 ? vec4(1.) : vec4(.86, .9, .96, .5)) : u_light > .5 ? vec4(.13, .16, .2, gold ? 1. : .9) : vec4(.03, .035, .045, .9); v_x = vec2(a_i.w * u_all.z, gold ? -1. : 1.);
  if (a_i.z == 0.) { v_x.y = 2.; if (u_light > .5) v_rim = mix(v_rim, vec4(1.), u_ink.a); } // small ones are drawn in one colour, their picture would only be a grey spot
}`;
// A plane as a pig. It always stands upright and looks to the side it flies to; one that flies straight up or down the screen stays with the side it has.
const PIG_V = (at) => `#version 300 es
precision highp float;
layout(location=${at.a_a}) in vec3 a_a; layout(location=${at.a_b}) in vec3 a_b; layout(location=${at.a_i}) in vec4 a_i; uniform mat4 u_m; uniform vec2 u_px; uniform vec3 u_all; uniform float u_turn, u_beat, u_shape, u_least; out vec2 v_uv; flat out vec2 v_x;
${HID}
void main(){
  vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; vec3 p = mix(a_a, a_b, u_all.x);
  vec4 A = u_m * vec4(p, 1.), B = u_m * vec4(p + a_b - a_a, 1.); float own = fract(a_i.x), t = ((u_turn - own * .75) * 4. - .4) / .6;
  if (A.w <= 0. || behind(p) || t <= 0. || a_i.z < -.5 || a_i.z == 1.) { gl_Position = vec4(9., 9., 0., 1.); return; }
  t = min(t, 1.) - 1.; float pop = 1. + 3.4 * t * t * t + 2.4 * t * t, beat = mod(u_beat + own * 4., 4.); // a little too large at first
  vec2 d = (B.xy / B.w - A.xy / A.w) / u_px; float s = d.x / max(length(d), 1e-9), left = (abs(s) < .07 ? own - .5 : s) < 0. ? -1. : 1.;
  gl_Position = vec4(A.xy + (vec2(q.x * left, q.y * u_shape) + vec2(0., .05 * sin(beat * 1.5708))) * max(a_i.y * u_all.y, u_least) * pop * u_px * A.w, 0., A.w);
  v_uv = vec2(((beat < 3. ? floor(beat) : 1.) + q.x * .5 + .5) / 3., .5 - q.y * .5); v_x = vec2(a_i.w * u_all.z, a_i.z > 1.5 ? 1. : 0.);
}`;
const PIG_F = `#version 300 es
precision mediump float; in vec2 v_uv; flat in vec2 v_x; uniform sampler2D u_t, u_r; out vec4 o;
void main(){ vec4 t = texture(u_t, v_uv, -.5); float r = texture(u_r, v_uv).a * v_x.y * (1. - t.a); o = vec4(t.rgb + vec3(1., .776, .16) * r, t.a + r) * v_x.x; }`; // a yellow line around those over your head
const PIC_F = `#version 300 es
precision mediump float; in vec2 v_uv; flat in vec4 v_rim; flat in vec2 v_x; uniform sampler2D u_t, u_r; uniform highp vec4 u_ink; out vec4 o;
void main(){ vec4 t = texture(u_t, v_uv); if (v_x.y > 1.5) t.rgb = mix(t.rgb, u_ink.rgb * t.a, u_ink.a); float r = texture(u_r, v_uv).a * v_rim.a * (1. - t.a); o = vec4(t.rgb * (v_x.y < 0. ? vec3(1., .79, .2) : vec3(min(v_x.y, 1.))) + v_rim.rgb * r, t.a + r) * v_x.x; }`;

// Asking whether a program is right makes the page wait until it is ready, on Windows up to a few tenths of a second each. So first all of them are handed over and get ready side by side; then they are asked.
function programs(gl, list) {
  const all = list.map(([v, f]) => { const p = gl.createProgram(), both = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, s]) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h; }); gl.linkProgram(p); return { p, both }; });
  return all.map((q) => ready(gl, q));
}
const program = (gl, v, f) => programs(gl, [[v, f]])[0];
function ready(gl, { p, both }) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shaders: ' + (gl.getProgramInfoLog(p) || '') + both.map((h) => gl.getShaderInfoLog(h) || '').join(' '));
  const u = {}, a = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); }
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const k = gl.getActiveAttrib(p, i).name; a[k] = gl.getAttribLocation(p, k); }
  return { p, u, a };
}
function invert(m) { // 4x4
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
  const A0 = a * f - b * e, A1 = a * g - c * e, A2 = a * h - d * e, A3 = b * g - c * f, A4 = b * h - d * f, A5 = c * h - d * g;
  const B0 = i * o - j * n, B1 = i * p - k * n, B2 = i * q - l * n, B3 = j * p - k * o, B4 = j * q - l * o, B5 = k * q - l * p;
  const D = 1 / (A0 * B5 - A1 * B4 + A2 * B3 + A3 * B2 - A4 * B1 + A5 * B0);
  return [(f * B5 - g * B4 + h * B3) * D, (c * B4 - b * B5 - d * B3) * D, (o * A5 - p * A4 + q * A3) * D, (k * A4 - j * A5 - l * A3) * D,
    (g * B2 - e * B5 - h * B1) * D, (a * B5 - c * B2 + d * B1) * D, (p * A2 - n * A5 - q * A1) * D, (i * A5 - k * A2 + l * A1) * D,
    (e * B4 - f * B2 + h * B0) * D, (b * B2 - a * B4 - d * B0) * D, (n * A4 - o * A2 + q * A0) * D, (j * A2 - i * A4 - l * A0) * D,
    (f * B1 - e * B3 - g * B0) * D, (a * B3 - b * B1 + c * B0) * D, (o * A1 - n * A3 - p * A0) * D, (i * A3 - j * A1 + k * A0) * D];
}

/* ---------- the map underneath ---------- */
const ramp = (...s) => ['interpolate', ['linear'], ['zoom'], ...s];
const LOOKS = {
  dark: { ground: '#15181c', green: '#171e1b', ice: '#272c32', built: '#1d2126', park: '#17221c', water: '#0c1f35', river: '#133150', runway: '#424a53', street: ['#2b3138', '#444c56'], road: ['#2f353d', '#48515c', '#566170'], motorway: ['#3b424a', '#5c6774', '#6a7685'], house: '#272d34', border: '#ffffff', borders: [.16, .26, .36], region: .1,
    halo: 'rgba(6,8,11,.88)', city: '#eef1f4', country: '#ffffff', sea: '#6d95bd', village: '#a3acb6', airport: '#97a1ab', streetname: '#b4bcc5', number: '#8b949e' },
  light: { ground: '#f4f4f1', green: '#e2ebdb', ice: '#ffffff', built: '#e9e9e8', park: '#d5e5cd', water: '#bcd2e4', river: '#a9c4da', runway: '#b9bec7', street: ['#ffffff', '#ffffff'], road: ['#dcdfe4', '#ffffff', '#ffffff'], motorway: ['#c9ced6', '#c3c9d3', '#ccd1da'], house: '#dbdde1', border: '#4d5866', borders: [.34, .5, .62], region: .16,
    halo: 'rgba(255,255,255,.92)', city: '#23282f', country: '#14181e', sea: '#3f6d97', village: '#5a636e', airport: '#66707c', streetname: '#59626d', number: '#7d8691' },
};
LOOKS.night = { ...LOOKS.dark, ground: '#161a20', green: '#151d1b', built: '#23262c', water: '#0b121c', river: '#0b121c', street: ['#443b2c', '#6b5a3d'], road: ['#55472f', '#8d7143', '#9c7e4c'], motorway: ['#745c34', '#b48a4a', '#c19652'], house: '#2f3238', streetname: '#cfc3ac' }; // the ground under the night sky: the streets have their lamps on
LOOKS.day = { ...LOOKS.light, ground: '#cbd3a9', green: ['match', ['get', 'class'], 'wood', '#87a675', '#aec68d'], built: '#d3cec3', park: '#a6c388', water: '#6fa5cf', river: '#6fa5cf', runway: '#8f959d', street: ['#e6e2d8', '#f6f4ee'], road: ['#e9e4d8', '#fbf9f4', '#ffffff'], motorway: ['#d9b978', '#efc877', '#f4d084'], house: '#bdb5a8' }; // and by day: fields, woods and water as one sees them from above
function mapStyle(font, lang, look) {
  const c = LOOKS[look] || LOOKS.dark, own = ['get', 'name:' + lang], home = [['get', 'name:latin'], ['get', 'name']], usual = ['coalesce', own, ...home], name = ODD[lang] ? ['case', ['in', own, ['literal', ODD[lang]]], ['coalesce', ...home], usual] : usual;
  const text = (size, more = {}) => Object.assign({ 'text-field': name, 'text-font': [font], 'text-size': size, 'text-max-width': 8, 'text-letter-spacing': 0 }, more);
  const ink = (color) => ({ 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-halo-blur': .4 });
  const src = (id, layer, rest) => Object.assign({ id, source: 'osm', 'source-layer': layer }, rest);
  return {
    version: 8, name: look, projection: { type: 'vertical-perspective' },
    sources: { osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, mine: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }, strip: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': c.ground } },
      src('green', 'landcover', { type: 'fill', minzoom: 5, filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]], paint: { 'fill-color': c.green, 'fill-opacity': ramp(5, 0, 7, .9) } }),
      src('ice', 'landcover', { type: 'fill', minzoom: 4, filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': c.ice } }),
      src('built', 'landuse', { type: 'fill', minzoom: 6, filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial', 'suburb', 'neighbourhood']]], paint: { 'fill-color': c.built } }),
      src('park', 'park', { type: 'fill', minzoom: 8, paint: { 'fill-color': c.park, 'fill-opacity': .8 } }),
      src('water', 'water', { type: 'fill', minzoom: 3, filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': c.water } }),
      src('river', 'waterway', { type: 'line', minzoom: 7, paint: { 'line-color': c.river, 'line-width': ramp(7, .6, 14, 3) } }),
      src('runway', 'aeroway', { type: 'line', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['runway', 'taxiway']]], paint: { 'line-color': c.runway, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'class'], 'runway', 1.2, .3], 15, ['match', ['get', 'class'], 'runway', 26, 6]] } }),
      src('street', 'transportation', { type: 'line', minzoom: 12, filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track', 'path', 'tertiary']]], layout: { 'line-cap': 'round' }, paint: { 'line-color': ramp(12, c.street[0], 15, c.street[1]), 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, .5, 17, 9] } }),
      src('road', 'transportation', { type: 'line', minzoom: 8, filter: ['in', ['get', 'class'], ['literal', ['secondary', 'primary', 'trunk']]], layout: { 'line-cap': 'round' }, paint: { 'line-color': ramp(8, c.road[0], 12, c.road[1], 15, c.road[2]), 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, .5, 17, 14] } }),
      src('motorway', 'transportation', { type: 'line', minzoom: 5, filter: ['==', ['get', 'class'], 'motorway'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ramp(6, c.motorway[0], 12, c.motorway[1], 15, c.motorway[2]), 'line-opacity': ramp(5, 0, 6.5, 1), 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 5, .5, 17, 18] } }),
      src('house', 'building', { type: 'fill', minzoom: 14, paint: { 'fill-color': c.house, 'fill-opacity': ramp(14, 0, 15, 1) } }),
      { id: 'face', type: 'custom' },
      src('border', 'boundary', { type: 'line', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-opacity': ramp(1, c.borders[0], 3, c.borders[1], 6, c.borders[2]), 'line-width': ramp(1, .5, 6, 1.1) } }),
      src('region', 'boundary', { type: 'line', minzoom: 5, filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-opacity': c.region, 'line-width': .6 } }),
      { id: 'strip', type: 'fill', source: 'strip', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#ffc629', 'fill-opacity': look === 'light' ? .3 : .2, 'fill-antialias': false } },
      { id: 'strip-edge', type: 'line', source: 'strip', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': look === 'light' ? '#c98f00' : '#ffc629', 'line-width': 1.6 } },
      { id: 'strip-middle', type: 'line', source: 'strip', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': look === 'light' ? '#8a6200' : '#ffc629', 'line-width': 1.4, 'line-dasharray': [5, 4] } },
      src('streetname', 'transportation_name', { type: 'symbol', minzoom: 13.5, filter: ['!', ['has', 'subclass']], layout: text(ramp(13.5, 10.5, 17, 14), { 'symbol-placement': 'line', 'symbol-spacing': 320 }), paint: Object.assign(ink(c.streetname), { 'text-opacity': 1 }) }),
      src('number', 'housenumber', { type: 'symbol', minzoom: 16.5, layout: text(10.5, { 'text-field': ['get', 'housenumber'] }), paint: Object.assign(ink(c.number), { 'text-opacity': 1 }) }),
      src('airport', 'aerodrome_label', { type: 'symbol', minzoom: 8, filter: ['has', 'iata'], layout: text(11, { 'text-field': ['get', 'iata'], 'text-size': 11 }), paint: Object.assign(ink(c.airport), { 'text-opacity': 1 }) }),
      src('village', 'place', { type: 'symbol', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['town', 'village', 'suburb']]], layout: text(ramp(9, 11, 14, 14)), paint: Object.assign(ink(c.village), { 'text-opacity': 1 }) }),
      src('sea', 'water_name', { type: 'symbol', minzoom: 5, filter: ['any', ['in', ['get', 'class'], ['literal', ['ocean', 'sea']]], ['all', ['in', ['get', 'class'], ['literal', ['bay', 'lake']]], ['step', ['zoom'], false, 7, true]]], layout: text(ramp(5, 12, 9, 15), { 'text-letter-spacing': .06 }), paint: { 'text-color': c.sea, 'text-halo-color': c.water, 'text-halo-width': 1, 'text-opacity': 1 } }),
      src('city', 'place', { type: 'symbol', minzoom: 3.6, filter: ['==', ['get', 'class'], 'city'], layout: text(ramp(4, 11.5, 9, 17), { 'symbol-sort-key': ['get', 'rank'] }), paint: Object.assign(ink(c.city), { 'text-opacity': ramp(3.6, 0, 3.7, 1) }) }),
      src('country', 'place', { type: 'symbol', minzoom: 2.3, maxzoom: 7, filter: ['all', ['==', ['get', 'class'], 'country'], ['<=', ['coalesce', ['get', 'rank'], 9], ['step', ['zoom'], 1, 2.7, 2, 3.3, 3, 4, 9]]], layout: text(ramp(2, 11, 6, 17), { 'symbol-sort-key': ['get', 'rank'] }), paint: Object.assign(ink(c.country), { 'text-opacity': ramp(2.3, 0, 2.4, .85) }) }),
      // nothing to see here: it keeps the names of towns away from the page's own names (you, your markers)
      { id: 'mine', type: 'symbol', source: 'mine', layout: { 'text-field': ['get', 'n'], 'text-font': [font], 'text-size': 14, 'text-anchor': ['get', 'a'], 'text-justify': 'auto', 'text-offset': ['array', 'number', 2, ['get', 'o']], 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } },
      { id: 'things', type: 'custom' },
    ],
  };
}

// What the style reads from the tiles, for tiles.mjs: from which zoom on a layer is drawn, and which keys it asks for. The tiles of zoom 14 are the last ones, they serve all the closer ones too.
function needed(style) {
  const o = {}; for (const l of style.layers) {
    const k = l['source-layer']; if (!k) continue; const w = o[k] ||= { from: 14, keys: new Set() }; w.from = Math.min(w.from, Math.floor(l.minzoom || 0));
    JSON.stringify(l, (_, v) => { if (Array.isArray(v) && (v[0] === 'get' || v[0] === 'has')) w.keys.add(v[1]); return v; });
  }
  return new URLSearchParams(Object.entries(o).map(([k, w]) => [k, [w.from, ...w.keys].join()]));
}

async function getTile({ url }, abort) { const r = await fetch(url, { signal: abort && abort.signal }); if (!r.ok) throw new ML.AJAXError(r.status, r.statusText, url, new Blob()); return { data: await r.arrayBuffer() }; }

export class Earth {
  constructor(el, o = {}) {
    this.el = el; this.o = o; this.sats = null; this.n = 0; this.lines = []; this.gone = []; this.ships = []; this.fleet = []; this.fleetAt = -1e9; this.fleetShow = 1e9; this.fleetFade = 1; this.crowd = 1; this.you = null; this.only = this.pick = -1; this.back = 0; this.reach = 99; // reach: nothing is drawn higher than that, in radii of the Earth. For the opening
    this.cost = this.slow = this.beat = 0; this.calm = this.calmTo = 1; this.trail = o.trail ?? 45; // calm: the others step back while you look at one satellite
    this.now = o.now || Date.now; this.speed = 1; this.clip = { t: 0, step: 1 }; this.subs = {}; this.labels = new Map();
    this.look = o.theme; this.light = o.theme === 'light'; const style = mapStyle(o.font || 'sans-serif', o.lang || 'en', o.theme);
    if (o.fontUrl) style['font-faces'] = { [o.font]: o.fontUrl };
    const custom = { face: this.faceLayer(), things: this.thingsLayer() };
    style.layers = style.layers.filter((l) => l.type !== 'custom');
    ML.setWorkerCount(1); // Safari would start up to three, each with its own memory
    ML.addProtocol('thin', loader(getTile)); ML.importScriptInWorkers(new URL('./tiles.mjs', import.meta.url).href).catch(() => { /* then the page does it itself, with getTile */ }); const need = needed(style);
    this.map = new ML.Map({
      container: el, style, transformRequest: (url, type) => (type === 'Tile' ? { url: `${url.replace(/^https:/, 'thin:')}?${need}` } : undefined), center: [o.lon || 10, o.lat || 30], zoom: o.zoom ?? 1, minZoom: -2, maxZoom: 17, maxPitch: 75, attributionControl: false,
      fadeDuration: 180, dragRotate: true, pitchWithRotate: true, renderWorldCopies: true, canvasContextAttributes: { antialias: !!o.smooth, powerPreference: 'high-performance' }, pixelRatio: Math.min(window.devicePixelRatio || 1, 2.5),
    });
    const m = this.map; this.spare();
    let first = true;
    m.on('style.load', () => { m.addLayer(custom.face, 'border'); m.addLayer(custom.things); if (first) m.jumpTo(o.view || { center: [o.lon || 10, o.lat || 30], zoom: o.zoom ?? 1 }); first = false; this.styled = true; this.leaning = false; if (this.own) this.mine(this.own); if (this.band) this.strip(this.band); if (this.later) this.setTheme(this.later); this.emit('ready'); });
    // Phones take the graphics card away from pages in the background. When it comes back, the style loads once more and everything is drawn again.
    m.on('webglcontextlost', () => { this.styled = false; el.classList.add('lost'); this.emit('lost', true); }); m.on('webglcontextrestored', () => { el.classList.remove('lost'); this.emit('lost', false); });
    m.on('move', () => { this.moved = performance.now(); }); m.on('render', () => this.time()); const paint = m.triggerRepaint.bind(m); m.triggerRepaint = () => { if (this.waits) this.due = true; else paint(); };
    // A tap, or a long press (on a computer: the right button).
    let timer = 0, held = -1e4, from = null, since = 0, pressed = false; const press = (pt) => { if (performance.now() - held > 1200) { held = performance.now(); pressed = true; this.emit('hold', pt); } }, no = () => { clearTimeout(timer); from = null; };
    m.on('touchstart', (e) => { no(); pressed = false; if (e.points.length > 1) return; from = e.point; since = e.originalEvent.timeStamp; timer = setTimeout(() => { timer = setTimeout(() => press(from), 30); }, 490); }); // in two steps: on a busy phone the end of a short tap may still be waiting behind the first
    m.on('touchmove', (e) => { if (from && Math.hypot(e.point.x - from.x, e.point.y - from.y) > 9) no(); });
    m.on('touchend', (e) => { if (from && !pressed && e.originalEvent.timeStamp - since > 520) press(from); no(); if (pressed) held = e.originalEvent.timeStamp; }); // a slow phone may have missed the moment; and however long the finger stayed, the click that comes now is no tap
    m.on('touchcancel', no); m.on('contextmenu', (e) => press(e.point));
    m.on('click', (e) => { if (e.originalEvent.timeStamp - held > 900) this.emit('tap', e.point); });
    m.on('error', (e) => { this.emit('trouble', e.error); });
  }
  spare() { // two steps the map takes before every picture, each over the whole screen: how far away the ground is, for things with a height, and a sky. There is neither here
    const p = this.map.painter; if (!p || !p._renderTilesDepthBuffer || !p.drawFunctions) return; p._renderTilesDepthBuffer = () => {}; p.drawFunctions = { ...p.drawFunctions, sky: () => {} };
  }
  on(k, f) { (this.subs[k] ||= []).push(f); return this; }
  emit(k, v) { for (const f of this.subs[k] || []) f(v); }

  setTheme(t) { // the other look: only colours change, nothing is loaded again
    this.look = t; this.light = t === 'light' || t === 'day'; if (!this.styled) { this.later = t; return; } this.later = null;
    for (const l of mapStyle(this.o.font || 'sans-serif', this.o.lang || 'en', t).layers) for (const [k, v] of Object.entries(l.paint || {})) this.map.setPaintProperty(l.id, k, v); if (this.sky) this.hush(); this.map.triggerRepaint();
  }

  /* ----- what to show ----- */
  // kinds: a number for each satellite. pics: which picture and how large, two numbers for each; size 0 leaves it out
  setSats(kinds, pics) { this.n = kinds.length; this.kinds = Float32Array.from(kinds); this.pics = pics; this.newKinds = true; }
  // a, b: positions of all satellites at the times t and t + step (ms), in the globe's own directions
  moveSats(t, step, a, b) { this.next = { t, step, a, b }; this.newSats = true; }
  mine(list) { // { lat, lon, n: the name, m: what stands under it, pin, left: written to the left }: where the page writes its own names
    this.own = list; if (this.styled) this.map.getSource('mine').setData({ type: 'FeatureCollection', features: list.map((q) => ({ type: 'Feature', properties: { n: (q.left ? q.n + 'MM' : 'MM' + q.n) + (q.m ? '\n' + q.m : ''), o: [q.left ? 1 : -1, q.pin ? -1.5 : q.m ? .6 : 0], a: q.left ? 'right' : 'left' }, geometry: { type: 'Point', coordinates: [q.lon, q.lat] } })) });
  }
  strip(c) { // from where one sees a station cross the Moon. c: { line: points of its middle [lat, lon], half: half its width in km }, null: away with it
    if (!c && !this.band) return; this.band = c; if (!this.styled) return; const l = c ? c.line.map(([a, o]) => [a, c.lon + (o - c.lon + 540) % 360 - 180]) : [];
    const side = (s) => l.map(([a, o], i) => { const p = l[Math.max(0, i - 1)], q = l[Math.min(l.length - 1, i + 1)], k = Math.cos(a * RAD), x = (q[1] - p[1]) * k, y = q[0] - p[0], d = s * c.half / 111.2 / Math.hypot(x, y); return [o + y * d / k, a - x * d]; });
    this.map.getSource('strip').setData({ type: 'FeatureCollection', features: c ? [{ type: 'Polygon', coordinates: [[...side(1), ...side(-1).reverse(), side(1)[0]]] }, { type: 'LineString', coordinates: l.map(([a, o]) => [o, a]) }].map((geometry) => ({ type: 'Feature', properties: {}, geometry })) : [] });
  }
  setYou(lat, lon) { this.you = { lat, lon, v: onGlobe(lat, lon) }; }
  // planes and stations: { id, shape: which picture, size, sat: hangs in space, pick, tail, at(t) -> { a, b: where it is and where it flies, alpha, over } }
  setShips(list) { this.ships = list; }
  // "When pigs fly": every plane turns into a pig, each in its own moment, or back again. pic: { body, rim, shape: height by width }, its three pictures side by side
  pigs(on, pic, still) { const t = performance.now(), T = this.turned(); this.pig = { ...(this.pig || {}), ...(pic ? { pic } : {}), on, still, t0: t - (on ? T : 1 - T) * TURN }; this.fleetAt = -1e9; this.map.triggerRepaint(); }
  turned() { const p = this.pig, f = p ? clamp((performance.now() - p.t0) / TURN, 0, 1) : 0; return p && p.on ? f : p ? 1 - f : 0; } // 0: all are planes, 1: all are pigs
  // The planes of the whole visible map, up to a few thousand. For each its place now and eight seconds later is worked out, and in between the graphics card moves them along.
  // list: { id, shape, size, at(t): [place, place eight seconds later, how solid] }, the first ones are drawn when not all of them have room
  setFleet(list) { this.fleet = list; this.fleetAt = -1e9; if (list.length || this.fleetHad) this.map.triggerRepaint(); this.fleetHad = list.length > 0; }
  fly(t) {
    if (t >= this.fleetAt && t < this.fleetAt + STEP) return; const l = this.fleet, d = this.fleetD = new Float32Array(l.length * 10); this.fleetAt = t;
    for (let i = 0, k = 0; i < l.length; i++, k += 10) { const [a, b, al] = l[i].at(t); d[k] = a[0]; d[k + 1] = a[1]; d[k + 2] = a[2]; d[k + 3] = b[0]; d[k + 4] = b[1]; d[k + 5] = b[2]; d[k + 6] = l[i].shape + (l[i].own || 0); d[k + 7] = l[i].size; d[k + 9] = al; } this.fleetNew = true;
  }
  inFleet(i, t) { const d = this.fleetD, k = i * 10, f = clamp((t - this.fleetAt) / STEP, 0, 1); return d && k < d.length && d[k + 9] > 0 ? [0, 1, 2].map((j) => d[k + j] + (d[k + 3 + j] - d[k + j]) * f) : null; } // where one of them is
  half(s) { return (s.sat ? this.most : s.pick ? Math.max(this.plane, 32) : this.plane) * (s.size || 1) * .5; } // half its width in pixels
  setLine(id, pts, o) { // a line that only moves keeps its place in the graphics card
    const old = this.lines.find((l) => l.id === id), { v, b } = old || {}; this.lines = this.lines.filter((l) => l !== old);
    if (pts && pts.length > 1) this.lines.push(Object.assign({ id, pts, v, b, fresh: true }, o)); else if (v) this.gone.push({ v, b });
  }

  /* ----- looking up ----- */
  // The same map is the ground then: it lies around you as if you stood on a tower, with everything in its real direction.
  stand(o) { // { lat, lon, high: of the tower in km }, null: back to the map as it was
    const m = this.map; if (!o) { const w = this.was; this.sky = null; if (!w) return; this.was = null; this.lean(false); m.setVerticalFieldOfView(w.fov); m.jumpTo({ ...w.view, roll: 0, elevation: 0 }); m.setCenterClampedToGround(true); m.setMaxPitch(75); return; } // its names come back with setTheme()
    if (!this.was) { m.stop(); this.was = { fov: m.getVerticalFieldOfView(), view: { center: m.getCenter(), zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing(), padding: m.getPadding() } }; m.setMaxPitch(180); m.setCenterClampedToGround(false); }
    const s = Math.sin(o.lat * RAD), c = Math.cos(o.lat * RAD), a = Math.sin(o.lon * RAD), b = Math.cos(o.lon * RAD); this.sky = { sun: [0, 0, -1], top: [0, 0, 0], low: [0, 0, 0], away: [0, 0, 0], glow: [0, 0, 0], white: [1, 1, 1], haze: 40, dim: 0, cover: 0, drift: 0, f: this.sky ? this.sky.f : 0, up: o.high, ...o, me: [-s * a, c, -s * b, b, 0, -a, c * a, s, c * b] }; // north, east and up in the globe's own directions
    this.hush();
  }
  hush() { // near the horizon the map's own names get too small to read, so look.js writes them. And there are no lines between countries on the ground, nor around parks
    if (this.styled) for (const [k, l] of [['text', ['streetname', 'number', 'airport', 'village', 'sea', 'city', 'country']], ['line', ['border', 'region']], ['fill', ['park']]]) for (const id of l) this.map.setPaintProperty(id, k + '-opacity', 0); if (this.leaning) this.el.style.background = LOOKS[this.look].ground;
  }
  // While somebody turns around, the land is drawn anew for every picture, and every piece of every layer costs a phone some time. So here it is drawn in a third of the pieces.
  lean(on) {
    if (!this.styled || !!this.leaning === on) return; this.leaning = on; const m = this.map, s = m.getSource('osm');
    m.setLayoutProperty('ground', 'visibility', on ? 'none' : 'visible'); this.el.style.background = on ? LOOKS[this.look].ground : ''; // one colour behind the map, instead of a floor in every piece
    for (const id of ['green', 'ice', 'built', 'water', 'house']) m.setPaintProperty(id, 'fill-antialias', !on); // an extra line around every area. The whole picture is smoothed anyway
    if (on) { m.setSourceTileLodParams(9.314, 3, 'osm'); const f = s.calculateTileZoom; s.calculateTileZoom = (z, side, down, mid, fov) => f(z, side, down, mid, fov) - clamp(Math.hypot(side, down) / mid - 1, 0, 1); s.hasTile = (t) => this.inView(t.canonical); } // farther than 3 km larger pieces are fine
    else { s.calculateTileZoom = undefined; delete s.hasTile; }
  }
  // Whether a piece of the map is in sight. The map itself also takes those that lie right under you: it thinks that they reach up to the point in the air that it looks at.
  inView({ x, y, z }) {
    const q = this.sky, v = q && q.view; if (!v || z < 6) return true; const n = 2 ** z, M = q.me, h = 1 + q.high / EARTH_KM, out = [0, 0, 0, 0, 0];
    for (const i of [0, .5, 1]) for (const j of [0, .5, 1]) {
      const g = onGlobe(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + j) / n))) * DEG, (x + i) / n * 360 - 180), d = [0, 3, 6].map((k) => g[0] * M[k] + g[1] * M[k + 1] + g[2] * M[k + 2]); d[2] -= h; const [r, u, f] = [v.B.r, v.B.u, v.B.f].map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]);
      if (f < 0) out[0]++; if (r * v.k > f * (v.w / 2 + 60)) out[1]++; if (-r * v.k > f * (v.w / 2 + 60)) out[2]++; if (u * v.k > f * (v.h * v.mid + 60)) out[3]++; if (-u * v.k > f * (v.h * (1 - v.mid) + 60)) out[4]++;
    }
    return !out.includes(9); // all of it on the wrong side of one edge of the screen: out of sight
  }
  places() { // the towns on the map around you, with their names
    const out = new Map(); if (this.styled) for (const f of this.map.querySourceFeatures('osm', { sourceLayer: 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb']]] })) { const p = f.properties, own = p['name:' + (this.o.lang || 'en')], n = (!(ODD[this.o.lang] || []).includes(own) && own) || p['name:latin'] || p.name, [lon, lat] = f.geometry.coordinates; if (n && n.length < 24) out.set(n, { n, lat, lon, size: { city: 3, town: 2, village: 1, suburb: 0 }[p.class] }); }
    return [...out.values()];
  }
  // k: pixels for an angle of 57 degrees, measured in the middle of the view. mid: how far down on the screen that middle is, 0 to 1. f: how far the way down from the map to the spot is flown, 0 to 1.
  gaze(az, alt, roll, k, mid, f = 1, B) {
    const m = this.map, q = this.sky, h = this.el.clientHeight, slow = (x) => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); }, low = slow(f / .75), up = slow((f - .3) / .7), to = (a, b, x) => a + (b - a) * x, far = (z, lat, k) => k * 2 * Math.PI * EARTH_KM * Math.cos(lat * RAD) / 512 / 2 ** z, side = (km, a, lat) => [km * Math.cos(a) / EARTH_KM * DEG, km * Math.sin(a) / EARTH_KM / Math.cos(lat * RAD) * DEG];
    let fov = 2 * Math.atan(h / 2 / k) * DEG, D = 3, H = q.high, lat = q.lat, lon = q.lon, pitch = 90 + alt, turn = az, pad = { top: Math.max(0, 2 * mid - 1) * h, bottom: Math.max(0, 1 - 2 * mid) * h, left: 0, right: 0 }; // the map wants to know a point ahead: 3 km away, in the air or under the ground
    if (f < 1) { // first down, then the eyes go up
      const { view: v, fov: w } = this.was, d = far(v.zoom, v.center.lat, h / 2 / Math.tan(w / 2 * RAD)), b = v.bearing * RAD, [n, e] = side(-d * Math.sin(v.pitch * RAD), b, v.center.lat), way = 1 - (H / Math.max(H, d)) ** low * (1 - low);
      fov = to(w, fov, low); D = d ** (1 - low) * 3 ** low; H = (d * Math.cos(v.pitch * RAD)) ** (1 - low) * H ** low; lat = to(v.center.lat + n, lat, way); lon += ((v.center.lng + e - lon + 540) % 360 - 180) * (1 - way); pitch = to(v.pitch, pitch, up); turn = v.bearing + ((az - v.bearing + 540) % 360 - 180) * up; roll *= up; for (const s in pad) pad[s] = to(v.padding[s] || 0, pad[s], low);
    }
    q.f = f; q.up = H; q.view = f === 1 && B ? { B, k, mid, w: this.el.clientWidth, h } : null; this.lean(f > .55); // by then the sky covers everything above the horizon
    const [n, e] = side(D * Math.sin(pitch * RAD), turn * RAD, lat); if (Math.abs(fov - m.getVerticalFieldOfView()) > .01) m.setVerticalFieldOfView(fov);
    m.jumpTo({ center: [lon + e, clamp(lat + n, -85, 85)], elevation: (H - D * Math.cos(pitch * RAD)) * 1000, zoom: Math.log2(h / 2 / Math.tan(fov / 2 * RAD) * 2 * Math.PI * EARTH_KM * Math.cos((lat + n) * RAD) / 512 / D), bearing: turn, pitch, roll, padding: pad }); m.redraw();
  }

  /* ----- where things are on the screen ----- */
  at(v) { // v: a point in the globe's own directions
    const m = this.m; if (!m) return null;
    const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15];
    if (w <= 0) return null;
    return { x: (x / w * .5 + .5) * this.w, y: (.5 - y / w * .5) * this.h, hidden: this.behind(v) };
  }
  ground(pt) { // the place on the Earth under a point of the screen, null beside the Earth
    const g = this.map.unproject(pt), p = this.at(onGlobe(g.lat, g.lng)); return p && !p.hidden && Math.hypot(p.x - pt.x, p.y - pt.y) < 4 ? { lat: g.lat, lon: ((g.lng + 540) % 360) - 180 } : null;
  }
  behind(v) {
    const c = this.cam, d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]], L = Math.hypot(...d), b = -(c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / L;
    const q = c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - b * b;
    return q < 1 && b > 0 && L > b - Math.sqrt(1 - q) + 3e-5;
  }
  satAt(i) {
    const s = this.sats; if (!s) return null; const k = i * 3, f = this.f;
    if (!s.a[k] && !s.a[k + 1]) return null;
    return [s.a[k] + (s.b[k] - s.a[k]) * f, s.a[k + 1] + (s.b[k + 1] - s.a[k + 1]) * f, s.a[k + 2] + (s.b[k + 2] - s.a[k + 2]) * f];
  }
  flat(v) { const r = Math.hypot(...v), k = (r + (1 - r) * this.flatness()) / r; return [v[0] * k, v[1] * k, v[2] * k]; }
  perKm() { return 512 * 2 ** this.map.getZoom() / (40075 * Math.max(.1, Math.cos(this.map.getCenter().lat * RAD))); } // pixels for a kilometre in the middle of the map
  // From far away satellites hang at their real height. Close to the ground they are drawn on the map, right above the place they are over.
  flatness() { return clamp((this.map.getZoom() - 3.4) / 1.4, 0, 1); }
  // how wide the pictures are, in pixels, before their own size: satellites at most, planes always
  get most() { const z = this.map.getZoom(); return clamp(z < 5 ? 22 + z * 2 : 32 + (z - 5) * 5, 18, 46); }
  get plane() { return Math.max(11, clamp(15 + this.map.getZoom() * 3, 14, 42) * this.crowd) * this.fat; } // crowd: smaller where many of them share the screen
  get fat() { return 1 + .55 * this.turned(); } // a pig needs more room than a plane, or nobody sees that it is one
  wide(i) { const v = this.satAt(i), r = v ? Math.hypot(...v) : 1; return Math.min(this.most, this.perKm() * (r < 1.32 ? 112 : r < 5.6 ? 3000 : 300)) * (this.pics ? this.pics[i * 2 + 1] : 1); }
  nearest(pt, reach = 22) {
    let best = null; if (!this.sats || !this.m) return null;
    for (let i = 0; i < this.n; i++) {
      if (this.only >= 0 && this.kinds[i] % 16 !== this.only) continue;
      const v = this.satAt(i); if (!v) continue;
      const p = this.at(this.flat(v)); if (!p || p.hidden) continue;
      let d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d > 60) continue; if (this.kinds[i] % 16 === 1) d -= 8; else if (this.kinds[i] > 127) d -= 2;
      d -= Math.max(0, this.wide(i) * .5 - 9); if (d < reach && (!best || d < best.d)) best = { i, d };
    }
    return best;
  }

  /* ----- the two layers we draw ourselves ----- */
  camera(gl, args) {
    const m = args.defaultProjectionData.mainMatrix; this.m = m;
    const inv = this.inv = invert(Array.from(m)); // the eye is where all lines of sight meet
        // eye = inverse * (0, 0, -1, 0)
    const w = -inv[11]; this.cam = [-inv[8] / w, -inv[9] / w, -inv[10] / w];
    const c = this.map.getCanvas(); this.w = c.clientWidth; this.h = c.clientHeight; this.dpr = c.width / c.clientWidth;
    const t = this.now(); if (!this.sunT || Math.abs(t - this.sunT) > 5000) { const s = under('Sun', new Date(t)); this.sun = onGlobe(s.lat, s.lon); this.sunT = t; }
  }
  // What the corners of the screen see. far: how close the outermost line of sight passes to the Earth's middle, squared (1: it just touches the Earth). low: the lowest Sun in any corner
  corners() {
    const I = this.inv, c = this.cam, s = this.sun, cc = c[0] * c[0] + c[1] * c[1] + c[2] * c[2]; let far = 0, low = 1;
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      const f = [0, 1, 2, 3].map((k) => I[k] * x + I[4 + k] * y + I[8 + k] + I[12 + k]), d = [0, 1, 2].map((k) => f[k] / f[3] - c[k]), L = Math.hypot(...d), b = -(c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / L, q = b > 0 ? cc - b * b : 9;
      far = Math.max(far, q); if (q < 1) { const t = (b - Math.sqrt(1 - q)) / L; low = Math.min(low, (c[0] + d[0] * t) * s[0] + (c[1] + d[1] * t) * s[1] + (c[2] + d[2] * t) * s[2]); } else low = -1;
    }
    return { far, low };
  }
  // The part of the screen with the Earth and its glow in it: left, bottom, right, top, from -1 to 1. It is found with 24 points around the edge that one sees.
  disc() {
    const c = this.cam, m = this.m, R = Math.hypot(...c), n = c.map((v) => v / R), s = Math.sqrt(Math.max(0, 1 - 1 / R / R)) * 1.08, q = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], u = cross(n, q), L = Math.hypot(...u), e = u.map((v) => v / L), w = cross(n, e), box = [1, 1, -1, -1];
    for (let i = 0; i < 24; i++) {
      const a = Math.cos(i / 12 * Math.PI) * s, b = Math.sin(i / 12 * Math.PI) * s, v = [0, 1, 2].map((k) => n[k] / R + e[k] * a + w[k] * b), z = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]; if (z <= 1e-6) return [-1, -1, 1, 1];
      const x = (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / z, y = (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / z; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    return [Math.max(-1, box[0]), Math.max(-1, box[1]), Math.min(1, box[2]), Math.min(1, box[3])];
  }
  // Without a graphics card every satellite costs time, also those behind the Earth and beside the screen. Then only the others are drawn: their numbers.
  inSight() {
    const { a, b } = this.sats, f = this.f, m = this.m, [c0, c1, c2] = this.cam, cc = c0 * c0 + c1 * c1 + c2 * c2, flat = this.flatness(), out = [];
    for (let i = 0, k = 0; i < this.n; i++, k += 3) {
      if (!a[k] && !a[k + 1]) continue; let x = a[k] + (b[k] - a[k]) * f, y = a[k + 1] + (b[k + 1] - a[k + 1]) * f, z = a[k + 2] + (b[k + 2] - a[k + 2]) * f;
      if (flat > 0) { const r = Math.sqrt(x * x + y * y + z * z), q = (r + (1 - r) * flat) / r; x *= q; y *= q; z *= q; }
      const w = (m[3] * x + m[7] * y + m[11] * z + m[15]) * 1.12; if (w <= 0 || Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > w || Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > w) continue;
      const dx = x - c0, dy = y - c1, dz = z - c2, L = Math.sqrt(dx * dx + dy * dy + dz * dz), e = -(c0 * dx + c1 * dy + c2 * dz) / L, q = cc - e * e; if (q < .995 && e > 0 && L > e - Math.sqrt(1 - q) + 1e-3) continue; // the Earth is in between
      out.push(i);
    }
    return out;
  }
  // Cuts the part of the screen with the Earth in it into squares and sorts them by how they are drawn. picture: with the picture of the Earth, or only the night.
  // Straight lines between the corners are good enough as long as no point ends up more than a third of a pixel beside its place. That is not so near the edge of the disc and at the poles: there a square is cut again, into four, and those too.
  squares(picture) {
    const I = this.inv, was = this.cut; if (was && was.picture === picture && was.w === this.w && was.h === this.h && was.I.every((v, k) => v === I[k])) return was.q;
    const [c0, c1, c2] = this.cam, cc = c0 * c0 + c1 * c1 + c2 * c2, W = this.w, H = this.h, R = this.perKm() * EARTH_KM, box = this.disc(), side = picture ? clamp(Math.sqrt(R) * .9, 10, 20) : 40, nx = Math.max(1, Math.ceil((box[2] - box[0]) * W / 2 / side)), ny = Math.max(1, Math.ceil((box[3] - box[1]) * H / 2 / side));
    const see = (x, y) => { // how close this line of sight passes to the Earth's middle, squared; 9: it leads away from the Earth
      const f = I[3] * x + I[7] * y + I[11] + I[15], dx = (I[0] * x + I[4] * y + I[8] + I[12]) / f - c0, dy = (I[1] * x + I[5] * y + I[9] + I[13]) / f - c1, dz = (I[2] * x + I[6] * y + I[10] + I[14]) / f - c2, b = -(c0 * dx + c1 * dy + c2 * dz);
      return b > 0 ? cc - b * b / (dx * dx + dy * dy + dz * dz) : 9;
    };
    const poles = picture ? [[0, 1, 0], [0, -1, 0]].map((v) => this.at(v)).filter((p) => p && !p.hidden).map((p) => [p.x / W * 2 - 1, 1 - p.y / H * 2]) : [];
    const on = [], edge = [], glow = [], cut = (x0, y0, x1, y1, a, b, c, d, side) => { // a, b, c, d: what its four corners see
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d); if (lo * 2 - hi > 1.14) return; // out in space
      if (hi < 1 - (picture ? side * side / 2.8 / R : .01) && !poles.some((p) => Math.hypot(((x0 + x1) / 2 - p[0]) * W, ((y0 + y1) / 2 - p[1]) * H) / 2 < side * side / 2.8 + side)) return void on.push(x0, y0, x1, y1);
      if (hi < 9 && lo * 2 - hi > 1 + 4 / R) return void glow.push(x0, y0, x1, y1); if (side < 6) return void edge.push(x0, y0, x1, y1);
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, l = see(x0, y), r = see(x1, y), u = see(x, y0), o = see(x, y1), m = see(x, y); side /= 2;
      cut(x0, y0, x, y, a, u, l, m, side); cut(x, y0, x1, y, u, b, m, r, side); cut(x0, y, x, y1, l, m, c, o, side); cut(x, y, x1, y1, m, r, o, d, side);
    };
    const X = Array.from({ length: nx + 1 }, (_, i) => (i === nx ? box[2] : box[0] + (box[2] - box[0]) * i / nx)), Y = Array.from({ length: ny + 1 }, (_, j) => (j === ny ? box[3] : box[1] + (box[3] - box[1]) * j / ny)), g = []; for (const y of Y) for (const x of X) g.push(see(x, y));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; cut(X[i], Y[j], X[i + 1], Y[j + 1], g[k], g[k + 1], g[k + nx + 1], g[k + nx + 2], side); }
    const q = { [picture ? 'disc' : 'night']: new Float32Array(on), edge: new Float32Array(edge), glow: new Float32Array(glow) }; this.cut = { picture, w: W, h: H, I: [...I], q }; return q;
  }
  // Some PCs draw without their graphics card. Then the processor has to work out every single point, and it gets fewer of them.
  drawnBy(gl) {
    const x = gl.getExtension('WEBGL_debug_renderer_info'), m = this.map; this.gl = gl; this.asked = false; this.soft = /basic render|swiftshader|llvmpipe|softpipe|software/i.test(String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    if (this.soft) { m._fadeDuration = 0; const r = Math.min(1, Math.sqrt(2.2e6 / Math.max(1, this.el.clientWidth * this.el.clientHeight))); if (r < m.getPixelRatio() - .01) m.setPixelRatio(r); this.emit('soft'); }
  }
  // How long the graphics card needs for a picture. When somebody moves the map and it can't keep up, with less than 28 pictures a second, the map gets fewer points, step by step.
  time() {
    const now = performance.now(), since = now - (this.drawn || 0); this.drawn = now; if (!this.map.isMoving()) this.beat = 0; else if (since < 1000) this.beat = this.beat ? this.beat + (since - this.beat) * .15 : since;
    const gl = this.gl; if (!gl || this.asked || gl.isContextLost() || this.sky || document.hidden) return; const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(), moving = this.map.isMoving(); if (!f) return; gl.flush(); this.asked = true;
    const look = () => {
      if (gl.isContextLost()) return void (this.asked = false); const ms = performance.now() - t0; if (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && ms < 1500) return void setTimeout(look, 3);
      gl.deleteSync(f); this.asked = false; this.cost += (ms - this.cost) * .35; if (!moving || ms < 34 || this.beat < 36) { this.slow = 0; return; }
      if (++this.slow >= 5) { this.slow = 0; const r = this.map.getPixelRatio(), to = Math.max(.75, r > 1.05 ? Math.max(1, r * .72) : r * .8); if (to < r - .03) this.map.setPixelRatio(to); }
    };
    setTimeout(look, 3);
  }
  // The page first: when somebody clicks, the map leaves out one picture, so that what they opened is there at once and doesn't wait for it.
  pause() {
    const m = this.map; if (this.waits || this.sky) return; this.waits = true; if (m._frameRequest) { m._frameRequest.abort(); m._frameRequest = null; this.due = true; }
    requestAnimationFrame(() => setTimeout(() => { this.waits = false; if (this.due) { this.due = false; m.triggerRepaint(); } }));
  }
  // A picture of the Earth: a small one first, so that there is one at once with slow internet too. The sharp one waits for this.o.after.
  tex(gl, url, grey) {
    const t = gl.createTexture(); let sharp = false;
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(grey ? [0, 0, 0, 255] : [14, 22, 40, 255]));
    const show = (im, best) => {
      if (sharp) return; sharp = best; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, grey ? gl.R8 : gl.RGB8, grey ? gl.RED : gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x && !this.soft) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      this.loaded = (this.loaded || 0) + 1; this.map.triggerRepaint();
    };
    // Unpacked beside the page where a browser can do that: the sharp one would stop a slow phone for half a second.
    const load = (from, best) => { const im = new Image(); im.decoding = 'async'; im.onload = () => {
      if (!best || !window.createImageBitmap) return show(im, best);
      fetch(from, { cache: 'force-cache' }).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((b) => { show(b, best); b.close(); }).catch(() => show(im, best));
    }; insist(im, from); };
    load(url.replace('.webp', '-small.webp'), false); Promise.resolve(this.o.after).then(() => load(url, true)); return t;
  }
  buf(gl, loc, size, data, { div = 0, stride = 0, off = 0, use = gl.STATIC_DRAW, b = null } = {}) {
    b = b || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, use);
    if (loc !== undefined && loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div); }
    return b;
  }
  faceLayer() {
    const E = this; let P, D, N, G, Q, vao, day, lights, soft, bufs, fresh;
    return {
      id: 'face', type: 'custom', renderingMode: '2d',
      onAdd(map, gl) {
        E.drawnBy(gl); [P, D, N, G] = programs(gl, [[EDGE_V, FACE_F], [DISC_V, DISC_F], [NIGHT_V, NIGHT_F], [GLOW_V, GLOW_F]]); Q = null; vao = gl.createVertexArray(); fresh = null;
        bufs = {}; for (const [k, X] of [['disc', D], ['night', N], ['edge', P], ['glow', G]]) { const v = gl.createVertexArray(); gl.bindVertexArray(v); bufs[k] = { X, v, b: E.buf(gl, X.a.a_q, 4, null, { div: 1 }), n: 0 }; }
        gl.bindVertexArray(null); day = E.tex(gl, 'art/earth-day.webp', false); lights = E.tex(gl, 'art/earth-lights.webp', true);
      },
      render(gl, args) {
        E.camera(gl, args); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const sky = E.sky ? clamp((E.sky.f - .2) / .3, 0, 1) : 0; if (sky < 1) globe(gl, E.map.getZoom()); if (sky > 0) {
          const s = E.sky, m = s.me; gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0); if (!Q) { Q = program(gl, FACE_V, SKY_F); soft = puffs(gl); E.buf(gl, Q.a.a_p, 2, new Float32Array([-1, -1, 3, -1, -1, 3])); } gl.bindTexture(gl.TEXTURE_2D, soft); gl.useProgram(Q.p); gl.uniform1i(Q.u.u_puffs, 0); gl.uniformMatrix4fv(Q.u.u_inv, false, E.inv); gl.uniform3fv(Q.u.u_cam, E.cam); gl.uniformMatrix3fv(Q.u.u_me, false, m);
          for (const k of ['sun', 'top', 'low', 'away', 'glow', 'white']) gl.uniform3fv(Q.u['u_' + k], s[k]); for (const k of ['haze', 'dim', 'cover', 'drift']) gl.uniform1f(Q.u['u_' + k], s[k]); gl.uniform1f(Q.u.u_haze, s.haze * Math.max(1, s.up / s.high)); gl.uniform1f(Q.u.u_show, sky);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
      },
    };
    function globe(gl, z) {
      const a = 1 - clamp((z - 3.7) / 1.3, 0, 1), shade = (E.light ? .10 : .2) * (1 - clamp((z - 6) / 3, 0, 1)), c = E.corners(); // close to the ground the streets must be readable at night too
      if (a === 0 && c.far < .99 && (shade === 0 || c.low > .1)) return; // nothing to lay over the map: it is day there, or one is too close
      const q = E.squares(a > 0); if (q !== fresh) { fresh = q; for (const k in q) { const o = bufs[k]; o.n = q[k].length / 4; if (o.n) { gl.bindBuffer(gl.ARRAY_BUFFER, o.b); gl.bufferData(gl.ARRAY_BUFFER, q[k], gl.DYNAMIC_DRAW); } } }
      for (const k in q) if (bufs[k].n) {
        const { X, v, n } = bufs[k], u = X.u; gl.useProgram(X.p); gl.uniformMatrix4fv(u.u_inv, false, E.inv); gl.uniform3fv(u.u_cam, E.cam); gl.uniform3fv(u.u_sun, E.sun); gl.uniform1f(u.u_shade, shade); gl.uniform1f(u.u_light, E.light ? 1 : 0); gl.uniform1f(u.u_a, a);
        if (u.u_day) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, day); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lights); gl.uniform1i(u.u_day, 0); gl.uniform1i(u.u_lights, 1); }
        gl.bindVertexArray(v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
    }
  }
  thingsLayer() {
    const E = this; let SP, TP, LP, HP, BP, sv, tv, bv, ba, bb, bk, bs, hv, hb, wv, wb, fv, fb, pics = null, PP = null, pork = null;
    // The pictures: their colours, and the same shapes a little fatter for the line around them.
    const picture = (gl, unit, im) => {
      const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return x;
    };
    const sheet = (gl, P) => { pics.forEach((x, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(P.u.u_t, 0); gl.uniform1i(P.u.u_r, 1); gl.uniform2fv(P.u.u_grid, E.o.grid); };
    // Where the planes came from: their own reported positions, fading out.
    const tails = (gl, at, t, both, px, flat) => {
      const d = [], W = clamp(64 / (.23 * E.perKm()), 25, 330) * 1000;
      E.ships.forEach((s, i) => {
        if (!s.tail || !(at[i].alpha > 0)) return; let b = at[i].a, tb = t; const al = at[i].alpha * (s.pick ? 1 : .8 * clamp((E.plane - 13) / 8, 0, 1)); if (!al) return;
        for (let k = s.tail.length - 1; k >= 0 && tb > t - W; k--) {
          let [ta, a] = s.tail[k]; if (ta >= tb) continue; if (ta < t - W) { const f = (t - W - ta) / (tb - ta); a = a.map((v, j) => v + (b[j] - v) * f); ta = t - W; }
          d.push(...a, ...b, (1 - (t - ta) / W) * al, (1 - (t - tb) / W) * al); b = a; tb = ta;
        }
      });
      if (!d.length) return; both(LP); gl.uniform2fv(LP.u.u_px, px); gl.uniform1f(LP.u.u_w, 1.7); if (E.light) gl.uniform4f(LP.u.u_c, .07, .08, .1, .7); else gl.uniform4f(LP.u.u_c, 1, 1, 1, .75); gl.uniform1f(LP.u.u_flat, flat);
      if (!wv) { wb = gl.createBuffer(); wv = gl.createVertexArray(); gl.bindVertexArray(wv); E.buf(gl, LP.a.a_a, 3, null, { b: wb, div: 1, stride: 32 }); E.buf(gl, LP.a.a_b, 3, null, { b: wb, div: 1, stride: 32, off: 12 }); E.buf(gl, LP.a.a_f, 2, null, { b: wb, div: 1, stride: 32, off: 24 }); }
      gl.bindVertexArray(wv); gl.bindBuffer(gl.ARRAY_BUFFER, wb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.length / 8);
    };
    return {
      id: 'things', type: 'custom', renderingMode: '2d',
      onAdd(map, gl) {
        [SP, TP, LP, HP, BP] = programs(gl, [[SAT_V, DOT_F], [TRAIL_V, TRAIL_F], [LINE_V, LINE_F], [SHIP_V, PIC_F], [BIRD_V, PIC_F]]); pics = wv = fv = PP = pork = null; E.gone = []; for (const L of E.lines) L.v = L.b = null; E.newKinds = E.newSats = true;
        ba = gl.createBuffer(); bb = gl.createBuffer(); bk = gl.createBuffer(); bs = gl.createBuffer();
        sv = gl.createVertexArray(); gl.bindVertexArray(sv); E.buf(gl, SP.a.a_a, 3, null, { b: ba }); E.buf(gl, SP.a.a_b, 3, null, { b: bb }); E.buf(gl, SP.a.a_k, 1, null, { b: bk }); E.buf(gl, SP.a.a_s, 2, null, { b: bs });
        bv = gl.createVertexArray(); gl.bindVertexArray(bv); E.buf(gl, BP.a.a_a, 3, null, { b: ba, div: 1 }); E.buf(gl, BP.a.a_b, 3, null, { b: bb, div: 1 }); E.buf(gl, BP.a.a_k, 1, null, { b: bk, div: 1 }); E.buf(gl, BP.a.a_s, 2, null, { b: bs, div: 1 });
        tv = gl.createVertexArray(); gl.bindVertexArray(tv); E.buf(gl, TP.a.a_a, 3, null, { b: ba, div: 1 }); E.buf(gl, TP.a.a_b, 3, null, { b: bb, div: 1 }); E.buf(gl, TP.a.a_k, 1, null, { b: bk, div: 1 });
        hb = gl.createBuffer(); hv = gl.createVertexArray(); gl.bindVertexArray(hv);
        E.buf(gl, HP.a.a_a, 3, null, { b: hb, div: 1, stride: 40 }); E.buf(gl, HP.a.a_b, 3, null, { b: hb, div: 1, stride: 40, off: 12 }); E.buf(gl, HP.a.a_i, 4, null, { b: hb, div: 1, stride: 40, off: 24 });
        gl.bindVertexArray(null);
        if (E.o.icons && !E.sheet) E.o.icons.then((s) => { E.sheet = s; map.triggerRepaint(); }).catch((e) => E.emit('trouble', e));
      },
      render(gl, args) {
        if (E.sky && E.sky.f > .3) return; // whoever looks up sees them in the sky, not on the map
        E.camera(gl, args); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const px = [2 / E.w, 2 / E.h], z = E.map.getZoom(), t = E.now(), flat = E.flatness();
        const both = (P) => { gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.u_m, false, E.m); gl.uniform3fv(P.u.u_cam, E.cam); };
        if (E.sheet && !pics) pics = [picture(gl, 0, E.sheet.body), picture(gl, 1, E.sheet.rim)];
        // lines first, so that everything else sits on top
        both(LP);
        for (const L of E.gone.splice(0)) { gl.deleteVertexArray(L.v); gl.deleteBuffer(L.b); }
        for (const L of E.lines) {
          if (L.fresh || !L.v) {
            const k = L.pts.length - 1, d = new Float32Array(k * 8); for (let i = 0; i < k; i++) { d.set(L.pts[i], i * 8); d.set(L.pts[i + 1], i * 8 + 3); d[i * 8 + 6] = L.fade ? L.fade(i / k) : 1; d[i * 8 + 7] = L.fade ? L.fade((i + 1) / k) : 1; }
            if (!L.v) { L.v = gl.createVertexArray(); gl.bindVertexArray(L.v); const b = L.b = E.buf(gl, LP.a.a_a, 3, null, { div: 1, stride: 32 }); E.buf(gl, LP.a.a_b, 3, null, { b, div: 1, stride: 32, off: 12 }); E.buf(gl, LP.a.a_f, 2, null, { b, div: 1, stride: 32, off: 24 }); }
            gl.bindBuffer(gl.ARRAY_BUFFER, L.b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); L.n = k; L.fresh = false;
          }
          gl.uniform2fv(LP.u.u_px, px); gl.uniform1f(LP.u.u_w, L.width || 1.4); const c = E.light ? [.07, .08, .1, (L.color || [1, 1, 1, 1])[3]] : L.color || [1, 1, 1, 1]; gl.uniform4f(LP.u.u_c, c[0], c[1], c[2], c[3] * (L.high ? 1 - flat : 1)); gl.uniform1f(LP.u.u_flat, flat);
          gl.bindVertexArray(L.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, L.n);
        }
        const fill = (b, v) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); }, thin = E.soft && !E.back; let n = E.n, pick = E.pick;
        if (E.newSats && E.next) E.sats = E.next; if (E.sats) E.f = clamp((t - E.sats.t) / E.sats.step, 0, 1.5);
        if (thin && E.sats && n) {
          const l = E.inSight(), some = (from, w) => { const v = new Float32Array(l.length * w); for (let i = 0, k = 0; i < l.length; i++) for (let j = 0, q = l[i] * w; j < w; j++) v[k++] = from[q + j]; return v; }; n = l.length; pick = l.indexOf(E.pick);
          fill(ba, some(E.sats.a, 3)); fill(bb, some(E.sats.b, 3)); fill(bk, some(E.kinds, 1)); fill(bs, some(E.pics, 2)); E.newKinds = E.newSats = true;
        } else {
          if (E.newKinds && E.kinds) { fill(bk, E.kinds); fill(bs, E.pics); E.newKinds = false; }
          if (E.newSats && E.next) { fill(ba, E.sats.a); fill(bb, E.sats.b); E.newSats = false; }
        }
        if (E.sats && n) {
          const move = (P) => { gl.uniform1f(P.u.u_f, E.f); gl.uniform1f(P.u.u_back, E.back); gl.uniform1f(P.u.u_reach, E.reach); gl.uniform1f(P.u.u_step, E.sats.step / 1000); gl.uniform3fv(P.u.u_sun, E.sun); gl.uniform3fv(P.u.u_you, E.you ? E.you.v : [0, 0, 0]); gl.uniform1f(P.u.u_flat, flat); gl.uniform1f(P.u.u_only, E.only); gl.uniform1f(P.u.u_light, E.light ? 1 : 0); };
          const at = performance.now(), gone = Math.min(250, at - (E.calmAt || at)); E.calmAt = at; E.calm = E.soft || Math.abs(E.calmTo - E.calm) < .01 ? E.calmTo : E.calm + (E.calmTo - E.calm) * (1 - Math.exp(-gone / 150)); if (E.calm !== E.calmTo) E.map.triggerRepaint();
          if (E.trail > 0) { both(TP); move(TP); gl.uniform1f(TP.u.u_len, Math.min(E.trail, 50 / (7.6 * E.perKm()))); gl.uniform1f(TP.u.u_al, E.calm * E.calm); gl.bindVertexArray(tv); gl.drawArraysInstanced(gl.LINES, 0, 2, n); }
          const size = (P) => { gl.uniform1f(P.u.u_km, E.perKm()); gl.uniform1f(P.u.u_most, E.most); gl.uniform1f(P.u.u_al, E.calm); };
          both(SP); move(SP); size(SP); gl.uniform1f(SP.u.u_pics, pics ? 1 : 0); gl.uniform1f(SP.u.u_dpr, E.dpr); gl.uniform1f(SP.u.u_size, clamp(1.5 + (z + .5) * .42, 1.4, 4.4)); gl.bindVertexArray(sv); gl.drawArrays(gl.POINTS, 0, n);
          if (pics) { both(BP); move(BP); size(BP); sheet(gl, BP); gl.uniform2fv(BP.u.u_px, px); gl.uniform1i(BP.u.u_pick, pick); gl.bindVertexArray(bv); for (const over of E.only >= 0 || E.perKm() > 1 || flat <= .5 ? [0, 1] : [1]) { gl.uniform1f(BP.u.u_over, over); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } } // what is over your head comes last; from the middle distance the others are only dots
        }
        const T = E.turned(), fat = E.fat; if (T && !PP && E.pig.pic) { PP = program(gl, PIG_V(HP.a), PIG_F); pork = [picture(gl, 0, E.pig.pic.body), picture(gl, 1, E.pig.pic.rim)]; } if (T > 0 && T < 1) E.map.triggerRepaint();
        // the same planes once more, as pigs: those whose turn it was
        const herd = (all, n) => {
          if (!T || !PP) return; both(PP); pork.forEach((x, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(PP.u.u_t, 0); gl.uniform1i(PP.u.u_r, 1);
          gl.uniform2fv(PP.u.u_px, px); gl.uniform3fv(PP.u.u_all, all); gl.uniform1f(PP.u.u_turn, T); gl.uniform1f(PP.u.u_beat, E.pig.still ? 0 : performance.now() / 150 % 4); gl.uniform1f(PP.u.u_shape, E.pig.pic.shape); gl.uniform1f(PP.u.u_least, 12); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        };
        const ship = (all) => { both(HP); sheet(gl, HP); gl.uniform1f(HP.u.u_turn, PP ? T : 0); gl.uniform2fv(HP.u.u_px, px); gl.uniform1f(HP.u.u_light, E.light ? 1 : 0); gl.uniform3fv(HP.u.u_all, all); const k = clamp((27 - E.plane / fat) / 7, 0, 1); gl.uniform4fv(HP.u.u_ink, E.light ? [.1, .11, .14, k] : [1, 1, 1, k]); };
        if (pics && E.fleet.length && E.fleetFade > 0) {
          if (!fv) { fb = gl.createBuffer(); fv = gl.createVertexArray(); gl.bindVertexArray(fv); E.buf(gl, HP.a.a_a, 3, null, { b: fb, div: 1, stride: 40 }); E.buf(gl, HP.a.a_b, 3, null, { b: fb, div: 1, stride: 40, off: 12 }); E.buf(gl, HP.a.a_i, 4, null, { b: fb, div: 1, stride: 40, off: 24 }); E.fleetAt = -1e9; }
          gl.bindVertexArray(fv); E.fly(t); if (E.fleetNew) { E.fleetNew = false; gl.bindBuffer(gl.ARRAY_BUFFER, fb); gl.bufferData(gl.ARRAY_BUFFER, E.fleetD, gl.DYNAMIC_DRAW); }
          const f = (t - E.fleetAt) / STEP, n = Math.min(E.fleet.length, E.fleetShow); if (T < 1) { ship([f, E.plane / fat * .5, E.fleetFade]); gl.bindVertexArray(fv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } herd([f, E.plane * .5, E.fleetFade], n);
        }
        if (pics && E.ships.length) {
          const d = new Float32Array(E.ships.length * 10), at = E.ships.map((s) => { const p = s.at(t), r = s.sat ? Math.hypot(...p.a) : 0; return r > E.reach ? { ...p, a: p.a.map((v) => v * E.reach / r), b: p.b.map((v) => v * E.reach / r) } : p; }); tails(gl, at, t, both, px, flat); E.ships.forEach((s, i) => { const p = at[i]; d.set(p.a, i * 10); d.set(p.b, i * 10 + 3); d.set([s.shape + (s.own || 0), E.half(s) / (s.sat ? 1 : fat), s.pick || p.over ? (s.sat ? 1 : 2) : s.sat ? -1 : 0, p.alpha ?? 1], i * 10 + 6); });
          ship([0, 1, 1]);
          gl.bindVertexArray(hv); gl.bindBuffer(gl.ARRAY_BUFFER, hb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, E.ships.length); herd([0, fat, 1], E.ships.length);
        }
        gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
        E.emit('drawn', t);
      },
    };
  }
}
