// Transcreve o áudio que o professor gravou na tela da assistente.
//
// - Só aceita usuário logado (JWT do Supabase).
// - O áudio vai direto para a OpenAI e não é guardado em lugar nenhum.
// - Nada do conteúdo (áudio ou texto) é escrito no log.
//
// Segredos (Supabase > Edge Functions > Secrets):
//   OPENAI_API_KEY             obrigatório
//   OPENAI_TRANSCRIBE_MODEL    opcional, padrão "gpt-transcribe"

import { createClient } from 'npm:@supabase/supabase-js@2'

const LIMITE_BYTES = 8 * 1024 * 1024 // ~60 s de áudio comprimido sobra
const TIPOS_ACEITOS = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-m4a',
]

// Ajuda o modelo com palavras do dia a dia da escola.
const CONTEXTO =
  'Professor da rede pública falando com a assistente sobre turmas, chamada, notas, ' +
  'bimestre, plano de aula, atividade, avaliação, recuperação e ocorrência.'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ erro: 'Método não permitido.' }, 405)

  // Confere o usuário pelo token da sessão
  const autorizacao = req.headers.get('Authorization') ?? ''
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: autorizacao } } },
  )
  const { data: sessao, error: erroSessao } = await supabase.auth.getUser()
  if (erroSessao || !sessao.user) return json({ erro: 'Sessão inválida. Entre de novo.' }, 401)

  const chave = Deno.env.get('OPENAI_API_KEY')
  if (!chave) return json({ erro: 'Transcrição ainda não configurada no servidor.' }, 503)

  let audio: File
  try {
    const form = await req.formData()
    const arquivo = form.get('audio')
    if (!(arquivo instanceof File)) return json({ erro: 'Nenhum áudio recebido.' }, 400)
    audio = arquivo
  } catch {
    return json({ erro: 'Envio inválido.' }, 400)
  }

  const tipo = audio.type.split(';')[0].trim().toLowerCase()
  if (!TIPOS_ACEITOS.includes(tipo)) return json({ erro: 'Formato de áudio não aceito.' }, 415)
  if (audio.size === 0) return json({ erro: 'O áudio veio vazio.' }, 400)
  if (audio.size > LIMITE_BYTES) return json({ erro: 'Áudio longo demais.' }, 413)

  const extensao = tipo === 'audio/mp4' || tipo === 'audio/x-m4a' ? 'm4a' : tipo.split('/')[1]
  const envio = new FormData()
  envio.append('file', new File([audio], `fala.${extensao}`, { type: tipo }))
  envio.append('model', Deno.env.get('OPENAI_TRANSCRIBE_MODEL') ?? 'gpt-transcribe')
  envio.append('language', 'pt')
  envio.append('prompt', CONTEXTO)
  envio.append('response_format', 'json')

  const inicio = Date.now()
  const resposta = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}` },
    body: envio,
  })

  if (!resposta.ok) {
    console.error('transcrever: OpenAI respondeu', resposta.status)
    return json({ erro: 'Não consegui transcrever agora. Tente de novo.' }, 502)
  }

  const dados = (await resposta.json()) as { text?: string }
  const texto = (dados.text ?? '').trim()
  console.log('transcrever: ok', {
    bytes: audio.size,
    ms: Date.now() - inicio,
    caracteres: texto.length,
  })
  return json({ texto })
})
