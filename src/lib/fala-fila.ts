// Fala em fila, frase a frase (ideia trazida da Andromeda).
//
// O texto é quebrado em frases e cada frase vira um SpeechSynthesisUtterance.
// Assim a fala começa logo na primeira frase, o texto aparece junto com a voz
// e frases longas não são cortadas (o Chrome interrompe falas muito longas).
//
// Hoje usa a voz do navegador. Quando a voz do servidor existir, esta mesma
// fila passa a tocar o áudio que vier dele, sem mudar a tela.

import {
  escolherVoz,
  listarVozesPortugues,
  speechSynthesisDisponivel,
  TONS,
  VELOCIDADES,
  type FalaPreferencias,
  type TomVoz,
} from '@/lib/speech'

export interface PreferenciasFala extends FalaPreferencias {
  tom: TomVoz
  /** Nome exato de uma voz do navegador escolhida pelo professor (opcional). */
  vozNome: string | null
}

export interface EventosFala {
  /** Começou a falar a frase de índice `i` (0, 1, 2…). */
  onFrase?: (i: number, frase: string) => void
  /** Um "pulso" de fala (palavra ou sílaba), para animar a assistente. */
  onPulso?: () => void
  /** A fila terminou ou foi interrompida. */
  onFim?: () => void
}

/** Quebra um texto em frases, mantendo a pontuação. */
export function quebrarEmFrases(texto: string): string[] {
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…;:])\s+/)
    .map((f) => f.trim())
    .filter((f) => f.length > 0)
}

/** A voz do navegador conforme as preferências: primeiro pelo nome, depois pelo tipo. */
export function vozDasPreferencias(prefs: PreferenciasFala): SpeechSynthesisVoice | null {
  if (prefs.vozNome) {
    const exata = listarVozesPortugues().find((v) => v.name === prefs.vozNome)
    if (exata) return exata
  }
  return escolherVoz(prefs.voz)
}

export class FilaDeFala {
  private geracao = 0
  private pulsoTimer: number | null = null

  get disponivel(): boolean {
    return speechSynthesisDisponivel()
  }

  /** Fala o texto inteiro, frase a frase. Interrompe o que estiver falando antes. */
  falar(texto: string, prefs: PreferenciasFala, eventos: EventosFala = {}): void {
    this.parar()
    const frases = quebrarEmFrases(texto)
    if (!this.disponivel || frases.length === 0) {
      eventos.onFim?.()
      return
    }
    const minha = ++this.geracao
    const sintese = window.speechSynthesis
    const voz = vozDasPreferencias(prefs)

    const proxima = (i: number) => {
      if (minha !== this.geracao) return
      if (i >= frases.length) {
        this.pararPulso()
        eventos.onFim?.()
        return
      }
      const u = new SpeechSynthesisUtterance(frases[i])
      if (voz) u.voice = voz
      u.lang = voz?.lang ?? 'pt-BR'
      u.rate = VELOCIDADES[prefs.velocidade]
      u.pitch = TONS[prefs.tom]

      let teveBoundary = false
      u.onstart = () => {
        if (minha !== this.geracao) return
        eventos.onFrase?.(i, frases[i])
        // Nem toda voz avisa as palavras (onboundary). Sem aviso, o pulso imita sílabas.
        this.pararPulso()
        this.pulsoTimer = window.setInterval(() => {
          if (!teveBoundary) eventos.onPulso?.()
        }, 190 / VELOCIDADES[prefs.velocidade])
      }
      u.onboundary = (e) => {
        if (minha !== this.geracao || e.name !== 'word') return
        teveBoundary = true
        eventos.onPulso?.()
      }
      const seguir = () => {
        this.pararPulso()
        proxima(i + 1)
      }
      u.onend = seguir
      u.onerror = seguir
      sintese.speak(u)
    }

    proxima(0)
  }

  /** Para de falar e esvazia a fila. */
  parar(): void {
    this.geracao++
    this.pararPulso()
    if (this.disponivel) window.speechSynthesis.cancel()
  }

  private pararPulso() {
    if (this.pulsoTimer !== null) {
      window.clearInterval(this.pulsoTimer)
      this.pulsoTimer = null
    }
  }
}
