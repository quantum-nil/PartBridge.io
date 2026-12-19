import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import {
  RotateCcw, Play, Pause, Layers, Box, ArrowUpRight,
  CheckCircle2, MapPin, ShieldCheck, Wrench, Sparkles
} from 'lucide-react';

// Real-feeling industrial assemblies tied to PartBridge's domain & seeded catalog
export const ASSEMBLIES = {
  pump: {
    id: 'pump',
    name: 'Centrifugal Pump Cartridge',
    code: 'PB-ASM-401',
    subtitle: 'ISO 2858 Process Pump · 25 mm Shaft Line',
    defaultExplode: 72,
    parts: [
      {
        id: 'volute',
        num: '01',
        name: 'Front Volute Casing',
        mpn: 'PB-VOL-125-CI',
        category: 'Casing & Housing',
        material: 'Cast Iron EN-GJL-250',
        dims: 'DN125 × 160 mm flange',
        tolerance: '±0.08 mm',
        weight: '8.4 kg',
        stock: '6 in stock',
        supplier: 'Vidarbha Castings, Butibori',
        distance: '4.2 km',
        match: 94,
        status: 'Verified',
        color: '#8C7B68',
        accent: '#D8CBB8',
        shape: 'flange',
        zBase: 2.5,
      },
      {
        id: 'impeller',
        num: '02',
        name: 'Closed Radial Impeller',
        mpn: 'PB-IMP-160-SS',
        category: 'Rotor Hydraulics',
        material: 'Stainless Steel 316L',
        dims: 'OD 160 mm · 6 curved vanes',
        tolerance: '±0.03 mm (G2.5)',
        weight: '2.1 kg',
        stock: '3 in stock',
        supplier: 'Deccan Precision Works, Hingna',
        distance: '6.8 km',
        match: 97,
        status: 'Verified',
        color: '#C7A27C',
        accent: '#F6E8D5',
        shape: 'impeller',
        zBase: 1.5,
      },
      {
        id: 'mechseal',
        num: '03',
        name: 'Mechanical Shaft Seal',
        mpn: 'SKF-CR-25MM',
        category: 'Sealing System',
        material: 'SiC / Carbon-Graphite',
        dims: 'ID 25 mm · OD 42 mm · L 28 mm',
        tolerance: 'Ra ≤ 0.1 µm',
        weight: '0.18 kg',
        stock: '14 in stock',
        supplier: 'Nagpur Industrial Seals, MIDC',
        distance: '2.9 km',
        match: 96,
        status: 'Verified',
        color: '#3A342E',
        accent: '#B08962',
        shape: 'seal',
        zBase: 0.5,
      },
      {
        id: 'bearing',
        num: '04',
        name: 'Deep Groove Bearing 6205-2RS',
        mpn: '6205-2RS',
        category: 'Rolling Bearings',
        material: 'Chrome Steel 100Cr6',
        dims: '25 × 52 × 15 mm (ID×OD×W)',
        tolerance: 'ABEC-3 / P6',
        weight: '0.13 kg',
        stock: '42 in stock',
        supplier: 'Mahalaxmi Bearings, Hingna',
        distance: '3.1 km',
        match: 99,
        status: 'Verified',
        color: '#B8956E',
        accent: '#F2E6D8',
        shape: 'bearing',
        zBase: -0.5,
      },
      {
        id: 'oilseal',
        num: '05',
        name: 'Radial Lip Oil Seal',
        mpn: 'TC-25-47-7',
        category: 'Sealing System',
        material: 'Viton FKM / SS Garter',
        dims: '25 × 47 × 7 mm',
        tolerance: 'ISO 6194',
        weight: '0.04 kg',
        stock: '28 in stock',
        supplier: 'Nagpur Industrial Seals, MIDC',
        distance: '2.9 km',
        match: 95,
        status: 'Verified',
        color: '#2A2622',
        accent: '#7D5A3B',
        shape: 'ring',
        zBase: -1.5,
      },
      {
        id: 'shaft',
        num: '06',
        name: 'Drive Shaft & Rear Housing',
        mpn: 'PB-SHF-250-CM',
        category: 'Power Transmission',
        material: 'Alloy Steel 42CrMo4',
        dims: 'Ø25 mm × 250 mm stepped',
        tolerance: 'k6 / h6 ground',
        weight: '4.6 kg',
        stock: '4 in stock',
        supplier: 'Kaveri Forge & Mach., Butibori',
        distance: '5.4 km',
        match: 92,
        status: 'Verified',
        color: '#6E6357',
        accent: '#D8CBB8',
        shape: 'housing',
        zBase: -2.5,
      },
    ],
  },
  gearbox: {
    id: 'gearbox',
    name: 'Helical Gear Reducer',
    code: 'PB-ASM-512',
    subtitle: 'Ratio 4.5:1 · Inline Industrial Drive',
    defaultExplode: 70,
    parts: [
      {
        id: 'cap',
        num: '01',
        name: 'Input Pinion Flange',
        mpn: 'PB-FLG-090-ST',
        category: 'Flanges & Mounts',
        material: 'C45 Carbon Steel',
        dims: 'PCD 90 mm · 6×M8',
        tolerance: '±0.05 mm',
        weight: '1.9 kg',
        stock: '11 in stock',
        supplier: 'Kaveri Forge & Mach., Butibori',
        distance: '5.4 km',
        match: 94,
        status: 'Verified',
        color: '#8C7B68',
        accent: '#D8CBB8',
        shape: 'flange',
        zBase: 2.0,
      },
      {
        id: 'taper',
        num: '02',
        name: 'Tapered Roller Bearing 30206',
        mpn: '30206-J2',
        category: 'Rolling Bearings',
        material: 'Case-Hardened Steel',
        dims: '30 × 62 × 17.25 mm',
        tolerance: 'ISO 492 P6',
        weight: '0.24 kg',
        stock: '18 in stock',
        supplier: 'Mahalaxmi Bearings, Hingna',
        distance: '3.1 km',
        match: 98,
        status: 'Verified',
        color: '#B8956E',
        accent: '#F2E6D8',
        shape: 'bearing',
        zBase: 1.0,
      },
      {
        id: 'gear',
        num: '03',
        name: 'Helical Reduction Gear',
        mpn: 'PB-GRH-18T-M3',
        category: 'Gears & Drives',
        material: '20MnCr5 Alloy Steel',
        dims: 'Module 3 · 18T · 20° helix',
        tolerance: 'DIN 7 ground',
        weight: '3.8 kg',
        stock: '2 in stock',
        supplier: 'Deccan Precision Works, Hingna',
        distance: '6.8 km',
        match: 96,
        status: 'Verified',
        color: '#C7A27C',
        accent: '#F6E8D5',
        shape: 'gear',
        zBase: 0,
      },
      {
        id: 'gseal',
        num: '04',
        name: 'Double-Lip Dust Seal',
        mpn: 'TC-30-62-8',
        category: 'Sealing System',
        material: 'NBR 70 Shore A',
        dims: '30 × 62 × 8 mm',
        tolerance: 'DIN 3760',
        weight: '0.05 kg',
        stock: '35 in stock',
        supplier: 'Nagpur Industrial Seals, MIDC',
        distance: '2.9 km',
        match: 93,
        status: 'Verified',
        color: '#2A2622',
        accent: '#7D5A3B',
        shape: 'ring',
        zBase: -1.0,
      },
      {
        id: 'ghousing',
        num: '05',
        name: 'Output Bearing Housing',
        mpn: 'PB-HSG-302-CI',
        category: 'Casing & Housing',
        material: 'Ductile Iron SG500',
        dims: 'OD 140 mm · 4-bolt foot',
        tolerance: '±0.06 mm',
        weight: '6.2 kg',
        stock: '5 in stock',
        supplier: 'Vidarbha Castings, Butibori',
        distance: '4.2 km',
        match: 91,
        status: 'Verified',
        color: '#6E6357',
        accent: '#D8CBB8',
        shape: 'housing',
        zBase: -2.0,
      },
    ],
  },
  motor: {
    id: 'motor',
    name: 'VFD Motor Drive End',
    code: 'PB-ASM-708',
    subtitle: 'IE3 Frame 132M · 7.5 kW Industrial',
    defaultExplode: 74,
    parts: [
      {
        id: 'shroud',
        num: '01',
        name: 'Cooling Fan Shroud',
        mpn: 'PB-SHD-132-AL',
        category: 'Motor Accessories',
        material: 'Die-Cast Aluminum ADC12',
        dims: 'OD 178 mm · radial louver',
        tolerance: '±0.12 mm',
        weight: '1.1 kg',
        stock: '9 in stock',
        supplier: 'Central Electromech, MIDC',
        distance: '3.7 km',
        match: 93,
        status: 'Verified',
        color: '#9C8D7B',
        accent: '#EAE1D4',
        shape: 'flange',
        zBase: 2.0,
      },
      {
        id: 'fan',
        num: '02',
        name: 'Bi-Directional Cooling Impeller',
        mpn: 'PB-FAN-132-PP',
        category: 'Thermal Management',
        material: 'Glass-Filled Nylon PA66',
        dims: 'OD 152 mm · 8 blades',
        tolerance: '±0.10 mm',
        weight: '0.32 kg',
        stock: '22 in stock',
        supplier: 'Central Electromech, MIDC',
        distance: '3.7 km',
        match: 95,
        status: 'Verified',
        color: '#C7A27C',
        accent: '#F6E8D5',
        shape: 'impeller',
        zBase: 1.0,
      },
      {
        id: 'mbearing',
        num: '03',
        name: 'Shielded Bearing 6206-2Z',
        mpn: '6206-2Z',
        category: 'Rolling Bearings',
        material: 'Chrome Steel 100Cr6',
        dims: '30 × 62 × 16 mm (C3)',
        tolerance: 'ISO 492 P5',
        weight: '0.20 kg',
        stock: '31 in stock',
        supplier: 'Mahalaxmi Bearings, Hingna',
        distance: '3.1 km',
        match: 99,
        status: 'Verified',
        color: '#B8956E',
        accent: '#F2E6D8',
        shape: 'bearing',
        zBase: 0,
      },
      {
        id: 'stator',
        num: '04',
        name: 'Stator Core & Copper Winding',
        mpn: 'PB-STR-7K5-CU',
        category: 'Motor Cores',
        material: 'Silicon Steel + Class F Cu',
        dims: 'OD 165 mm · 36 slots',
        tolerance: '±0.05 mm',
        weight: '9.4 kg',
        stock: '2 in stock',
        supplier: 'Nagpur Rewinders Co., Hingna',
        distance: '5.1 km',
        match: 96,
        status: 'Verified',
        color: '#8C5B34',
        accent: '#E2B98B',
        shape: 'gear',
        zBase: -1.0,
      },
      {
        id: 'bracket',
        num: '05',
        name: 'Drive-End Shield Bracket',
        mpn: 'PB-BRK-132-CI',
        category: 'Casing & Housing',
        material: 'Cast Iron EN-GJL-200',
        dims: 'Frame 132M · B35 flange',
        tolerance: '±0.07 mm',
        weight: '5.0 kg',
        stock: '4 in stock',
        supplier: 'Vidarbha Castings, Butibori',
        distance: '4.2 km',
        match: 92,
        status: 'Verified',
        color: '#5C5248',
        accent: '#D8CBB8',
        shape: 'housing',
        zBase: -2.0,
      },
    ],
  },
};

/* Renders a crisp CAD-style vector face for each industrial part shape */
function PartSVG({ shape, color, accent, active, size = 180 }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const stroke = active ? '#FFF8EE' : 'rgba(255,248,236,0.68)';
  const strokeW = active ? 2.2 : 1.25;

  if (shape === 'flange') {
    const bolts = Array.from({ length: 8 }, (_, i) => {
      const a = (i * 45 * Math.PI) / 180;
      return { x: 100 + Math.cos(a) * 66, y: 100 + Math.sin(a) * 66 };
    });
    const gid = `${uid}-flg`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={gid} cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor={accent} stopOpacity="1" />
            <stop offset="55%" stopColor={color} stopOpacity="1" />
            <stop offset="100%" stopColor="#1D1B18" stopOpacity="1" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="82" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        <circle cx="100" cy="100" r="66" fill="none" stroke="rgba(29,27,24,0.35)" strokeWidth="1.2" strokeDasharray="4 4" />
        <circle cx="100" cy="100" r="50" fill="rgba(29,27,24,0.38)" stroke={stroke} strokeWidth="1" />
        <circle cx="100" cy="100" r="32" fill="#181613" fillOpacity="0.8" stroke={accent} strokeWidth="1.5" />
        {bolts.map((b, i) => (
          <g key={i}>
            <circle cx={b.x} cy={b.y} r="6.5" fill="#1D1B18" fillOpacity="0.72" stroke={accent} strokeWidth="1.1" />
            <circle cx={b.x} cy={b.y} r="3" fill={accent} fillOpacity="0.85" />
          </g>
        ))}
      </svg>
    );
  }

  if (shape === 'impeller') {
    const vanes = Array.from({ length: 6 }, (_, i) => i * 60);
    const gid = `${uid}-imp`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={gid} cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor={accent} stopOpacity="1" />
            <stop offset="58%" stopColor={color} stopOpacity="1" />
            <stop offset="100%" stopColor="#2B2219" stopOpacity="1" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="76" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        {vanes.map((deg) => (
          <path
            key={deg}
            d="M 100 72 C 118 68, 134 52, 146 38 C 154 50, 142 74, 120 88 Z"
            fill="#1D1B18"
            fillOpacity="0.62"
            stroke={accent}
            strokeWidth="1.3"
            transform={`rotate(${deg} 100 100)`}
          />
        ))}
        <circle cx="100" cy="100" r="30" fill="#24211D" stroke={accent} strokeWidth="1.6" />
        <circle cx="100" cy="100" r="14" fill="#141210" stroke={stroke} strokeWidth="1.3" />
      </svg>
    );
  }

  if (shape === 'bearing') {
    const balls = Array.from({ length: 10 }, (_, i) => {
      const a = (i * 36 * Math.PI) / 180;
      return { x: 100 + Math.cos(a) * 52, y: 100 + Math.sin(a) * 52 };
    });
    const gidOuter = `${uid}-brg`;
    const gidBall = `${uid}-ball`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={gidOuter} cx="35%" cy="30%" r="74%">
            <stop offset="0%" stopColor="#FFF5E6" />
            <stop offset="48%" stopColor={color} />
            <stop offset="100%" stopColor="#2A2219" />
          </radialGradient>
          <radialGradient id={gidBall} cx="32%" cy="28%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#E6D5BE" />
            <stop offset="100%" stopColor="#463728" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="76" fill={`url(#${gidOuter})`} stroke={stroke} strokeWidth={strokeW} />
        <circle cx="100" cy="100" r="64" fill="#1B1815" stroke={accent} strokeWidth="1.1" />
        <circle cx="100" cy="100" r="52" fill="none" stroke="rgba(216,203,184,0.42)" strokeWidth="10" />
        {balls.map((b, i) => (
          <circle key={i} cx={b.x} cy={b.y} r="9.5" fill={`url(#${gidBall})`} stroke="rgba(255,255,255,0.75)" strokeWidth="0.9" />
        ))}
        <circle cx="100" cy="100" r="39" fill={`url(#${gidOuter})`} stroke={accent} strokeWidth="1.3" />
        <circle cx="100" cy="100" r="24" fill="#12100E" stroke={stroke} strokeWidth="1.4" />
      </svg>
    );
  }

  if (shape === 'gear') {
    const teeth = 16;
    const pts = [];
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const r = i % 2 === 0 ? 80 : 66;
      pts.push(`${100 + Math.cos(a) * r},${100 + Math.sin(a) * r}`);
    }
    const slots = Array.from({ length: 6 }, (_, i) => {
      const a = (i * 60 * Math.PI) / 180;
      return { x: 100 + Math.cos(a) * 44, y: 100 + Math.sin(a) * 44 };
    });
    const gid = `${uid}-gr`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={gid} cx="35%" cy="30%" r="74%">
            <stop offset="0%" stopColor={accent} />
            <stop offset="52%" stopColor={color} />
            <stop offset="100%" stopColor="#261E16" />
          </radialGradient>
        </defs>
        <polygon points={pts.join(' ')} fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} strokeLinejoin="round" />
        <circle cx="100" cy="100" r="56" fill="none" stroke="rgba(29,27,24,0.38)" strokeWidth="2" />
        {slots.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r="7" fill="#1A1714" fillOpacity="0.68" stroke={accent} strokeWidth="1" />
        ))}
        <circle cx="100" cy="100" r="24" fill="#1C1915" stroke={accent} strokeWidth="1.5" />
        <rect x="96" y="70" width="8" height="10" fill={accent} fillOpacity="0.82" />
      </svg>
    );
  }

  if (shape === 'seal' || shape === 'ring') {
    const gid = `${uid}-sl`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={gid} cx="36%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#857360" />
            <stop offset="55%" stopColor={color} />
            <stop offset="100%" stopColor="#141210" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="64" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        <circle cx="100" cy="100" r="52" fill="none" stroke={accent} strokeWidth={shape === 'seal' ? '3.4' : '2'} strokeDasharray={shape === 'seal' ? '12 4' : 'none'} />
        <circle cx="100" cy="100" r="40" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="2.2" />
        <circle cx="100" cy="100" r="28" fill="#110F0D" stroke={accent} strokeWidth="1.5" />
      </svg>
    );
  }

  if (shape === 'nut') {
    const gid = `${uid}-nut`;
    const gidIn = `${uid}-nut-in`;
    const hexPts = Array.from({ length: 6 }, (_, i) => {
      const a = ((i * 60 - 30) * Math.PI) / 180;
      return `${100 + Math.cos(a) * 76},${100 + Math.sin(a) * 76}`;
    }).join(' ');
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={gid} x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#FFF5E6" />
            <stop offset="38%" stopColor={color} />
            <stop offset="100%" stopColor="#2A2219" />
          </linearGradient>
          <radialGradient id={gidIn} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#0E0D0B" />
            <stop offset="70%" stopColor="#2E261E" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.6" />
          </radialGradient>
        </defs>
        <polygon points={hexPts} fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} strokeLinejoin="round" />
        <circle cx="100" cy="100" r="61" fill="none" stroke="rgba(29,27,24,0.35)" strokeWidth="2.5" />
        {/* Classic Nyloc Blue Locking Insert Ring */}
        <circle cx="100" cy="100" r="51" fill="none" stroke="#2D6BA8" strokeWidth="7" strokeOpacity="0.95" />
        <circle cx="100" cy="100" r="46" fill={`url(#${gidIn})`} stroke={accent} strokeWidth="2" />
        {/* Internal machined thread rings */}
        <circle cx="100" cy="100" r="38" fill="none" stroke={accent} strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="8 4" />
        <circle cx="100" cy="100" r="31" fill="none" stroke={accent} strokeOpacity="0.38" strokeWidth="1" strokeDasharray="6 4" />
      </svg>
    );
  }

  if (shape === 'bolt') {
    const gidHead = `${uid}-blt-h`;
    const gidShank = `${uid}-blt-s`;
    const hexPts = Array.from({ length: 6 }, (_, i) => {
      const a = ((i * 60 - 30) * Math.PI) / 180;
      return `${100 + Math.cos(a) * 52},${58 + Math.sin(a) * 40}`;
    }).join(' ');
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={gidShank} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#262019" />
            <stop offset="28%" stopColor={accent} />
            <stop offset="62%" stopColor={color} />
            <stop offset="100%" stopColor="#1B1814" />
          </linearGradient>
          <linearGradient id={gidHead} x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#FFF5E6" />
            <stop offset="45%" stopColor={color} />
            <stop offset="100%" stopColor="#2A2219" />
          </linearGradient>
        </defs>
        {/* Threaded cylindrical shank */}
        <rect x="74" y="88" width="52" height="90" rx="8" fill={`url(#${gidShank})`} stroke={stroke} strokeWidth={strokeW} />
        {[106, 118, 130, 142, 154, 166].map((y) => (
          <line key={y} x1="74" y1={y} x2="126" y2={y + 4} stroke="#1B1713" strokeOpacity="0.65" strokeWidth="3" />
        ))}
        {[108, 120, 132, 144, 156, 168].map((y) => (
          <line key={y} x1="74" y1={y} x2="126" y2={y + 4} stroke={accent} strokeOpacity="0.7" strokeWidth="1" />
        ))}
        {/* Washer flange collar */}
        <ellipse cx="100" cy="88" rx="48" ry="14" fill={`url(#${gidHead})`} stroke={accent} strokeWidth="1.2" />
        {/* Hex bolt head */}
        <polygon points={hexPts} fill={`url(#${gidHead})`} stroke={stroke} strokeWidth={strokeW} strokeLinejoin="round" />
        <ellipse cx="100" cy="54" rx="28" ry="16" fill="none" stroke="rgba(29,27,24,0.28)" strokeWidth="1.2" />
        <text x="100" y="59" textAnchor="middle" fill="#1D1B18" fontSize="13" fontWeight="700" opacity="0.7">8.8</text>
      </svg>
    );
  }

  if (shape === 'chain') {
    const gid = `${uid}-chn`;
    const links = [0, 45, 90, 135, 180, 225, 270, 315];
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accent} />
            <stop offset="50%" stopColor={color} />
            <stop offset="100%" stopColor="#1E1A16" />
          </linearGradient>
        </defs>
        {/* Inner sprocket ring */}
        <circle cx="100" cy="100" r="68" fill="none" stroke={`url(#${gid})`} strokeWidth="16" />
        {links.map((deg) => (
          <g key={deg} transform={`rotate(${deg} 100 100)`}>
            {/* Roller chain side plate */}
            <rect x="81" y="16" width="38" height="26" rx="13" fill={`url(#${gid})`} stroke={stroke} strokeWidth="1.2" />
            {/* Left & right brass/gold hinge pins */}
            <circle cx="92" cy="29" r="5" fill="#D4A44C" stroke="#1D1B18" strokeWidth="1" />
            <circle cx="108" cy="29" r="5" fill="#D4A44C" stroke="#1D1B18" strokeWidth="1" />
          </g>
        ))}
        <circle cx="100" cy="100" r="32" fill="#1C1915" stroke={accent} strokeWidth="1.5" />
        <circle cx="100" cy="100" r="14" fill="#0F0E0C" stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }

  if (shape === 'shaft') {
    const gid = `${uid}-shf`;
    const gidEnd = `${uid}-shf-e`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#262019" />
            <stop offset="28%" stopColor="#FFF5E6" />
            <stop offset="56%" stopColor={color} />
            <stop offset="100%" stopColor="#1B1814" />
          </linearGradient>
          <radialGradient id={gidEnd} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor={accent} />
            <stop offset="100%" stopColor="#262019" />
          </radialGradient>
        </defs>
        {/* Left stepped spline section */}
        <rect x="16" y="74" width="44" height="52" rx="4" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        {[82, 92, 102, 112].map((y) => (
          <line key={y} x1="16" y1={y} x2="60" y2={y} stroke="#1B1713" strokeOpacity="0.5" strokeWidth="2.2" />
        ))}
        {/* Main shoulder barrel */}
        <rect x="58" y="62" width="84" height="76" rx="5" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        {/* Precision keyway slot */}
        <rect x="74" y="88" width="52" height="12" rx="3" fill="#1D1B18" stroke={accent} strokeWidth="1" />
        {/* Right bearing journal */}
        <rect x="140" y="74" width="40" height="52" rx="4" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        <ellipse cx="180" cy="100" rx="8" ry="26" fill={`url(#${gidEnd})`} stroke={accent} strokeWidth="1.2" />
      </svg>
    );
  }

  if (shape === 'valve') {
    const gid = `${uid}-vlv`;
    return (
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <defs>
          <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF5E6" />
            <stop offset="45%" stopColor={color} />
            <stop offset="100%" stopColor="#221D17" />
          </linearGradient>
        </defs>
        {/* Left & Right flanges */}
        <rect x="18" y="66" width="22" height="78" rx="4" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        <rect x="160" y="66" width="22" height="78" rx="4" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
        {/* Valve body sphere */}
        <rect x="38" y="76" width="124" height="58" rx="8" fill={`url(#${gid})`} stroke={stroke} strokeWidth="1.2" />
        <circle cx="100" cy="105" r="36" fill={`url(#${gid})`} stroke={accent} strokeWidth="1.8" />
        {/* Bonnet & stem */}
        <rect x="86" y="42" width="28" height="32" rx="4" fill={`url(#${gid})`} stroke={stroke} strokeWidth="1.2" />
        <rect x="94" y="24" width="12" height="20" rx="2" fill={accent} stroke="#1D1B18" strokeWidth="1" />
        {/* Industrial Safety-Red Vinyl Lever Handle */}
        <rect x="64" y="18" width="96" height="12" rx="6" fill="#C9332B" stroke="#F6C8C4" strokeWidth="1.1" />
        <circle cx="100" cy="105" r="14" fill="#181512" stroke={accent} strokeWidth="1.4" />
      </svg>
    );
  }

  // housing / rear drive end
  const fins = Array.from({ length: 12 }, (_, i) => i * 30);
  const gid = `${uid}-hsg`;
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
      <defs>
        <radialGradient id={gid} cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor={accent} stopOpacity="1" />
          <stop offset="52%" stopColor={color} stopOpacity="1" />
          <stop offset="100%" stopColor="#191613" stopOpacity="1" />
        </radialGradient>
      </defs>
      {fins.map((deg) => (
        <rect
          key={deg}
          x="96"
          y="10"
          width="8"
          height="24"
          rx="2"
          fill={color}
          stroke={accent}
          strokeWidth="0.7"
          transform={`rotate(${deg} 100 100)`}
        />
      ))}
      <circle cx="100" cy="100" r="74" fill={`url(#${gid})`} stroke={stroke} strokeWidth={strokeW} />
      <circle cx="100" cy="100" r="54" fill="#23201C" stroke={accent} strokeWidth="1.3" />
      <circle cx="100" cy="100" r="26" fill={accent} fillOpacity="0.92" stroke="#1D1B18" strokeWidth="1.5" />
      <circle cx="100" cy="100" r="10" fill="#1D1B18" />
    </svg>
  );
}

/* Compact 3D Extruded Mini Preview for Square Part Family Cards */
export function PartMini3D({ shape = 'bearing', color = '#B8956E', accent = '#F2E6D8', size = 104, active = false }) {
  return (
    <div
      className="relative flex items-center justify-center"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        perspective: '520px',
      }}
    >
      <div
        className="relative transition-transform duration-300 group-hover:scale-110"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          transformStyle: 'preserve-3d',
          transform: `rotateX(36deg) rotateZ(-18deg) ${active ? 'scale(1.06)' : ''}`,
          filter: active
            ? 'drop-shadow(0 10px 18px rgba(216,178,132,0.55))'
            : 'drop-shadow(0 10px 16px rgba(0,0,0,0.45))',
        }}
      >
        {/* Depth extrusion back slice */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: 'translateZ(-10px)',
            opacity: 0.45,
            filter: 'brightness(0.45)',
            pointerEvents: 'none',
          }}
        >
          <PartSVG shape={shape} color={color} accent={accent} active={false} size={size} />
        </div>
        {/* Mid extrusion slice */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transform: 'translateZ(-5px)',
            opacity: 0.72,
            filter: 'brightness(0.7)',
            pointerEvents: 'none',
          }}
        >
          <PartSVG shape={shape} color={color} accent={accent} active={false} size={size} />
        </div>
        {/* Front illuminated face */}
        <div style={{ position: 'absolute', inset: 0, transform: 'translateZ(0px)' }}>
          <PartSVG shape={shape} color={color} accent={accent} active={active} size={size} />
        </div>
      </div>
    </div>
  );
}

export default function PartsBreakdown3D({
  compact = false,
  autoPlayInitial = true,
  initialAssembly = 'pump',
  customAssembly = null,
  onSelectPartAction,
  actionLabel = 'Source this Part',
  showControls = true,
  showBOM = false,
  theme = 'dark',
}) {
  const [assemblyId, setAssemblyId] = useState(initialAssembly);
  const assembly = customAssembly || ASSEMBLIES[assemblyId] || ASSEMBLIES.pump;

  const [explode, setExplode] = useState(assembly.defaultExplode);
  const [rot, setRot] = useState({ x: 64, y: -28 });
  const [autoRotate, setAutoRotate] = useState(autoPlayInitial);
  const [selectedId, setSelectedId] = useState(assembly.parts[Math.min(3, assembly.parts.length - 1)]?.id || assembly.parts[0].id);
  const [hoveredId, setHoveredId] = useState(null);
  const [viewMode, setViewMode] = useState('assembly'); // 'assembly' | 'single'

  const dragging = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });
  const rafRef = useRef(null);

  useEffect(() => {
    const asm = customAssembly || ASSEMBLIES[assemblyId];
    if (asm) {
      setSelectedId(asm.parts[Math.min(2, asm.parts.length - 1)]?.id || asm.parts[0].id);
      setExplode(asm.defaultExplode ?? 72);
    }
  }, [assemblyId, customAssembly]);

  useEffect(() => {
    if (!autoRotate) return;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!dragging.current) {
        setRot((prev) => ({
          x: 56 + Math.sin(now * 0.0007) * 5,
          y: prev.y + dt * 16,
        }));
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [autoRotate]);

  const onPointerDown = useCallback((e) => {
    dragging.current = true;
    lastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    const dx = e.clientX - lastPos.current.x;
    const dy = e.clientY - lastPos.current.y;
    lastPos.current = { x: e.clientX, y: e.clientY };
    setRot((prev) => ({
      x: Math.max(18, Math.min(82, prev.x - dy * 0.4)),
      y: prev.y + dx * 0.55,
    }));
  }, []);

  const onPointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  const activePart = assembly.parts.find((p) => p.id === (hoveredId || selectedId)) || assembly.parts[0];
  const spread = compact ? 40 : 58;
  const partSize = viewMode === 'single' ? (compact ? 186 : 226) : (compact ? 124 : 154);
  const isDark = theme === 'dark';

  const stage = (
    <div
      className={`relative select-none overflow-hidden ${
        compact
          ? 'rounded-[26px] h-[380px] sm:h-[420px]'
          : 'rounded-[28px] h-[500px] sm:h-[580px]'
      } ${
        isDark
          ? 'luxury-dark-glass text-[#F6F3EE]'
          : 'luxury-glass-strong text-[#1D1B18]'
      }`}
    >
      {/* Subtle blueprint grid backdrop */}
      <div
        className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(216,203,184,0.5) 1px, transparent 1px)'
            : 'radial-gradient(rgba(29,27,24,0.28) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />
      {/* Warm bronze spotlight glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(50% 45% at 50% 46%, rgba(196,152,102,0.22) 0%, transparent 72%)',
        }}
      />

      {/* Top HUD Bar — clean single row, zero wrapping */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 sm:px-5 pt-4">
        <span className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-[0.14em] uppercase border whitespace-nowrap truncate max-w-[52%] ${
          isDark ? 'border-white/15 bg-white/8 text-[#D8CBB8]' : 'border-[#1D1B18]/12 bg-white/70 text-[#7D5A3B]'
        }`}>
          3D CAD · {assembly.code}
        </span>

        {showControls && (
          <div className="flex items-center gap-1.5 shrink-0">
            <div className={`flex items-center rounded-full p-0.5 border text-[10px] font-bold whitespace-nowrap ${
              isDark ? 'border-white/15 bg-white/6' : 'border-[#1D1B18]/12 bg-white/65'
            }`}>
              <button
                onClick={() => setViewMode('assembly')}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap ${
                  viewMode === 'assembly' ? 'bg-[#C7A27C] text-[#1D1B18]' : isDark ? 'text-[#B9AA96] hover:text-white' : 'text-[#5C5246]'
                }`}
              >
                Assembly
              </button>
              <button
                onClick={() => setViewMode('single')}
                className={`px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap ${
                  viewMode === 'single' ? 'bg-[#C7A27C] text-[#1D1B18]' : isDark ? 'text-[#B9AA96] hover:text-white' : 'text-[#5C5246]'
                }`}
              >
                Single Part
              </button>
            </div>
            <button
              onClick={() => setAutoRotate((v) => !v)}
              title={autoRotate ? 'Pause auto-orbit' : 'Auto-orbit'}
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition cursor-pointer shrink-0 ${
                isDark
                  ? 'border-white/15 bg-white/8 text-[#F6F3EE] hover:bg-white/16'
                  : 'border-[#1D1B18]/12 bg-white/75 text-[#1D1B18] hover:bg-white'
              }`}
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
            </button>
            <button
              onClick={() => {
                setRot({ x: 64, y: -28 });
                setExplode(assembly.defaultExplode);
                setViewMode('assembly');
              }}
              title="Reset view"
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition cursor-pointer shrink-0 ${
                isDark
                  ? 'border-white/15 bg-white/8 text-[#F6F3EE] hover:bg-white/16'
                  : 'border-[#1D1B18]/12 bg-white/75 text-[#1D1B18] hover:bg-white'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Interactive 3D Viewport — positioned in safe middle band so layers never hit HUD */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="absolute inset-x-0 top-12 bottom-24 flex items-center justify-center cursor-grab active:cursor-grabbing"
        style={{ perspective: '1400px', touchAction: 'none' }}
      >
        <div
          className="relative"
          style={{
            width: `${partSize}px`,
            height: `${partSize}px`,
            transformStyle: 'preserve-3d',
            transform: `rotateX(${rot.x}deg) rotateZ(${rot.y}deg)`,
            transition: dragging.current ? 'none' : 'transform 0.08s linear',
          }}
        >
          {/* Axial Centerline */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: '2px',
              height: `${Math.max(120, (assembly.parts.length - 1) * spread * (explode / 100) + 90)}px`,
              marginLeft: '-1px',
              marginTop: `${-Math.max(120, (assembly.parts.length - 1) * spread * (explode / 100) + 90) / 2}px`,
              transform: 'rotateX(90deg)',
              background: 'repeating-linear-gradient(180deg, rgba(216,203,184,0.75) 0 6px, transparent 6px 12px)',
              pointerEvents: 'none',
            }}
          />

          {/* Exploded 3D Part Layers (extruded thickness via stacked slices) */}
          {(viewMode === 'single' ? [activePart] : assembly.parts).map((part, idx) => {
            const isSelected = part.id === selectedId;
            const isHovered = part.id === hoveredId;
            const active = viewMode === 'single' ? true : (isSelected || isHovered);
            const zOffset = viewMode === 'single'
              ? 0
              : part.zBase * spread * (explode / 100) + (active ? (part.zBase >= 0 ? 8 : -8) : 0);
            const sliceDepth = viewMode === 'single' ? 20 : 12;
            const onRight = idx % 2 === 0;

            return (
              <div
                key={part.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(part.id);
                }}
                onMouseEnter={() => setHoveredId(part.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  transformStyle: 'preserve-3d',
                  transform: `translateZ(${zOffset}px) scale(${active ? 1.07 : 1})`,
                  transition: 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), filter 0.25s ease',
                  cursor: 'pointer',
                  filter: active
                    ? 'drop-shadow(0 0 18px rgba(216,178,132,0.72))'
                    : 'drop-shadow(0 10px 16px rgba(0,0,0,0.4))',
                }}
              >
                {/* Solid extruded side slices */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    transform: `translateZ(${-sliceDepth}px)`,
                    opacity: 0.42,
                    filter: 'brightness(0.42)',
                    pointerEvents: 'none',
                  }}
                >
                  <PartSVG shape={part.shape} color={part.color} accent={part.accent} active={false} size={partSize} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    transform: `translateZ(${-sliceDepth * 0.66}px)`,
                    opacity: 0.62,
                    filter: 'brightness(0.62)',
                    pointerEvents: 'none',
                  }}
                >
                  <PartSVG shape={part.shape} color={part.color} accent={part.accent} active={false} size={partSize} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    transform: `translateZ(${-sliceDepth * 0.33}px)`,
                    opacity: 0.82,
                    filter: 'brightness(0.8)',
                    pointerEvents: 'none',
                  }}
                >
                  <PartSVG shape={part.shape} color={part.color} accent={part.accent} active={false} size={partSize} />
                </div>

                {/* Front illuminated face */}
                <div style={{ position: 'absolute', inset: 0, transform: 'translateZ(0px)' }}>
                  <PartSVG shape={part.shape} color={part.color} accent={part.accent} active={active} size={partSize} />
                </div>

                {/* Alternating CAD Leader Index Callout */}
                <div
                  style={{
                    position: 'absolute',
                    top: '48%',
                    [onRight ? 'right' : 'left']: '-38px',
                    transform: `translateY(-50%) translateZ(4px) rotateZ(${-rot.y}deg) rotateX(${-rot.x}deg)`,
                    pointerEvents: 'none',
                  }}
                >
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider border backdrop-blur-md transition whitespace-nowrap ${
                      active
                        ? 'bg-[#D8CBB8] text-[#1D1B18] border-white shadow-lg scale-110'
                        : 'bg-[#1D1B18]/85 text-[#F6F3EE] border-white/25'
                    }`}
                  >
                    {part.num}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Floating Glass Controls & Selected Part Pill */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 pointer-events-none">
        {/* Selected part quick readout */}
        <div className={`pointer-events-auto rounded-2xl px-3.5 py-2.5 border backdrop-blur-xl max-w-[300px] ${
          isDark
            ? 'bg-[#1D1B18]/82 border-white/15 text-[#F6F3EE]'
            : 'bg-white/88 border-[#1D1B18]/10 text-[#1D1B18]'
        }`}>
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#C7A27C] truncate">
              Part {activePart.num} · {activePart.mpn}
            </span>
            <span className="text-[9.5px] font-bold tabular-nums text-emerald-400 whitespace-nowrap shrink-0">
              {activePart.match}% match
            </span>
          </div>
          <div className="text-xs sm:text-sm font-bold leading-snug mt-0.5 truncate">{activePart.name}</div>
          <div className={`text-[10px] mt-0.5 truncate ${isDark ? 'text-[#B9AA96]' : 'text-[#6E6254]'}`}>
            {activePart.material} · {activePart.dims}
          </div>
        </div>

        {/* Explode Slider */}
        {showControls && (
          <div className={`pointer-events-auto rounded-2xl px-3.5 py-2.5 border backdrop-blur-xl flex flex-col gap-1.5 min-w-[200px] ${
            isDark
              ? 'bg-[#1D1B18]/72 border-white/15 text-[#F6F3EE]'
              : 'bg-white/82 border-[#1D1B18]/10 text-[#1D1B18]'
          }`}>
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-[#C7A27C]" /> Explode
              </span>
              <span className="tabular-nums text-[#C7A27C]">{explode}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={explode}
              onChange={(e) => setExplode(Number(e.target.value))}
              className="w-full h-1.5 rounded-full accent-[#C7A27C] cursor-pointer"
            />
            <div className="flex items-center justify-between gap-1 text-[9px] font-bold">
              {[{ l: 'Assembled', v: 0 }, { l: 'Half', v: 50 }, { l: 'Full', v: 100 }].map((p) => (
                <button
                  key={p.l}
                  onClick={() => setExplode(p.v)}
                  className={`px-2 py-0.5 rounded-full transition cursor-pointer ${
                    explode === p.v
                      ? 'bg-[#C7A27C] text-[#1D1B18]'
                      : isDark
                      ? 'text-[#B9AA96] hover:bg-white/10'
                      : 'text-[#6E6254] hover:bg-[#1D1B18]/8'
                  }`}
                >
                  {p.l}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (!showBOM) {
    return stage;
  }

  return (
    <div className="space-y-5">
      {/* Assembly Switcher (hidden when rendering a custom SKU from the 100k+ catalog) */}
      {!customAssembly && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {Object.values(ASSEMBLIES).map((asm) => {
              const active = asm.id === assemblyId;
              return (
                <button
                  key={asm.id}
                  onClick={() => setAssemblyId(asm.id)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                    active
                      ? 'bg-[#24211D] text-[#F6F3EE] shadow-md'
                      : 'luxury-nav-pill text-[#3F3931] hover:bg-white/80'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 text-[#C7A27C]" />
                  {asm.name}
                </button>
              );
            })}
          </div>
          <div className="text-xs text-[#6E6254]">{assembly.subtitle}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: 3D Stage */}
        <div className="lg:col-span-7">{stage}</div>

        {/* Right: Interactive BOM & Spec Inspector */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Selected Component Detailed Glass Card */}
          <div className="luxury-glass-strong rounded-[26px] p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D5A3B]">
                  <Sparkles className="w-3 h-3" /> Selected Component · {activePart.num}
                </div>
                <h3 className="text-xl font-bold text-[#1D1B18] mt-1">{activePart.name}</h3>
                <div className="text-xs text-[#6E6254] mt-0.5">{activePart.category} · MPN <span className="font-bold text-[#1D1B18]">{activePart.mpn}</span></div>
              </div>
              <div className="px-3 py-1.5 rounded-full bg-[#24211D] text-[#F6F3EE] text-[11px] font-bold tabular-nums shrink-0">
                {activePart.match}% Match
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/65 border border-[#1D1B18]/8 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Material</div>
                <div className="font-bold text-[#1D1B18] mt-0.5">{activePart.material}</div>
              </div>
              <div className="rounded-xl bg-white/65 border border-[#1D1B18]/8 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Dimensions</div>
                <div className="font-bold text-[#1D1B18] mt-0.5">{activePart.dims}</div>
              </div>
              <div className="rounded-xl bg-white/65 border border-[#1D1B18]/8 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Tolerance / Spec</div>
                <div className="font-bold text-[#1D1B18] mt-0.5">{activePart.tolerance}</div>
              </div>
              <div className="rounded-xl bg-white/65 border border-[#1D1B18]/8 p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#7E7366]">Unit Weight</div>
                <div className="font-bold text-[#1D1B18] mt-0.5 tabular-nums">{activePart.weight}</div>
              </div>
            </div>

            <div className="rounded-xl bg-[#24211D]/5 border border-[#1D1B18]/8 p-3 flex items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 font-bold text-[#1D1B18] truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#7D5A3B] shrink-0" />
                  <span className="truncate">{activePart.supplier}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[#6E6254]">
                  <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {activePart.distance}</span>
                  <span className="flex items-center gap-1 text-emerald-700 font-bold"><CheckCircle2 className="w-3 h-3" /> {activePart.stock}</span>
                </div>
              </div>
              <button
                onClick={() => onSelectPartAction?.(activePart, assembly)}
                className="luxury-dark-glass px-3.5 py-2 rounded-full text-[11px] font-bold flex items-center gap-1.5 shrink-0 hover:scale-[1.03] transition cursor-pointer"
              >
                {actionLabel} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive Bill of Materials (BOM) List */}
          <div className="luxury-glass rounded-[26px] p-4 flex-1 flex flex-col gap-1.5 max-h-[268px] overflow-y-auto">
            <div className="px-2 pb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em] text-[#6E6254]">
              <span className="flex items-center gap-1.5"><Wrench className="w-3 h-3 text-[#7D5A3B]" /> Bill of Materials ({assembly.parts.length})</span>
              <span>Click to isolate</span>
            </div>
            {assembly.parts.map((p) => {
              const active = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  onMouseEnter={() => setHoveredId(p.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`w-full text-left px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 transition cursor-pointer border ${
                    active
                      ? 'bg-[#24211D] text-[#F6F3EE] border-white/15 shadow-md'
                      : 'bg-white/55 hover:bg-white/90 text-[#1D1B18] border-[#1D1B18]/6'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      active ? 'bg-[#C7A27C] text-[#1D1B18]' : 'bg-[#1D1B18]/10 text-[#1D1B18]'
                    }`}>
                      {p.num}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.name}</div>
                      <div className={`text-[10px] truncate ${active ? 'text-[#C7B8A5]' : 'text-[#6E6254]'}`}>
                        {p.mpn} · {p.stock}
                      </div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold tabular-nums shrink-0 ${active ? 'text-[#D8CBB8]' : 'text-[#7D5A3B]'}`}>
                    {p.match}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
