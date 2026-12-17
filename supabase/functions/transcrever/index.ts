import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

// Transcrição de áudio (fala do professor) via OpenAI.
//
// Contrato:
//   POST multipart/form-data
//     audio    (arquivo, obrigatório)  — até 25 MB, formatos aceitos pela OpenAI (webm, mp4, m4a, mp3, wav, ogg...)
//     language (texto, opcional)       — código ISO-639-1, padrão "pt"
//     model    (texto, opcional)       — "gpt-4o-transcribe" (padrão), "gpt-4o-mini-transcribe" ou "whisper-1"
//   Resposta 200: { "texto": "..." }
//   Erros: { "erro": "mensagem em português" } com status 4xx/5xx.
//
// Segurança: Verify JWT deve estar ligado (padrão do Supabase). Além disso, a função
// confirma o token do chamador no endpoint /auth/v1/user antes de gastar a API da OpenAI.
// A chave OPENAI_API_KEY é lida só do ambiente (set_env) e nunca é devolvida.

const MODELOS_PERMITIDOS = ['gpt-4o-transcribe', 'gpt-4o-mini-transcribe', 'whisper-1']
const MODELO_PADRAO = 'gpt-4o-transcribe'
const IDIOMA_PADRAO = 'pt'
const TAMANHO_MAXIMO_BYTES = 25 * 1024 * 1024

// Origens do app: produção (spv.ia.br), previews do Skip (*.goskip.app e *.goskip.dev) e desenvolvimento local.
function origemPermitida(origin: string | null): string | null {
  if (!origin) return null
  try {
    const url = new URL(origin)
    const host = url.hostname
    if (
      url.protocol === 'https:' &&
      (host === 'spv.ia.br' ||
        host.endsWith('.spv.ia.br') ||
        host.endsWith('.goskip.app') ||
        host.endsWith('.goskip.dev'))
    )
      return origin
    if (url.protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1')) return origin
  } catch {
    return null
  }
  return null
}

function cabecalhosCors(req: Request): Record<string, string> {
  const origem = origemPermitida(req.headers.get('origin'))
  const cabecalhos: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (origem) cabecalhos['Access-Control-Allow-Origin'] = origem
  return cabecalhos
}

function resposta(req: Request, corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cabecalhosCors(req) },
  })
}

function erro(req: Request, mensagem: string, status: number): Response {
  return resposta(req, { erro: mensagem }, status)
}

// Confirma no Auth do Supabase que o token pertence a um usuário válido.
async function usuarioAutenticado(token: string): Promise<boolean> {
  const urlBase = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!urlBase || !anon) return false
  try {
    const r = await fetch(`${urlBase}/auth/v1/user`, {
      headers: { apikey: anon, Authorization: `Bearer ${token}` },
    })
    return r.ok
  } catch {
    return false
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cabecalhosCors(req) })
  }
  if (req.method !== 'POST') {
    return erro(req, 'Método não permitido. Use POST.', 405)
  }

  const cabecalhoAuth = req.headers.get('authorization') ?? ''
  const token = cabecalhoAuth.startsWith('Bearer ') ? cabecalhoAuth.slice(7).trim() : ''
  if (!token) {
    return erro(req, 'Sessão ausente. Entre novamente para transcrever.', 401)
  }
  if (!(await usuarioAutenticado(token))) {
    return erro(req, 'Sessão inválida ou expirada. Entre novamente para transcrever.', 401)
  }

  const chaveOpenAI = Deno.env.get('OPENAI_API_KEY')
  if (!chaveOpenAI) {
    // Mensagem genérica: não revela nomes de variáveis nem detalhes internos.
    return erro(
      req,
      'Transcrição temporariamente indisponível: configuração ausente no servidor.',
      500,
    )
  }

  let formulario: FormData
  try {
    formulario = await req.formData()
  } catch {
    return erro(
      req,
      'Não foi possível ler o áudio enviado. Envie um formulário com o campo "audio".',
      400,
    )
  }

  const audio = formulario.get('audio')
  if (!(audio instanceof File) || audio.size === 0) {
    return erro(req, 'Nenhum áudio foi recebido. Grave novamente e tente de novo.', 400)
  }
  if (audio.size > TAMANHO_MAXIMO_BYTES) {
    return erro(req, 'O áudio é grande demais. Grave um trecho menor (até 25 MB).', 413)
  }

  const idiomaInformado = formulario.get('language')
  const idioma =
    typeof idiomaInformado === 'string' && /^[a-z]{2}$/i.test(idiomaInformado.trim())
      ? idiomaInformado.trim().toLowerCase()
      : IDIOMA_PADRAO

  const modeloInformado = formulario.get('model')
  const modelo =
    typeof modeloInformado === 'string' && MODELOS_PERMITIDOS.includes(modeloInformado.trim())
      ? modeloInformado.trim()
      : MODELO_PADRAO

  const envio = new FormData()
  envio.append('file', audio, audio.name || 'audio.webm')
  envio.append('model', modelo)
  envio.append('language', idioma)
  envio.append('response_format', 'json')

  let respostaOpenAI: Response
  try {
    respostaOpenAI = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chaveOpenAI}` },
      body: envio,
    })
  } catch {
    return erro(
      req,
      'Não foi possível falar com o serviço de transcrição. Tente de novo em instantes.',
      502,
    )
  }

  if (!respostaOpenAI.ok) {
    // Detalhes técnicos ficam fora da resposta ao navegador.
    if (respostaOpenAI.status === 401 || respostaOpenAI.status === 403) {
      return erro(
        req,
        'Transcrição temporariamente indisponível: a configuração do serviço não foi aceita pelo servidor.',
        500,
      )
    }
    if (respostaOpenAI.status === 429) {
      return erro(
        req,
        'O serviço de transcrição está ocupado agora. Tente de novo em alguns instantes.',
        429,
      )
    }
    return erro(req, 'Não foi possível transcrever o áudio. Tente gravar novamente.', 502)
  }

  let dados: { text?: unknown }
  try {
    dados = await respostaOpenAI.json()
  } catch {
    return erro(req, 'Não foi possível transcrever o áudio. Tente gravar novamente.', 502)
  }

  const texto = typeof dados.text === 'string' ? dados.text.trim() : ''
  return resposta(req, { texto })
})
