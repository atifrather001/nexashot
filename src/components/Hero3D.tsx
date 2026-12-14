import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { makeSampleCapture } from "../lib/sample";

// WebGL hero: the captured window plus floating annotation cards. Every texture is
// drawn at runtime, so the scene needs no remote assets and stays crisp at any DPR.
function makeCanvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const dpr = 2;
  const c = document.createElement("canvas");
  c.width = w * dpr;
  c.height = h * dpr;
  const g = c.getContext("2d")!;
  g.scale(dpr, dpr);
  draw(g);
  return c;
}

function texFrom(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** White card with a soft drop shadow, drawn into the texture itself. */
function cardTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, pad: number) => void) {
  const pad = 26;
  return texFrom(
    makeCanvas(w + pad * 2, h + pad * 2, (g) => {
      g.save();
      g.shadowColor = "rgba(14, 28, 44, .28)";
      g.shadowBlur = 22;
      g.shadowOffsetY = 12;
      g.fillStyle = "#ffffff";
      rounded(g, pad, pad, w, h, 26);
      g.fill();
      g.restore();
      g.save();
      g.translate(pad, pad);
      rounded(g, 0, 0, w, h, 26);
      g.clip();
      draw(g, pad);
      g.restore();
    })
  );
}

function rrectShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}

export default function Hero3D({ scroll }: { scroll: number }) {
  const host = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const [webgl, setWebgl] = useState(true);

  useEffect(() => { progress.current = scroll; }, [scroll]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch (err) {
      console.warn("NexaShot: WebGL unavailable, using static hero", err);
      setWebgl(false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(0, 0.1, 8);

    scene.add(new THREE.AmbientLight(0xffffff, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(3, 5, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 4;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xa9d6ff, 0.6);
    rim.position.set(-5, 2, -2);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    // ---- captured window -----------------------------------------------------
    const cardW = 4.4;
    const cardH = 2.76;
    const shellGeo = new THREE.ExtrudeGeometry(rrectShape(cardW + 0.14, cardH + 0.14, 0.16), {
      depth: 0.08, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 16,
    });
    shellGeo.center();
    const shell = new THREE.Mesh(
      shellGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.04 })
    );
    shell.castShadow = true;
    shell.receiveShadow = true;
    group.add(shell);

    const screenTex = new THREE.Texture();
    const img = new Image();
    img.onload = () => { screenTex.image = img; screenTex.needsUpdate = true; };
    img.src = makeSampleCapture(1440, 900);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = 8;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW, cardH),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screen.position.z = 0.095;
    group.add(screen);

    // glossy top edge of the window
    const sheen = new THREE.Mesh(
      new THREE.PlaneGeometry(cardW * 0.98, cardH * 0.9),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.045 })
    );
    sheen.position.z = 0.1;
    group.add(sheen);

    // ---- floating annotation cards ------------------------------------------
    type Chip = { mesh: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; spin: number };
    const chips: Chip[] = [];

    const addChip = (
      w: number, h: number, x: number, y: number, z: number,
      draw: (g: CanvasRenderingContext2D, pad: number) => void,
      dir: THREE.Vector3, spin: number
    ) => {
      const tex = cardTexture(w * 120, h * 120, draw);
      const aspect = tex.image.width / tex.image.height;
      const planeH = h;
      const planeW = planeH * aspect;
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(planeW, planeH),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
      );
      mesh.position.set(x, y, z);
      mesh.renderOrder = 2;
      group.add(mesh);
      chips.push({ mesh, base: mesh.position.clone(), dir, spin });
      return mesh;
    };

    // blue arrow card
    addChip(0.95, 0.95, -1.92, 0.98, 0.5, (g) => {
      g.strokeStyle = "#6E8137";
      g.lineWidth = 16;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(26, 78);
      g.quadraticCurveTo(48, 46, 82, 24);
      g.stroke();
      g.fillStyle = "#6E8137";
      g.beginPath();
      g.moveTo(96, 12);
      g.lineTo(104, 44);
      g.lineTo(74, 34);
      g.closePath();
      g.fill();
    }, new THREE.Vector3(-0.8, 0.5, 0.5), 0.05);

    // quick styles card
    addChip(1.6, 0.8, 2.02, -0.92, 0.72, (g) => {
      g.fillStyle = "#98A2AD";
      g.font = "600 15px Montserrat, sans-serif";
      g.fillText("QUICK STYLES", 22, 30);
      ["#1F7AE0", "#2FB344", "#E5484D", "#FFC21A", "#3A9BF0", "#1E242C"].forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(36 + i * 30, 62, 14, 0, Math.PI * 2);
        g.fill();
      });
    }, new THREE.Vector3(0.9, -0.5, 0.8), -0.04);

    // All-in-One pill
    const pillTex = texFrom(makeCanvas(340, 100, (g) => {
      g.fillStyle = "#6E8137";
      rounded(g, 0, 0, 340, 100, 50);
      g.fill();
      g.fillStyle = "#ffffff";
      g.font = "600 42px Montserrat, sans-serif";
      g.fillText("All-in-One", 34, 64);
    }));
    const pill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 0.455),
      new THREE.MeshBasicMaterial({ map: pillTex, transparent: true })
    );
    pill.position.set(-1.62, -1.18, 0.85);
    pill.renderOrder = 2;
    group.add(pill);
    chips.push({ mesh: pill, base: pill.position.clone(), dir: new THREE.Vector3(-0.7, -0.7, 0.9), spin: 0.03 });

    // annotation callout card
    addChip(1.75, 1.3, 1.86, 1.12, 0.34, (g) => {
      g.fillStyle = "#6E8137";
      g.fillRect(0, 0, 1.75 * 120, 10);
      g.fillStyle = "#1F242B";
      g.font = "600 34px Montserrat, sans-serif";
      g.fillText("Perfect it.", 26, 60);
      g.fillStyle = "#6B7480";
      g.font = "500 19px Noto Sans, sans-serif";
      g.fillText("Arrows, callouts and", 26, 92);
      g.fillText("blur in one pass.", 26, 118);
      g.fillStyle = "#6E8137";
      rounded(g, 16, 76, 4, 52, 2);
      g.fill();
    }, new THREE.Vector3(0.8, 0.6, 0.6), -0.03);

    // ---- floor shadow --------------------------------------------------------
    const shadowTex = texFrom(makeCanvas(240, 120, (g) => {
      const grad = g.createRadialGradient(120, 60, 4, 120, 60, 118);
      grad.addColorStop(0, "rgba(16, 32, 50, .30)");
      grad.addColorStop(1, "rgba(16, 32, 50, 0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 240, 120);
    }));
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.4),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.75, -0.35);
    scene.add(floor);

    // ---- responsive framing --------------------------------------------------
    const fitGroup = () => {
      const aspect = el.clientWidth / Math.max(1, el.clientHeight);
      const visibleH = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
      const visibleW = visibleH * aspect;
      const scale = Math.max(0.32, Math.min(1.08, (visibleW * 0.82) / 5.5));
      group.scale.setScalar(scale);
      floor.scale.setScalar(Math.max(0.5, scale));
      floor.position.y = -1.9 * scale;
    };

    const ro = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
      fitGroup();
    });
    ro.observe(el);
    fitGroup();

    const onPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.current.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.current.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointer);

    let raf = 0;
    const clock = new THREE.Clock();
    const render = () => {
      const t = clock.getElapsedTime();
      const p = Math.max(0, Math.min(1, progress.current));
      const ease = p * p * (3 - 2 * p);

      group.rotation.y = -0.16 + ease * 0.34 + Math.sin(t * 0.24) * 0.02 + pointer.current.x * 0.05;
      group.rotation.x = 0.05 - ease * 0.12 + Math.cos(t * 0.19) * 0.012 + pointer.current.y * 0.028;
      group.position.y = 0.52 + Math.sin(t * 0.55) * 0.035 - ease * 0.1;
      camera.position.z = 8 - ease * 0.7;
      camera.position.x = pointer.current.x * 0.14;
      camera.position.y = 0.1 - pointer.current.y * 0.08;
      camera.lookAt(0, 0, 0);

      chips.forEach((c, i) => {
        c.mesh.position.x = c.base.x + c.dir.x * ease * 0.5 + Math.sin(t * 0.65 + i) * 0.025;
        c.mesh.position.y = c.base.y + c.dir.y * ease * 0.34 + Math.cos(t * 0.5 + i * 1.4) * 0.03;
        c.mesh.position.z = c.base.z + ease * 0.45;
        c.mesh.rotation.z = Math.sin(t * 0.4 + i) * 0.03 + c.spin * ease * 5;
        c.mesh.rotation.y = -0.14 + Math.sin(t * 0.32 + i) * 0.06;
      });

      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      screenTex.dispose();
      el.innerHTML = "";
    };
  }, []);

  if (!webgl) {
    return (
      <div className="hero3d hero3d-fallback" aria-hidden="true">
        <div className="hf-glow" />
        <div className="hf-window">
          <div className="hf-bar"><i /><i /><i /></div>
          <div className="hf-shot" />
          <div className="hf-arrow" />
          <div className="hf-steps"><span>1</span><span>2</span><span>3</span></div>
        </div>
        <div className="hf-chip">All-in-One</div>
      </div>
    );
  }

  return <div className="hero3d" ref={host} aria-hidden="true" />;
}
