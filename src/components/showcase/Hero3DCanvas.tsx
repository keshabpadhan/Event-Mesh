import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface Hero3DCanvasProps {
  isLight: boolean;
  reducedMotion: boolean;
}

function getThemeColors(isLight: boolean) {
  if (isLight) {
    return {
      mode: 'light' as const,
      bg: '#FAF8F4',
      primary: new THREE.Color('#9E4757'), // Dusty Rose
      bright: new THREE.Color('#C26675'), // Soft Dusty Rose
      crimson: new THREE.Color('#B91C3C'), // Restrained Deep Crimson
      depth: new THREE.Color('#D3C9B8'), // Warm Sand
      ringA: '#9E4757',
      ringB: '#D3C9B8',
      ringAOpacity: 0.24,
      ringBOpacity: 0.34,
      pointOpacity: 0.74,
      pointSize: 0.048,
    };
  }
  return {
    mode: 'dark' as const,
    bg: '#000000',
    primary: new THREE.Color('#B81D55'), // Dark Reddish Pink
    bright: new THREE.Color('#D12664'), // Bright Reddish Pink
    violet: new THREE.Color('#8B5CF6'), // Subtle Violet
    teal: new THREE.Color('#2DD4BF'), // Minimal Teal depth highlight
    ringA: '#B81D55',
    ringB: '#8B5CF6',
    ringAOpacity: 0.28,
    ringBOpacity: 0.20,
    pointOpacity: 0.88,
    pointSize: 0.044,
  };
}

/**
 * Cursor-reactive 3D spatial particle mesh + orbital telemetry rings.
 * Strictly isolated inside the Showcase lazy chunk.
 * Updates WebGL palette, scene background, and fog in place without remounting or leaking buffers.
 */
function SpatialMeshField({ isLight, reducedMotion }: Hero3DCanvasProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);
  const { pointer, scene } = useThree();

  const particleCount = 1100;

  const { geometry, material, basePositions, ringGeoA, ringGeoB, ringMatA, ringMatB } =
    useMemo(() => {
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);

      for (let i = 0; i < particleCount; i++) {
        const angle = (i / particleCount) * Math.PI * 14;
        const radius = 1.8 + ((i * 73) % 100) * 0.055;
        const spreadY = (Math.sin(i * 1.7) + Math.cos(i * 0.37)) * 1.15;
        const x = Math.cos(angle) * radius + Math.sin(i * 0.9) * 0.45;
        const y = spreadY;
        const z = Math.sin(angle) * radius * 0.78 - 1.5;

        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size: 0.044,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });

      const rGeoA = new THREE.TorusGeometry(3.4, 0.012, 12, 120);
      const rGeoB = new THREE.TorusGeometry(4.6, 0.009, 12, 120);

      const rMatA = new THREE.MeshBasicMaterial({
        color: '#B81D55',
        transparent: true,
        opacity: 0.28,
      });
      const rMatB = new THREE.MeshBasicMaterial({
        color: '#8B5CF6',
        transparent: true,
        opacity: 0.20,
      });

      return {
        geometry: geo,
        material: mat,
        basePositions: new Float32Array(positions),
        ringGeoA: rGeoA,
        ringGeoB: rGeoB,
        ringMatA: rMatA,
        ringMatB: rMatB,
      };
    }, []);

  // Sync WebGL colors, background, fog, and blending in place when theme changes (zero remount)
  useEffect(() => {
    const palette = getThemeColors(isLight);
    const colAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colAttr.array as Float32Array;

    for (let i = 0; i < particleCount; i++) {
      const bucket = i % 10;
      let c: THREE.Color;
      if (palette.mode === 'light') {
        if (bucket <= 4) c = palette.primary;
        else if (bucket <= 7) c = palette.bright;
        else if (bucket === 8) c = palette.crimson;
        else c = palette.depth;
      } else {
        if (bucket <= 4) c = palette.primary;
        else if (bucket <= 6) c = palette.bright;
        else if (bucket <= 8) c = palette.violet;
        else c = palette.teal;
      }
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    colAttr.needsUpdate = true;

    material.size = palette.pointSize;
    material.opacity = palette.pointOpacity;
    material.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
    material.needsUpdate = true;

    ringMatA.color.set(palette.ringA);
    ringMatA.opacity = palette.ringAOpacity;
    ringMatB.color.set(palette.ringB);
    ringMatB.opacity = palette.ringBOpacity;

    scene.background = new THREE.Color(palette.bg);
    scene.fog = new THREE.Fog(palette.bg, 6.5, 16);
  }, [geometry, isLight, material, ringMatA, ringMatB, scene]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      ringGeoA.dispose();
      ringGeoB.dispose();
      ringMatA.dispose();
      ringMatB.dispose();
    };
  }, [geometry, material, ringGeoA, ringGeoB, ringMatA, ringMatB]);

  useFrame((state, delta) => {
    if (reducedMotion) return;

    const t = state.clock.getElapsedTime();
    const cappedDelta = Math.min(delta, 0.05);

    if (groupRef.current) {
      const targetRotY = pointer.x * 0.28 + Math.sin(t * 0.12) * 0.08;
      const targetRotX = -pointer.y * 0.18 + 0.18;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        targetRotY,
        cappedDelta * 2.5
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        targetRotX,
        cappedDelta * 2.5
      );
    }

    if (pointsRef.current) {
      const posAttr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const px = pointer.x * 4.2;
      const py = pointer.y * 2.8;

      for (let i = 0; i < particleCount; i++) {
        const ix = i * 3;
        const bx = basePositions[ix];
        const by = basePositions[ix + 1];
        const bz = basePositions[ix + 2];

        const wave = Math.sin(t * 0.8 + bx * 0.55 + bz * 0.4) * 0.16;
        const dx = bx - px;
        const dy = by - py;
        const distSq = dx * dx + dy * dy;
        const influence = distSq < 5.5 ? (1 - distSq / 5.5) * 0.55 : 0;

        arr[ix] = bx + dx * influence * 0.35;
        arr[ix + 1] = by + wave + dy * influence * 0.35;
        arr[ix + 2] = bz + influence * 0.65;
      }
      posAttr.needsUpdate = true;
      pointsRef.current.rotation.y = t * 0.045;
    }

    if (ringARef.current) {
      ringARef.current.rotation.z = t * 0.09;
      ringARef.current.rotation.x = Math.PI * 0.42 + Math.sin(t * 0.25) * 0.06;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z = -t * 0.06;
      ringBRef.current.rotation.y = Math.cos(t * 0.2) * 0.12;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.15, 0]}>
      <points ref={pointsRef} geometry={geometry} material={material} />
      <mesh
        ref={ringARef}
        geometry={ringGeoA}
        material={ringMatA}
        rotation={[Math.PI * 0.42, 0.2, 0]}
      />
      <mesh
        ref={ringBRef}
        geometry={ringGeoB}
        material={ringMatB}
        rotation={[Math.PI * 0.36, -0.25, 0]}
      />
    </group>
  );
}

class WebGLErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export default function Hero3DCanvas({ isLight, reducedMotion }: Hero3DCanvasProps) {
  const [domLight, setDomLight] = useState<boolean>(() => {
    if (typeof document === 'undefined') return isLight;
    const t = document.documentElement.dataset.theme;
    return t ? t === 'light' : isLight;
  });

  useEffect(() => {
    setDomLight(isLight);
  }, [isLight]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => {
      const t = document.documentElement.dataset.theme;
      if (t === 'light' || t === 'dark') {
        setDomLight(t === 'light');
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const staticFallback = (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background: domLight
          ? 'radial-gradient(circle at 50% 42%, rgba(158, 71, 87, 0.14), rgba(194, 102, 117, 0.10) 46%, #FAF8F4 74%)'
          : 'radial-gradient(circle at 50% 42%, rgba(184, 29, 85, 0.22), rgba(139, 92, 246, 0.10) 46%, #000000 74%)',
      }}
    />
  );

  if (reducedMotion) {
    return staticFallback;
  }

  return (
    <WebGLErrorBoundary fallback={staticFallback}>
      <div
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.4, 7.2], fov: 50, near: 0.1, far: 50 }}
          frameloop="always"
          gl={{
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
          }}
        >
          <SpatialMeshField isLight={domLight} reducedMotion={reducedMotion} />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
