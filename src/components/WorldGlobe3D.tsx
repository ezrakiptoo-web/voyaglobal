import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowRight,
  Compass,
  Globe2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import { CITY_SHOWCASE_VISUALS } from '../data/ultimateTourismData';
import type { AppTab, CityHub } from '../types';

interface WorldGlobe3DProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
}

type ContinentFilter = 'all' | 'africa' | 'europe' | 'asia' | 'americas';

const CONTINENT_FILTERS: Array<{
  id: ContinentFilter;
  label: string;
  focusLatLng: { lat: number; lng: number };
}> = [
  { id: 'all', label: 'All Continents', focusLatLng: { lat: 18, lng: 25 } },
  { id: 'africa', label: 'Africa', focusLatLng: { lat: -8, lng: 24 } },
  { id: 'europe', label: 'Europe', focusLatLng: { lat: 49, lng: 5 } },
  { id: 'asia', label: 'Asia & Middle East', focusLatLng: { lat: 22, lng: 90 } },
  { id: 'americas', label: 'North America', focusLatLng: { lat: 40, lng: -76 } },
];

function matchesContinent(city: CityHub, continent: ContinentFilter): boolean {
  if (continent === 'all') return true;
  const r = city.region.toLowerCase();
  if (continent === 'africa') return r.includes('africa');
  if (continent === 'europe') return r.includes('europe');
  if (continent === 'asia') return r.includes('asia') || r.includes('middle east');
  if (continent === 'americas') return r.includes('america');
  return true;
}

function latLngToVec3(lat: number, lng: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return out.set(x, y, z);
}

// Simplified landmass polygons in [lng, lat] for crisp procedural globe rendering
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [[-168, 65], [-140, 70], [-95, 72], [-78, 62], [-64, 46], [-74, 40], [-81, 25], [-90, 21], [-83, 10], [-79, 8], [-92, 14], [-105, 20], [-112, 32], [-125, 48], [-136, 58]],
  // Greenland
  [[-55, 60], [-42, 60], [-20, 72], [-22, 82], [-50, 82], [-68, 76]],
  // South America
  [[-79, 9], [-62, 11], [-50, 1], [-35, -6], [-39, -15], [-44, -23], [-54, -34], [-65, -43], [-68, -55], [-74, -52], [-73, -38], [-71, -18], [-81, -5]],
  // Africa
  [[-17, 15], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 12], [41, -2], [40, -14], [35, -26], [28, -33], [18, -35], [14, -22], [11, -6], [8, 4], [-8, 5], [-16, 12]],
  // Madagascar
  [[44, -25], [47, -25], [50, -14], [49, -12], [44, -18]],
  // Europe
  [[-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [5, 60], [16, 69], [28, 71], [32, 62], [28, 56], [30, 46], [24, 38], [16, 38], [12, 44], [5, 43], [0, 39]],
  // UK & Ireland
  [[-6, 50], [2, 51], [1, 55], [-3, 59], [-6, 57], [-5, 53]],
  // Eurasia / Asia
  [[28, 41], [36, 36], [35, 30], [45, 13], [59, 22], [56, 27], [62, 25], [68, 23], [77, 8], [82, 16], [90, 22], [97, 16], [103, 2], [104, 11], [109, 13], [108, 22], [120, 25], [122, 32], [120, 39], [129, 36], [130, 42], [140, 52], [162, 60], [176, 66], [140, 72], [105, 76], [70, 72], [58, 69], [50, 50], [40, 45]],
  // Japan Archipelago
  [[130, 31], [134, 34], [140, 36], [142, 41], [145, 44], [140, 43], [136, 37], [131, 33]],
  // Indonesia & Maritime Southeast Asia
  [[96, 5], [104, 1], [106, -6], [115, -8], [117, -9], [114, -7], [105, -5], [99, 2]],
  [[109, 1], [117, 5], [118, -3], [111, -3]],
  // Australia
  [[114, -22], [122, -17], [131, -12], [136, -15], [142, -11], [150, -22], [153, -28], [149, -37], [138, -35], [129, -32], [115, -34]],
];

function createEarthTextures(): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const width = 2048;
  const height = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const toXY = (lng: number, lat: number): [number, number] => [
    ((lng + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ];

  // Deep navy oceanic gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#092244');
  oceanGrad.addColorStop(0.5, '#071A36');
  oceanGrad.addColorStop(1, '#092244');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, width, height);

  // Subtle lat/lon graticule
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.14)';
  ctx.lineWidth = 1.1;
  for (let lng = -150; lng <= 180; lng += 30) {
    const [x] = toXY(lng, 0);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = toXY(0, lat);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Equator highlight
  const [, eqY] = toXY(0, 0);
  ctx.strokeStyle = 'rgba(20, 184, 166, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(width, eqY);
  ctx.stroke();

  // Landmasses
  ctx.fillStyle = '#135362';
  ctx.strokeStyle = '#2DD4BF';
  ctx.lineWidth = 2.2;
  bCtx.fillStyle = '#B8B8B8';

  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    bCtx.beginPath();
    poly.forEach(([lng, lat], i) => {
      const [x, y] = toXY(lng, lat);
      if (i === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    });
    ctx.closePath();
    bCtx.closePath();
    ctx.fill();
    ctx.stroke();
    bCtx.fill();
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  return { colorMap, bumpMap };
}

export function WorldGlobe3D({
  selectedCityId,
  onSelectCity,
  onNavigateTab,
}: WorldGlobe3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [continent, setContinent] = useState<ContinentFilter>('all');
  const [autoSpin, setAutoSpin] = useState(true);
  const [hoveredCity, setHoveredCity] = useState<{
    city: CityHub;
    x: number;
    y: number;
  } | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const visibleCities = useMemo(
    () => GLOBAL_CITIES.filter((c) => matchesContinent(c, continent)),
    [continent]
  );

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const activeVisual =
    CITY_SHOWCASE_VISUALS[activeCity.id] || CITY_SHOWCASE_VISUALS.nairobi;

  // Refs synced into Three.js loop without recreating scene
  const selectedCityIdRef = useRef(selectedCityId);
  const onSelectCityRef = useRef(onSelectCity);
  const autoSpinRef = useRef(autoSpin);
  const continentRef = useRef(continent);
  const flyTargetVecRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    selectedCityIdRef.current = selectedCityId;
    const targetCity = GLOBAL_CITIES.find((c) => c.id === selectedCityId);
    if (targetCity) {
      flyTargetVecRef.current = latLngToVec3(
        targetCity.center.lat,
        targetCity.center.lng,
        2.95
      );
    }
  }, [selectedCityId]);

  useEffect(() => {
    onSelectCityRef.current = onSelectCity;
  }, [onSelectCity]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    continentRef.current = continent;
    const preset = CONTINENT_FILTERS.find((f) => f.id === continent);
    if (preset && continent !== 'all') {
      flyTargetVecRef.current = latLngToVec3(
        preset.focusLatLng.lat,
        preset.focusLatLng.lng,
        2.95
      );
    }
  }, [continent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    // Software WebGL fallback check
    let glProbe: WebGLRenderingContext | null = null;
    try {
      glProbe = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!glProbe) {
        setWebglUnavailable(true);
        return;
      }
      const dbg = glProbe.getExtension('WEBGL_debug_renderer_info');
      const gpuName = dbg
        ? String(glProbe.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : '';
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(gpuName)) {
        setWebglUnavailable(true);
        return;
      }
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#051024');

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const initialCity =
      GLOBAL_CITIES.find((c) => c.id === selectedCityIdRef.current) || GLOBAL_CITIES[0];
    camera.position.copy(
      latLngToVec3(initialCity.center.lat, initialCity.center.lng, 2.95)
    );

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.05;
    controls.maxDistance = 4.6;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.7;

    // Lighting
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.8);
    sunLight.position.set(5, 3, 4);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 0.85);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    // Subtle Starfield Points
    const starPositions = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const r = 14 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 0.08,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Earth Globe
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const { colorMap, bumpMap } = createEarthTextures();
    colorMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const earthGeo = new THREE.SphereGeometry(1, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.015,
      roughness: 0.58,
      metalness: 0.12,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // Outer Atmosphere Halo
    const haloGeo = new THREE.SphereGeometry(1.035, 48, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.09,
      side: THREE.BackSide,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    globeGroup.add(haloMesh);

    // Clickable City Pins
    const pinGeo = new THREE.SphereGeometry(0.032, 18, 18);
    const ringGeo = new THREE.RingGeometry(0.042, 0.056, 24);

    const pinMeshes: THREE.Mesh[] = [];
    const pinMaterials: THREE.Material[] = [];
    const pinGroups: Array<{
      city: CityHub;
      pin: THREE.Mesh;
      ring: THREE.Mesh;
      pos: THREE.Vector3;
    }> = [];

    GLOBAL_CITIES.forEach((city) => {
      const surfacePos = latLngToVec3(city.center.lat, city.center.lng, 1.022);
      const isSelected = city.id === selectedCityIdRef.current;

      const pinMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0xea580c : 0x2dd4bf,
        emissive: isSelected ? 0xea580c : 0x0d9488,
        emissiveIntensity: isSelected ? 0.9 : 0.45,
        roughness: 0.25,
        metalness: 0.5,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: isSelected ? 0xfbbf24 : 0x5eead4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isSelected ? 0.95 : 0.55,
      });

      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.copy(surfacePos);
      pin.userData.cityId = city.id;
      pin.userData.city = city;

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(latLngToVec3(city.center.lat, city.center.lng, 1.012));
      ring.lookAt(surfacePos.clone().multiplyScalar(2));

      globeGroup.add(pin);
      globeGroup.add(ring);

      pinMeshes.push(pin);
      pinMaterials.push(pinMat, ringMat);
      pinGroups.push({ city, pin, ring, pos: surfacePos });
    });

    // Reusable scratch vectors for animation & raycasting
    const _raycaster = new THREE.Raycaster();
    const _pointer = new THREE.Vector2();
    const _worldPos = new THREE.Vector3();
    const _proj = new THREE.Vector3();
    const _camDir = new THREE.Vector3();
    let hoveredPinId: string | null = null;
    let pointerDownPos: { x: number; y: number } | null = null;

    const updatePinHighlights = () => {
      const currentSelected = selectedCityIdRef.current;
      const activeCont = continentRef.current;
      pinGroups.forEach(({ city, pin, ring }) => {
        const inFilter = matchesContinent(city, activeCont);
        const sel = city.id === currentSelected;
        const hov = city.id === hoveredPinId;
        pin.visible = inFilter;
        ring.visible = inFilter;
        const pMat = pin.material as THREE.MeshStandardMaterial;
        const rMat = ring.material as THREE.MeshBasicMaterial;
        if (sel) {
          pMat.color.setHex(0xea580c);
          pMat.emissive.setHex(0xea580c);
          pMat.emissiveIntensity = 1.0;
          pin.scale.setScalar(1.35);
          rMat.color.setHex(0xfbbf24);
          rMat.opacity = 0.95;
        } else if (hov) {
          pMat.color.setHex(0xffffff);
          pMat.emissive.setHex(0x14b8a6);
          pMat.emissiveIntensity = 0.85;
          pin.scale.setScalar(1.25);
          rMat.color.setHex(0x5eead4);
          rMat.opacity = 0.85;
        } else {
          pMat.color.setHex(0x2dd4bf);
          pMat.emissive.setHex(0x0d9488);
          pMat.emissiveIntensity = 0.45;
          pin.scale.setScalar(1.0);
          rMat.color.setHex(0x5eead4);
          rMat.opacity = 0.45;
        }
      });
    };

    const getPointerCoords = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      flyTargetVecRef.current = null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const rect = getPointerCoords(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(
        pinMeshes.filter((p) => p.visible),
        false
      );
      if (hits.length > 0) {
        const hitPin = hits[0].object as THREE.Mesh;
        const city = hitPin.userData.city as CityHub;
        hoveredPinId = city.id;
        canvas.style.cursor = 'pointer';
        hitPin.getWorldPosition(_worldPos);
        _proj.copy(_worldPos).project(camera);
        setHoveredCity({
          city,
          x: ((_proj.x + 1) / 2) * rect.width,
          y: ((-_proj.y + 1) / 2) * rect.height,
        });
      } else {
        if (hoveredPinId !== null) {
          hoveredPinId = null;
          canvas.style.cursor = 'grab';
          setHoveredCity(null);
        }
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!pointerDownPos) return;
      const moveDist = Math.hypot(
        ev.clientX - pointerDownPos.x,
        ev.clientY - pointerDownPos.y
      );
      pointerDownPos = null;
      if (moveDist > 6) return;

      getPointerCoords(ev);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(
        pinMeshes.filter((p) => p.visible),
        false
      );
      if (hits.length > 0) {
        const city = hits[0].object.userData.city as CityHub;
        onSelectCityRef.current(city.id);
      }
    };

    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(0.05, clock.getDelta());

      if (flyTargetVecRef.current) {
        // Maintain spherical distance while slerping direction
        const targetDist = camera.position.length();
        _camDir.copy(flyTargetVecRef.current).normalize().multiplyScalar(targetDist);
        camera.position.lerp(_camDir, Math.min(1, delta * 5.2));
        if (camera.position.distanceTo(_camDir) < 0.03) {
          flyTargetVecRef.current = null;
        }
      } else if (autoSpinRef.current) {
        // Gentle orbital drift around Y
        const angle = delta * 0.14;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x = camera.position.x * cos - camera.position.z * sin;
        const z = camera.position.x * sin + camera.position.z * cos;
        camera.position.x = x;
        camera.position.z = z;
      }

      updatePinHighlights();
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      pinGeo.dispose();
      ringGeo.dispose();
      starGeo.dispose();
      starMat.dispose();
      pinMaterials.forEach((m) => m.dispose());
      colorMap.dispose();
      bumpMap.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const handleResetView = () => {
    setContinent('all');
    flyTargetVecRef.current = latLngToVec3(
      activeCity.center.lat,
      activeCity.center.lng,
      2.95
    );
  };

  return (
    <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/90 overflow-hidden shadow-lg">
      {/* Header & Continent Filter Strip */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488] flex items-center gap-1.5">
            <Globe2 className="w-4 h-4" />
            <span>Global Destination Discovery · Interactive 3D World Map</span>
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1D3A] dark:text-white mt-0.5">
            Spin the Globe to Explore Countries &amp; City Profiles
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CONTINENT_FILTERS.map((cf) => (
            <button
              key={cf.id}
              type="button"
              onClick={() => setContinent(cf.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                continent === cf.id
                  ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white'
                  : 'bg-slate-100 dark:bg-[#061021] text-slate-700 dark:text-slate-300 hover:border-[#0D9488]'
              }`}
            >
              {cf.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3D Globe + Live Country Profile Split */}
      <div className="grid lg:grid-cols-[1.35fr_0.85fr]">
        {/* Interactive WebGL Globe Viewport */}
        <div
          ref={containerRef}
          className="relative h-[380px] sm:h-[430px] bg-[#051024] overflow-hidden"
        >
          {!webglUnavailable ? (
            <canvas
              ref={canvasRef}
              className="w-full h-full block cursor-grab active:cursor-grabbing"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
              <Globe2 className="w-12 h-12 text-[#14B8A6]" />
              <div className="max-w-sm space-y-1">
                <h3 className="font-display text-lg font-bold">
                  2D Interactive Country Selector
                </h3>
                <p className="text-xs text-slate-300">
                  Hardware WebGL acceleration is disabled in this environment. Select any country pin below directly.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-md">
                {visibleCities.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectCity(c.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      c.id === activeCity.id
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-white/10 text-teal-100 hover:bg-white/20'
                    }`}
                  >
                    {c.city}, {c.country}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Hover Tooltip (non-blur over WebGL) */}
          {hoveredCity && !webglUnavailable && (
            <div
              style={{
                left: `${hoveredCity.x}px`,
                top: `${Math.max(28, hoveredCity.y - 16)}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className="pointer-events-none absolute z-20 px-2.5 py-1.5 rounded-lg bg-[#0B1D3A] border border-[#14B8A6] text-white shadow-lg whitespace-nowrap"
            >
              <div className="text-xs font-bold">{hoveredCity.city.city}</div>
              <div className="text-[10px] text-teal-300">
                {hoveredCity.city.country} · Click to inspect
              </div>
            </div>
          )}

          {/* Subtle Globe Viewport Controls (bottom bar, solid surface, zero blur) */}
          {!webglUnavailable && (
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="px-3 py-1.5 rounded-lg bg-[#0B1D3A]/90 border border-white/15 text-[11px] text-slate-200 pointer-events-auto">
                Drag to spin · Scroll to zoom · Click any beacon
              </div>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setAutoSpin((s) => !s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1D3A]/90 border border-white/15 text-[11px] font-semibold text-white hover:border-[#14B8A6] cursor-pointer"
                >
                  {autoSpin ? (
                    <>
                      <Pause className="w-3 h-3 text-[#14B8A6]" />
                      <span>Pause Spin</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-[#14B8A6]" />
                      <span>Auto Spin</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Center globe on active city"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1D3A]/90 border border-white/15 text-[11px] font-semibold text-white hover:border-[#14B8A6] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3 text-[#14B8A6]" />
                  <span>Focus City</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Country & City Profile Inspector */}
        <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 bg-slate-50/70 dark:bg-[#061021]/80 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#EA580C]">
                  {activeCity.region} · {activeCity.country}
                </div>
                <h3 className="font-display text-2xl font-bold text-[#0B1D3A] dark:text-white mt-0.5">
                  {activeCity.city}
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-xs font-mono font-semibold tabular-nums">
                {activeVisual.tempC}°C · ~${activeVisual.avgDailyUsd}/d
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeCity.knownFor}
            </p>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Currency
                </div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white mt-0.5 truncate">
                  {activeCity.currency}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Best Travel Window
                </div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white mt-0.5 truncate">
                  {activeCity.bestSeason}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Quick Continent Switcher ({visibleCities.length} hubs)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {visibleCities.map((city) => (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => onSelectCity(city.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                      city.id === activeCity.id
                        ? 'bg-[#EA580C] text-white'
                        : 'bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0D9488]'
                    }`}
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{city.city}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onNavigateTab('destination')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1D3A] hover:bg-[#102A52] text-white text-xs font-semibold cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#14B8A6]" />
              <span>Country &amp; Visa Profile</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('fieldkit')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
            >
              <span>Explore AR Landmarks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
