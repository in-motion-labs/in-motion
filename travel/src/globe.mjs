const D = Math.PI / 180;
const vertex = `#version 300 es
in vec2 pos;
void main(){gl_Position=vec4(pos,0,1);}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D earth, lights, nightAtlas, atlasA, atlasB;
uniform float roll, cinema, atlas, zoom;
uniform vec3 centre;
float tile(sampler2D m,vec2 ll,vec4 box,float base){
 vec2 p=(ll-box.xy)/box.zw;
 float d=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
 if(d<=0.)return base;
 float lod=max(0.,log2(float(textureSize(m,0).x)*57.3/box.z/centre.z)-.35);
 return mix(base,textureLod(m,p,lod).r,smoothstep(0.,.07,d)*smoothstep(1250.,4150.,zoom));
}

uniform vec2 angles;
uniform float height;
out vec4 color;
void main(){
 vec2 v=vec2(gl_FragCoord.x,height-gl_FragCoord.y)-centre.xy;
 v.y=-v.y;
 float r=length(v)/centre.z, h=clamp(.48+.45*dot(v/max(length(v),.01),vec2(.52,.86)),.01,1.);
 float edge=(r-1.)*centre.z;
 vec3 sky=vec3(.11,.47,.99);
 if(r>1.){
 float bloom=exp((1.-r)*12.)*.43+exp((1.-r)*66.)*.44+exp((1.-r)*200.)*.42;
 color=vec4(mix(sky,vec3(.83,.98,1),exp(-edge*.33)*.82),min(1.,(.15+h)*bloom));
 return;
 }
 v/=centre.z;
 float z=sqrt(max(0.,1.-r*r)),a=angles.x;
 float sun=dot(vec3(v,z),normalize(vec3(.80,1.1,-.31)));
 v=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*v;
 float lat=asin(clamp(v.y*cos(a)+z*sin(a),-1.,1.));
 float lon=atan(v.x,z*cos(a)-v.y*sin(a))+angles.y;
 vec2 uv=vec2(.5+lon/6.2831853,.5-lat/3.14159265);
 float mip=max(.0,log2(651.9/centre.z)-.55);
 vec3 tex=textureLod(earth,uv,mip).rgb;
 float light=textureLod(lights,uv,mip).r;
 float land=smoothstep(-.14,.01,tex.r-tex.b);
 float relief=tex.g-textureLod(earth,uv,mip+2.4).g;
 float luma=dot(tex,vec3(.32,.52,.16));
 sun=smoothstep(.055,.82,sun);
 if(cinema>.5){
   float detail=smoothstep(1700.,5100.,zoom);
   if(atlas>.5){
     vec2 ll=vec2(mod(degrees(lon)+180.,360.)-180.,degrees(lat));
     float lod=max(0.,log2(float(textureSize(nightAtlas,0).x)/6.2831853/centre.z)-.55);
     light=textureLod(nightAtlas,uv,lod).r;
     light=tile(atlasA,ll,vec4(65,30,30,-28),light);
     light=tile(atlasB,ll,vec4(-12,58,36,-26),light);
   }
   sun*=1.-.62*detail;
   vec3 water=vec3(.004,.021,.059)+luma*vec3(.038,.128,.23);
   vec3 continent=vec3(.006,.043,.078)+vec3(.068,.18,.26)*clamp(luma*1.45+.01,0.,1.)+clamp(relief,-.18,.18)*vec3(.23,.42,.56);
   vec3 col=mix(water,continent,land)+sun*(vec3(.05,.125,.21)+tex*vec3(.56,.59,.61));
   vec3 hot=mix(vec3(1.2,.51,.16),vec3(1.,.94,.73),light*light);
   col+=hot*(.24*light+1.12*pow(light,1.57))*(1.-sun*.93)*(.89-.31*detail-.28*smoothstep(13000.,36000.,zoom));
   float gap=radians(zoom>12200.?1.:zoom>5900.?2.:zoom>2400.?5.:15.);
   vec2 g=abs(fract(vec2(lon,lat)/gap+.5)-.5)*gap*centre.z;
   g.x*=max(.2,cos(lat));
   col+=vec3(.1,.19,.25)*(1.-smoothstep(.1,1.,min(g.x,g.y)))*(.16+.12*detail)*smoothstep(0.,.35,z);
   col+=sky*pow(1.-z,3.6)*(.28+1.13*h)+vec3(.74,.9,1.)*pow(1.-z,15.)*(.23+h);
   color=vec4(col,1.);return;
 }
 vec3 water=vec3(.009,.033,.078)+luma*vec3(.05,.16,.28);
 vec3 rock=vec3(.026,.075,.125)+luma*vec3(.08,.23,.35)+relief*vec3(.35,.61,.68);
 vec3 col=mix(water,rock,land)+sun*(vec3(.03,.105,.185)+tex*vec3(.42,.51,.59));
 col+=mix(vec3(1.32,.56,.14),vec3(1.,.95,.73),light*light)*(.21*light+1.4*pow(light,1.54))*(1.-.91*sun);
 vec2 g=abs(fract(vec2(lon,lat)*3.8197186+.5)-.5)*.261799*centre.z;
 g.x*=max(.2,cos(lat));
 col+=vec3(.025,.048,.069)*(1.-smoothstep(.0,1.1,min(g.x,g.y)))*smoothstep(.0,.42,z);
 col+=sky*pow(1.-z,3.5)*(.25+1.22*h)+vec3(.7,.86,1.)*pow(1.-z,15.)*(.3+h);
 color=vec4(col,1.);
}`;
export const surface = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function shaderRenderer(images) {
  const canvas = surface(1, 1);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false });
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const loc = (name) => gl.getUniformLocation(program, name);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'pos');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  for (const [i, image] of images.entries()) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(loc(i ? 'lights' : 'earth'), i);
  }
  const centre = loc('centre'),
    angles = loc('angles'),
    height = loc('height');
  let prepared = false;
  const uniforms = ['roll', 'cinema', 'atlas', 'zoom'].map(loc);
  const render = (ctx, { x, y, r, lat, lon, roll = 0, cinema = false }) => {
    if (gl.isContextLost()) return false;
    const { width: w, height: h } = ctx.canvas;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const scale = ctx.getTransform().a;
    gl.uniform1f(height, h);
    gl.uniform1f(uniforms[0], roll * D);
    gl.uniform1f(uniforms[1], Number(cinema));
    gl.uniform1f(uniforms[2], Number(prepared));
    gl.uniform1f(uniforms[3], r);
    gl.uniform2f(angles, lat * D, lon * D);
    gl.uniform3f(centre, x * scale, y * scale, r * scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(canvas, 0, 0, w / scale, h / scale);
    return true;
  };
  // One grayscale channel per atlas, uploaded in small strips to limit peak RAM.
  // Always request the same public tiles, independent of the viewer's locations.
  render.prepare = async () => {
    const cap = Math.min(
      gl.getParameter(gl.MAX_TEXTURE_SIZE),
      matchMedia('(pointer: coarse)').matches ? 3072 : 8192,
    );
    const names = ['nightAtlas', 'atlasA', 'atlasB'];
    const urls = ['night', 'atlas1', 'atlas2'];
    const work = surface(1, 1),
      ctx = work.getContext('2d', { willReadFrequently: true });
    for (const [i, name] of names.entries()) {
      const res = await fetch('./' + urls[i] + '.webp');
      if (!res.ok) throw Error('Atlas unavailable');
      const img = await createImageBitmap(await res.blob());
      const w = Math.min(cap, img.width),
        h = Math.round((img.height * w) / img.width);
      gl.activeTexture(gl.TEXTURE2 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      work.width = w;
      work.height = 256;
      for (let y = 0; y < h; y += 256) {
        const step = Math.min(h - y, 256);
        ctx.drawImage(img, 0, -y, w, h);
        const rgb = ctx.getImageData(0, 0, w, step).data;
        const l = new Uint8Array(rgb.buffer, 0, w * step);
        for (let j = 0; j < w * step; j++) l[j] = rgb[j * 4];
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, step, gl.RED, gl.UNSIGNED_BYTE, l);
      }
      img.close();
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(loc(name), i + 2);
    }
    prepared = true;
  };
  return render;
}
// Orthographic software fallback for browsers without hardware acceleration.
// Sample the same public textures in camera space, caching a stationary globe.
function software(images) {
  const [earth, lights] = images.map((im) => {
    const c = surface(2048, 1024).getContext('2d');
    c.drawImage(im, 0, 0, 2048, 1024);
    return c.getImageData(0, 0, 2048, 1024).data;
  });
  const c = surface(800, 800),
    ctx = c.getContext('2d'),
    buffer = ctx.createImageData(800, 800);
  let key = '';
  return (out, { x, y, r, lat, lon, roll = 0 }) => {
    const k = [lat, lon].join();
    if (k !== key) {
      key = k;
      const A = Math.sin(lat * D),
        B = Math.cos(lat * D);
      for (let i = 0; i < 640000; i++) {
        const u = ((i % 800) - 399.5) / 400,
          v = (399.5 - Math.floor(i / 800)) / 400,
          s = 1 - u * u - v * v;
        if (s < 0) continue;
        const w = Math.sqrt(s);
        const a = Math.floor(1024 * (0.5 - Math.asin(v * B + w * A) / Math.PI));
        const b = Math.floor(2048 * (0.5 + lon / 360 + Math.atan2(u, w * B - v * A) / (2 * Math.PI)));
        const j = 4 * (Math.min(1023, a) * 2048 + (b & 2047));
        const l = lights[j],
          t = earth[j + 1],
          at = 255 * (1 - w) ** 4;
        buffer.data[i * 4] = 4 + 0.15 * t + l * 1.2 + 0.25 * at;
        buffer.data[i * 4 + 1] = 12 + 0.32 * t + l * 0.74 + 0.58 * at;
        buffer.data[i * 4 + 2] = 24 + t * 0.55 + 0.38 * l + at;
        buffer.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(buffer, 0, 0);
    }
    out.save();

    out.shadowColor = '#237cf5';
    out.shadowBlur = 28;
    out.translate(x, y);
    out.rotate(-roll * D);
    out.drawImage(c, -r, -r, 2 * r, 2 * r);
    out.restore();
  };
}
export async function loadPlanet() {
  const images = await Promise.all(
    ['earth', 'lights'].map(async (name) => {
      const img = new Image();
      img.src = './' + name + '.jpg';
      await img.decode();
      return img;
    }),
  );
  let gpu = shaderRenderer(images),
    cpu,
    preparation;
  return {
    prepare() {
      return (preparation ??= gpu?.prepare().catch(() => {}) ?? Promise.resolve());
    },
    get fast() {
      return !!gpu;
    },
    draw(ctx, cam) {
      if (gpu && gpu(ctx, cam)) return;
      gpu = null;
      cpu ??= software(images);
      cpu(ctx, cam);
    },
  };
}
export function project({ x, y, r, lat, lon, roll = 0 }, [a, b]) {
  const p = a * D,
    l = (b - lon) * D,
    t = lat * D,
    cs = Math.cos(p),
    q = cs * Math.cos(l);
  const dx = r * cs * Math.sin(l),
    dy = -r * (Math.sin(p) * Math.cos(t) - q * Math.sin(t)),
    co = Math.cos(roll * D),
    si = Math.sin(roll * D);
  return [x + dx * co + dy * si, y + dy * co - dx * si, q * Math.cos(t) + Math.sin(p) * Math.sin(t)];
}
function vector([lat, lon]) {
  return [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
}
export function greatCircle(a, b) {
  const u = vector(a),
    v = vector(b);
  const angle = Math.acos(
    Math.max(
      -1,
      Math.min(
        1,
        u.reduce((s, x, i) => s + x * v[i], 0),
      ),
    ),
  );
  return (t) => {
    if (angle < 0.00001) return a;
    const l = Math.sin((1 - t) * angle),
      r = Math.sin(t * angle);
    const [x, y, z] = u.map((s, i) => s * l + v[i] * r);
    return [Math.atan2(z, Math.hypot(x, y)) / D, Math.atan2(y, x) / D];
  };
}
export const clamp = (x) => Math.max(0, Math.min(1, x));
export const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export function circle(c, x, y, r, color, fill = true) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = color;
    c.fill();
  } else {
    c.strokeStyle = color;
    c.stroke();
  }
}
export function stars(w, h, n) {
  const bg = surface(w, h),
    c = bg.getContext('2d');
  let seed = 37;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.06 + rand() ** 3 * 0.8;
    circle(c, w * rand(), h * rand(), 0.28 + 1.35 * rand() ** 3, '#cae6ff');
  }
  return bg;
}
const jet = new Path2D(
  'M24 0 Q23 -3 16 -3 L6 -3 L-6 -20 L-10 -20 L-4 -3 L-16 -2 L-21 -8 L-24 -8 L-21 0 L-24 8 L-21 8 L-16 2 L-4 3 L-10 20 L-6 20 L6 3 L16 3 Q23 3 24 0',
);
export function arc(c, cam, a, b, t, color, width, marker = 0, air = true, opacity = 1) {
  const traj = greatCircle(a, b),
    p = project(cam, a),
    q = project(cam, b);
  const lift = Math.min(0.19 * cam.r, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.27) * (air ? 1 : 0.09);
  const point = (f) => {
    const [x, y, z] = project(cam, traj(f)),
      h = lift * Math.sin(f * Math.PI);
    return [x + ((x - cam.x) * 0.52 * h) / cam.r, y + ((y - cam.y) * 0.52 * h) / cam.r - h * 0.59, z];
  };
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  function line(end, alpha, w) {
    c.globalAlpha = opacity * alpha;
    c.beginPath();
    let visible = false;
    for (let j = 0; j <= 84; j++) {
      const [x, y, z] = point((j * end) / 84);
      if (z > 0) {
        if (visible) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      visible = z > 0;
    }
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  }
  if (t < 1) line(1, 0.33, width * 0.75);
  line(t, 0.14, width * 4);
  line(t, 0.24, width * 2);
  line(t, 0.99, width);
  const [x, y, z] = point(t),
    prev = point(t - 0.001);
  if (marker && z > 0) {
    c.globalAlpha = opacity;
    c.translate(x, y);
    c.rotate(Math.atan2(y - prev[1], x - prev[0]));
    c.shadowColor = '#020917';
    c.shadowBlur = 6;
    c.fillStyle = '#fff';
    if (air) {
      c.scale(marker / 48, marker / 48);
      c.fill(jet);
    } else circle(c, 0, 0, marker * 0.22, 'white');
  }
  c.restore();
}
export function pin(c, cam, stop, side, up, size, color = '#c0ff54', pulse = 0) {
  const [x, y, z] = project(cam, stop.point);
  if (z < 0) return;
  c.save();
  c.translate(x, y);
  c.lineWidth = size * 0.085;
  circle(c, 0, 0, size * (0.56 + 0.62 * pulse), color + '70', false);
  circle(c, 0, 0, size * 0.37, '#05111e');
  circle(c, 0, 0, size * 0.27, color);
  if (side) {
    c.font = '500 ' + size + 'px Mono, monospace';
    c.letterSpacing = size * 0.06 + 'px';
    const label = stop.name.toUpperCase(),
      w = c.measureText(label).width + size,
      h = size * 1.7;
    const x1 = side * size * 1.35,
      y1 = up * size * 1.8;
    c.beginPath();
    c.moveTo(side * size * 0.5, up * size * 0.5);
    c.lineTo(x1, y1);
    c.lineTo(x1 + size * side * 0.28, y1);
    c.strokeStyle = '#e3efff9e';
    c.lineWidth = size * 0.061;
    c.stroke();
    const left = side === 1 ? x1 + size * 0.28 : x1 - size * 0.28 - w;
    c.beginPath();
    c.roundRect(left, y1 - h / 2, w, h, size * 0.28);
    c.fillStyle = '#050d19df';
    c.fill();
    c.strokeStyle = '#dae8ff42';
    c.stroke();
    c.fillStyle = 'white';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, left + w / 2, y1 + 0.04 * size);
  }
  c.restore();
}
