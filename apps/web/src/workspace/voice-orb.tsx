// Adapted from Voice Orb by @emiralbayrak038, supplied with the project brief.
// https://21st.dev/@emiralbayrak038/components/voice-orb
import { useEffect, useRef, useState, type RefObject } from "react";
import { useReducedMotion } from "motion/react";
export type VoiceOrbState = "idle" | "listening" | "thinking" | "speaking";
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uT, uLevel, uThink, uAwake;
uniform vec3 c0, c1, c2, c3;
vec3 h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return -1. + 2.*fract(sin(p)*43758.5453); }
float noise(vec3 p){ vec3 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  return mix(mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z); }
float fbm(vec3 p){ return noise(p)*.62 + noise(p*2.03)*.28 + noise(p*4.1)*.1; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
void main(){
  vec2 uv = (gl_FragCoord.xy*2. - uRes)/uRes.y;
  float d = length(uv);
  float ang = atan(uv.y, uv.x);
  // the silhouette breathes with the voice
  float wob = noise(vec3(cos(ang)*1.4, sin(ang)*1.4, uT*.9)) * (.03 + uLevel*.16);
  float R = .66 + uLevel*.07 + wob - uThink*.05;
  float r = d / R;
  float z = sqrt(max(0., 1. - r*r));
  vec3 n = vec3(uv/R, z);
  // refracted interior: swirl the sample point, faster while thinking
  vec3 q = n; q.xz *= rot(uT*(.22 + uThink*1.1)); q.xy *= rot(uT*.13 + z*1.2 + uThink*1.4*(1.-r));
  // broad silk folds, no small veins: low frequencies, and each fold bends the next
  float a = fbm(q*.62 + vec3(0., uT*.2, uT*.11));
  float b = fbm(q*.78 + a*1.15 + vec3(uT*.15, 0., -uT*.16));
  float e = fbm(q*.7 - b*.9 + vec3(4.7, uT*.12, uT*.1));
  vec3 col = mix(c1, c2, smoothstep(-.2, .26, a + uv.y*.16));
  col = mix(col, c3, smoothstep(.04, .34, e)*.62);
  col = mix(col, c0, smoothstep(.06, .38, b + uLevel*.1)*.9);
  // folds catch light on one side only, which is what gives them depth
  float fold = exp(-pow((b - .05 + a*.3)/(.12 + uLevel*.06), 2.));
  col += mix(c3, c0, .5) * fold * (.1 + uLevel*.22);
  // body shading: lit from the upper left, light gathering again at the far lower rim like in a marble of glass
  vec3 l = normalize(vec3(-.45, .75, .62));
  float lamb = dot(n, l);
  col *= .66 + .42*smoothstep(-.7, .9, lamb) + uLevel*.16;
  float under = pow(max(dot(n, normalize(vec3(.42,-.78,.3))), 0.), 3.2);
  col += mix(c2, c0, .45) * under * .42;
  float fres = pow(1. - z, 3.2);
  col = mix(col, mix(c3, vec3(1.), .35), fres*.6);
  // a soft window reflection and a tight glint
  vec2 w = uv/R - vec2(-.34, .47); w = mat2(.82,.57,-.57,.82)*w;
  col += smoothstep(.3, .0, length(w*vec2(1., 2.1))) * .5;
  col += pow(max(lamb, 0.), 90.) * .5;
  col = mix(vec3(dot(col, vec3(.3,.59,.11)))*.92, col, .35 + .65*uAwake);
  float edge = smoothstep(1., 1. - 5./uRes.y/R*2., r);
  float halo = exp(-max(d - R, 0.)*(7.5 - uLevel*3.)) * (.24 + uLevel*.42) * (.25 + .75*uAwake) * smoothstep(1., .82, d);
  float alpha = edge + (1. - edge)*halo;
  vec3 outc = mix(mix(c2, c3, .4), col, edge);
  // Packet paths refract along the folds inside the glass.
  float lane = uv.y + .28*sin(uv.x*3. + uT*.6) + .4*b;
  float fiber = pow(max(0.,cos(lane*70.)),14.);
  float packet = pow(max(0.,cos(uv.x*9. - uT*3. + lane*23.)),8.);
  outc += mix(c0, c3, .5) * fiber * (.07 + packet*(.26 + uLevel)) * edge;
  gl_FragColor = vec4(outc*alpha, alpha);
}`;

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function VoiceOrb({
  state,
  level,
}: {
  state: VoiceOrbState;
  level: RefObject<number>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const live = useRef({ state, level, reduce });
  live.current = { state, level, reduce };
  const key = "#b7ffea,#003648,#128882,#4af3c5";

  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });
    if (!el || !gl) return setFailed(true);
    const make = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ] as const) {
      const shader = make(type, src);
      gl.attachShader(prog, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return setFailed(true);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uni = {
      res: u("uRes"),
      t: u("uT"),
      level: u("uLevel"),
      think: u("uThink"),
      awake: u("uAwake"),
    };
    key.split(",").forEach((c, i) => gl.uniform3fv(u(`c${i}`), rgb(c)));

    const px = Math.round(
      el.clientWidth * Math.min(window.devicePixelRatio || 1, 2),
    );
    el.width = el.height = px;
    gl.viewport(0, 0, px, px);
    gl.uniform2f(uni.res, px, px);

    let raf = 0;
    let visible = true;
    let prev = performance.now();
    let clock = 12;
    let lv = 0;
    let think = 0;
    let awake = 0;
    const frame = (now: number) => {
      const s = live.current;
      const dt = Math.min((now - prev) / 1000, 0.05);
      prev = now;
      clock += dt * (s.reduce ? 0 : 1);
      const wantLevel = s.level.current;
      // fast attack, slow release, the way a VU meter moves
      lv +=
        (wantLevel * (s.reduce ? 0.3 : 1) - lv) *
        (1 - Math.exp(-dt / (wantLevel > lv ? 0.045 : 0.16)));
      think +=
        ((s.state === "thinking" && !s.reduce ? 1 : 0) - think) *
        (1 - Math.exp(-dt / 0.35));
      awake +=
        ((s.state === "idle" ? 0.82 : 1) - awake) * (1 - Math.exp(-dt / 0.4));
      gl.uniform1f(uni.t, clock);
      gl.uniform1f(uni.level, lv);
      gl.uniform1f(uni.think, think);
      gl.uniform1f(uni.awake, awake);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      prev = performance.now();
      if (visible) raf = requestAnimationFrame(frame);
    });
    io.observe(el);
    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    };
  }, [key]);

  if (failed) return <span aria-hidden className="orb-fallback" />;
  return <canvas ref={canvas} aria-hidden className="orb-canvas" />;
}
