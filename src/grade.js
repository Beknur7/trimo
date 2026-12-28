// Түс өңдеу қозғалтқышы: кадрды WebGL шейдерімен бояйды. Экранға да, күйге де тәуелсіз.
// Алдын ала көру мен сақтау осы бір шейдерді қолданады, сондықтан екеуі бірдей шығады.

// ---------- Шейдер ----------
// rect: видеоның кадр ішіндегі орны (сыймаған жері қара). Түс параметрлері look.js-тен, эффект, өту және маска fx.js-тен келеді.

const VS = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
// Реті: кадрды жылжыту (zoom, shift, rot) → түс ығысуы мен бұлдыр → түс өңдеу → түйір, жолақ, жарқыл, қараңғылау → кино жолағы → маска.
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D tex, mask, lut;
uniform float lutn, lutmix;
uniform float bgmode, bgblur;
uniform vec3 bgcol;
uniform vec4 rect;
uniform float bright, contrast, sat, warm, tint, fade, vig;
uniform vec3 lo, hi;
uniform float zoom, shx, shy, rot, rgb, blur, grain, seed, scan, flash, dim, bars, mshape, msize, aspect, soft, glow;
const vec3 L = vec3(0.2126, 0.7152, 0.0722);
vec3 pick(vec2 p) {
  vec2 q = (p - rect.xy) / rect.zw;
  return (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? vec3(0.0) : texture2D(tex, q).rgb;
}
// Түс кестесі (сырттан қосылған .cube пресеті): текстурада көк бойынша lutn тілім қатар тұр, екі көрші тілімнің арасы алынады.
vec3 graded(vec3 c) {
  float b = c.b * (lutn - 1.0);
  float b0 = floor(b), b1 = min(b0 + 1.0, lutn - 1.0);
  vec2 rg = vec2((c.r * (lutn - 1.0) + 0.5) / (lutn * lutn), (c.g * (lutn - 1.0) + 0.5) / lutn);
  return mix(texture2D(lut, vec2(rg.x + b0 / lutn, rg.y)).rgb, texture2D(lut, vec2(rg.x + b1 / lutn, rg.y)).rgb, b - b0);
}
// Адам маскасы (cutout.js): 1 адам, 0 фон.
float person(vec2 p) {
  vec2 q = (p - rect.xy) / rect.zw;
  return (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? 0.0 : smoothstep(0.3, 0.7, texture2D(mask, q).r);
}
void main() {
  vec2 p = uv - 0.5;
  p.x *= aspect;
  float cs = cos(rot), sn = sin(rot);
  p = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  p.x /= aspect;
  p = p / zoom + 0.5 + vec2(shx, shy);
  vec3 c = pick(p);
  if (rgb > 0.0) { c.r = pick(p + vec2(rgb, 0.0)).r; c.b = pick(p - vec2(rgb, 0.0)).b; }
  if (blur > 0.0) {
    vec2 d = (p - 0.5) * blur;
    c = (c + pick(p - d) + pick(p - d * 2.0) + pick(p + d) + pick(p + d * 2.0)) / 5.0;
  }
  if (bgmode > 0.5) {
    vec3 bg = bgcol;
    if (bgmode < 1.5) {
      // Бұлдыр фон: адамға тиген үлгілер есепке алынбайды, сондықтан шетінде оның түсі жайылмайды.
      vec3 sum = vec3(0.0);
      float ws = 0.0;
      // Әр нүктеде үлгілер басқа бұрышқа бұрылады: тор тәрізді өрнек шықпайды, орнына ұсақ түйір қалады.
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
      for (int i = 0; i < 32; i++) {
        float fi = float(i) + 0.5;
        vec2 o = p + vec2(cos(fi * 2.4 + turn) / aspect, sin(fi * 2.4 + turn)) * sqrt(fi / 32.0) * bgblur;
        float w = 1.02 - person(o);
        sum += pick(o) * w;
        ws += w;
      }
      bg = sum / ws;
    }
    c = mix(bg, c, person(p));
  }
  if (soft > 0.0 || glow > 0.0) {
    // Ретушь: тері түсіне жақын жер ғана өзгереді (Cb, Cr аралығы), көз бен қас өткір қалады.
    float cb = dot(c, vec3(-0.169, -0.331, 0.5)) + 0.5, cr = dot(c, vec3(0.5, -0.419, -0.081)) + 0.5;
    float skin = smoothstep(0.27, 0.33, cb) * (1.0 - smoothstep(0.49, 0.53, cb)) * smoothstep(0.51, 0.55, cr) * (1.0 - smoothstep(0.69, 0.74, cr));
    skin *= smoothstep(0.12, 0.3, dot(c, L)); // қою қас пен шаш теріге жатпайды
    if (soft > 0.0) {
      // Көршілерінің түсі ұқсас болса ғана араласады: әжім мен дақ жұмсарады, шеттер бұзылмайды.
      vec3 sum = c;
      float ws = 1.0;
      for (int i = 1; i <= 16; i++) {
        float fi = float(i);
        vec3 s = pick(p + vec2(cos(fi * 2.4) / aspect, sin(fi * 2.4)) * sqrt(fi / 16.0) * 0.011);
        vec3 d = s - c;
        float w = exp(-dot(d, d) * 90.0);
        sum += s * w;
        ws += w;
      }
      c = mix(c, sum / ws, soft * skin);
    }
    c += glow * 0.1 * skin;
  }
  if (lutmix > 0.0) c = mix(c, graded(clamp(c, 0.0, 1.0)), lutmix);
  c += bright;
  c = (c - 0.5) * (1.0 + contrast) + 0.5;
  c.r += warm * 0.09 - tint * 0.03;
  c.g += tint * 0.06;
  c.b -= warm * 0.09 + tint * 0.03;
  float l = dot(c, L);
  c = mix(vec3(l), c, 1.0 + sat);
  l = clamp(dot(c, L), 0.0, 1.0);
  float d2 = (1.0 - l) * (1.0 - l);
  c += lo * d2 + hi * l * l;
  c += fade * 0.3 * d2;
  c *= 1.0 - vig * smoothstep(0.3, 0.8, distance(uv, vec2(0.5)));
  if (grain > 0.0) c += (fract(sin(dot(uv * 431.0 + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
  c *= 1.0 - scan * (0.5 + 0.5 * sin(uv.y * 1130.0));
  c = mix(c, vec3(1.0), flash) * (1.0 - dim);
  if (uv.y < bars || uv.y > 1.0 - bars) c = vec3(0.0);
  if (mshape > 0.5) {
    vec2 m = (uv - 0.5) * vec2(aspect, 1.0);
    float e;
    if (mshape < 1.5) {
      e = length(m) - 0.5 * msize * min(aspect, 1.0);
    } else {
      vec2 hs = mshape < 2.5 ? vec2(aspect, 1.0) * 0.5 * msize : vec2(aspect * (0.25 + 0.25 * msize), 0.3 * msize);
      float r = 0.05 * min(aspect, 1.0);
      vec2 q = abs(m) - (hs - r);
      e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }
    c *= 1.0 - smoothstep(-0.003, 0.003, e);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
const FLOATS = ['bright', 'contrast', 'sat', 'warm', 'tint', 'fade', 'vig', 'shx', 'shy', 'rot', 'rgb', 'blur', 'grain', 'seed', 'scan', 'flash', 'dim', 'bars', 'mshape', 'soft', 'glow', 'bgblur'];
const ONES = ['zoom', 'msize', 'aspect']; // берілмесе 1 болатындар

// Түс кестелері (cube.js parseCube берген { n, data }): кілтімен тіркеледі, параметрдегі p.lut сол кілтті атайды. data бос болса өшіріледі.
const LUTS = new Map();
export function setLut(id, n, data) {
  if (data) LUTS.set(id, { n, data });
  else LUTS.delete(id);
}

// Берілген canvas-қа сурет салатын бояғыш жасайды. WebGL жоқ болса null қайтарады.
export function makeGrader(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('shader', gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const U = {};
  for (const n of [...FLOATS, ...ONES, 'lo', 'hi', 'rect', 'mask', 'bgmode', 'bgcol', 'lut', 'lutn', 'lutmix']) U[n] = gl.getUniformLocation(prog, n);
  // Маска екінші текстурада тұрады.
  const maskTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(U.mask, 1);
  // Түс кестесі үшінші текстурада; қайсысы жүктеліп тұрғаны есте сақталады.
  const lutTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, lutTex);
  for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  gl.uniform1i(U.lut, 2);
  gl.activeTexture(gl.TEXTURE0); // кадрдың өзі әрқашан бірінші текстураға жүктеледі
  let lutOn = null;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  let scratch = null;

  return {
    canvas,
    lost: () => gl.isContextLost(),
    // source: видео, canvas не сурет. p: параметрлер (look.js frameParams). rect: [x, y, ені, биіктігі] 0..1 аралығында.
    // mask: адам маскасы (cutout.js personMask); ол жоқ болса фон ауыспайды.
    draw(source, p, rect = [0, 0, 1, 1], mask = null) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } catch {
        // Кей браузер OffscreenCanvas-ты текстура ретінде алмайды: кәдімгі canvas арқылы береміз.
        scratch ||= document.createElement('canvas');
        scratch.width = source.width;
        scratch.height = source.height;
        scratch.getContext('2d').drawImage(source, 0, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
      }
      for (const n of FLOATS) gl.uniform1f(U[n], p[n] || 0);
      for (const n of ONES) gl.uniform1f(U[n], p[n] || 1);
      gl.uniform3fv(U.lo, p.lo || [0, 0, 0]);
      gl.uniform3fv(U.hi, p.hi || [0, 0, 0]);
      gl.uniform4fv(U.rect, rect);
      gl.uniform1f(U.bgmode, mask ? p.bgmode || 0 : 0);
      gl.uniform3fv(U.bgcol, p.bgcol || [0, 0, 0]);
      const table = p.lut && p.lutmix > 0 ? LUTS.get(p.lut) : null;
      gl.uniform1f(U.lutmix, table ? p.lutmix : 0);
      gl.uniform1f(U.lutn, table ? table.n : 2);
      if (table && lutOn !== table) {
        lutOn = table;
        gl.activeTexture(gl.TEXTURE2);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); // кестенің жолдары өз ретімен жатады
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, table.n * table.n, table.n, 0, gl.RGB, gl.UNSIGNED_BYTE, table.data);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.activeTexture(gl.TEXTURE0);
      }
      if (mask && p.bgmode) {
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, mask.w, mask.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask.data);
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
