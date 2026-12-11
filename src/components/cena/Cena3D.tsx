// Canvas 3D da cena. Lê o progresso da rolagem (0 a 4, um por capítulo) e só redesenha quando ele muda.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { pecas } from './pecas';
import { MDF } from './capitulos';

export const estado = { p: 0, ouvintes: new Set<() => void>() };

const lim = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (t: number) => t * t * (3 - 2 * t);
const faixa = (p: number, a: number, b: number) => suave(lim((p - a) / (b - a)));

const cCarvalho = new THREE.Color(MDF.carvalho), cGrafite = new THREE.Color(MDF.grafite), cMarinho = new THREE.Color(MDF.marinho);
const cCaixa = new THREE.Color('#ece7df'), cTampo = new THREE.Color('#2b2b2b');

function Pecas() {
  const grupo = useRef<THREE.Group>(null!);
  const malhas = useRef<THREE.Mesh[]>([]);
  const { camera, invalidate } = useThree();
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mats = useMemo(() => pecas.map(() => new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 })), []);
  const alvo = useMemo(() => new THREE.Vector3(), []);
  const cor = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const f = () => invalidate();
    estado.ouvintes.add(f);
    return () => { estado.ouvintes.delete(f); };
  }, [invalidate]);

  useFrame(() => {
    const p = estado.p;
    // 1: a chapa gira inteira; 2: as peças se separam; 3: voam até a cozinha; 4: a cor do MDF muda
    const giro = 1 - faixa(p, 0.6, 1.4);
    grupo.current.rotation.y = giro * (0.5 + p * Math.PI * 0.9);
    grupo.current.rotation.x = giro * 0.12;
    const separa = faixa(p, 0.9, 1.8) * (1 - faixa(p, 1.9, 2.6));
    const corMdf = p < 3.4 ? cor.copy(cCarvalho).lerp(cGrafite, faixa(p, 3, 3.4)) : cor.copy(cGrafite).lerp(cMarinho, faixa(p, 3.5, 3.9));
    pecas.forEach((pc, i) => {
      const m = malhas.current[i];
      if (!m) return;
      const t = faixa(p, 1.8 + (i / pecas.length) * 0.4, 2.4 + (i / pecas.length) * 0.4); // tudo montado antes de 2,8
      const [cx, cy] = pc.chapa;
      m.position.set(
        THREE.MathUtils.lerp(cx * (1 + separa * 0.35), pc.final[0], t),
        THREE.MathUtils.lerp(cy + (cy - 1.05) * separa * 0.35, pc.final[1], t) + Math.sin(t * Math.PI) * 0.35,
        THREE.MathUtils.lerp(separa * 0.25 * ((i % 3) - 1), pc.final[2], t),
      );
      m.rotation.z = separa * 0.08 * ((i % 2) ? 1 : -1) * (1 - t);
      m.scale.set(
        THREE.MathUtils.lerp(pc.tamChapa[0] * (1 - separa * 0.08), pc.tam[0], t),
        THREE.MathUtils.lerp(pc.tamChapa[1] * (1 - separa * 0.08), pc.tam[1], t),
        THREE.MathUtils.lerp(pc.tamChapa[2], pc.tam[2], t),
      );
      const final = pc.tipo === 'caixa' ? cCaixa : pc.tipo === 'tampo' ? cTampo : corMdf;
      mats[i].color.copy(cCarvalho).lerp(pc.tipo === 'porta' ? corMdf : final, pc.tipo === 'porta' ? 1 : t);
    });
    // câmera: perto da chapa no começo, recua para mostrar a cozinha montada
    const recua = faixa(p, 1.6, 3);
    // distância que faz caber a largura pedida (chapa: 1,6 m de cada lado; cozinha: 2,6 m) em telas em pé
    const cam = camera as THREE.PerspectiveCamera;
    const meia = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect;
    const perto = Math.max(4.3, 1.6 / meia), longe = Math.max(5.4, 2.6 / meia);
    camera.position.set(THREE.MathUtils.lerp(0, 1.7, recua), THREE.MathUtils.lerp(1.1, 1.7, recua), THREE.MathUtils.lerp(perto, longe, recua));
    camera.lookAt(alvo.set(THREE.MathUtils.lerp(0, 0.25, recua), THREE.MathUtils.lerp(1.05, 1.0, recua), 0));
  });

  return (
    <group ref={grupo}>
      {pecas.map((_, i) => <mesh key={i} ref={(m) => { if (m) malhas.current[i] = m; }} geometry={geo} material={mats[i]} />)}
    </group>
  );
}

export default function Cena3D() {
  const celular = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  return (
    <Canvas className="cena-canvas" frameloop="demand" dpr={[1, celular ? 1.5 : 2]} camera={{ fov: celular ? 50 : 38, position: [0, 1.1, 4.3] }}
      gl={{ antialias: !celular, powerPreference: 'high-performance', preserveDrawingBuffer: true }} aria-hidden="true">
      <color attach="background" args={['#f3f1ea']} />
      <hemisphereLight args={['#ffffff', '#d9cfc2', 1.1]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      <directionalLight position={[-4, 2, 2]} intensity={0.6} />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}><planeGeometry args={[30, 30]} /><meshStandardMaterial color="#e4ddd2" /></mesh>
      <Pecas />
    </Canvas>
  );
}
