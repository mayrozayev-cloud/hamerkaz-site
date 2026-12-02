// 3D CGI shot: dark room → light beam with dust → fly into the AC → dirty fins with mold → water jet
// washes them clean → polished metal glint. Everything is driven by useCurrentFrame() (deterministic).
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import React, { useLayoutEffect, useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const ease = Easing.bezier(0.45, 0, 0.2, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- procedural textures ----------
const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) => {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const softDot = () => canvasTex(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const dirtTex = () => canvasTex(256, 512, (c) => {
  const r = rng(7);
  c.fillStyle = "#6d6553"; c.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 2600; i++) { const v = 70 + r() * 60; c.fillStyle = `rgba(${v},${v - 6},${v - 18},${0.35 + r() * 0.4})`; c.fillRect(r() * 256, r() * 512, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 14; i++) { // mold colonies
    const x = r() * 256, y = r() * 512, rad = 12 + r() * 34;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, "rgba(28,48,24,.95)"); g.addColorStop(0.6, "rgba(44,70,34,.7)"); g.addColorStop(1, "rgba(44,70,34,0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill();
    for (let k = 0; k < 30; k++) { c.fillStyle = "rgba(90,120,60,.8)"; c.fillRect(x + (r() - 0.5) * rad, y + (r() - 0.5) * rad, 2, 2); }
  }
});
const wallTex = () => canvasTex(512, 512, (c) => {
  const r = rng(3); c.fillStyle = "#3b3a40"; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { const v = 52 + r() * 18; c.fillStyle = `rgba(${v},${v},${v + 6},.35)`; c.fillRect(r() * 512, r() * 512, 2, 2); }
});
const beamTex = () => canvasTex(16, 256, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(255,236,200,.0)"); g.addColorStop(0.15, "rgba(255,236,200,.35)"); g.addColorStop(1, "rgba(255,236,200,0)");
  c.fillStyle = g; c.fillRect(0, 0, 16, 256);
});

// ---------- environment + camera rig ----------
const Env: React.FC = () => {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.8;
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return null;
};

const Rig: React.FC<{ pos: THREE.Vector3; look: THREE.Vector3; fov: number }> = ({ pos, look, fov }) => {
  const { camera } = useThree();
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.copy(pos); cam.fov = fov; cam.near = 0.01; cam.far = 50; cam.lookAt(look); cam.updateProjectionMatrix();
  });
  return null;
};

// ---------- ROOM PART ----------
const Room: React.FC<{ t: number }> = ({ t }) => {
  const tex = useMemo(() => ({ wall: wallTex(), dot: softDot(), beam: beamTex() }), []);
  const body = useMemo(() => new RoundedBoxGeometry(1.1, 0.34, 0.26, 6, 0.06), []);
  const dust = useMemo(() => {
    const r = rng(11), n = 900, p = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { p[i * 3] = -1.4 + r() * 2.8; p[i * 3 + 1] = -1.4 + r() * 2.2; p[i * 3 + 2] = -0.1 + r() * 1.6; seed[i] = r(); }
    return { base: p, seed, geo: new THREE.BufferGeometry() };
  }, []);
  // drift + some dust puffing out of the vent after the unit starts (t>0.6)
  const pos = useMemo(() => new Float32Array(dust.base.length), [dust]);
  for (let i = 0; i < dust.seed.length; i++) {
    const s = dust.seed[i];
    pos[i * 3] = dust.base[i * 3] + Math.sin(t * 0.6 + s * 20) * 0.05;
    pos[i * 3 + 1] = dust.base[i * 3 + 1] - ((t * 0.08 * (0.5 + s)) % 2.2);
    pos[i * 3 + 2] = dust.base[i * 3 + 2] + Math.cos(t * 0.5 + s * 9) * 0.04;
    if (s > 0.62 && t > 0.6) { // stream out of the vent
      const a = ((t - 0.6) * (0.25 + s * 0.3) + s * 3) % 1.6;
      pos[i * 3] = (s - 0.8) * 2.6; pos[i * 3 + 1] = -0.2 - a * 0.9; pos[i * 3 + 2] = 0.16 + a * 0.55;
    }
  }
  dust.geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const fan = interpolate(t, [0.4, 1.0], [0, 1], clamp);
  return (
    <group>
      <mesh position={[0, 0, -0.14]}>
        <planeGeometry args={[8, 8]} />
        <meshStandardMaterial map={tex.wall} roughness={0.95} color="#8a8790" />
      </mesh>
      <mesh geometry={body} position={[0, 0.02, 0]}>
        <meshPhysicalMaterial color="#cfd5db" roughness={0.38} clearcoat={0.8} clearcoatRoughness={0.25} />
      </mesh>
      {/* vent slot + louver */}
      <mesh position={[0, -0.115, 0.133]}>
        <boxGeometry args={[0.96, 0.06, 0.004]} />
        <meshStandardMaterial color="#0d0f12" roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.152, 0.145]} rotation={[-0.25 - fan * 0.5, 0, 0]}>
        <boxGeometry args={[0.96, 0.012, 0.07]} />
        <meshPhysicalMaterial color="#e9edf1" roughness={0.35} clearcoat={0.6} />
      </mesh>
      {/* status LED */}
      <mesh position={[0.46, 0.1, 0.131]}>
        <circleGeometry args={[0.008, 24]} />
        <meshBasicMaterial color={fan > 0.05 ? "#5ef28a" : "#333"} toneMapped={false} />
      </mesh>
      {/* volumetric beam */}
      <mesh position={[-0.55, 0.55, 0.45]} rotation={[0, 0, -0.75]}>
        <coneGeometry args={[0.55, 2.6, 48, 1, true]} />
        <meshBasicMaterial map={tex.beam} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} opacity={0.55} />
      </mesh>
      <spotLight position={[-1.4, 1.6, 1.0]} angle={0.45} penumbra={0.8} intensity={16} color="#ffe2b8" />
      <pointLight position={[1.2, -0.4, 1.2]} intensity={2.2} color="#5c7cff" />
      <points geometry={dust.geo}>
        <pointsMaterial map={tex.dot} size={0.018} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#e8dcc4" opacity={0.9} />
      </points>
    </group>
  );
};

// ---------- INSIDE PART ----------
const FINS = 120, GAP = 0.013;
const Inside: React.FC<{ t: number; wash: number }> = ({ t, wash }) => {
  const tex = useMemo(() => ({ dirt: dirtTex(), dot: softDot() }), []);
  const fins = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0022, 0.8, 0.09), new THREE.MeshStandardMaterial({ color: "#dfe5ea", metalness: 1, roughness: 0.14 }), FINS);
    const d = new THREE.Object3D();
    for (let i = 0; i < FINS; i++) { d.position.set((i - FINS / 2) * GAP, 0, 0); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    return m;
  }, []);
  const coat = useMemo(() => new THREE.InstancedMesh(new THREE.BoxGeometry(0.0062, 0.8, 0.095), new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1, color: "#c9c2b2" }), FINS), [tex]);
  // jet sweeps right → left; each fin's coating collapses downward as the jet passes it
  const jetX = interpolate(wash, [0, 1], [1.05, -1.05]);
  const d = useMemo(() => new THREE.Object3D(), []);
  for (let i = 0; i < FINS; i++) {
    const x = (i - FINS / 2) * GAP;
    const k = interpolate(x - jetX, [-0.02, 0.16], [1, 0], clamp); // 1 = still dirty (left of jet), 0 = washed
    const s = Math.max(0.0001, k);
    d.position.set(x, -0.4 + 0.4 * s, 0); d.scale.set(1, s, 1); d.updateMatrix(); coat.setMatrixAt(i, d.matrix);
  }
  coat.instanceMatrix.needsUpdate = true;
  // water particles from a nozzle that tracks the jet
  const water = useMemo(() => ({ geo: new THREE.BufferGeometry(), n: 2600, seed: Float32Array.from({ length: 2600 }, rng(5)) }), []);
  const wp = useMemo(() => new Float32Array(water.n * 3), [water]);
  const nozzle = new THREE.Vector3(jetX + 0.12, 0.34, 0.1);
  for (let i = 0; i < water.n; i++) {
    const s = water.seed[i];
    const age = ((t * 1.9 + s * 7) % 1) * 0.55;
    const dir = new THREE.Vector3(-0.25 + (s - 0.5) * 0.2, -0.75 + ((s * 13) % 1 - 0.5) * 0.3, -0.3 + ((s * 7) % 1 - 0.5) * 0.15);
    const on = wash > 0.001 && wash < 0.999 ? 1 : 0;
    wp[i * 3] = nozzle.x + dir.x * age * 1.6 * on; wp[i * 3 + 1] = nozzle.y + dir.y * age * 1.6 - age * age * 0.9; wp[i * 3 + 2] = nozzle.z + dir.z * age * 1.6;
    if (!on) wp[i * 3 + 1] = -99;
  }
  water.geo.setAttribute("position", new THREE.BufferAttribute(wp, 3));
  const glint = interpolate(t, [0, 1], [-1.2, 1.2]);
  return (
    <group>
      <color attach="background" args={["#05070b"]} />
      <fog attach="fog" args={["#05070b", 0.3, 1.6]} />
      <primitive object={fins} />
      <primitive object={coat} />
      <mesh position={[0, 0, -0.12]}>
        <planeGeometry args={[4, 2]} />
        <meshStandardMaterial color="#0b0d10" roughness={0.9} />
      </mesh>
      <points geometry={water.geo}>
        <pointsMaterial map={tex.dot} size={0.03} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#e6f8ff" opacity={0.95} />
      </points>
      {wash > 0 && wash < 1 ? (
        <mesh position={nozzle} rotation={[0.5, 0.8, 0]}>
          <cylinderGeometry args={[0.018, 0.024, 0.32, 24]} />
          <meshStandardMaterial color="#c9a227" metalness={1} roughness={0.25} />
        </mesh>
      ) : null}
      <pointLight position={[glint, 0.3, 0.25]} intensity={6} distance={1.2} color="#ffffff" />
      <pointLight position={[nozzle.x - 0.1, nozzle.y, nozzle.z]} intensity={wash > 0 && wash < 1 ? 2.5 : 0} distance={0.6} color="#bfe9ff" />
      <pointLight position={[0.8, 0.6, 0.6]} intensity={1.4} color="#9fc6ff" />
      <spotLight position={[-0.6, 0.9, 0.9]} angle={0.6} penumbra={0.9} intensity={10} color="#ffe6c4" />
      <pointLight position={[0.2, 0.1, -0.09]} intensity={5} distance={1.4} color="#7fd8ff" />
      <pointLight position={[1.1, 0.5, 0.2]} intensity={4} distance={1.6} color="#ffffff" />
    </group>
  );
};

// ---------- the shot ----------
export const AcShot3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const CUT = 2.0; // seconds: room → inside
  const inside = t >= CUT;
  // camera paths
  let pos: THREE.Vector3, look: THREE.Vector3, fov = 38;
  if (!inside) {
    const p = interpolate(t, [0, CUT], [0, 1], { ...clamp, easing: ease });
    pos = new THREE.Vector3(interpolate(p, [0, 1], [0.9, 0.05]), interpolate(p, [0, 1], [-0.45, -0.2]), interpolate(p, [0, 1], [4.4, 0.7]));
    look = new THREE.Vector3(interpolate(p, [0, 1], [-0.05, 0]), interpolate(p, [0, 1], [-0.05, -0.115]), 0);
    fov = interpolate(p, [0, 1], [34, 62]);
  } else {
    const q = (t - CUT) / ((durationInFrames / fps) - CUT);
    pos = new THREE.Vector3(interpolate(q, [0, 1], [0.98, 0.7]), interpolate(q, [0, 1], [0.04, -0.02]), interpolate(q, [0, 1], [0.15, 0.12]));
    look = new THREE.Vector3(interpolate(q, [0, 1], [-0.5, -0.7]), -0.05, -0.06);
    fov = 42;
  }
  const wash = interpolate(t, [3.3, 5.0], [0, 1], { ...clamp, easing: ease });
  const flash = interpolate(t, [CUT - 0.12, CUT, CUT + 0.18], [0, 1, 0], clamp);
  const fadeIn = interpolate(t, [0, 0.4], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: "#05070b" }}>
      <ThreeCanvas width={width} height={height} gl={{ antialias: true }} camera={{ fov: 38, position: [0, 0, 2] }}>
        <Env />
        <Rig pos={pos} look={look} fov={fov} />
        <ambientLight intensity={0.08} />
        {inside ? <Inside t={t - CUT} wash={wash} /> : <Room t={t} />}
      </ThreeCanvas>
      <AbsoluteFill style={{ background: "radial-gradient(115% 80% at 50% 45%, rgba(0,0,0,0) 45%, rgba(0,0,0,.72) 100%)" }} />
      <AbsoluteFill style={{ opacity: 0.07, mixBlendMode: "overlay", backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='${frame % 12}'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")` }} />
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: fadeIn }} />
      <AbsoluteFill style={{ backgroundColor: "#dff6ff", opacity: flash * 0.85 }} />
    </AbsoluteFill>
  );
};
