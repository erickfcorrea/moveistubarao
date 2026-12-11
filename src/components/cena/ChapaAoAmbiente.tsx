// Seção de abertura da home: a cena 3D fica fixa ao fundo e os textos dos capítulos passam por cima.
// Sem WebGL ou com "reduzir movimento": cada capítulo mostra uma imagem parada e não há 3D nem rolagem suave.
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { capitulos } from './capitulos';

const Cena3D = lazy(() => import('./Cena3D'));

// Se o 3D falhar (rede, driver de vídeo), fica a imagem parada; o resto da seção continua.
class SemFalha extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() { return { erro: true }; }
  render() { return this.state.erro ? null : this.props.children; }
}

interface Props { titulo: string; slogan: string; primeiroAmbiente: string; imagens: string[]; largura: number; altura: number }

export default function ChapaAoAmbiente({ titulo, slogan, primeiroAmbiente, imagens, largura, altura }: Props) {
  const secao = useRef<HTMLElement>(null);
  const [modo, setModo] = useState<'espera' | '3d' | 'parado'>('espera');

  useEffect(() => {
    // a decisão já foi tomada antes da pintura por assets/js/cena-modo.js (classe sem-3d no <html>)
    setModo(document.documentElement.classList.contains('sem-3d') ? 'parado' : '3d');
  }, []);

  useEffect(() => {
    if (modo !== '3d') return;
    let lenis: { raf: (t: number) => void; destroy: () => void } | null = null;
    let quadro = 0, vivo = true;
    import('./Cena3D').catch(() => null).then((m) => {
      if (!m) return;
      const { estado } = m;
      const medir = () => {
        const r = secao.current!.getBoundingClientRect();
        // 0 no topo da seção, 4 quando o último capítulo chega ao fim da tela fixa
        const p = 4 * Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
        if (Math.abs(p - estado.p) > 0.0005) { estado.p = p; estado.ouvintes.forEach((f) => f()); }
      };
      import('lenis').then(({ default: Lenis }) => {
        if (!vivo) return;
        lenis = new Lenis({ anchors: true, lerp: 0.12 });
        const laco = (t: number) => { lenis!.raf(t); medir(); quadro = requestAnimationFrame(laco); };
        quadro = requestAnimationFrame(laco);
      });
    });
    return () => { vivo = false; cancelAnimationFrame(quadro); lenis?.destroy(); };
  }, [modo]);

  return (
    <section ref={secao} className={`cena cena--${modo}`} aria-labelledby="hp-titulo">
      <div className="cena-palco" aria-hidden="true">
        <img className="cena-poster" src={imagens[0]} width={largura} height={altura} alt="" decoding="async" />
        {modo === '3d' && <SemFalha><Suspense fallback={null}><Cena3D /></Suspense></SemFalha>}
      </div>
      {capitulos.map((c, i) => (
        <div className="cena-cap" key={i}>
          <img className="cena-parada" src={imagens[i]} width={largura} height={altura} alt="" loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
          <div className="cena-texto">
            <p className="cena-etapa">{i === 0 ? c.titulo : `${i + 1} / ${capitulos.length}`}</p>
            {i === 0 ? <>
              <h1 id="hp-titulo" className="cena-titulo">{titulo}</h1>
              <p className="cena-slogan">{slogan}</p>
              <div className="cena-acoes">
                <a className="btn btn-primary" href="#orcamento">Pedir orçamento</a>
                <a className="cena-link" href={primeiroAmbiente}>Ver projetos</a>
              </div>
              <p className="cena-dica" aria-hidden="true">Role e veja a chapa virar cozinha</p>
            </> : <>
              <h2 className="cena-subtitulo">{c.titulo}</h2>
              <p>{c.texto}</p>
            </>}
          </div>
        </div>
      ))}
    </section>
  );
}
