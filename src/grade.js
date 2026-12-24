// Түс өңдеу қозғалтқышы: кадрды WebGL шейдерімен бояйды. Экранға да, күйге де тәуелсіз.
// Алдын ала көру мен сақтау осы бір шейдерді қолданады, сондықтан екеуі бірдей шығады.

// ---------- Шейдер ----------
// rect: видеоның кадр ішіндегі орны (сыймаған жері қара). Қалғаны look.js-тегі параметрлер.

const VS = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `precision mediump float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec4 rect;
uniform float bright, contrast, sat, warm, tint, fade, vig;
uniform vec3 lo, hi;
const vec3 L = vec3(0.2126, 0.7152, 0.0722);
void main() {
  vec2 q = (uv - rect.xy) / rect.zw;
  vec3 c = (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? vec3(0.0) : texture2D(tex, q).rgb;
  c += bright;
  c = (c - 0.5) * (1.0 + contrast) + 0.5;
  c.r += warm * 0.09 - tint * 0.03;
  c.g += tint * 0.06;
  c.b -= warm * 0.09 + tint * 0.03;
  float l = dot(c, L);
  c = mix(vec3(l), c, 1.0 + sat);
  l = clamp(dot(c, L), 0.0, 1.0);
  float d = (1.0 - l) * (1.0 - l);
  c += lo * d + hi * l * l;
  c += fade * 0.3 * d;
  c *= 1.0 - vig * smoothstep(0.3, 0.8, distance(uv, vec2(0.5)));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
const FLOATS = ['bright', 'contrast', 'sat', 'warm', 'tint', 'fade', 'vig'];

// Берілген canvas-қа сурет салатын бояғыш жасайды. WebGL жоқ болса null қайтарады.
export function makeGrader(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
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
  for (const n of [...FLOATS, 'lo', 'hi', 'rect']) U[n] = gl.getUniformLocation(prog, n);
  let scratch = null;

  return {
    canvas,
    lost: () => gl.isContextLost(),
    // source: видео, canvas не сурет. p: параметрлер (look.js lookParams). rect: [x, y, ені, биіктігі] 0..1 аралығында.
    draw(source, p, rect = [0, 0, 1, 1]) {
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
      gl.uniform3fv(U.lo, p.lo || [0, 0, 0]);
      gl.uniform3fv(U.hi, p.hi || [0, 0, 0]);
      gl.uniform4fv(U.rect, rect);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
