'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createWatchCarRig, WatchCarRig } from './carModels';
import { WATCH_CARS } from './constants';
import { WatchCarId } from './types';

interface WatchCarPreviewProps {
  carId: WatchCarId;
}

export function WatchCarPreview({ carId }: WatchCarPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<WatchCarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, yaw: 0.65, pitch: 0.28, idleTimer: 0 });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(host.clientWidth || 420, host.clientHeight || 176);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, (host.clientWidth || 420) / (host.clientHeight || 176), 0.2, 40);
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.5);
    const key = new THREE.DirectionalLight(0xffffff, 1.65);
    key.position.set(5, 8, 6);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-5, 4, -5);
    scene.add(hemi, key, rim);

    const floorGeo = new THREE.RingGeometry(1.75, 2.05, 40);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const floorRing = new THREE.Mesh(floorGeo, floorMat);
    floorRing.position.y = 0.01;
    scene.add(floorRing);

    const ro = new ResizeObserver(() => {
      if (!host) return;
      const w = host.clientWidth || 420;
      const h = host.clientHeight || 176;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    let rafId = 0;
    let last = performance.now();
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const d = dragRef.current;
      if (!d.active) {
        d.idleTimer += dt;
        if (d.idleTimer > 1.2) d.yaw += dt * 0.65;
      }

      const dist = 5.3;
      const cp = Math.cos(d.pitch);
      camera.position.set(
        Math.sin(d.yaw) * cp * dist,
        Math.sin(d.pitch) * dist + 0.55,
        Math.cos(d.yaw) * cp * dist
      );
      camera.lookAt(0, 0.52, 0);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      floorGeo.dispose();
      floorMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
    }
    const rig = createWatchCarRig(carId);
    rigRef.current = rig;
    scene.add(rig.root);
  }, [carId]);

  const profile = WATCH_CARS[carId];

  return (
    <div className="relative mt-2.5 overflow-hidden rounded-xl border border-sky-400/25 bg-[radial-gradient(circle_at_50%_40%,#0f294a_0%,#060d1c_78%)]">
      <div
        ref={hostRef}
        onPointerDown={(e) => {
          dragRef.current.active = true;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          dragRef.current.idleTimer = 0;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active) return;
          d.yaw -= (e.clientX - d.lastX) * 0.012;
          d.pitch = Math.max(0.1, Math.min(0.75, d.pitch + (e.clientY - d.lastY) * 0.008));
          d.lastX = e.clientX;
          d.lastY = e.clientY;
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        className="h-40 w-full cursor-grab touch-none active:cursor-grabbing sm:h-44"
      />
      <div className="pointer-events-none absolute left-2.5 top-2 rounded-md border border-white/10 bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-sky-200">
        {profile.nameBn} · {profile.elementBn}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 rounded-md border border-white/10 bg-slate-950/75 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
        আঙুল বা মাউস দিয়ে ঘুরিয়ে দেখুন
      </div>
    </div>
  );
}
