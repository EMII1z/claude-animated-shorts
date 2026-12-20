import * as THREE from "three";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK, noInkFallback } from "./ink";
import { cardShade } from "./cardshade";
import { Pen, drawEmu, drawMan, drawTruck, drawLewis, fxFlash, fxPuff, fxFeather, fxNote, fxStar, fxBlob, fxCasing, fxWheat } from "./toon";
import { Pool, Actor, Fx, SU } from "./cast";
import { FPS, SHOTS, shotAt, camAt, dofAt, truckX9, clamp01, lerp, smooth } from "./story";

const EMU_GEO = (() => { const g = new THREE.PlaneGeometry(600 * SU, 900 * SU); g.translate(0, 400 * SU, 0); return g; })();
const MAN_GEO = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, 475 * SU, 0); return g; })();
const TRUCK_GEO = (() => { const g = new THREE.PlaneGeometry(960 * SU, 560 * SU); g.translate(0, 240 * SU, 0); return g; })();
const LEWIS_GEO = (() => { const g = new THREE.PlaneGeometry(640 * SU, 440 * SU); g.translate(0, 200 * SU, 0); return g; })();

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private emus: Actor[] = [];
  private men: Actor[] = [];
  private trucks: Actor[] = [];
  private lewis: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private ground: THREE.Mesh;
  private clouds: THREE.Mesh[] = [];
  private sunCache = new Map<number, THREE.Vector3>();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor() {
    const R = this.root;
    // sky
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform vec3 c0,c1,c2,c3,c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y,-1.0,1.0));
          vec3 c = mix(c0,c1,smoothstep(0.0,e.x,el));
          c = mix(c,c2,smoothstep(e.x,e.y,el));
          c = mix(c,c3,smoothstep(e.y,e.z,el));
          c = mix(c,c4,smoothstep(e.z,e.w,el));
          gl_FragColor = vec4(c,1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);

    // lights
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);

    // ground
    const gmat = twoTone(new THREE.MeshLambertMaterial({ color: "#7a9a5a" }), 1);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), gmat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    R.add(this.ground);

    // clouds
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3, d = 500 + (i % 3) * 40;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1), transparent: true, depthWrite: false, fog: false }));
      const w = 120 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 110 + (i % 4) * 30, Math.sin(a) * d);
      m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // actors
    for (let i = 0; i < 8; i++) this.emus.push(new Actor(R, EMU_GEO));
    for (let i = 0; i < 6; i++) this.men.push(new Actor(R, MAN_GEO));
    for (let i = 0; i < 2; i++) this.trucks.push(new Actor(R, TRUCK_GEO));
    for (let i = 0; i < 2; i++) this.lewis.push(new Actor(R, LEWIS_GEO));
    for (let i = 0; i < 16; i++) this.fxs.push(new Fx(R));
  }

  private hideAll() {
    for (const a of [...this.emus, ...this.men, ...this.trucks, ...this.lewis]) a.mesh.visible = false;
    for (const f of this.fxs) f.mesh.visible = false;
  }

  private shotSun(id: number, s: any, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const s = SHOTS[id - 1];
    const L = LIGHTS[s.light];
    const K = LOOK[s.light];
    // camera
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = new THREE.Vector3(...c.look);

    // light rig
    const sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const dist = cam.position.distanceTo(focus);
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);

    // sky
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h: string, i: number) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg: number) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);

    // fog
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;

    // clouds
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i];
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
    }

    // ground color per set (subtle)
    (this.ground.material as any).color?.set?.(s.set === 3 ? "#8a7a60" : "#7a9a5a");

    cam.layers.enable(NOINK);

    // placements per shot
    this.hideAll();
    const emuSlots = this.emus; const manSlots = this.men; const truckSlots = this.trucks; const lewisSlots = this.lewis; const fxSlots = this.fxs;
    let ei = 0, mi = 0, ti = 0, li = 0, fi = 0;
    const placeActor = (arr: Actor[], idxRef: { v: number }, draw: (p: Pen) => void, x: number, y: number, z: number, scale = 1, mirror = false, yaw?: number) => {
      if (idxRef.v >= arr.length) return;
      const a = arr[idxRef.v++];
      a.r = this.pool.req(`actor${idxRef.v}`, 600, 900, 1, draw);
      // override draw size? pool key includes size via req w/h; draw canvas size fixed 600x900 ok
      a.mesh.visible = true;
      a.mesh.position.set(x, y, z);
      a.mesh.scale.set(mirror ? -scale : scale, scale, scale);
      if (yaw !== undefined) a.mesh.rotation.y = yaw; else a.mesh.rotation.y = Math.atan2(cam.position.x - x, cam.position.z - z);
    };
    // We'll instead use direct req with proper canvas dims per draw type. Simpler: handle per type.

    // Reset req arrays by using a generic placement with canvas dimensions
    // Let's rebuild with proper dimensions:
    this.hideAll();
    // We'll track placements
    type P = { arr: Actor[]; i: number; draw: (p: Pen) => void; w: number; h: number; k: number; x: number; y: number; z: number; scale: number; mirror: boolean; yaw?: number };
    const placements: P[] = [];
    const addEmu = (draw: (p: Pen) => void, x: number, y: number, z: number, scale = 1, mirror = false) =>
      placements.push({ arr: emuSlots, i: ei++, draw, w: 600, h: 900, k: 1, x, y, z, scale, mirror });
    const addMan = (draw: (p: Pen) => void, x: number, y: number, z: number, scale = 1, mirror = false) =>
      placements.push({ arr: manSlots, i: mi++, draw, w: 600, h: 1000, k: 1, x, y, z, scale, mirror });
    const addTruck = (draw: (p: Pen) => void, x: number, y: number, z: number, scale = 1) =>
      placements.push({ arr: truckSlots, i: ti++, draw, w: 960, h: 560, k: 1, x, y, z, scale, mirror: false });
    const addLewis = (draw: (p: Pen) => void, x: number, y: number, z: number, scale = 1) =>
      placements.push({ arr: lewisSlots, i: li++, draw, w: 640, h: 440, k: 1, x, y, z, scale, mirror: false });

    const emuDraw = (opts: any) => (p: Pen) => drawEmu(p, opts);
    const manDraw = (opts: any) => (p: Pen) => drawMan(p, opts);

    // Shot-based placements
    if (id === 1) {
      // aerial: a few emus in wheat
      for (let i = 0; i < 5; i++) addEmu(emuDraw({ ph: 0, amp: 0.1, mood: "dead" }), -6 + i * 3, 0, -8 + (i % 2) * 4, 0.6);
    } else if (id === 2) {
      addTruck((p) => drawTruck(p, { wheel: 0 }), truckX9(f), 0, 10, 1);
      for (let i = 0; i < 3; i++) addMan(manDraw({ pose: "stand", expr: "confident" }), 1 + i * 1.2, 0, 12 + i * 0.5, 0.8);
    } else if (id === 3) {
      for (let i = 0; i < 2; i++) addMan(manDraw({ pose: "aim", expr: "confident" }), -1 + i * 2.5, 0, 12, 0.9);
      for (let i = 0; i < 2; i++) addLewis((p) => drawLewis(p, {}), -1 + i * 2.5, 0, 11.5, 0.9);
      for (let i = 0; i < 4; i++) addEmu(emuDraw({ ph: i * 0.3, amp: 0.4, mood: "alarm" }), -8 + i * 4, 0, -6 + (i % 2) * 3, 0.7);
    } else if (id === 4) {
      for (let i = 0; i < 6; i++) addEmu(emuDraw({ ph: i * 0.2, amp: 0.15, mood: "dead" }), -10 + i * 3.5, 0, -12 + (i % 3) * 5, 0.5);
    } else if (id === 5) {
      addMan(manDraw({ pose: "stand", expr: "confident", moustache: true }), 4.4, 0, 13, 1.0);
    } else if (id === 6) {
      for (let i = 0; i < 6; i++) addEmu(emuDraw({ ph: i * 0.4, amp: 0.9, mood: "alarm", flap: 0.6 }), -6 + i * 2.2, 0, 0 + (i % 3) * 3, 0.8);
    } else if (id === 7) {
      addMan(manDraw({ pose: "aim", expr: "confident" }), 1.5, 0, 6, 0.9);
      addLewis((p) => drawLewis(p, { smoke: 1 }), 1.5, 0, 5.5, 0.9);
      for (let i = 0; i < 3; i++) addEmu(emuDraw({ ph: i * 0.5, amp: 0.8, mood: "alarm" }), -4 + i * 3, 0, -2 + i, 0.7);
    } else if (id === 8) {
      addEmu(emuDraw({ ph: 0, amp: 0, mood: "dead", blink: 0 }), 0.7, 0, 1, 1.1);
    } else if (id === 9) {
      addTruck((p) => drawTruck(p, { wheel: f * 0.1 }), truckX9(f), 0, 2, 1);
      addLewis((p) => drawLewis(p, {}), truckX9(f) + 1.5, 1.2, 1.5, 0.7);
      addEmu(emuDraw({ ph: f * 0.05, amp: 1.0, mood: "alarm", flap: 0.8 }), 2.6, 0, 2, 0.9);
    } else if (id === 10) {
      addMan(manDraw({ pose: "aim", expr: "shock" }), 1.6, 0, 7, 0.9);
      addLewis((p) => drawLewis(p, { smoke: 1 }), 1.6, 0, 6.5, 0.9);
    } else if (id === 11) {
      for (let i = 0; i < 4; i++) addEmu(emuDraw({ ph: 0, amp: 0, mood: "happy", flap: 0.5 }), -4 + i * 2.5, 0, -4 + i, 0.8);
      for (let i = 0; i < 2; i++) addMan(manDraw({ pose: "flee", expr: "sad" }), 6 + i * 1.5, 0, 8, 0.7);
    } else if (id === 12) {
      addMan(manDraw({ pose: "paper", expr: "confident", moustache: true }), 0.5, 0, 5, 0.9);
      for (let i = 0; i < 3; i++) addEmu(emuDraw({ ph: 0, amp: 0, mood: "smug" }), 3 + i * 2, 0, 3 + i, 0.7);
    } else if (id === 13) {
      addMan(manDraw({ pose: "stand", expr: "confident" }), -1.2, 0, 3, 0.8);
      // fence: draw as wheat? skip
      for (let i = 0; i < 3; i++) addEmu(emuDraw({ ph: 0, amp: 0, mood: "dead" }), 4 + i * 2, 0, 0 + i * 2, 0.7);
    } else if (id === 14) {
      addEmu(emuDraw({ ph: f * 0.08, amp: 1.0, mood: "alarm", flap: 0.9 }), 1.7, 0, 3, 1.0);
    }

    // apply placements
    let ei2 = 0, mi2 = 0, ti2 = 0, li2 = 0;
    for (const pl of placements) {
      const arr = pl.arr;
      let slot: Actor;
      if (arr === emuSlots) slot = emuSlots[ei2++];
      else if (arr === manSlots) slot = manSlots[mi2++];
      else if (arr === truckSlots) slot = truckSlots[ti2++];
      else slot = lewisSlots[li2++];
      slot.r = this.pool.req(pl.draw.toString().slice(0, 20) + pl.i, pl.w, pl.h, pl.k, pl.draw);
      slot.mesh.visible = true;
      slot.mesh.position.set(pl.x, pl.y, pl.z);
      slot.mesh.scale.set(pl.mirror ? -pl.scale : pl.scale, pl.scale, pl.scale);
      if (pl.yaw !== undefined) slot.mesh.rotation.y = pl.yaw;
      else slot.mesh.rotation.y = Math.atan2(cam.position.x - pl.x, cam.position.z - pl.z);
    }

    // (set dressing is handled per shot above; no global wheat card)

    this.pool.flush();
    // bind actors
    // need to bind slots used; bind all visible
    for (const a of [...emuSlots, ...manSlots, ...truckSlots, ...lewisSlots]) if (a.mesh.visible) a.bind();
    for (const e of fxSlots) if (e.mesh.visible) e.bind();

    // frustum cull not critical
    noInkFallback(this.root);
    return focus;
  }
}

