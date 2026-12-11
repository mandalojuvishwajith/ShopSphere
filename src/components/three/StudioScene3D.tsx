import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Float,
  Lightformer,
  OrbitControls,
  RoundedBox,
} from '@react-three/drei';
import * as THREE from 'three';
import { Model3DType } from '../../types';

interface StudioScene3DProps {
  modelType: Model3DType;
  finishHex?: string;
  metalness?: number;
  roughness?: number;
  interactive?: boolean;
  fallbackImage: string;
  fallbackAlt: string;
  className?: string;
  compact?: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

interface HardwareMeshProps {
  modelType: Model3DType;
  finishHex: string;
  metalness: number;
  roughness: number;
  interactive: boolean;
  reducedMotion: boolean;
}

const HardwareSculpture: React.FC<HardwareMeshProps> = ({
  modelType,
  finishHex,
  metalness,
  roughness,
  interactive,
  reducedMotion,
}) => {
  const groupRef = useRef<THREE.Group>(null);

  const primaryMaterialProps = useMemo(
    () => ({
      color: finishHex,
      metalness,
      roughness,
      clearcoat: 0.48,
      clearcoatRoughness: 0.18,
    }),
    [finishHex, metalness, roughness]
  );

  useFrame((state, delta) => {
    if (!groupRef.current || reducedMotion) return;
    const t = state.clock.getElapsedTime();
    if (!interactive) {
      const targetY = Math.sin(t * 0.45) * 0.28 + state.pointer.x * 0.45;
      const targetX = state.pointer.y * 0.22 + Math.cos(t * 0.35) * 0.05;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        targetY,
        Math.min(1, delta * 3.2)
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        targetX,
        Math.min(1, delta * 3.2)
      );
    }
  });

  const renderDevice = () => {
    switch (modelType) {
      case 'spatial-visor':
        return (
          <group scale={1.12}>
            <RoundedBox args={[2.35, 0.92, 0.72]} radius={0.34} smoothness={6}>
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </RoundedBox>
            <RoundedBox
              args={[2.22, 0.78, 0.26]}
              radius={0.28}
              smoothness={6}
              position={[0, 0, 0.28]}
            >
              <meshPhysicalMaterial
                color="#0F2D36"
                metalness={0.18}
                roughness={0.04}
                clearcoat={1}
                clearcoatRoughness={0.02}
                reflectivity={1}
                ior={1.52}
                transparent
                opacity={0.94}
              />
            </RoundedBox>
            <mesh position={[0, 0, 0.39]}>
              <torusGeometry args={[0.92, 0.015, 16, 64, Math.PI]} />
              <meshStandardMaterial
                color="#24B8B5"
                emissive="#24B8B5"
                emissiveIntensity={1.15}
                roughness={0.2}
              />
            </mesh>
            {[-0.46, 0.46].map((x) => (
              <mesh key={x} position={[x, 0, 0.24]}>
                <ringGeometry args={[0.17, 0.23, 40]} />
                <meshStandardMaterial
                  color="#A5D3E8"
                  emissive="#24B8B5"
                  emissiveIntensity={0.85}
                  side={THREE.DoubleSide}
                />
              </mesh>
            ))}
            <mesh position={[0, 0.02, -0.58]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[1.05, 0.16, 20, 48, Math.PI * 1.05]} />
              <meshStandardMaterial color="#164D59" roughness={0.85} metalness={0.08} />
            </mesh>
            <mesh position={[0.98, 0.46, 0.06]} rotation={[0, 0, Math.PI / 4]}>
              <cylinderGeometry args={[0.1, 0.1, 0.12, 24]} />
              <meshStandardMaterial color="#E6F4F9" metalness={0.95} roughness={0.15} />
            </mesh>
          </group>
        );

      case 'studio-headphones':
        return (
          <group scale={1.08} rotation={[0.08, -0.35, 0]}>
            <mesh position={[0, 0.48, 0]}>
              <torusGeometry args={[0.96, 0.075, 24, 64, Math.PI]} />
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </mesh>
            <mesh position={[0, 0.43, 0]}>
              <torusGeometry args={[0.91, 0.055, 20, 48, Math.PI * 0.85]} />
              <meshStandardMaterial color="#164D59" roughness={0.82} />
            </mesh>
            {[-0.95, 0.95].map((x, idx) => (
              <group key={x} position={[x, -0.05, 0]} rotation={[0, 0, idx === 0 ? 0.08 : -0.08]}>
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.48, 0.44, 0.24, 48]} />
                  <meshPhysicalMaterial {...primaryMaterialProps} />
                </mesh>
                <mesh position={[idx === 0 ? -0.12 : 0.12, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.35, 0.032, 16, 48]} />
                  <meshPhysicalMaterial
                    color="#A5D3E8"
                    roughness={0.14}
                    metalness={0.2}
                    clearcoat={1}
                    emissive="#24B8B5"
                    emissiveIntensity={0.5}
                  />
                </mesh>
                <mesh position={[idx === 0 ? 0.13 : -0.13, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.34, 0.12, 20, 48]} />
                  <meshStandardMaterial color="#18313F" roughness={0.88} metalness={0.06} />
                </mesh>
              </group>
            ))}
          </group>
        );

      case 'precision-laptop':
        return (
          <group scale={1.05} position={[0, -0.35, 0]} rotation={[0.16, -0.45, 0]}>
            <RoundedBox args={[2.5, 0.09, 1.72]} radius={0.04} smoothness={4} position={[0, 0, 0]}>
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </RoundedBox>
            <mesh position={[0, 0.047, -0.12]}>
              <boxGeometry args={[2.06, 0.01, 0.88]} />
              <meshStandardMaterial color="#18313F" roughness={0.55} metalness={0.25} />
            </mesh>
            <RoundedBox args={[0.92, 0.012, 0.52]} radius={0.005} position={[0, 0.048, 0.5]}>
              <meshPhysicalMaterial color="#A5D3E8" metalness={0.45} roughness={0.16} clearcoat={1} />
            </RoundedBox>
            <group position={[0, 0.05, -0.84]} rotation={[-0.32, 0, 0]}>
              <RoundedBox args={[2.5, 1.62, 0.055]} radius={0.035} smoothness={4} position={[0, 0.81, 0]}>
                <meshPhysicalMaterial {...primaryMaterialProps} />
              </RoundedBox>
              <mesh position={[0, 0.81, 0.03]}>
                <planeGeometry args={[2.38, 1.5]} />
                <meshStandardMaterial
                  color="#164D59"
                  emissive="#24B8B5"
                  emissiveIntensity={0.42}
                  roughness={0.08}
                  metalness={0.2}
                />
              </mesh>
              <mesh position={[0, 0.82, 0.032]}>
                <ringGeometry args={[0.32, 0.56, 48]} />
                <meshStandardMaterial
                  color="#D6EAF5"
                  emissive="#24B8B5"
                  emissiveIntensity={1.05}
                  transparent
                  opacity={0.78}
                />
              </mesh>
            </group>
          </group>
        );

      case 'titanium-watch':
        return (
          <group scale={1.18} rotation={[0.15, -0.35, 0.05]}>
            <RoundedBox args={[1.05, 1.28, 0.28]} radius={0.22} smoothness={6}>
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </RoundedBox>
            <RoundedBox args={[0.92, 1.14, 0.08]} radius={0.18} smoothness={6} position={[0, 0, 0.14]}>
              <meshPhysicalMaterial
                color="#122B36"
                roughness={0.04}
                metalness={0.15}
                clearcoat={1}
                reflectivity={1}
              />
            </RoundedBox>
            <mesh position={[0, 0, 0.185]}>
              <ringGeometry args={[0.26, 0.34, 48]} />
              <meshStandardMaterial
                color="#A5D3E8"
                emissive="#24B8B5"
                emissiveIntensity={1.15}
              />
            </mesh>
            <mesh position={[0.57, 0.22, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.09, 0.12, 24]} />
              <meshStandardMaterial color="#E6F4F9" metalness={0.95} roughness={0.16} />
            </mesh>
            <RoundedBox args={[0.68, 1.1, 0.12]} radius={0.05} position={[0, 1.04, -0.04]}>
              <meshStandardMaterial color="#164D59" roughness={0.75} />
            </RoundedBox>
            <RoundedBox args={[0.68, 1.1, 0.12]} radius={0.05} position={[0, -1.04, -0.04]}>
              <meshStandardMaterial color="#164D59" roughness={0.75} />
            </RoundedBox>
          </group>
        );

      case 'acoustic-cylinder':
        return (
          <group scale={1.15}>
            <mesh position={[0, 0, 0]}>
              <cylinderGeometry args={[0.74, 0.78, 1.85, 48]} />
              <meshStandardMaterial color="#164D59" roughness={0.82} metalness={0.12} />
            </mesh>
            <mesh position={[0, -0.96, 0]}>
              <cylinderGeometry args={[0.77, 0.74, 0.14, 48]} />
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </mesh>
            <mesh position={[0, 0.94, 0]}>
              <cylinderGeometry args={[0.71, 0.74, 0.08, 48]} />
              <meshPhysicalMaterial
                color="#D6EAF5"
                roughness={0.12}
                metalness={0.15}
                clearcoat={1}
                transparent
                opacity={0.9}
              />
            </mesh>
            <mesh position={[0, 0.985, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.22, 0.42, 48]} />
              <meshStandardMaterial
                color="#A5D3E8"
                emissive="#24B8B5"
                emissiveIntensity={1.4}
              />
            </mesh>
          </group>
        );

      case 'desk-monolith':
      default:
        return (
          <group scale={1.1} rotation={[0.18, -0.4, 0]}>
            <RoundedBox args={[2.1, 0.24, 1.05]} radius={0.06} smoothness={4} position={[0, -0.45, 0]}>
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </RoundedBox>
            <mesh position={[0, -0.45, 0.53]}>
              <boxGeometry args={[1.6, 0.025, 0.01]} />
              <meshStandardMaterial
                color="#A5D3E8"
                emissive="#24B8B5"
                emissiveIntensity={1.2}
              />
            </mesh>
            <RoundedBox args={[0.24, 0.85, 0.14]} radius={0.04} position={[0.45, 0.05, -0.15]} rotation={[0.25, 0, 0]}>
              <meshPhysicalMaterial {...primaryMaterialProps} />
            </RoundedBox>
            <group position={[0.45, 0.55, -0.02]} rotation={[-0.45, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.56, 0.56, 0.08, 48]} />
                <meshPhysicalMaterial color="#164D59" metalness={0.45} roughness={0.14} clearcoat={1} />
              </mesh>
              <mesh position={[0, 0, 0.045]}>
                <ringGeometry args={[0.24, 0.29, 48]} />
                <meshStandardMaterial color="#D6EAF5" metalness={0.9} roughness={0.18} />
              </mesh>
            </group>
          </group>
        );
    }
  };

  return (
    <Float
      speed={reducedMotion ? 0 : 1.5}
      rotationIntensity={reducedMotion || interactive ? 0 : 0.18}
      floatIntensity={reducedMotion ? 0 : 0.35}
    >
      <group ref={groupRef}>{renderDevice()}</group>
    </Float>
  );
};

export const StudioScene3D: React.FC<StudioScene3DProps> = ({
  modelType,
  finishHex = '#D6EAF5',
  metalness = 0.86,
  roughness = 0.18,
  interactive = false,
  fallbackImage,
  fallbackAlt,
  className = '',
  compact = false,
}) => {
  const [canRenderWebGL, setCanRenderWebGL] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    setCanRenderWebGL(detectWebGL());
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      setReducedMotion(mq.matches);
      const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, []);

  const fallbackNode = (
    <div className={`relative w-full h-full flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={fallbackImage}
        alt={fallbackAlt}
        className="w-full h-full object-contain p-4 drop-shadow-[0_24px_48px_rgba(22,77,89,0.22)]"
        loading="lazy"
      />
    </div>
  );

  if (!canRenderWebGL) {
    return fallbackNode;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackNode}>
      <div className={`relative w-full h-full ${className}`}>
        <Suspense fallback={fallbackNode}>
          <Canvas
            dpr={[1, compact ? 1.5 : 1.75]}
            camera={{ position: [0, 0.35, compact ? 4.3 : 3.9], fov: 38 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          >
            <ambientLight intensity={0.65} color="#EDF6FA" />
            <directionalLight position={[4, 6, 4]} intensity={2.0} color="#FFFFFF" />
            <directionalLight position={[-4, -2, -3]} intensity={1.1} color="#24B8B5" />
            <spotLight position={[0, 5, 2]} angle={0.45} penumbra={0.8} intensity={1.5} color="#A5D3E8" />

            {/* Procedural daylight & glacier softboxes */}
            <Environment resolution={256}>
              <group rotation={[-Math.PI / 3, 0, 1]}>
                <Lightformer
                  form="rect"
                  intensity={3.4}
                  color="#FFFFFF"
                  scale={[10, 4, 1]}
                  position={[0, 5, -3]}
                />
                <Lightformer
                  form="rect"
                  intensity={2.4}
                  color="#24B8B5"
                  scale={[8, 3, 1]}
                  position={[-5, 2, 2]}
                />
                <Lightformer
                  form="ring"
                  intensity={2.0}
                  color="#A5D3E8"
                  scale={5}
                  position={[4, -2, 3]}
                />
              </group>
            </Environment>

            <HardwareSculpture
              modelType={modelType}
              finishHex={finishHex}
              metalness={metalness}
              roughness={roughness}
              interactive={interactive}
              reducedMotion={reducedMotion}
            />

            {!compact && (
              <ContactShadows
                position={[0, -1.45, 0]}
                opacity={0.28}
                scale={7}
                blur={2.4}
                far={4}
                color="#164D59"
              />
            )}

            {interactive && (
              <OrbitControls
                enablePan={false}
                minDistance={2.6}
                maxDistance={6.2}
                enableDamping
                dampingFactor={0.07}
              />
            )}
          </Canvas>
        </Suspense>
      </div>
    </WebGLErrorBoundary>
  );
};
