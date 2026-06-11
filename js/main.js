// ÜBER® — spherical project index
// Three.js gallery on the inside of a sphere, GSAP-driven motion.

import * as THREE from "three";
import { PROJECTS, ROWS } from "./data.js";

const gsap = window.gsap;

/* ================= constants ================= */

const RADIUS = 30;
const BASE_FOV = 72;
const DETAIL_FOV = 30;
const DRAG_K = 0.0026;      // radians per px dragged
const WHEEL_K = 0.00045;    // radians per wheel delta
const EASE = 0.082;         // lenis-style lerp factor (per 60fps frame)
const MOMENTUM_DECAY = 0.945;
const PITCH_MAX = 0.92;     // rad
const DEG = Math.PI / 180;

/* ================= state ================= */

const view = {
  yaw: -0.9, pitch: 0.12,   // current (intro animates these in)
  tYaw: 0, tPitch: 0,       // targets
  fov: 96, tFov: BASE_FOV,  // intro zooms in
};
const momentum = { yaw: 0, pitch: 0 };
const input = { down: false, lastX: 0, lastY: 0, moved: 0, downAt: 0, vYaw: 0, vPitch: 0 };
const state = { locked: true, detailOpen: false, current: 0, idleAt: 0 };

const pointer = new THREE.Vector2(-2, -2);
const raycaster = new THREE.Raycaster();
let hovered = null;

/* ================= dom ================= */

const canvas = document.getElementById("scene");
const tip = document.getElementById("tip");
const tipIdx = tip.querySelector(".tip-idx");
const tipText = tip.querySelector(".tip-text");
const coordsEl = document.getElementById("coords");
const recEl = document.getElementById("rec");
const sunEl = document.getElementById("sun");

/* ================= three setup ================= */

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141414);

const camera = new THREE.PerspectiveCamera(view.fov, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 0);
camera.rotation.order = "YXZ";

/* ================= textures ================= */

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeCardTexture(img, index) {
  const W = 768, H = 512, R = 34;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");

  roundRectPath(ctx, 0, 0, W, H, R);
  ctx.clip();

  // cover-fit
  const s = Math.max(W / img.width, H / img.height);
  const dw = img.width * s, dh = img.height * s;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  // unifying dark grade
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(10,10,12,0.10)");
  g.addColorStop(1, "rgba(10,10,12,0.34)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // index tag
  ctx.font = "500 26px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "rgba(242,240,235,0.85)";
  ctx.fillText(String(index + 1).padStart(2, "0"), 28, 48);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // viewed from inside the sphere (BackSide) -> unmirror horizontally
  tex.repeat.x = -1;
  tex.offset.x = 1;
  return tex;
}

// shared rounded-corner mask so video frames keep the card shape
function makeAlphaTexture() {
  const W = 768, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  roundRectPath(ctx, 0, 0, W, H, 34);
  ctx.fill();
  return new THREE.CanvasTexture(c);
}
const alphaTex = makeAlphaTexture();

/* ================= sphere of cards ================= */

const group = new THREE.Group();
scene.add(group);
const cards = [];

function buildSphere(images) {
  const textures = images.map((img, i) => makeCardTexture(img, i));
  let slot = 0;

  ROWS.forEach((row, ri) => {
    const slotPhi = 360 / row.count;
    const cardPhi = slotPhi * 0.8;             // longitude arc per card
    const cardTheta = 11.8;                     // latitude arc per card
    const rowOffset = (ri % 2) * slotPhi * 0.5 + ri * 7;

    for (let ci = 0; ci < row.count; ci++) {
      const pIdx = (slot * 7 + ri * 3) % PROJECTS.length;
      const phiC = (rowOffset + ci * slotPhi) * DEG;
      const thetaC = (90 - row.lat) * DEG;

      const geo = new THREE.SphereGeometry(
        RADIUS, 20, 14,
        phiC - (cardPhi / 2) * DEG, cardPhi * DEG,
        thetaC - (cardTheta / 2) * DEG, cardTheta * DEG
      );
      const mat = new THREE.MeshBasicMaterial({
        map: textures[pIdx],
        alphaMap: alphaTex,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);

      const centerDir = new THREE.Vector3(
        -Math.cos(phiC) * Math.sin(thetaC),
        Math.cos(thetaC),
        Math.sin(phiC) * Math.sin(thetaC)
      );
      mesh.userData = { project: PROJECTS[pIdx], pIdx, centerDir, imageTex: textures[pIdx] };
      group.add(mesh);
      cards.push(mesh);
      slot++;
    }
  });
}

/* ================= loading ================= */

const loader = new THREE.ImageLoader();
const pctEl = document.getElementById("loadPct");
const fillEl = document.getElementById("loadFill");

function loadImages() {
  let done = 0;
  const jobs = PROJECTS.map((p, i) =>
    new Promise((res) => {
      loader.load(`assets/img/p${i + 1}.jpg`, (img) => {
        done++;
        const pct = Math.round((done / PROJECTS.length) * 100);
        pctEl.textContent = String(pct).padStart(3, "0") + "%";
        fillEl.style.width = pct + "%";
        res(img);
      }, undefined, () => res(null));
    })
  );
  return Promise.all(jobs);
}

/* ================= intro ================= */

function intro() {
  const tl = gsap.timeline({
    onComplete: () => { state.locked = false; state.idleAt = performance.now(); },
  });

  tl.to("#loader", { yPercent: -100, duration: 0.9, ease: "power3.inOut" }, 0.25);

  // camera swings + zooms in, lenis-flavoured
  tl.to(view, {
    yaw: 0, pitch: 0, fov: BASE_FOV,
    duration: 2.2, ease: "power3.out",
    onUpdate: () => { view.tYaw = view.yaw; view.tPitch = view.pitch; view.tFov = view.fov; },
  }, 0.45);

  // cards ripple in from the front-centre outwards
  const front = new THREE.Vector3(0, 0, -1);
  cards.forEach((m) => {
    const ang = m.userData.centerDir.angleTo(front);
    tl.to(m.material, { opacity: 1, duration: 0.8, ease: "power2.out" }, 0.55 + ang * 0.22);
  });
  return tl;
}

/* ================= input ================= */

canvas.addEventListener("pointerdown", (e) => {
  if (state.locked || state.detailOpen) return;
  input.down = true;
  input.moved = 0;
  input.downAt = performance.now();
  input.lastX = e.clientX;
  input.lastY = e.clientY;
  input.vYaw = 0; input.vPitch = 0;
  momentum.yaw = 0; momentum.pitch = 0;
  canvas.classList.add("dragging");
  recEl.classList.add("on");
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
});

window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  gsap.to(tip, { x: e.clientX + 18, y: e.clientY + 18, duration: 0.4, ease: "power3.out" });

  if (!input.down) return;
  const dx = e.clientX - input.lastX;
  const dy = e.clientY - input.lastY;
  input.lastX = e.clientX;
  input.lastY = e.clientY;
  input.moved += Math.abs(dx) + Math.abs(dy);

  view.tYaw += dx * DRAG_K;
  view.tPitch = clamp(view.tPitch + dy * DRAG_K, -PITCH_MAX, PITCH_MAX);

  // running velocity for release momentum
  input.vYaw = lerp(input.vYaw, dx * DRAG_K, 0.5);
  input.vPitch = lerp(input.vPitch, dy * DRAG_K, 0.5);
  state.idleAt = performance.now();
});

window.addEventListener("pointerup", (e) => {
  if (!input.down) return;
  input.down = false;
  canvas.classList.remove("dragging");
  recEl.classList.remove("on");

  const quick = performance.now() - input.downAt < 300;
  if (input.moved < 6 && quick) {
    tryOpenAtPointer();
  } else {
    momentum.yaw = input.vYaw;
    momentum.pitch = input.vPitch;
  }
});

window.addEventListener("wheel", (e) => {
  if (state.locked || state.detailOpen) return;
  e.preventDefault();
  view.tYaw += e.deltaX * WHEEL_K;
  view.tPitch = clamp(view.tPitch - e.deltaY * WHEEL_K, -PITCH_MAX, PITCH_MAX);
  state.idleAt = performance.now();
}, { passive: false });

window.addEventListener("pointercancel", () => {
  input.down = false;
  canvas.classList.remove("dragging");
  recEl.classList.remove("on");
});

document.documentElement.addEventListener("mouseleave", () => setHovered(null));
window.addEventListener("blur", () => setHovered(null));

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.detailOpen) closeDetail();
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ================= hover video (cards come alive) ================= */

const videoCache = new Map();

function getVideo(pIdx) {
  let entry = videoCache.get(pIdx);
  if (!entry) {
    const el = document.createElement("video");
    el.src = `assets/video/v${pIdx + 1}.mp4`;
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = "auto";
    const tex = new THREE.VideoTexture(el);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.x = -1;
    tex.offset.x = 1;
    entry = { el, tex };
    videoCache.set(pIdx, entry);
  }
  return entry;
}

function playVideoOn(mesh) {
  const entry = getVideo(mesh.userData.pIdx);
  const swap = () => {
    if (hovered === mesh) {
      mesh.material.map = entry.tex;
      mesh.material.needsUpdate = true;
    }
  };
  entry.el.play().catch(() => { /* autoplay blocked — card stays a still */ });
  if (entry.el.readyState >= 2) swap();
  else entry.el.addEventListener("canplay", swap, { once: true });
}

function stopVideoOn(mesh) {
  const entry = videoCache.get(mesh.userData.pIdx);
  if (entry) entry.el.pause();
  mesh.material.map = mesh.userData.imageTex;
  mesh.material.needsUpdate = true;
}

/* ================= hover ================= */

function updateHover() {
  if (state.locked || state.detailOpen || input.down) { setHovered(null); return; }
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(cards, false);
  setHovered(hits.length ? hits[0].object : null);
}

function setHovered(mesh) {
  if (mesh === hovered) return;

  if (hovered) {
    gsap.to(hovered.position, { x: 0, y: 0, z: 0, duration: 0.6, ease: "power3.out" });
    gsap.to(hovered.material.color, { r: 1, g: 1, b: 1, duration: 0.4 });
    stopVideoOn(hovered);
  }
  hovered = mesh;
  canvas.classList.toggle("hovering", !!mesh);

  if (mesh) {
    // pull the card toward the camera -> reads as a scale-up
    const t = mesh.userData.centerDir.clone().multiplyScalar(-2.2);
    gsap.to(mesh.position, { x: t.x, y: t.y, z: t.z, duration: 0.6, ease: "power3.out" });
    gsap.to(mesh.material.color, { r: 1.18, g: 1.18, b: 1.18, duration: 0.4 });
    playVideoOn(mesh);

    tipIdx.textContent = String(mesh.userData.pIdx + 1).padStart(2, "0");
    tipText.textContent = `${mesh.userData.project.title} — ${mesh.userData.project.client}`.toUpperCase();
    gsap.to(tip, { autoAlpha: 1, duration: 0.25 });
  } else {
    gsap.to(tip, { autoAlpha: 0, duration: 0.2 });
  }
}

/* ================= detail page ================= */

const detail = document.getElementById("detail");

function tryOpenAtPointer() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(cards, false);
  if (hits.length) openDetail(hits[0].object);
}

function openDetail(mesh) {
  state.locked = true;
  setHovered(null);
  gsap.to(tip, { autoAlpha: 0, duration: 0.15 });
  momentum.yaw = 0; momentum.pitch = 0;

  const d = mesh.userData.centerDir;
  const tPitch = Math.asin(clamp(d.y, -1, 1));
  let tYaw = Math.atan2(-d.x, -d.z);
  // unwind to nearest turn
  tYaw += Math.round((view.yaw - tYaw) / (Math.PI * 2)) * Math.PI * 2;

  const pIdx = mesh.userData.pIdx;
  state.current = pIdx;

  const tl = gsap.timeline();
  tl.to(view, {
    yaw: tYaw, pitch: tPitch, duration: 0.85, ease: "power2.inOut",
    onUpdate: () => { view.tYaw = view.yaw; view.tPitch = view.pitch; },
  }, 0);
  tl.to(view, {
    fov: DETAIL_FOV, duration: 0.9, ease: "power3.inOut",
    onUpdate: () => { view.tFov = view.fov; },
  }, 0.18);
  tl.add(() => showSlate(pIdx), 1.0);          // hard cut to the slate
  tl.add(() => showDetailDom(pIdx), 1.95);     // page reveals beneath it
  tl.to("#slate", { autoAlpha: 0, duration: 0.12, ease: "none" }, 2.1);
}

/* ================= production slate ================= */

const takes = {};

function showSlate(i) {
  const p = PROJECTS[i];
  takes[i] = (takes[i] || 0) + 1;
  document.getElementById("sRoll").textContent = String(i + 1).padStart(2, "0");
  document.getElementById("sScene").textContent = String(((i * 3) % 12) + 1).padStart(2, "0");
  document.getElementById("sTake").textContent = String(Math.min(takes[i], 99)).padStart(2, "0");
  document.getElementById("sTitle").textContent = p.title;
  document.getElementById("sTc").textContent = coordsEl.textContent.split(" — ")[0];

  gsap.set("#slate", { autoAlpha: 1 });
  // the clap
  gsap.fromTo("#clapTop", { rotation: -22 }, { rotation: 0, duration: 0.22, ease: "power4.in" });
  gsap.fromTo("#clapFlash", { opacity: 0.85 }, { opacity: 0, duration: 0.28, ease: "power2.out", delay: 0.22 });
}

function populateDetail(i) {
  const p = PROJECTS[i];
  document.getElementById("dHero").src = `assets/img/p${i + 1}.jpg`;
  document.getElementById("dTitle").textContent = p.title;
  document.getElementById("dClient").textContent = p.client;
  document.getElementById("dYear").textContent = p.year;
  document.getElementById("dCat").textContent = p.cat;
  document.getElementById("dDesc").textContent = p.desc;
  document.getElementById("dIdx").textContent =
    `PROJECT ${String(i + 1).padStart(2, "0")}/${PROJECTS.length}`;
}

function showDetailDom(i) {
  populateDetail(i);
  state.detailOpen = true;
  detail.style.display = "block";
  detail.scrollTop = 0;
  detail.setAttribute("aria-hidden", "false");

  const tl = gsap.timeline();
  tl.fromTo(".detail-hero", { clipPath: "inset(12% 6% 12% 6% round 18px)", scale: 1.04 },
    { clipPath: "inset(0% 0% 0% 0% round 18px)", scale: 1, duration: 1.0, ease: "power3.out" }, 0);
  tl.fromTo("#dTitle", { yPercent: 60, autoAlpha: 0 },
    { yPercent: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out" }, 0.15);
  tl.fromTo([".detail-meta", ".detail-body", "#nextBtn", ".detail-foot"],
    { y: 36, autoAlpha: 0 },
    { y: 0, autoAlpha: 1, duration: 0.7, ease: "power2.out", stagger: 0.07 }, 0.3);
}

function closeDetail() {
  if (!state.detailOpen) return;
  state.detailOpen = false;
  detail.scrollTop = 0;
  detail.setAttribute("aria-hidden", "true");

  const tl = gsap.timeline({
    onComplete: () => {
      detail.style.display = "none";
      gsap.set(detail, { autoAlpha: 1, y: 0 });
      state.locked = false;
      state.idleAt = performance.now();
    },
  });
  tl.to(detail, { y: 60, autoAlpha: 0, duration: 0.5, ease: "power2.in" }, 0);
  tl.to(view, {
    fov: BASE_FOV, duration: 1.1, ease: "power3.inOut",
    onUpdate: () => { view.tFov = view.fov; },
  }, 0.25);
}

document.getElementById("backBtn").addEventListener("click", closeDetail);

document.getElementById("nextBtn").addEventListener("click", () => {
  const next = (state.current + 1) % PROJECTS.length;
  state.current = next;
  // park the camera on a card showing this project so closing lands on it
  const target = cards.find((m) => m.userData.pIdx === next);
  if (target) {
    const d = target.userData.centerDir;
    view.pitch = view.tPitch = Math.asin(clamp(d.y, -1, 1));
    view.yaw = view.tYaw = Math.atan2(-d.x, -d.z);
  }
  const inner = detail.querySelector(".detail-inner");
  gsap.timeline()
    .to(inner, { autoAlpha: 0, y: 24, duration: 0.28, ease: "power2.in",
      onComplete: () => { populateDetail(next); detail.scrollTop = 0; } })
    .to(inner, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power2.out" });
});

/* ================= frame loop ================= */

let frame = 0;

function tick(time, deltaMs) {
  const dt = Math.min(deltaMs / 1000, 0.05);
  const k = 1 - Math.pow(1 - EASE, dt * 60);

  // release momentum keeps feeding the target (lenis glide)
  if (!input.down && (Math.abs(momentum.yaw) > 1e-5 || Math.abs(momentum.pitch) > 1e-5)) {
    view.tYaw += momentum.yaw * dt * 60;
    view.tPitch = clamp(view.tPitch + momentum.pitch * dt * 60, -PITCH_MAX, PITCH_MAX);
    const decay = Math.pow(MOMENTUM_DECAY, dt * 60);
    momentum.yaw *= decay;
    momentum.pitch *= decay;
  }

  // idle auto-drift
  if (!state.locked && !state.detailOpen && !input.down &&
      performance.now() - state.idleAt > 4000) {
    view.tYaw += 0.018 * dt;
  }

  if (!state.locked) {
    view.yaw = lerp(view.yaw, view.tYaw, k);
    view.pitch = lerp(view.pitch, view.tPitch, k);

    // speed-reactive fov: fast motion breathes the lens out a touch
    const spd = Math.abs(view.tYaw - view.yaw) + Math.abs(view.tPitch - view.pitch);
    view.tFov = BASE_FOV + Math.min(6, spd * 26);
    view.fov = lerp(view.fov, view.tFov, 1 - Math.pow(0.92, dt * 60));
  }

  camera.rotation.set(view.pitch, view.yaw, 0);
  if (Math.abs(camera.fov - view.fov) > 0.01) {
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
  }

  if (frame % 3 === 0) updateHover();
  if (frame % 6 === 0) {
    // running timecode (24fps) + current focal length (full-frame equiv. of the fov)
    const t = time;
    const p2 = (n) => String(n).padStart(2, "0");
    const tc = `TC ${p2(Math.floor(t / 3600))}:${p2(Math.floor(t / 60) % 60)}:${p2(Math.floor(t) % 60)}:${p2(Math.floor((t % 1) * 24))}`;
    const focal = Math.max(1, Math.round(18 / Math.tan((view.fov * DEG) / 2)));
    coordsEl.textContent = `${tc} — ${focal}MM`;
  }

  renderer.render(scene, camera);
  frame++;
}

/* ================= helsinki light ================= */
// the room's ambience follows the actual sun over Helsinki (60.17°N) —
// bright in the white nights, near-black in kaamos afternoons

const NIGHT_BG = new THREE.Color(0x0e0e11);
const DAY_BG = new THREE.Color(0x232220);

function sunElevationDeg(now) {
  const doy = (now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 0)) / 86400000;
  const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (doy + 10));
  const utcH = now.getUTCHours() + now.getUTCMinutes() / 60;
  const hourAngle = (utcH + 24.94 / 15 - 12) * 15;
  const lat = 60.17;
  return Math.asin(
    Math.sin(lat * DEG) * Math.sin(decl * DEG) +
    Math.cos(lat * DEG) * Math.cos(decl * DEG) * Math.cos(hourAngle * DEG)
  ) / DEG;
}

function applyAmbience() {
  const now = new Date();
  const e = sunElevationDeg(now);
  const t = clamp((e + 6) / 36, 0, 1); // civil twilight -> high summer sun
  scene.background = NIGHT_BG.clone().lerp(DAY_BG, t);
  const hel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Helsinki", hour: "2-digit", minute: "2-digit",
  }).format(now);
  sunEl.textContent =
    `${e > 0 ? "☀" : "☾"} HEL ${hel} — SUN ${e >= 0 ? "+" : "−"}${Math.abs(e).toFixed(1)}° · 60.17°N`;
}

applyAmbience();
setInterval(applyAmbience, 30000);

/* ================= utils & boot ================= */

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

loadImages().then((images) => {
  buildSphere(images.map((img, i) => img || images.find(Boolean)));
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add(tick);
  intro();
});

// debug handle for devtools-driven testing
window.UBER = { view, state, cards, openDetail, closeDetail, showSlate, camera };
