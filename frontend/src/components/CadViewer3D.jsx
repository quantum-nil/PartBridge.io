import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Play, Pause } from 'lucide-react';

function makeMaterials(hexColor = '#C7A27C', hexAccent = '#F2E4D0') {
  const primary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    metalness: 0.82,
    roughness: 0.26,
  });
  const bright = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexAccent),
    metalness: 0.9,
    roughness: 0.16,
  });
  const steel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#B8B2AA'),
    metalness: 0.88,
    roughness: 0.22,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2B2723'),
    metalness: 0.65,
    roughness: 0.42,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    metalness: 0.84,
    roughness: 0.25,
  });
  const safetyRed = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#C9332B'),
    metalness: 0.25,
    roughness: 0.36,
  });
  const nylocBlue = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2D6BA8'),
    metalness: 0.18,
    roughness: 0.4,
  });
  const brassPin = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#D4A44C'),
    metalness: 0.88,
    roughness: 0.2,
  });
  return { primary, bright, steel, darkMetal, bronze, safetyRed, nylocBlue, brassPin };
}

function buildRingShape(outerR, innerR) {
  const s = new THREE.Shape();
  s.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const h = new THREE.Path();
  h.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  s.holes.push(h);
  return s;
}

function buildHexShape(radius, holeR = 0) {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  if (holeR > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, holeR, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  return s;
}

function buildGearShape(teeth = 16, outerR = 1.65, rootR = 1.32, boreR = 0.48) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.16;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.50;
    const a4 = a0 + step * 0.66;
    const a5 = a0 + step * 0.84;
    const pts = [
      [Math.cos(a0) * rootR, Math.sin(a0) * rootR],
      [Math.cos(a1) * rootR, Math.sin(a1) * rootR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * rootR, Math.sin(a4) * rootR],
      [Math.cos(a5) * rootR, Math.sin(a5) * rootR],
    ];
    pts.forEach(([x, y], idx) => {
      if (i === 0 && idx === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    });
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  s.holes.push(h);
  return s;
}

function buildPartGroup(shape, color, accent) {
  const group = new THREE.Group();
  const m = makeMaterials(color, accent);

  switch (shape) {
    case 'bolt': {
      // Hex Head
      const headGeo = new THREE.ExtrudeGeometry(buildHexShape(1.15), {
        depth: 0.72,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.07,
        bevelSegments: 3,
      });
      headGeo.rotateX(Math.PI / 2);
      const head = new THREE.Mesh(headGeo, m.bronze);
      head.position.y = 1.65;
      group.add(head);

      // Flange Washer Collar
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.16, 48), m.bright);
      collar.position.y = 0.88;
      group.add(collar);

      // Smooth Upper Shank
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.55, 48), m.steel);
      shank.position.y = -0.42;
      group.add(shank);

      // 3D Machined Thread Ridges
      for (let i = 0; i < 11; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.625, 0.065, 12, 40), m.primary);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.05 - i * 0.16;
        group.add(ring);
      }

      // Chamfered Tip
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.44, 0.22, 48), m.steel);
      tip.position.y = -1.78;
      group.add(tip);
      break;
    }

    case 'nut': {
      const hexGeo = new THREE.ExtrudeGeometry(buildHexShape(1.65, 0.78), {
        depth: 1.15,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.1,
        bevelSegments: 3,
      });
      hexGeo.center();
      const nutMesh = new THREE.Mesh(hexGeo, m.bronze);
      nutMesh.rotation.x = Math.PI / 2;
      group.add(nutMesh);

      // Internal machined thread rings
      for (let i = 0; i < 6; i++) {
        const tr = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.05, 10, 40), m.bright);
        tr.rotation.x = Math.PI / 2;
        tr.position.y = -0.45 + i * 0.18;
        group.add(tr);
      }
      // Nylon locking collar (classic industrial blue Nyloc insert)
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.085, 12, 40), m.nylocBlue);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.56;
      group.add(collar);
      break;
    }

    case 'bearing': {
      // Outer Race
      const outerGeo = new THREE.ExtrudeGeometry(buildRingShape(1.68, 1.28), {
        depth: 0.92,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 3,
      });
      outerGeo.center();
      const outer = new THREE.Mesh(outerGeo, m.steel);
      group.add(outer);

      // Inner Race
      const innerGeo = new THREE.ExtrudeGeometry(buildRingShape(0.88, 0.56), {
        depth: 0.96,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 3,
      });
      innerGeo.center();
      const inner = new THREE.Mesh(innerGeo, m.steel);
      group.add(inner);

      // Retainer Cage Rings
      const cage1 = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.045, 12, 48), m.bronze);
      cage1.position.z = 0.24;
      group.add(cage1);
      const cage2 = cage1.clone();
      cage2.position.z = -0.24;
      group.add(cage2);

      // 10 Chrome Steel Bearing Balls
      const ballGeo = new THREE.SphereGeometry(0.24, 24, 24);
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        const ball = new THREE.Mesh(ballGeo, m.bright);
        ball.position.set(Math.cos(a) * 1.08, Math.sin(a) * 1.08, 0);
        group.add(ball);
      }
      group.rotation.x = -0.35;
      break;
    }

    case 'gear': {
      const gearGeo = new THREE.ExtrudeGeometry(buildGearShape(16, 1.72, 1.38, 0.44), {
        depth: 0.72,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      gearGeo.center();
      const gear = new THREE.Mesh(gearGeo, m.bronze);
      group.add(gear);

      // Central stepped hub boss
      const hubGeo = new THREE.ExtrudeGeometry(buildRingShape(0.78, 0.44), {
        depth: 1.08,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      hubGeo.center();
      group.add(new THREE.Mesh(hubGeo, m.steel));

      // Lightening hole rings
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.82, 20), m.darkMetal);
        rivet.rotation.x = Math.PI / 2;
        rivet.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0);
        group.add(rivet);
      }
      group.rotation.x = -0.28;
      break;
    }

    case 'chain': {
      // Inner sprocket guide
      const core = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.16, 14, 48), m.darkMetal);
      group.add(core);

      const linkCount = 12;
      for (let i = 0; i < linkCount; i++) {
        const a = (i * Math.PI * 2) / linkCount;
        const link = new THREE.Group();
        link.position.set(Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0);
        link.rotation.z = a + Math.PI / 2;

        // Roller cylinder
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.42, 20), m.bright);
        roller.rotation.x = Math.PI / 2;
        link.add(roller);

        // Front & back figure-8 link plates
        const plateGeo = new THREE.BoxGeometry(0.68, 0.28, 0.07);
        const plateF = new THREE.Mesh(plateGeo, i % 2 === 0 ? m.bronze : m.steel);
        plateF.position.z = 0.25;
        link.add(plateF);
        const plateB = plateF.clone();
        plateB.position.z = -0.25;
        link.add(plateB);

        // Hinge pins (authentic brass/gold chain pins)
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.68, 16), m.brassPin);
        pin.rotation.x = Math.PI / 2;
        pin.position.x = 0.22;
        link.add(pin);

        group.add(link);
      }
      group.rotation.x = -0.35;
      break;
    }

    case 'shaft': {
      // Central heavy barrel
      const main = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 1.85, 48), m.steel);
      main.rotation.z = Math.PI / 2;
      group.add(main);

      // Left bearing journal
      const leftJ = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 40), m.bright);
      leftJ.rotation.z = Math.PI / 2;
      leftJ.position.x = -1.42;
      group.add(leftJ);

      // Right splined journal
      const rightJ = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 40), m.bronze);
      rightJ.rotation.z = Math.PI / 2;
      rightJ.position.x = 1.42;
      group.add(rightJ);

      // Precision keyway bar
      const key = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.22), m.darkMetal);
      key.position.set(0, 0.62, 0);
      group.add(key);

      // Spline ribs on right journal
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.07, 0.08), m.bright);
        rib.position.set(1.42, Math.cos(a) * 0.48, Math.sin(a) * 0.48);
        rib.rotation.x = -a;
        group.add(rib);
      }

      // Retaining snap ring grooves
      [-0.92, 0.92].forEach((x) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.04, 10, 40), m.darkMetal);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = x;
        group.add(ring);
      });
      break;
    }

    case 'valve': {
      // Main cylindrical pipe body
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 2.75, 40), m.bronze);
      body.rotation.z = Math.PI / 2;
      group.add(body);

      // Central ball chamber
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.95, 36, 36), m.bronze);
      group.add(sphere);

      // Left & Right bolted flanges
      [-1.35, 1.35].forEach((x) => {
        const flgGeo = new THREE.ExtrudeGeometry(buildRingShape(1.08, 0.44), {
          depth: 0.26,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.03,
          bevelSegments: 2,
        });
        flgGeo.center();
        const flg = new THREE.Mesh(flgGeo, m.steel);
        flg.rotation.y = Math.PI / 2;
        flg.position.x = x;
        group.add(flg);

        for (let b = 0; b < 6; b++) {
          const ba = (b * Math.PI * 2) / 6;
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 6), m.darkMetal);
          bolt.rotation.z = Math.PI / 2;
          bolt.position.set(x, Math.cos(ba) * 0.84, Math.sin(ba) * 0.84);
          group.add(bolt);
        }
      });

      // Vertical bonnet & stem
      const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.72, 24), m.steel);
      bonnet.position.y = 1.05;
      group.add(bonnet);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 20), m.bright);
      stem.position.y = 1.55;
      group.add(stem);

      // Quarter-turn industrial safety-red lever handle
      const lever = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.24), m.safetyRed);
      lever.position.set(0.55, 1.72, 0);
      group.add(lever);
      break;
    }

    case 'impeller': {
      // Back shroud disc
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.68, 0.24, 48), m.steel);
      disc.position.y = -0.35;
      group.add(disc);

      // Center hub boss
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 0.92, 32), m.bright);
      hub.position.y = 0.05;
      group.add(hub);

      // Bore core
      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.05, 24), m.darkMetal);
      bore.position.y = 0.05;
      group.add(bore);

      // 6 Curved 3D Vanes
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const vane = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.58, 0.12), m.bronze);
        vane.position.set(Math.cos(a) * 0.96, 0.02, Math.sin(a) * 0.96);
        vane.rotation.y = -a + 0.58;
        group.add(vane);
      }
      group.rotation.x = 0.28;
      break;
    }

    case 'seal': {
      // Carbon face ring
      const face = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.24, 24, 48), m.darkMetal);
      face.rotation.x = Math.PI / 2;
      face.position.y = 0.55;
      group.add(face);

      // Stainless collar
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.72, 48, 1, true), m.steel);
      collar.position.y = 0;
      group.add(collar);
      const collarSolid = new THREE.ExtrudeGeometry(buildRingShape(1.24, 0.88), { depth: 0.68, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03 });
      collarSolid.center();
      const cs = new THREE.Mesh(collarSolid, m.steel);
      cs.rotation.x = Math.PI / 2;
      group.add(cs);

      // Spring coils
      for (let i = 0; i < 4; i++) {
        const spr = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.06, 12, 40), m.bronze);
        spr.rotation.x = Math.PI / 2;
        spr.position.y = -0.52 - i * 0.16;
        group.add(spr);
      }
      break;
    }

    case 'flange': {
      const flgGeo = new THREE.ExtrudeGeometry(buildRingShape(1.68, 0.62), {
        depth: 0.38,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      flgGeo.center();
      group.add(new THREE.Mesh(flgGeo, m.steel));

      // Raised face collar
      const rfGeo = new THREE.ExtrudeGeometry(buildRingShape(1.02, 0.62), { depth: 0.56, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03 });
      rfGeo.center();
      group.add(new THREE.Mesh(rfGeo, m.bronze));

      // 8 Hex Bolts on Pitch Circle
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.56, 6), m.darkMetal);
        b.rotation.x = Math.PI / 2;
        b.position.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0);
        group.add(b);
      }
      group.rotation.x = -0.35;
      break;
    }

    case 'housing': {
      // Main cylindrical motor housing (industrial slate-blue enamel)
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.0, 48), m.primary);
      cyl.rotation.x = Math.PI / 2;
      group.add(cyl);

      // 12 Radial Cooling Fins
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 1.85), m.primary);
        fin.position.set(Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0);
        fin.rotation.z = a + Math.PI / 2;
        group.add(fin);
      }

      // Front Machined Steel Flange
      const fGeo = new THREE.ExtrudeGeometry(buildRingShape(1.52, 0.64), { depth: 0.24, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03 });
      fGeo.center();
      const fMesh = new THREE.Mesh(fGeo, m.steel);
      fMesh.position.z = 1.02;
      group.add(fMesh);

      // Output shaft stub
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 32), m.bright);
      stub.rotation.x = Math.PI / 2;
      stub.position.z = 1.32;
      group.add(stub);
      group.rotation.y = -0.45;
      break;
    }

    default: {
      // Precision Torus / Spacer Ring
      const torus = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.34, 28, 56), m.bronze);
      group.add(torus);
      const innerLip = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 16, 48), m.bright);
      group.add(innerLip);
      group.rotation.x = -0.38;
      break;
    }
  }

  return group;
}

export default function CadViewer3D({
  part,
  heightClass = 'h-[460px] sm:h-[540px]',
}) {
  const mountRef = useRef(null);
  const controlsRef = useRef(null);
  const cameraRef = useRef(null);
  const [autoRotate, setAutoRotate] = useState(autoRotateDefault => autoRotateDefault ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [webglError, setWebglError] = useState(false);
  const autoRef = useRef(autoRotate);

  useEffect(() => {
    autoRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !part) return;

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(3.8, 2.8, 5.2);
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(width, height);
      let quality='auto';
      try {quality=localStorage.getItem('partbridge_cad_quality')||'auto';} catch {}
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality==='low'?1:quality==='high'?2:1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      setWebglError(false);
    } catch {
      setWebglError(true);
      return undefined;
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = autoRef.current;
    controls.autoRotateSpeed = 1.9;
    controls.minDistance = 2.6;
    controls.maxDistance = 10;
    controlsRef.current = controls;

    // Studio PBR Lighting Rig (warm bronze key + champagne fill + cool rim)
    const hemi = new THREE.HemisphereLight(0xfff4e4, 0x302922, 1.35);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6c4, 3.0);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb8d0eb, 1.8);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xd8b284, 1.6, 20);
    fillLight.position.set(0, -4, 4);
    scene.add(fillLight);

    // Subtle circular CAD grid floor
    const grid = new THREE.PolarGridHelper(3.4, 8, 5, 64, 0x6e5a44, 0x3e352b);
    grid.position.y = -2.05;
    scene.add(grid);

    // Build ONLY the selected 3D CAD item
    const model = buildPartGroup(part.shape || part.heroShape || 'bearing', part.color, part.accent);
    scene.add(model);

    let rafId, visible=true, dirty=true;
    const markDirty=()=>{dirty=true;};
    controls.addEventListener('change',markDirty);
    const visibilityObserver=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;dirty=true;});
    visibilityObserver.observe(container);
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!visible || document.hidden) return;
      controls.update();
      if (dirty || controls.autoRotate) {
        renderer.render(scene, camera);
        dirty=false;
      }
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      dirty=true;
    };
    window.addEventListener('resize', onResize);
    const resizeObserver=new ResizeObserver(onResize);
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      visibilityObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('change',markDirty);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      model.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((mm) => mm.dispose());
          else obj.material.dispose();
        }
      });
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach(m=>m.dispose());
      else grid.material.dispose();
      renderer.dispose();
    };
  }, [part?.shape, part?.heroShape, part?.id, part?.color, part?.accent]);

  function handleReset() {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(3.8, 2.8, 5.2);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }

  return (
    <div
      role="region"
      aria-label={`3D CAD viewer for ${part?.name || 'industrial component'}`}
      className={`relative select-none overflow-hidden rounded-[28px] luxury-dark-glass text-[#F6F3EE] ${heightClass}`}
    >
      {/* Warm radial studio glow behind WebGL canvas */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(55% 50% at 50% 48%, rgba(199,162,124,0.22) 0%, transparent 72%)',
        }}
      />

      {/* Clean Single-Row Top HUD */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 sm:px-5 pt-4">
        <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-[0.14em] uppercase border border-white/15 bg-white/8 text-[#D8CBB8] whitespace-nowrap truncate max-w-[68%]">
          Illustrative 3D · {part?.mpn || 'PART'}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setAutoRotate((v) => !v)}
            aria-label={autoRotate ? 'Pause 3D rotation' : 'Resume 3D rotation'}
            title={autoRotate ? 'Pause rotation' : 'Auto-rotate'}
            className="w-8 h-8 rounded-full flex items-center justify-center border border-white/15 bg-white/8 text-[#F6F3EE] hover:bg-white/16 transition cursor-pointer"
          >
            {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            onClick={handleReset}
            aria-label="Reset 3D camera view"
            title="Reset camera"
            className="w-8 h-8 rounded-full flex items-center justify-center border border-white/15 bg-white/8 text-[#F6F3EE] hover:bg-white/16 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Three.js Interactive WebGL Mount (with static accessible fallback) */}
      {webglError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#D8CBB8]">
          <div className="px-3 py-1 rounded-full bg-white/10 border border-white/15 font-bold uppercase tracking-wider text-[10px]">
            Static Spec Mode (WebGL Unavailable)
          </div>
          <div className="text-base font-bold text-[#F6F3EE]">{part?.name}</div>
          <div>MPN: {part?.mpn} · {part?.material} · {part?.dims}</div>
          {part?.rating && <div>{part?.specLabel || 'Rating'}: {part.rating}</div>}
        </div>
      ) : (
        <div
          ref={mountRef}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Bottom Selected Item Overlay */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-4 flex flex-wrap items-end justify-between gap-2 pointer-events-none">
        <div className="rounded-2xl px-4 py-2.5 border border-white/15 bg-[#1D1B18]/80 backdrop-blur-xl max-w-[320px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#C7A27C] truncate">
              {part?.category || 'Industrial Component'}
            </span>
            <span className="text-[9.5px] font-bold tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
              {part?.match ?? 95}% match
            </span>
          </div>
          <div className="text-sm font-bold leading-snug mt-0.5 truncate">{part?.name}</div>
          <div className="text-[10.5px] text-[#B9AA96] mt-0.5 truncate">
            {part?.material} · {part?.dims}
          </div>
        </div>

        <span className="px-3 py-1.5 rounded-full text-[10px] font-bold border border-white/12 bg-[#1D1B18]/70 backdrop-blur-md text-[#C7B8A5] whitespace-nowrap">
          Drag to rotate 360° · Scroll to zoom
        </span>
      </div>
    </div>
  );
}
