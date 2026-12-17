// Prévia de voz via Web Speech API (speechSynthesis).
// Sem dependências externas — usa as vozes em português do navegador.

export interface FalaPreferencias {
  voz: 'feminina' | 'masculina' | 'neutra'
  velocidade: 'lenta' | 'normal' | 'rapida'
}

export const VELOCIDADES: Record<FalaPreferencias['velocidade'], number> = {
  lenta: 0.7,
  normal: 1,
  rapida: 1.35,
}

/** Tom da voz (pitch do speechSynthesis). */
export type TomVoz = 'grave' | 'normal' | 'agudo'

export const TONS: Record<TomVoz, number> = {
  grave: 0.8,
  normal: 1,
  agudo: 1.25,
}

export function speechSynthesisDisponivel(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

/** Lista de vozes em português disponíveis no navegador. */
export function listarVozesPortugues(): SpeechSynthesisVoice[] {
  if (!speechSynthesisDisponivel()) return []
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('pt'))
}

/**
 * Escolhe uma voz em português conforme a preferência do professor.
 * Heurística: nomes de voz femininos/masculinos costumam estar no nome.
 */
export function escolherVoz(preferencia: FalaPreferencias['voz']): SpeechSynthesisVoice | null {
  const vozes = listarVozesPortugues()
  if (vozes.length === 0) return null

  if (preferencia === 'neutra') {
    // Sem rótulo de gênero confiável — devolve a primeira pt-BR
    return vozes.find((v) => v.lang.toLowerCase() === 'pt-br') ?? vozes[0]
  }

  const alvo =
    preferencia === 'feminina'
      ? [
          'female',
          'feminin',
          'maria',
          'luciana',
          'francisca',
          'joana',
          'luciana',
          'teresa',
          'maria',
        ]
      : ['male', 'masculin', 'daniel', 'ricardo', 'felipe', 'jorge']
  const porNome = vozes.find((v) => alvo.some((a) => v.name.toLowerCase().includes(a)))
  if (porNome) return porNome

  // Fallback: primeira pt-BR
  return vozes.find((v) => v.lang.toLowerCase() === 'pt-br') ?? vozes[0]
}

/** Fala um texto com as preferências. Resolve quando termina (ou falha silenciosamente). */
export function falar(texto: string, prefs: FalaPreferencias, onEnd?: () => void): void {
  if (!speechSynthesisDisponivel()) {
    onEnd?.()
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(texto)
  const voz = escolherVoz(prefs.voz)
  if (voz) utterance.voice = voz
  utterance.lang = voz?.lang ?? 'pt-BR'
  utterance.rate = VELOCIDADES[prefs.velocidade]
  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onEnd?.()
  window.speechSynthesis.speak(utterance)
}

/** Interrompe qualquer fala em andamento. */
export function pararDeFalar(): void {
  if (speechSynthesisDisponivel()) window.speechSynthesis.cancel()
}
