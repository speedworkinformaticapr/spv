// Parser simples de frases de turmas em português.
// Extrai disciplina, série e nomes das turmas de uma frase como:
// "seis turmas de matemática do 7º ano, A ao F".
// Não usa IA — apenas heurísticas de texto.

export interface TurmaParseada {
  nome: string
  serie: string
  disciplina: string
}

const NUMEROS_POR_EXTENSO: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  quinze: 15,
  vinte: 20,
}

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Expande sequências de letras completas: "A ao F" -> [A..F], "B-D" -> [B,C,D] */
export function expandirSequenciaLetras(fragmento: string): string[] {
  const t = normalizar(fragmento).replace(/\s+/g, ' ').trim()
  // Formatos aceitos: "a ao f", "a ate f", "a - f", "a até f", "a a f"
  const match = t.match(/([a-z])\s*(?:ao|ate|a|-|–|—)\s*([a-z])/)
  if (match) {
    const inicio = ALFABETO.indexOf(match[1].toUpperCase())
    const fim = ALFABETO.indexOf(match[2].toUpperCase())
    if (inicio >= 0 && fim >= 0 && fim > inicio && fim - inicio <= 30) {
      return ALFABETO.slice(inicio, fim + 1)
    }
  }
  // Lista simples separada por vírgula: "A, B, C"
  const letras = t
    .split(/[,;/]|\s+-\s+/)
    .map((p) => p.trim().replace(/^letra\s*/i, ''))
    .filter((p) => /^[a-z]$/i.test(normalizar(p)))
    .map((p) => p.toUpperCase())
  if (letras.length > 0) return letras
  // Uma única letra
  const unica = t.trim()
  if (/^[a-z]$/i.test(normalizar(unica))) return [unica.toUpperCase()]
  return []
}

/** Extrai a série: "7º ano", "3ª série", "1 ano EF", "maternal", etc. */
function extrairSerie(frase: string): string | null {
  const t = normalizar(frase)
  const mAno = t.match(/(\d{1,2})\s*[ºo°]?\s*ano/)
  if (mAno) return `${mAno[1]}º ano`
  const mSerie = t.match(/(\d{1,2})\s*[ªa°]?\s*(?:serie|s[ée]rie)/)
  if (mSerie) return `${mSerie[1]}ª série`
  const mEja = t.match(/eja\s*([a-z0-9]+)/)
  if (mEja) return `EJA ${mEja[1]}`
  const termosFixos = ['pré-escola', 'pre-escola', 'maternal', 'jardim', 'berçario', 'bercario']
  for (const termo of termosFixos) {
    if (t.includes(termo)) return frase.match(new RegExp(termo, 'i'))?.[0] ?? termo
  }
  return null
}

const PALAVRAS_DISCIPLINA = [
  'matematica',
  'portugues',
  'lingua portuguesa',
  'ciencias',
  'historia',
  'geografia',
  'fisica',
  'quimica',
  'biologia',
  'ingles',
  'espanhol',
  'artes',
  'educacao fisica',
  'filosofia',
  'sociologia',
  'redacao',
  'literatura',
  'informatica',
]

function extrairDisciplina(frase: string): string | null {
  const t = normalizar(frase)
  // Ordena por tamanho para preferir nomes compostos
  const ordenadas = [...PALAVRAS_DISCIPLINA].sort((a, b) => b.length - a.length)
  for (const disc of ordenadas) {
    const idx = t.indexOf(disc)
    if (idx >= 0) {
      const bruto = frase.slice(idx, idx + disc.length).trim()
      // Capitaliza
      return bruto.charAt(0).toUpperCase() + bruto.slice(1)
    }
  }
  return null
}

function extrairQuantidade(frase: string): number | null {
  const t = normalizar(frase)
  const mDigito = t.match(/(\d{1,3})\s*turmas/)
  if (mDigito) return parseInt(mDigito[1], 10)
  for (const [palavra, n] of Object.entries(NUMEROS_POR_EXTENSO)) {
    if (new RegExp(`\\b${palavra}\\b\\s+turmas`).test(t)) return n
  }
  return null
}

/**
 * Interpreta a frase e devolve a lista de turmas.
 * Retorna null quando não consegue interpretar com confiança mínima.
 */
export function interpretarTurmas(frase: string): TurmaParseada[] | null {
  const t = normalizar(frase)
  if (!t || !t.includes('turma')) return null

  const disciplina = extrairDisciplina(frase)
  const serie = extrairSerie(frase)

  // Nomes das turmas: procurar fragmento após vírgula, "letras", "turma X ao Y" etc.
  let nomes: string[] = []
  const fragmentos = frase.split(/,|;|\be\b\s+(?=[A-Za-z]\s)/)
  for (const frag of fragmentos) {
    const f = normalizar(frag)
    if (/([a-z])\s*(ao|ate|a|-)\s*([a-z])/.test(f) || /^[a-z](\s*[,;]\s*[a-z])+$/.test(f)) {
      const expandidas = expandirSequenciaLetras(frag)
      if (expandidas.length > 0) nomes = expandidas
    }
  }

  // "turmas A, B e C" — letras soltas depois de "turmas"
  if (nomes.length === 0) {
    const m = frase.match(/turmas?\s+(.+)$/i)
    if (m) {
      const candidatas = expandirSequenciaLetras(m[1].split(',')[0] ?? m[1])
      nomes = candidatas
    }
  }

  const quantidade = extrairQuantidade(frase)

  // Se tem quantidade mas não nomes: gerar A, B, C... em ordem
  if (nomes.length === 0 && quantidade && quantidade > 0 && quantidade <= 30) {
    nomes = ALFABETO.slice(0, quantidade)
  }

  // Se a quantidade não bate com os nomes extraídos, desconfia (pede confirmação)
  if (quantidade && nomes.length > 0 && quantidade !== nomes.length) {
    // mantém os nomes extraídos; a tela mostra a lista e pede confirmação
  }

  if (!disciplina && !serie && nomes.length === 0) return null

  const discFinal = disciplina ?? 'Geral'
  const serieFinal = serie ?? 'Não informada'

  return nomes.map((nome) => ({
    nome,
    serie: serieFinal,
    disciplina: discFinal,
  }))
}
