import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Float,
  MeshDistortMaterial,
  OrbitControls,
  Sparkles,
  Stars,
} from "@react-three/drei";
import * as THREE from "three";

const TEAL = new THREE.Color("#2dd4bf");
const VIOLET = new THREE.Color("#8b5cf6");
const GOLD = new THREE.Color("#fbbf24");

function EnergyCore({ progress, pulse }: { progress: number; pulse: number }) {
  const group = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<{ color: THREE.Color; emissive: THREE.Color; emissiveIntensity: number }>(null);
  const shell = useRef<THREE.Mesh>(null);
  const burst = useRef(0);

  // Kick a burst whenever a new donation lands.
  useEffect(() => {
    if (pulse > 0) burst.current = 1;
  }, [pulse]);

  // Colour goes teal → violet → gold as the campaign fills.
  const targetColor = useMemo(() => {
    const c = new THREE.Color();
    if (progress < 0.5) c.lerpColors(TEAL, VIOLET, progress / 0.5);
    else c.lerpColors(VIOLET, GOLD, (progress - 0.5) / 0.5);
    return c;
  }, [progress]);

  useFrame((_, delta) => {
    burst.current = THREE.MathUtils.damp(burst.current, 0, 3, delta);
    const p = THREE.MathUtils.clamp(progress, 0, 1);

    if (group.current) group.current.rotation.y += delta * 0.25;
    if (shell.current) {
      shell.current.rotation.x += delta * 0.15;
      shell.current.rotation.y -= delta * 0.1;
    }
    if (coreRef.current) {
      const base = 0.85 + p * 1.15;
      const target = base * (1 + burst.current * 0.35);
      const s = THREE.MathUtils.damp(coreRef.current.scale.x, target, 6, delta);
      coreRef.current.scale.setScalar(s);
    }
    if (matRef.current) {
      matRef.current.color.lerp(targetColor, 0.05);
      matRef.current.emissive.lerp(targetColor, 0.05);
      const glow = 0.5 + p * 1.6 + burst.current * 2.5;
      matRef.current.emissiveIntensity = THREE.MathUtils.damp(
        matRef.current.emissiveIntensity,
        glow,
        6,
        delta,
      );
    }
  });

  return (
    <group ref={group}>
      {/* Glowing liquid-energy core, grows with progress */}
      <mesh ref={coreRef}>
        <sphereGeometry args={[1, 64, 64]} />
        <MeshDistortMaterial
          ref={matRef as never}
          color={TEAL}
          emissive={TEAL}
          emissiveIntensity={0.6}
          roughness={0.15}
          metalness={0.35}
          distort={0.35}
          speed={2.2}
        />
      </mesh>

      {/* Faceted outer shell */}
      <mesh ref={shell}>
        <icosahedronGeometry args={[2.35, 1]} />
        <meshStandardMaterial
          color={VIOLET}
          emissive={VIOLET}
          emissiveIntensity={0.25}
          wireframe
          transparent
          opacity={0.35}
        />
      </mesh>

      <Sparkles count={60} scale={5} size={3} speed={0.4} color={GOLD} opacity={0.7} />
    </group>
  );
}

function OrbitRing({ radius, tilt, speed }: { radius: number; tilt: number; speed: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * speed;
  });
  return (
    <group ref={ref} rotation={[tilt, 0, 0]}>
      <mesh>
        <torusGeometry args={[radius, 0.012, 12, 128]} />
        <meshStandardMaterial
          color="#67e8f9"
          emissive="#22d3ee"
          emissiveIntensity={1.2}
          transparent
          opacity={0.5}
        />
      </mesh>
    </group>
  );
}

export default function Scene3D({
  progress,
  pulse,
}: {
  progress: number;
  pulse: number;
}) {
  return (
    <Canvas
      camera={{ position: [0, 0, 6.5], fov: 50 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <color attach="background" args={["#05060f"]} />
      <fog attach="fog" args={["#05060f", 8, 18]} />
      <ambientLight intensity={0.45} />
      <pointLight position={[6, 6, 6]} intensity={120} color="#5eead4" />
      <pointLight position={[-6, -4, -5]} intensity={90} color="#8b5cf6" />
      <Stars radius={90} depth={50} count={3500} factor={4} fade speed={0.6} />

      <Float speed={1.2} rotationIntensity={0.4} floatIntensity={0.6}>
        <EnergyCore progress={progress} pulse={pulse} />
      </Float>

      <OrbitRing radius={2.9} tilt={1.2} speed={0.25} />
      <OrbitRing radius={3.3} tilt={-0.8} speed={-0.18} />

      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.5} />
    </Canvas>
  );
}
