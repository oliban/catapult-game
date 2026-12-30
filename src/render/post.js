// WebGL finishing pass: bloom from the glow layer, shockwave ripples, colour grade and vignette.
const VS = `attribute vec2 p; varying vec2 uv; void main(){ uv = p*0.5+0.5; gl_Position = vec4(p,0.,1.); }`;

const BLUR = `precision mediump float; varying vec2 uv; uniform sampler2D t; uniform vec2 d;
void main(){
  vec4 c = texture2D(t, uv)*0.227;
  c += (texture2D(t, uv+d*1.385)+texture2D(t, uv-d*1.385))*0.316;
  c += (texture2D(t, uv+d*3.231)+texture2D(t, uv-d*3.231))*0.070;
  gl_FragColor = c;
}`;

const FINAL = `precision mediump float; varying vec2 uv;
uniform sampler2D scene, glowA, glowB; uniform vec3 tint; uniform float aspect, flash, time, sat;
uniform vec4 waves[4];
void main(){
  vec2 p = uv; float ab = 0.0;
  for (int i=0;i<4;i++){
    vec4 w = waves[i];
    if (w.w <= 0.0) continue;
    vec2 d = (uv - w.xy) * vec2(aspect, 1.0);
    float r = length(d), band = r - w.z;
    float k = exp(-band*band*900.0) * w.w;
    p -= (d / max(r, 0.001)) / vec2(aspect, 1.0) * k * 0.03;
    ab += k;
  }
  vec2 o = vec2(ab*0.006, 0.0);
  vec3 c = vec3(texture2D(scene, p+o).r, texture2D(scene, p).g, texture2D(scene, p-o).b);
  c *= tint;
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(vec3(l), c, sat);
  c = mix(c, c*c*(3.0-2.0*c), 0.22);
  vec3 g = texture2D(glowA, p).rgb*0.75 + texture2D(glowB, p).rgb*1.1;
  c = 1.0 - (1.0-c)*(1.0-clamp(g,0.0,1.0));
  c += vec3(1.0,0.9,0.7)*flash;
  vec2 v = uv - 0.5;
  c *= 1.0 - dot(v,v)*0.62;
  c += (fract(sin(dot(uv*(time+1.0), vec2(12.9898,78.233)))*43758.5453) - 0.5) * 0.022;
  gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) return;
    this.gl = gl;
    this.canvas = canvas;
    const prog = (fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    this.blur = prog(BLUR);
    this.final = prog(FINAL);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    this.scene = this._tex();
    this.glow = this._tex();
    this.targets = [];
  }

  _tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  _target(w, h) {
    const gl = this.gl, tex = this._tex(), fb = gl.createFramebuffer();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }

  resize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    if (!this.gl) return;
    for (const t of this.targets) { this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fb); }
    const s = (d) => [Math.max(2, (w / d) | 0), Math.max(2, (h / d) | 0)];
    this.targets = [this._target(...s(4)), this._target(...s(4)), this._target(...s(10)), this._target(...s(10))];
  }

  render(scene, glow, { tint = [1, 1, 1], waves = [], flash = 0, time = 0, sat = 1.08 }) {
    const gl = this.gl;
    if (!gl) return;
    const upload = (unit, tex, src) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    };
    upload(0, this.scene, scene);
    upload(1, this.glow, glow);
    const [a, b, c, d] = this.targets;
    const pass = (src, dst, dx, dy) => {
      gl.useProgram(this.blur.p);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(this.blur.u.t, 2);
      gl.uniform2f(this.blur.u.d, dx / dst.w, dy / dst.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(this.glow, b, 1, 0); pass(b.tex, a, 0, 1);
    pass(a.tex, d, 1.3, 0); pass(d.tex, c, 0, 1.3);
    gl.useProgram(this.final.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.tex);
    const u = this.final.u;
    gl.uniform1i(u.scene, 0); gl.uniform1i(u.glowA, 1); gl.uniform1i(u.glowB, 2);
    gl.uniform3fv(u.tint, tint);
    gl.uniform1f(u.aspect, this.canvas.width / this.canvas.height);
    gl.uniform1f(u.flash, flash);
    gl.uniform1f(u.time, time % 10);
    gl.uniform1f(u.sat, sat);
    const data = new Float32Array(16);
    waves.slice(0, 4).forEach((w, i) => data.set([w.x, w.y, w.r, w.a], i * 4));
    gl.uniform4fv(u.waves, data);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
