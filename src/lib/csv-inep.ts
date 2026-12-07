// Parser do CSV do catálogo de escolas do INEP.
// Lê 100% no cliente, suporta separador ";" ou "," e codificação
// UTF-8 ou latin1/ISO-8859-1 (padrão dos arquivos do INEP).
// Processamento em chunks com yield ao event loop para não travar a UI.

export interface LinhaCatalogo {
  codigo_inep: string
  nome: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  distrito: string
  municipio: string
  uf: string
  telefone: string
  email: string
  dependencia_adm: string
  categoria_privada: string
  porte: string
  situacao_funcionamento: string
  cnpj_escola: string
  cnpj_mantenedora: string
  ano_censo: string
}

export interface ResumoLeitura {
  totalLinhas: number
  novas: number
  atualizadas: number
  invalidas: number
  linhas: LinhaCatalogo[]
  exemplosInvalidas: string[]
}

// ---------- decodificação ----------

/** Detecta UTF-8 vs latin1 olhando por sequências inválidas de UTF-8. */
function decodificar(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let pareceUtf8 = true
  let naoAscii = 0
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b < 0x80) continue
    naoAscii++
    if (b >= 0xc2 && b <= 0xdf && i + 1 < bytes.length && (bytes[i + 1] & 0xc0) === 0x80) {
      i++
    } else if (
      b >= 0xe0 &&
      b <= 0xef &&
      i + 2 < bytes.length &&
      (bytes[i + 1] & 0xc0) === 0x80 &&
      (bytes[i + 2] & 0xc0) === 0x80
    ) {
      i += 2
    } else {
      pareceUtf8 = false
      break
    }
  }
  if (pareceUtf8 || naoAscii === 0) {
    return new TextDecoder('utf-8').decode(buffer)
  }
  return new TextDecoder('iso-8859-1').decode(buffer)
}

// ---------- CSV simples com aspas ----------

/** Quebra um trecho de CSV em campos (trata aspas duplas escapadas ""). */
function parsearLinha(linha: string, separador: string): string[] {
  const campos: string[] = []
  let atual = ''
  let dentroAspas = false
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]
    if (dentroAspas) {
      if (ch === '"') {
        if (linha[i + 1] === '"') {
          atual += '"'
          i++
        } else {
          dentroAspas = false
        }
      } else {
        atual += ch
      }
    } else if (ch === '"') {
      dentroAspas = true
    } else if (ch === separador) {
      campos.push(atual)
      atual = ''
    } else {
      atual += ch
    }
  }
  campos.push(atual)
  return campos
}

/** Detecta o separador pela linha de cabeçalho. */
function detectarSeparador(cabecalho: string): string {
  const pontoVirgula = (cabecalho.match(/;/g) || []).length
  const virgula = (cabecalho.match(/,/g) || []).length
  return pontoVirgula >= virgula ? ';' : ','
}

// ---------- mapeamento de colunas ----------

const NORMALIZAR = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

// Cabeçalhos do arquivo do INEP → colunas de referencia.catalogo_inep
const MAPA: Array<[string, keyof LinhaCatalogo]> = [
  ['escola', 'nome'],
  ['codigo inep', 'codigo_inep'],
  ['uf', 'uf'],
  ['municipio', 'municipio'],
  ['endereco', 'logradouro'],
  ['telefone', 'telefone'],
  ['dependencia administrativa', 'dependencia_adm'],
  ['categoria escolar', 'categoria_privada'],
  ['categoria administrativa', 'categoria_privada'],
  ['cep', 'cep'],
  ['numero', 'numero'],
  ['complemento', 'complemento'],
  ['bairro', 'bairro'],
  ['distrito', 'distrito'],
  ['email', 'email'],
  ['porte', 'porte'],
  ['situacao de funcionamento', 'situacao_funcionamento'],
  ['cnpj da escola', 'cnpj_escola'],
  ['cnpj da mantenedora', 'cnpj_mantenedora'],
  ['ano censo', 'ano_censo'],
]

function mapearColunas(cabecalho: string[], separador: string): Map<keyof LinhaCatalogo, number> {
  const mapa = new Map<keyof LinhaCatalogo, number>()
  const norm = cabecalho.map((c) => NORMALIZAR(parsearLinha(c, separador)[0] ?? c))
  for (const [cab, destino] of MAPA) {
    const idx = norm.findIndex((c) => c === cab)
    if (idx >= 0 && !mapa.has(destino)) mapa.set(destino, idx)
  }
  // fallback por "começa com" para variações do INEP
  for (const [cab, destino] of MAPA) {
    if (mapa.has(destino)) continue
    const idx = norm.findIndex((c) => c.startsWith(cab))
    if (idx >= 0) mapa.set(destino, idx)
  }
  return mapa
}

// limpa telefone: de "(11) 3456-7890" para "11 3456-7890" e remove tudo vazio
function limparTelefone(v: string): string {
  const t = v.replace(/[^\d()+\-\s]/g, '').trim()
  return t
}

function converterLinha(
  campos: string[],
  mapa: Map<keyof LinhaCatalogo, number>,
): LinhaCatalogo | null {
  const get = (campo: keyof LinhaCatalogo): string => {
    const idx = mapa.get(campo)
    if (idx === undefined) return ''
    return (campos[idx] ?? '').trim()
  }
  const codigo = get('codigo_inep').replace(/\D/g, '')
  const nome = get('nome')
  if (!/^\d{8}$/.test(codigo) || !nome) return null
  const uf = get('uf')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2)
  return {
    codigo_inep: codigo,
    nome,
    cep: get('cep').replace(/\D/g, ''),
    logradouro: get('logradouro'),
    numero: get('numero'),
    complemento: get('complemento'),
    bairro: get('bairro'),
    distrito: get('distrito'),
    municipio: get('municipio'),
    uf,
    telefone: limparTelefone(get('telefone')),
    email: get('email'),
    dependencia_adm: get('dependencia_adm'),
    categoria_privada: get('categoria_privada'),
    porte: get('porte'),
    situacao_funcionamento: get('situacao_funcionamento'),
    cnpj_escola: get('cnpj_escola'),
    cnpj_mantenedora: get('cnpj_mantenedora'),
    ano_censo: get('ano_censo').replace(/\D/g, ''),
  }
}

/** Yield ao event loop a cada N linhas processadas. */
function cederEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Lê o arquivo CSV do INEP e devolve o resumo (sem gravar nada).
 * codigo_inep precisa ser numérico de 8 dígitos e nome não vazio.
 */
export async function lerCsvInep(
  arquivo: File,
  codigosExistentes: Set<string>,
  aoProgresso?: (lidas: number) => void,
): Promise<ResumoLeitura> {
  const buffer = await arquivo.arrayBuffer()
  const texto = decodificar(buffer)

  const brutas = texto.split(/\r\n|\r|\n/)
  if (brutas.length === 0) {
    return {
      totalLinhas: 0,
      novas: 0,
      atualizadas: 0,
      invalidas: 0,
      linhas: [],
      exemplosInvalidas: [],
    }
  }

  const separador = detectarSeparador(brutas[0])
  const cabecalho = parsearLinha(brutas[0], separador)
  const mapa = mapearColunas(cabecalho, separador)

  const linhas: LinhaCatalogo[] = []
  const vistas = new Set<string>()
  const exemplosInvalidas: string[] = []
  let invalidas = 0
  let total = 0

  const CHUNK = 2000
  for (let i = 1; i < brutas.length; i++) {
    const linha = brutas[i].trim()
    if (linha === '') continue
    total++
    const campos = parsearLinha(linha, separador)
    const reg = converterLinha(campos, mapa)
    if (!reg) {
      invalidas++
      if (exemplosInvalidas.length < 5) {
        const nomeBruto = campos[mapa.get('nome') ?? 0] ?? ''
        exemplosInvalidas.push(nomeBruto || `linha ${total + 1}`)
      }
    } else if (vistas.has(reg.codigo_inep)) {
      invalidas++ // código repetido dentro do próprio arquivo
    } else {
      vistas.add(reg.codigo_inep)
      linhas.push(reg)
    }
    if (i % CHUNK === 0) {
      aoProgresso?.(total)
      await cederEventLoop()
    }
  }

  let novas = 0
  let atualizadas = 0
  for (const l of linhas) {
    if (codigosExistentes.has(l.codigo_inep)) atualizadas++
    else novas++
  }

  return { totalLinhas: total, novas, atualizadas, invalidas, linhas, exemplosInvalidas }
}
