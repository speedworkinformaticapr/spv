// A "presença" da assistente: um núcleo de luz com um disco de partículas em
// órbita, inspirado na galáxia da Andromeda, mas leve para celular (um canvas,
// sem vídeo nem WebGL). Reage ao estado: respira em repouso, gira rápido ao
// pensar e pulsa com cada palavra enquanto fala.

import { useEffect, useRef } from 'react'

export type EstadoAssistente = 'repouso' | 'ouvindo' | 'pensando' | 'falando'

interface OrbeProps {
  estado: EstadoAssistente
  /** Aumenta a cada palavra falada; cada mudança dá um pulso de luz. */
  pulso: number
  tamanho?: number
}

interface Particula {
  raio: number
  angulo: number
  velocidade: number
  brilho: number
  tamanho: number
}

const COR = { r: 38, g: 213, b: 197 } // #26D5C5, a cor de destaque do app
const rgba = (a: number) => `rgba(${COR.r}, ${COR.g}, ${COR.b}, ${a})`

function criarParticulas(n: number): Particula[] {
  return Array.from({ length: n }, (_, i) => {
    const raio = 0.36 + Math.random() * 0.56
    return {
      raio,
      angulo: (i / n) * Math.PI * 2 + Math.random(),
      // Kepler simplificado: as de dentro giram mais rápido
      velocidade: 0.35 / Math.pow(raio, 1.5),
      brilho: 0.35 + Math.random() * 0.65,
      tamanho: 0.6 + Math.random() * 1.4,
    }
  })
}

export function Orbe({ estado, pulso, tamanho = 240 }: OrbeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const estadoRef = useRef(estado)
  const energiaRef = useRef(0)
  const giroRef = useRef(1)
  const particulasRef = useRef<Particula[] | null>(null)

  estadoRef.current = estado

  useEffect(() => {
    if (pulso > 0) energiaRef.current = Math.min(1, energiaRef.current + 0.55)
  }, [pulso])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = tamanho * dpr
    canvas.height = tamanho * dpr
    ctx.scale(dpr, dpr)

    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    particulasRef.current ??= criarParticulas(140)
    const particulas = particulasRef.current
    const c = tamanho / 2
    const inclinacao = 0.34 // o disco visto de lado, achatado
    let ultimo = performance.now()
    let quadro = 0

    const desenhar = (t: number) => {
      const dt = Math.min(0.05, (t - ultimo) / 1000)
      ultimo = t
      const est = estadoRef.current

      const alvoGiro =
        est === 'pensando' ? 4 : est === 'falando' ? 1.6 : est === 'ouvindo' ? 1.2 : 1
      giroRef.current += (alvoGiro - giroRef.current) * Math.min(1, dt * 3)
      const giro = giroRef.current
      energiaRef.current *= Math.pow(0.04, dt) // apaga em ~1 s
      const energia = energiaRef.current
      const respiro = est === 'repouso' ? (Math.sin(t / 1400) + 1) / 2 : 0.5

      ctx.clearRect(0, 0, tamanho, tamanho)

      // Halo
      const halo = ctx.createRadialGradient(c, c, 0, c, c, c)
      halo.addColorStop(0, rgba(0.22 + 0.25 * energia + 0.08 * respiro))
      halo.addColorStop(0.45, rgba(0.06 + 0.1 * energia))
      halo.addColorStop(1, rgba(0))
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, tamanho, tamanho)

      // Partículas de trás do núcleo, depois o núcleo, depois as da frente
      const desenharParticulas = (frente: boolean) => {
        for (const p of particulas) {
          if (!reduzir) p.angulo += p.velocidade * giro * dt
          const seno = Math.sin(p.angulo)
          if (seno >= 0 !== frente) continue
          const x = c + Math.cos(p.angulo) * p.raio * c * 0.95
          const y = c + seno * p.raio * c * inclinacao
          const a = p.brilho * (frente ? 1 : 0.45) * (0.55 + 0.45 * energia + 0.15 * respiro)
          ctx.beginPath()
          ctx.fillStyle = rgba(Math.min(1, a))
          ctx.arc(x, y, p.tamanho * (1 + energia * 0.6), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      desenharParticulas(false)

      const rNucleo = c * (0.2 + 0.03 * respiro + 0.07 * energia)
      const nucleo = ctx.createRadialGradient(c, c, 0, c, c, rNucleo)
      nucleo.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
      nucleo.addColorStop(0.35, rgba(0.9))
      nucleo.addColorStop(1, rgba(0))
      ctx.fillStyle = nucleo
      ctx.beginPath()
      ctx.arc(c, c, rNucleo, 0, Math.PI * 2)
      ctx.fill()

      desenharParticulas(true)

      // Ouvindo: um anel que se abre devagar
      if (est === 'ouvindo') {
        const fase = (t / 1600) % 1
        ctx.strokeStyle = rgba(0.5 * (1 - fase))
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(c, c, c * (0.3 + 0.6 * fase), 0, Math.PI * 2)
        ctx.stroke()
      }

      if (!reduzir || est !== 'repouso' || energia > 0.01) {
        quadro = requestAnimationFrame(desenhar)
      }
    }

    quadro = requestAnimationFrame(desenhar)
    return () => cancelAnimationFrame(quadro)
    // Com "reduzir movimento", o laço para em repouso e volta quando o estado muda.
  }, [tamanho, estado])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={
        estado === 'falando'
          ? 'Assistente falando'
          : estado === 'pensando'
            ? 'Assistente pensando'
            : estado === 'ouvindo'
              ? 'Assistente ouvindo'
              : 'Assistente em repouso'
      }
      style={{ width: tamanho, height: tamanho }}
    />
  )
}
