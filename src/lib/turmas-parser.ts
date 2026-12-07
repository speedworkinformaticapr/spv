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

// ------------------------------------------------------------------
// Pares série + letra espalhados na frase:
// "6º A, 6º B, 7º A, 7º B, 8º A", "6ª B", "9º ano C", "6o A", "8A".
// ------------------------------------------------------------------

interface ParSerieLetra {
  serie: string
  nome: string
}

// A letra do par não pode estar colada a outra letra ("6º Ano" não é turma A
// de série 6? — evita falso positivo) nem seguida de intervalo ("7º ano A ao
// F" é sequência, não o par "7º A").

const NAO_LETRA = '(?![a-zà-ú])(?!\\s*(?:ao|ate)\\b)'
// Exige marcador ordinal ("6º", "6ª", "6°", "6o") antes da letra. O "o"
// solto não pode estar colado a outra letra, para não casar com "ou"
// ("2 ou 3 turmas" não pode virar uma turma "U").
const RE_PAR_MARCADO = new RegExp(
  `(\\d{1,2})\\s*(?:[ºª°]|o(?![a-zà-ú]))\\s*(?:\\bano\\b|\\bserie\\b|s[ée]rie)?\\s*(?:[-–—]\\s*)?([A-Za-z])${NAO_LETRA}`,
  'gi',
)
// Exige a palavra "ano"/"série": "9 ano C", "3ª série B".
const RE_PAR_ANO = new RegExp(
  `(\\d{1,2})\\s*(?:\\bano\\b|\\bserie\\b|s[ée]rie)\\s*(?:[-–—]\\s*)?([A-Za-z])${NAO_LETRA}`,
  'gi',
)
// Sem marcador: só aceita letra MAIÚSCULA ("6 A", "6A"), para não confundir
// com trechos como "de 6 a 8 alunos".
const RE_PAR_SIMPLES = new RegExp(`(\\d{1,2})\\s*[-–—]?\\s*([A-Z])(?![A-Za-z])${NAO_LETRA}`, 'g')
// Uma série com várias letras ligadas por "e" ou vírgula, sem intervalo:
// "6º ano A e B", "7ª série A, B e C".
const RE_PAR_GRUPO = new RegExp(
  `(\\d{1,2})\\s*(?:[ºª°]|o(?![a-zà-ú]))?\\s*(?:\\bano\\b|\\bserie\\b|s[ée]rie)?\\s+([A-Za-z](?:\\s*[,;]?\\s*e\\s+|\\s*[,;]\\s*)+[A-Za-z])${NAO_LETRA}`,
  'gi',
)

function serieDoPar(numero: string, trecho: string): string {
  const tn = normalizar(trecho)
  if (tn.includes('serie') || trecho.includes('ª')) return `${numero}ª série`
  return `${numero}º ano`
}

/** Casa um fragmento inteiro como par série+letra ("6º A", "9º ano c"). */
function parDeFragmentoInteiro(frag: string): ParSerieLetra | null {
  const t = normalizar(frag).replace(/\s+/g, ' ').trim()
  const m = t.match(
    /^(\d{1,2})\s*(?:[ºo°ª]|ano\b|serie\b)?\s*(?:(?:ano|serie)\b\s*)?(?:[-–—]\s*)?([a-z])$/,
  )
  if (!m) return null
  // Sem marcador algum ("6 a") não conta como par neste modo.
  if (!/[ºo°]|ano|serie/.test(m[0])) return null
  return { serie: serieDoPar(m[1], frag), nome: m[2].toUpperCase() }
}

/**
 * Extrai todos os pares série+letra da frase, na ordem em que aparecem.
 * Também aceita letras soltas depois de uma série já citada:
 * "6º ano: A, B, C".
 */
export function extrairParesSerieLetra(frase: string): ParSerieLetra[] {
  const vistos = new Set<string>()
  const pares: ParSerieLetra[] = []
  const adicionar = (serie: string, nome: string) => {
    const chave = `${serie}|${nome}`
    if (vistos.has(chave)) return
    vistos.add(chave)
    pares.push({ serie, nome })
  }

  for (const re of [RE_PAR_MARCADO, RE_PAR_ANO, RE_PAR_SIMPLES]) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(frase)) !== null) {
      adicionar(serieDoPar(m[1], m[0]), m[2].toUpperCase())
      if (m.index === re.lastIndex) re.lastIndex += 1
    }
  }

  // Letras soltas após uma série já citada
  let serieCorrente: string | null = null
  for (const frag of frase.split(/[,;:]|\s+e\s+/i)) {
    const f = frag.trim()
    if (!f) continue
    const parInteiro = parDeFragmentoInteiro(f)
    if (parInteiro) {
      adicionar(parInteiro.serie, parInteiro.nome)
      serieCorrente = parInteiro.serie
      continue
    }
    const mLetra = normalizar(f).match(/^(?:letra\s+)?([a-z])$/)
    if (mLetra && serieCorrente) {
      adicionar(serieCorrente, mLetra[1].toUpperCase())
      continue
    }
    const serie = extrairSerie(f)
    if (serie) serieCorrente = serie
  }

  // "6º ano A e B" / "7ª série A, B e C" — letras unidas após uma série
  const paresAntes = pares.length
  for (const m of frase.matchAll(RE_PAR_GRUPO)) {
    const serieGrupo = serieDoPar(m[1], m[0])
    for (const letra of m[2].match(/[A-Za-z]/g) ?? []) {
      adicionar(serieGrupo, letra.toUpperCase())
    }
  }
  if (paresAntes === 0 && pares.length > 0) return pares

  return pares
}

/**
 * Interpreta a frase e devolve a lista de turmas.
 * Retorna null quando não consegue interpretar com confiança mínima.
 */
export function interpretarTurmas(frase: string): TurmaParseada[] | null {
  const t = normalizar(frase)
  if (!t || !t.trim()) return null

  // Pares série + letra ("6º A, 6º B, 7º A") têm prioridade — exceto quando a
  // frase também fala de "turmas" com intervalo de letras ("A ao F"), formato
  // antigo que o bloco abaixo já resolve.
  const temIntervalo = /\b[a-z]\s*(?:ao|ate|a|[-–—])\s*[a-z]\b/.test(t)
  if (!temIntervalo || !t.includes('turma')) {
    const pares = extrairParesSerieLetra(frase)
    if (pares.length > 0) {
      const disciplina = extrairDisciplina(frase) ?? 'Geral'
      return pares.map((p) => ({ nome: p.nome, serie: p.serie, disciplina }))
    }
  }

  if (!t.includes('turma')) return null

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
