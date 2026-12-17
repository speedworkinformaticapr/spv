// Grava a fala do professor pelo microfone (MediaRecorder).
// O áudio fica só na memória até ser enviado para a transcrição.

const TIPOS_PREFERIDOS = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
]

export const DURACAO_MAXIMA_MS = 60_000

export function gravacaoDisponivel(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  )
}

function tipoSuportado(): string | undefined {
  return TIPOS_PREFERIDOS.find((t) => MediaRecorder.isTypeSupported?.(t))
}

export class Gravador {
  private gravador: MediaRecorder | null = null
  private fluxo: MediaStream | null = null
  private pedacos: Blob[] = []
  private limite: number | null = null

  get gravando(): boolean {
    return this.gravador?.state === 'recording'
  }

  /**
   * Começa a gravar. `onLimite` é chamado se passar da duração máxima
   * (quem chamou deve então chamar `parar()`).
   */
  async iniciar(onLimite?: () => void): Promise<void> {
    this.cancelar()
    this.fluxo = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    })
    const tipo = tipoSuportado()
    this.gravador = new MediaRecorder(this.fluxo, tipo ? { mimeType: tipo } : undefined)
    this.pedacos = []
    this.gravador.ondataavailable = (e) => {
      if (e.data.size > 0) this.pedacos.push(e.data)
    }
    this.gravador.start()
    this.limite = window.setTimeout(() => onLimite?.(), DURACAO_MAXIMA_MS)
  }

  /** Para e devolve o áudio gravado (ou null se não havia gravação). */
  parar(): Promise<Blob | null> {
    const g = this.gravador
    if (!g || g.state === 'inactive') {
      this.liberar()
      return Promise.resolve(null)
    }
    return new Promise((resolver) => {
      g.onstop = () => {
        const tipo = (g.mimeType || this.pedacos[0]?.type || 'audio/webm').split(';')[0]
        const audio = new Blob(this.pedacos, { type: tipo })
        this.liberar()
        resolver(audio.size > 0 ? audio : null)
      }
      g.stop()
    })
  }

  /** Descarta a gravação em andamento. */
  cancelar(): void {
    if (this.gravador && this.gravador.state !== 'inactive') {
      this.gravador.onstop = null
      this.gravador.stop()
    }
    this.liberar()
  }

  private liberar() {
    if (this.limite !== null) window.clearTimeout(this.limite)
    this.limite = null
    this.fluxo?.getTracks().forEach((t) => t.stop())
    this.fluxo = null
    this.gravador = null
    this.pedacos = []
  }
}
