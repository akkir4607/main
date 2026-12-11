import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './Preview.css';
import ImgWin from '../images/2010.jpg';
import ImgHack from '../images/2009.jpg';

const BOARDS = [
  { title: 'Hi, I’m Mohit', sub: 'Coding since the age of 15', body: 'Started with HTML and CSS, then moved into DBMS, AI/ML, Python, React and Rust.', route: '/about' },
  { title: 'SARA', sub: 'Speech recognition and response system', body: 'AI, NLP, Python', route: '/sara' },
  { title: 'Phishing Link Detector', sub: 'Design and development', body: 'Security, ML, Web', route: '/phish' },
  { title: '1st place, Innoverse’36', sub: 'SGT University, 36 hours', body: 'Team Lead, Byte Wizards', img: ImgWin, route: '/about' },
  { title: 'AirGuard', sub: 'IoT and embedded systems', body: 'IoT, C++, Sensors', route: '/airguard' },
  { title: 'MGShare', sub: 'Networking and file sharing', body: 'Network, P2P, Java', route: '/mgshare' },
  { title: 'LinkBit', sub: 'Real-time chat platform', body: 'Chat, Networking, React', route: '/z' },
  { title: 'HackCraft 3.0', sub: 'Hackathon Coordinator', body: 'Event logistics and team communication', img: ImgHack, route: '/about' },
  { title: 'Get in touch', sub: 'End of the road', body: 'Let’s build something together.', route: '/contact' },
];

const rand = (a, b) => a + Math.random() * (b - a);

function buildWorld(scene, envMap) {
  const mats = {};
  const mat = (c) => (mats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const add = (geo, m, x, y, z, parent = scene) => {
    const o = new THREE.Mesh(geo, typeof m === 'object' ? m : mat(m));
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const box = (w, h, d, c, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, p);
  const cyl = (a, b, h, c, x, y, z, p) => add(new THREE.CylinderGeometry(a, b, h, 14), c, x, y, z, p);
  const ball = (r, c, x, y, z, p) => add(new THREE.SphereGeometry(r, 16, 12), c, x, y, z, p);

  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.redraw = () => { draw(g, w, h); t.needsUpdate = true; };
    t.redraw();
    document.fonts?.load('800 80px Overpass').then(t.redraw);
    return t;
  };
  const speckle = (base, n) => (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.07)`;
      g.fillRect(rand(0, w), rand(0, h), 2, 2);
    }
  };
  const flat = (w, d, tex, x, y, z) => {
    const o = add(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.9 }), x, y, z);
    o.rotation.x = -Math.PI / 2;
    o.castShadow = false;
  };
  const tiled = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };

  const colliders = [];
  const crowd = [];
  const updates = [];
  const collide = (x, z, r) => colliders.push({ p: new THREE.Vector3(x, 0, z), r });

  // Ground, road, pavements
  flat(500, 600, tiled(canvasTex(256, 256, speckle('#4f7a32', 5000)), 60, 70), 0, -0.02, -110);
  flat(12, 340, tiled(canvasTex(256, 512, (g, w, h) => {
    speckle('#3a3c3f', 6000)(g, w, h);
    g.fillStyle = '#e9e9e4'; g.fillRect(8, 0, 6, h); g.fillRect(w - 14, 0, 6, h);
    g.fillStyle = '#f2b632'; g.fillRect(w / 2 - 4, 0, 8, h * 0.55);
  }), 1, 30), 0, 0.01, -110);
  const paving = tiled(canvasTex(128, 128, (g, w, h) => {
    speckle('#aaa59b', 900)(g, w, h);
    g.strokeStyle = '#85817a'; g.strokeRect(0, 0, w, h);
  }), 3, 170);
  flat(4, 340, paving, -8, 0.02, -110);
  flat(11, 340, paving, 12.5, 0.02, -110);

  // Wind-blown grass
  const wind = { value: 0 };
  const blade = new THREE.PlaneGeometry(0.09, 0.45, 1, 3).translate(0, 0.22, 0);
  const bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setX(i, bp.getX(i) * (1 - bp.getY(i) * 2));
  blade.computeVertexNormals();
  const grassMat = new THREE.MeshLambertMaterial({ color: 0x78a843, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x += sin(uTime*2.0 + instanceMatrix[3].x + instanceMatrix[3].z*0.7)*position.y*position.y*0.7;');
  };
  const grass = new THREE.InstancedMesh(blade, grassMat, window.matchMedia('(pointer: coarse)').matches ? 14000 : 45000);
  const d = new THREE.Object3D();
  for (let i = 0; i < grass.count; i++) {
    d.position.set(rand(-45, -10.2), 0, rand(-250, 25));
    d.rotation.y = rand(0, Math.PI);
    d.scale.setScalar(rand(0.6, 1.3));
    d.updateMatrix();
    grass.setMatrixAt(i, d.matrix);
  }
  scene.add(grass);

  // Trees
  const leaf = new THREE.IcosahedronGeometry(1.4, 3);
  const lp = leaf.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < lp.count; i++) {
    v.fromBufferAttribute(lp, i);
    v.multiplyScalar(1 + 0.22 * Math.sin(5 * v.x) * Math.sin(4 * v.y) * Math.sin(6 * v.z));
    lp.setXYZ(i, v.x, v.y, v.z);
  }
  leaf.computeVertexNormals();
  const N = 150;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.35, 3, 8), mat(0x5b4030), N);
  const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: 1 }), N * 4);
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const x = i % 5 ? rand(-48, -16) : rand(27.5, 33);
    let z = rand(-260, 25);
    if (Math.abs(z + 60) < 9 || Math.abs(z + 160) < 9) z += 20;
    d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.position.set(x, 1.5, z); d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    collide(x, z, 0.5);
    for (let j = 0; j < 4; j++) {
      d.position.set(x + rand(-1, 1), 3.4 + rand(-0.3, 1.5), z + rand(-1, 1));
      d.rotation.set(rand(0, 3), rand(0, 3), 0); d.scale.setScalar(rand(0.7, 1.15)); d.updateMatrix();
      leaves.setMatrixAt(i * 4 + j, d.matrix);
      leaves.setColorAt(i * 4 + j, col.setHSL(rand(0.22, 0.31), 0.5, rand(0.2, 0.32)));
    }
  }
  trunks.castShadow = leaves.castShadow = leaves.receiveShadow = true;
  scene.add(trunks, leaves);

  // People
  const person = (shirt, x, z, act, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); crowd.push(g);
    const skin = [0xc68e6b, 0x8d5a3b, 0xe0ac84][Math.abs(Math.round(x + z)) % 3];
    const capsule = (r, l, c, px, py, p) => add(new THREE.CapsuleGeometry(r, l, 4, 10), c, px, py, 0, p);
    const limb = (px, py, c) => {
      const j = new THREE.Group(); j.position.set(px, py, 0); g.add(j);
      capsule(0.1, 0.6, c, 0, -0.4, j);
      ball(0.11, py > 1 ? skin : 0x1a1a1a, 0, -0.8, py > 1 ? 0 : 0.07, j);
      return j;
    };
    const legs = [limb(-0.14, 0.9, 0x2b3445), limb(0.14, 0.9, 0x2b3445)];
    const arms = [limb(-0.38, 1.5, shirt), limb(0.38, 1.5, shirt)];
    capsule(0.25, 0.4, shirt, 0, 1.22, g);
    ball(0.2, skin, 0, 1.84, 0, g);
    ball(0.21, 0x241a14, 0, 1.9, -0.05, g);
    if (act === 'sweep') {
      cyl(0.03, 0.03, 1.4, 0x8a6a45, 0, 0.7, 0.6, g).rotation.x = -0.6;
      box(0.5, 0.15, 0.2, 0xc9a24b, 0, 0.1, 1, g);
    }
    if (act === 'work') box(1.1, 0.9, 0.5, 0x8b5e3c, 0, 0.45, 0.8, g);
    if (act === 'sit') { g.position.y = -0.25; legs.forEach((l) => (l.rotation.x = -1.5)); }
    colliders.push({ p: g.position, r: 0.5 });
    updates.push((t) => {
      const s = Math.sin(t * (act === 'walk' ? 5 : 3) + z);
      if (act === 'walk') {
        legs[0].rotation.x = arms[1].rotation.x = s * 0.55;
        legs[1].rotation.x = arms[0].rotation.x = -s * 0.55;
        g.position.z = z + Math.sin(t * 0.18 + x + z) * 8;
        g.rotation.y = Math.cos(t * 0.18 + x + z) > 0 ? 0 : Math.PI;
      } else if (act === 'sweep') {
        arms.forEach((a) => (a.rotation.x = -0.7 + s * 0.25));
        g.rotation.y = ry + s * 0.3;
      } else if (act === 'work') {
        arms[0].rotation.x = -0.9;
        arms[1].rotation.x = -0.9 - Math.abs(Math.sin(t * 5)) * 0.9;
      } else if (act === 'wave') {
        arms[1].rotation.z = 2.5 + s * 0.35;
      } else arms.forEach((a) => (a.rotation.x = -0.5 + s * 0.05));
    });
  };

  // Shops with shopkeepers
  const names = ['Chai Point', 'Bakery', 'Book House', 'Cycle Repair', 'Fresh Fruits', 'Code Café'];
  const walls = [0xe8e6e1, 0x414b57, 0xa9744f, 0xc3ccd3];
  const glow = new THREE.MeshStandardMaterial({ color: 0x33414d, emissive: 0xffb35c, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.2 });
  const brick = walls.map((c) => {
    const t = tiled(canvasTex(256, 256, (g) => {
      g.fillStyle = `#${c.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 3;
      for (let n = 0; n < 8; n++) g.strokeRect((n % 4) * 64, n < 4 ? 0 : 128, 64, 128);
    }), 4, 3);
    return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, roughness: 0.9 });
  });
  for (let i = 0; i < 13; i++) {
    const z = 4 - i * 20;
    const h = 7 + (i % 3) * 2.5;
    box(8, h, 15, brick[i % 4], 22, h / 2, z);
    box(8.5, 0.4, 15.5, 0x6d5a4c, 22, h + 0.2, z);
    box(0.1, 2.6, 8, glow, 17.95, 1.5, z);
    for (let y = 5.3; y < h - 0.8; y += 2.5)
      for (let k = -5; k <= 5; k += 3.3) box(0.15, 1.5, 1.6, glow, 17.95, y, z + k);
    for (let k = 0; k < 12; k++)
      box(2, 0.1, 0.85, k % 2 ? 0xf4f1ea : [0xb3382c, 0x1f6f5c, 0x28507d][i % 3], 17.1, 3.15, z - 4.7 + k * 0.85).rotation.z = 0.3;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(700, 120, (g) => {
      g.fillStyle = '#1d2430'; g.fillRect(0, 0, 700, 120);
      g.fillStyle = '#ffd27a'; g.font = '800 68px Overpass, sans-serif'; g.textAlign = 'center';
      g.fillText(names[i % 6], 350, 84);
    }) }));
    sign.position.set(17.9, 4.2, z); sign.rotation.y = -Math.PI / 2; scene.add(sign);
    box(1, 1, 4, 0x8b5e3c, 16.4, 0.5, z);
    for (let k = -1.5; k <= 1.5; k += 0.5) ball(0.2, k % 1 ? 0xe8842c : 0xc83b2f, 16.3, 1.15, z + k);
    person(0xf0e6d2, 17.3, z, i % 2 ? 'wave' : 'work', -Math.PI / 2);
    person([0x2f6690, 0xb84a39, 0x3a7d44][i % 3], 12 + (i % 2), z - 8, 'walk');
    if (i % 3 === 0) person(0xe39b2d, 9, z + 7, 'sweep', 1.5);
  }

  // Park: fountains, benches, lamps
  [-60, -160].forEach((z) => {
    cyl(4, 4.2, 0.7, 0xb8b2a6, -22, 0.35, z);
    cyl(3.6, 3.6, 0.1, 0x4ea3c4, -22, 0.72, z);
    cyl(0.4, 0.6, 2.4, 0xb8b2a6, -22, 1.5, z);
    collide(-22, z, 4.2);
    const drops = Array.from({ length: 80 }, () => ball(0.07, 0xcdeeff, -22, 3, z));
    drops.forEach((o) => (o.userData.live = true));
    updates.push((t) => drops.forEach((o, i) => {
      const k = (t * 0.8 + i / 80) % 1;
      const a = i * 2.4;
      o.position.set(-22 + Math.cos(a) * k * 2.8, 2.7 + k * 4 - k * k * 6, z + Math.sin(a) * k * 2.8);
    }));
    [-6.5, 6.5].forEach((o) => {
      box(3, 0.15, 0.8, 0x7a4e2d, -22, 0.55, z + o);
      box(3, 0.8, 0.12, 0x7a4e2d, -22, 1.05, z + o + Math.sign(o) * 0.4);
      person(0x6a4c93, -22.6, z + o, 'sit', o > 0 ? Math.PI : 0);
    });
    person(0x3a7d44, -15, z + 10, 'work', 1);
    person(0xd1495b, -14, z - 6, 'walk');
  });
  for (let z = 10; z > -250; z -= 22) {
    cyl(0.08, 0.12, 5, 0x2a2f36, -6.8, 2.5, z);
    ball(0.28, glow, -6.8, 5.1, z);
    collide(-6.8, z, 0.3);
  }

  // Billboards
  const boards = BOARDS.map((b, i) => {
    const side = i % 2 ? 1 : -1;
    const z = -16 - i * 24;
    const group = new THREE.Group();
    group.position.set(side * 11, 0, z); group.rotation.y = -side * 0.45; scene.add(group);
    let photo;
    const tex = canvasTex(1024, 576, (g, w, h) => {
      g.fillStyle = '#0d4a3a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40);
      const tw = b.img ? 480 : 900;
      if (photo) {
        const s = Math.max(420 / photo.width, 480 / photo.height);
        g.drawImage(photo, (photo.width - 420 / s) / 2, (photo.height - 480 / s) / 2, 420 / s, 480 / s, 560, 48, 420, 480);
      }
      let y = 140;
      const write = (text, size, weight, color) => {
        g.fillStyle = color; g.font = `${weight} ${size}px Overpass, sans-serif`;
        let line = '';
        text.split(' ').forEach((word) => {
          if (line && g.measureText(`${line} ${word}`).width > tw) { g.fillText(line, 60, y); y += size * 1.15; line = word; }
          else line = line ? `${line} ${word}` : word;
        });
        g.fillText(line, 60, y); y += size * 1.5;
      };
      write(b.title, 76, 800, '#fff');
      write(b.sub, 38, 600, '#ffc247');
      write(b.body, 36, 400, '#e4f0eb');
    });
    if (b.img) { const im = new Image(); im.onload = () => { photo = im; tex.redraw(); }; im.src = b.img; }
    box(9, 5.2, 0.25, 0x20262c, 0, 5, 0, group);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 4.9), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(0, 5, 0.14); group.add(face);
    [-3, 3].forEach((x) => {
      cyl(0.16, 0.16, 2.5, 0x454d55, x, 1.2, 0, group);
      const p = new THREE.Vector3(x, 0, 0).applyAxisAngle(group.up, group.rotation.y).add(group.position);
      collide(p.x, p.z, 0.35);
    });
    return { ...b, pos: group.position };
  });

  const puff = canvasTex(128, 128, (g) => {
    const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,238,226,0.8)'); fade.addColorStop(1, 'rgba(255,238,226,0)');
    g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  });
  const cloudMat = new THREE.SpriteMaterial({ map: puff, depthWrite: false, fog: false, opacity: 0.6 });
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    const start = rand(-300, 300);
    cloud.position.set(start, rand(70, 120), rand(-480, 150));
    for (let j = 0; j < 8; j++) {
      const puffball = new THREE.Sprite(cloudMat);
      puffball.position.set(rand(-24, 24), rand(-4, 5), rand(-8, 8));
      puffball.scale.set(rand(20, 42), rand(10, 19), 1);
      cloud.add(puffball);
    }
    scene.add(cloud);
    updates.push((t) => (cloud.position.x = ((start + t * 1.5 + 900) % 600) - 300));
  }
  const towers = ['#8fb3cc', '#6f8fa6', '#b9c6cf', '#4d6b7a'].map((tint) => {
    const t = canvasTex(128, 256, (g) => {
      g.fillStyle = tint; g.fillRect(0, 0, 128, 256);
      for (let y = 4; y < 256; y += 16)
        for (let x = 4; x < 128; x += 21) {
          g.fillStyle = Math.random() < 0.2 ? '#ffd99a' : 'rgba(10,20,35,0.45)';
          g.fillRect(x, y, 18, 12);
        }
    });
    return new THREE.MeshStandardMaterial({ map: tiled(t, 2, 3), metalness: 0.65, roughness: 0.15, envMap });
  });
  for (let i = 0; i < 30; i++) {
    const h = rand(22, 55), w = rand(9, 14);
    const x = i % 2 ? rand(42, 62) : -rand(60, 85), z = 30 - Math.floor(i / 2) * 22;
    box(w, h, w, towers[i % 4], x, h / 2, z);
    box(w * 0.7, 2.5, w * 0.7, 0x2f3640, x, h + 1.2, z);
  }
  for (let i = 0; i < 14; i++) {
    const bird = new THREE.Group(); scene.add(bird);
    const wings = [-0.4, 0.4].map((x) => box(0.8, 0.04, 0.24, 0x26262b, x, 0, 0, bird));
    updates.push((t) => {
      const a = t * 0.25 + i * 0.45;
      bird.position.set(-20 + Math.cos(a) * (18 + i), 18 + (i % 5), -80 + Math.sin(a) * (30 + i));
      bird.rotation.y = -a;
      wings[0].rotation.z = Math.sin(t * 8 + i) * 0.5;
      wings[1].rotation.z = -wings[0].rotation.z;
    });
  }
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial(), 1800);
  for (let i = 0; i < flowers.count; i++) {
    d.position.set(rand(-15, -10.4), rand(0.2, 0.4), rand(-240, 20));
    d.scale.setScalar(rand(0.6, 1.2)); d.updateMatrix();
    flowers.setMatrixAt(i, d.matrix);
    flowers.setColorAt(i, col.setHSL([0, 0.13, 0.8, 0.92][i % 4], 0.8, 0.6));
  }
  scene.add(flowers);
  updates.push((t) => (wind.value = t));
  // Merge static meshes so the browser has far fewer objects to draw
  const batches = new Map();
  scene.children
    .filter((o) => o.isMesh && !o.isInstancedMesh && o.castShadow && !o.userData.live && o.material.isMeshStandardMaterial)
    .forEach((o) => {
      o.updateMatrix();
      const key = `${o.material.uuid}:${Math.round(o.position.z / 80)}`;
      if (!batches.has(key)) batches.set(key, { m: o.material, list: [] });
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      batches.get(key).list.push(geo.applyMatrix4(o.matrix));
      o.geometry.dispose();
      scene.remove(o);
    });
  batches.forEach(({ m, list }) => {
    const o = new THREE.Mesh(mergeGeometries(list), m);
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
    list.forEach((geo) => geo.dispose());
  });

  return { colliders, updates, boards, crowd };
}

function buildCar(scene, color = 0xc1121f) {
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.75, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glass = std({ color: 0x0b141d, metalness: 0.95, roughness: 0.03 });
  const black = std({ color: 0x0d0e10, roughness: 0.7 });
  const alloy = std({ color: 0xcfd3d8, metalness: 1, roughness: 0.22 });
  const led = (c, i) => std({ color: c, emissive: c, emissiveIntensity: i });
  const head = led(0xeaf6ff, 3), tail = led(0xd0000f, 1.2);
  const add = (geo, m, x = 0, y = 0, z = 0, p = body) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o;
  };
  const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
  const extrude = (shape, width, m) => add(new THREE.ExtrudeGeometry(shape,
    { depth: width, bevelSize: 0.07, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 24 })
    .rotateY(-Math.PI / 2).translate(width / 2, 0, 0), m);

  const side = new THREE.Shape();
  side.moveTo(-2.25, 0.46);
  side.absarc(-1.4, 0.46, 0.58, Math.PI, 0, true);
  side.lineTo(0.87, 0.46);
  side.absarc(1.45, 0.46, 0.58, Math.PI, 0, true);
  side.lineTo(2.28, 0.46);
  side.quadraticCurveTo(2.48, 0.7, 2.22, 0.88);
  side.quadraticCurveTo(1.7, 1.08, 0.9, 1.15);
  side.lineTo(-1.9, 1.22);
  side.quadraticCurveTo(-2.4, 1.15, -2.25, 0.46);
  extrude(side, 1.85, paint);
  const top = new THREE.Shape();
  top.moveTo(-1.65, 1.2);
  top.quadraticCurveTo(-0.95, 1.85, -0.2, 1.84);
  top.quadraticCurveTo(0.45, 1.8, 1.2, 1.17);
  extrude(top, 1.5, glass);
  box(1.56, 0.05, 0.85, paint, 0, 1.93, -0.28);
  box(1.4, 0.5, 4, black, 0, 0.62, 0);
  box(1.2, 0.18, 0.08, black, 0, 0.62, 2.41);
  box(1.8, 0.07, 0.1, tail, 0, 1, -2.31);
  [-1, 1].forEach((n) => {
    box(0.55, 0.07, 0.1, head, n * 0.62, 0.83, 2.37);
    box(0.26, 0.14, 0.2, paint, n * 1.12, 1.3, 0.8);
    box(0.03, 0.04, 0.26, alloy, n * 1.03, 1.05, -0.2);
  });
  const wheels = [[-1.05, 1.45], [1.05, 1.45], [-1.05, -1.4], [1.05, -1.4]].map(([x, z]) => {
    const steer = new THREE.Group(); steer.position.set(x, 0.46, z); car.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    const disc = (radius, width, m) =>
      add(new THREE.CylinderGeometry(radius, radius, width, 32), m, 0, 0, 0, spin).rotation.set(0, 0, Math.PI / 2);
    disc(0.46, 0.32, black);
    disc(0.34, 0.33, alloy);
    disc(0.29, 0.34, black);
    disc(0.09, 0.38, alloy);
    for (let i = 0; i < 5; i++) box(0.36, 0.06, 0.62, alloy, 0, 0, 0, spin).rotation.x = (i * Math.PI) / 5;
    return { steer, spin, front: z > 0 };
  });
  scene.add(car);
  return { car, body, tail, wheels, shiny: [paint, glass, alloy] };
}

export default function Preview() {
  const mount = useRef(null);
  const speedRef = useRef(null);
  const keys = useRef({});
  const nearRef = useRef(null);
  const [near, setNear] = useState(null);
  const navigate = useNavigate();
  const audio = useRef(null);
  const [sound, setSound] = useState(false);

  const toggleSound = (e) => {
    e.currentTarget.blur();
    if (audio.current) {
      audio.current.ctx.close();
      audio.current = null;
      setSound(false);
      return;
    }
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    gain.gain.value = 0.06;
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    audio.current = { ctx, osc, filter };
    setSound(true);
  };

  useEffect(() => {
    const el = mount.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.65;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xc9bcae, 70, 260);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
    const sunDir = new THREE.Vector3(-0.6, 0.38, 0.45).normalize();
    const sky = new Sky();
    sky.scale.setScalar(1500);
    const u = sky.material.uniforms;
    u.turbidity.value = 5; u.rayleigh.value = 1.8; u.sunPosition.value.copy(sunDir);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envMap = pmrem.fromScene(new THREE.Scene().add(sky), 0, 0.1, 2000).texture;
    scene.add(sky, new THREE.HemisphereLight(0xcfe4ff, 0x5a6b3a, 1.5));
    const sun = new THREE.DirectionalLight(0xffdcae, 3.6);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 200 });
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    const { colliders, updates, boards, crowd } = buildWorld(scene, envMap);
    const { car, body, tail, wheels, shiny } = buildCar(scene);
    const reflect = (list) => list.forEach((m) => { m.envMap = envMap; m.envMapIntensity = 0.7; });
    reflect(shiny);
    const traffic = [0x1f5fa8, 0xf2b632, 0xe8e8e8].map((c, i) => {
      const other = buildCar(scene, c);
      other.car.position.set(-2.8, 0, -60 - i * 80);
      reflect(other.shiny);
      colliders.push({ p: other.car.position, r: 1.4 });
      return other;
    });
    const beam = new THREE.SpotLight(0xfff0cc, 70, 35, 0.55, 0.6, 1.4);
    beam.position.set(0, 1, 2.4);
    beam.target.position.set(0, 0, 14);
    car.add(beam, beam.target);
    const composer = new EffectComposer(renderer,
      new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.4, 1.6));
    composer.addPass(new OutputPass());

    let view = 0, speed = 0, steer = 0, heading = Math.PI, raf, last = performance.now();
    car.position.set(2.5, 0, 8);
    const k = keys.current;
    const fwd = new THREE.Vector3(), target = new THREE.Vector3(), push = new THREE.Vector3();
    camera.position.set(2.5, 5, 18);

    const down = (e) => {
      k[e.code] = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.code === 'KeyE' && nearRef.current) navigate(nearRef.current.route);
      if (e.code === 'KeyC' && !e.repeat) view = (view + 1) % 3;
      if (e.code === 'KeyR') { car.position.set(2.5, 0, 8); heading = Math.PI; speed = 0; }
    };
    const up = (e) => (k[e.code] = false);
    const blur = () => Object.keys(k).forEach((c) => (k[c] = false));
    const resize = () => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      composer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    window.addEventListener('resize', resize);
    resize();

    let frames = 0, since = performance.now(), ratio = renderer.getPixelRatio();
    const views = [[-9.5, 4.6, 6], [-15, 10, 14], [0.3, 2.35, 22]];
    const loop = (now) => {
      frames++;
      if (now - since > 2000) {
        if (now - since < 3000 && (frames * 1000) / (now - since) < 42 && ratio > 0.75) {
          ratio -= 0.25;
          renderer.setPixelRatio(ratio);
          composer.setPixelRatio(ratio);
          resize();
        }
        frames = 0;
        since = now;
      }
      const dt = THREE.MathUtils.clamp((now - last) / 1000, 0.001, 0.05);
      const before = speed;
      last = now;
      const gas = k.KeyW || k.ArrowUp, brake = k.KeyS || k.ArrowDown;
      const turn = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
      if (gas) speed += (speed < 0 ? 26 : 12) * dt;
      if (brake) speed -= (speed > 0 ? 26 : 7) * dt;
      speed *= Math.exp(-(k.Space ? 3 : gas || brake ? 0.15 : 0.7) * dt);
      speed = THREE.MathUtils.clamp(speed, -8, 28);
      steer = THREE.MathUtils.damp(steer, turn * 0.55, 7, dt);
      heading += (speed / 2.9) * Math.tan(steer / (1 + Math.abs(speed) / 14)) * dt;
      fwd.set(Math.sin(heading), 0, Math.cos(heading));
      car.position.addScaledVector(fwd, speed * dt);
      car.position.x = THREE.MathUtils.clamp(car.position.x, -45, 14);
      car.position.z = THREE.MathUtils.clamp(car.position.z, -245, 25);
      colliders.forEach(({ p, r }) => {
        push.set(car.position.x - p.x, 0, car.position.z - p.z);
        const dist = push.length(), min = r + 1.5;
        if (dist < min) {
          car.position.addScaledVector(push.normalize(), min - dist);
          speed *= 0.85;
        }
      });
      car.rotation.y = heading;
      const accel = (speed - before) / dt;
      body.rotation.x = THREE.MathUtils.damp(body.rotation.x, THREE.MathUtils.clamp(-accel * 0.003, -0.05, 0.05), 6, dt);
      body.rotation.z = THREE.MathUtils.damp(body.rotation.z, steer * speed * 0.006, 6, dt);
      tail.emissiveIntensity = brake || k.Space ? 7 : 1.2;
      traffic.forEach((other) => {
        const p = other.car.position;
        const blocked = p.distanceTo(car.position) < 8 && car.position.z > p.z;
        if (blocked) return;
        p.z = p.z > 30 ? -240 : p.z + 8 * dt;
        other.wheels.forEach((w) => (w.spin.rotation.x += (8 * dt) / 0.46));
      });
      if (audio.current) {
        const v = Math.abs(speed);
        audio.current.osc.frequency.value = 42 + (v % 7) * 9 + v * 2;
        audio.current.filter.frequency.value = 220 + v * 28;
      }
      wheels.forEach((w) => {
        w.spin.rotation.x += (speed * dt) / 0.46;
        if (w.front) w.steer.rotation.y = steer;
      });
      updates.forEach((f) => f(now / 1000));

      const [back, height, ahead] = views[view];
      target.copy(car.position).addScaledVector(fwd, back).setY(height);
      camera.position.lerp(target, view === 2 ? 1 : 1 - Math.exp(-5 * dt));
      camera.lookAt(target.copy(car.position).addScaledVector(fwd, ahead).setY(2));
      camera.fov = THREE.MathUtils.damp(camera.fov, (camera.aspect < 1 ? 78 : 58) + Math.abs(speed) * 0.35, 4, dt);
      camera.updateProjectionMatrix();
      crowd.forEach((g) => (g.visible = Math.abs(g.position.z - car.position.z) < 90));
      sun.position.copy(car.position).addScaledVector(sunDir, 90);
      sun.target.position.copy(car.position);

      const found = boards.find((b) => Math.abs(b.pos.z - car.position.z) < 12 && Math.abs(b.pos.x - car.position.x) < 18) || null;
      if (found !== nearRef.current) { nearRef.current = found; setNear(found); }
      if (speedRef.current) speedRef.current.textContent = Math.round(Math.abs(speed) * 3.6);
      composer.render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', resize);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      audio.current?.ctx.close();
      audio.current = null;
      composer.dispose();
      envMap.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [navigate]);

  const hold = (code) => ({
    onPointerDown: () => (keys.current[code] = true),
    onPointerUp: () => (keys.current[code] = false),
    onPointerLeave: () => (keys.current[code] = false),
    onContextMenu: (e) => e.preventDefault(),
    onPointerCancel: () => (keys.current[code] = false),
  });

  return (
    <div className="preview">
      <div className="preview-canvas" ref={mount} />
      <header className="preview-top">
        <strong>Mohit’s Drive</strong>
        <div className="preview-actions">
          <button onClick={toggleSound}>{sound ? 'Mute engine' : 'Start engine sound'}</button>
          <button onClick={() => navigate(-1)}>Leave the road</button>
        </div>
      </header>
      <p className="preview-help">
        <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive, <kbd>Space</kbd> brake, <kbd>R</kbd> restart, <kbd>C</kbd> camera
      </p>
      <div className="preview-speed"><span ref={speedRef}>0</span> km/h</div>
      {near && (
        <button className="preview-open" onClick={() => navigate(near.route)}>
          Open {near.title} <kbd>E</kbd>
        </button>
      )}
      <div className="preview-pad">
        <button {...hold('KeyA')} aria-label="Steer left">◀</button>
        <button {...hold('KeyD')} aria-label="Steer right">▶</button>
        <button {...hold('KeyS')} aria-label="Brake or reverse">▼</button>
        <button {...hold('KeyW')} aria-label="Accelerate">▲</button>
      </div>
    </div>
  );
}