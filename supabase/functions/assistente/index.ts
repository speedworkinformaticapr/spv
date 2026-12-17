import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Respostas livres da assistente, com o Claude.
//
// Contrato:
//   POST application/json
//     { "mensagem": "texto do professor", "historico": [{ "autor": "professor"|"assistente", "texto": "..." }] }
//   Resposta 200: { "texto": "..." }
//   Erros: { "erro": "mensagem em português" } com status 4xx/5xx.
//
// Privacidade:
// - Escola e turmas são lidas aqui, com o token do próprio professor (RLS).
// - Antes de ir ao modelo, o texto passa por `mascarar()`: e-mail, telefone, CPF e
//   números longos viram marcadores. Nomes de alunos ainda não existem no banco;
//   quando existirem, entram na mesma função (Aluno 1, Aluno 2...).
// - Nada do conteúdo vai para o log, só contagem de tokens.
//
// Segredos (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY   obrigatório
//   ANTHROPIC_MODEL     opcional, padrão "claude-haiku-5-5" (o mais barato; meta de margem)

const MODELO_PADRAO = 'claude-haiku-5-5'
const MAX_MENSAGEM = 1000
const MAX_HISTORICO = 10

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

const erro = (req: Request, mensagem: string, status: number) =>
  resposta(req, { erro: mensagem }, status)

/** Tira dados pessoais do texto antes de mandar ao modelo. */
export function mascarar(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[e-mail]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]')
    .replace(/(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g, '[telefone]')
    .replace(/\b\d{8,}\b/g, '[número]')
}

interface ItemHistorico {
  autor: 'professor' | 'assistente'
  texto: string
}

function lerHistorico(valor: unknown): ItemHistorico[] {
  if (!Array.isArray(valor)) return []
  return valor
    .filter(
      (i): i is ItemHistorico =>
        !!i &&
        typeof i === 'object' &&
        (i.autor === 'professor' || i.autor === 'assistente') &&
        typeof i.texto === 'string',
    )
    .slice(-MAX_HISTORICO)
    .map((i) => ({ autor: i.autor, texto: i.texto.slice(0, MAX_MENSAGEM) }))
}

// Regras fixas (ficam no começo do prompt; o contexto do professor vem depois).
const REGRAS = `Você é a secretária por voz de um professor da rede pública brasileira.
Tudo o que você escreve é lido em voz alta.

Como falar:
- Português do Brasil, frases curtas e faladas. Na maioria das vezes, uma a três frases.
- Sem markdown: nada de títulos, negrito, listas com marcadores, tabelas, emojis ou links. Para enumerar, diga "primeiro... depois...".
- Se não souber, diga que não sabe. Nunca invente dados de alunos, notas, frequência, horários ou da escola.
- Uma pergunta por vez quando precisar de mais informação.

O que você faz hoje:
- Conversa e ajuda com o dia a dia do professor: planejar aulas e atividades, ideias de avaliação, redigir recados e comunicados (sempre como rascunho para ele revisar), organizar o dia, explicar a BNCC de forma simples.
- Responde sobre a escola e as turmas dele com os dados do contexto abaixo.

O que você ainda NÃO faz (diga isso com naturalidade se pedirem):
- Lançar chamada, notas ou ocorrências, nem enviar mensagens a ninguém. Isso vai chegar depois, sempre com a confirmação dele na tela.

Marcadores como [e-mail], [telefone], [CPF] ou [número] substituem dados pessoais. Não tente adivinhar o valor real.`

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: cabecalhosCors(req) })
  if (req.method !== 'POST') return erro(req, 'Método não permitido. Use POST.', 405)

  const autorizacao = req.headers.get('authorization') ?? ''
  if (!autorizacao.startsWith('Bearer ')) return erro(req, 'Sessão ausente. Entre novamente.', 401)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: autorizacao } } },
  )
  const { data: sessao, error: erroSessao } = await supabase.auth.getUser()
  if (erroSessao || !sessao.user)
    return erro(req, 'Sessão inválida ou expirada. Entre novamente.', 401)
  const usuarioId = sessao.user.id

  const chave = Deno.env.get('ANTHROPIC_API_KEY')
  if (!chave) return erro(req, 'A assistente ainda não está configurada no servidor.', 503)

  let corpo: { mensagem?: unknown; historico?: unknown; anoLetivo?: unknown }
  try {
    corpo = await req.json()
  } catch {
    return erro(req, 'Envio inválido.', 400)
  }
  const mensagem = typeof corpo.mensagem === 'string' ? corpo.mensagem.trim() : ''
  if (!mensagem) return erro(req, 'Mensagem vazia.', 400)
  if (mensagem.length > MAX_MENSAGEM) return erro(req, 'Mensagem longa demais.', 413)
  const anoLetivo =
    typeof corpo.anoLetivo === 'number' && corpo.anoLetivo > 2000
      ? corpo.anoLetivo
      : new Date().getFullYear()

  // Contexto do professor, lido com o token dele (RLS)
  const [{ data: professor }, { data: prefs }, { data: vinculos }] = await Promise.all([
    supabase.from('professores').select('nome').eq('id', usuarioId).maybeSingle(),
    supabase
      .from('professor_preferencias')
      .select('nome_assistente')
      .eq('professor_id', usuarioId)
      .maybeSingle(),
    supabase
      .from('vinculos')
      .select('instituicoes(id, nome, municipio, uf)')
      .eq('professor_id', usuarioId)
      .eq('ano_letivo', anoLetivo)
      .eq('status', 'ativo')
      .order('criado_em', { ascending: false })
      .limit(1),
  ])
  const escola = (vinculos?.[0]?.instituicoes ?? null) as {
    id: string
    nome: string
    municipio: string
    uf: string | null
  } | null
  let turmas: Array<{ nome: string; serie: string; disciplina: string | null }> = []
  if (escola) {
    const { data } = await supabase
      .from('turmas')
      .select('nome, serie, disciplina')
      .eq('tenant_id', usuarioId)
      .eq('instituicao_id', escola.id)
      .eq('ano_letivo', anoLetivo)
      .order('nome')
    turmas = data ?? []
  }

  const primeiroNome = ((professor?.nome as string | undefined) ?? '').split(' ')[0] || 'professor'
  const nomeAssistente = (prefs?.nome_assistente as string | undefined) || 'Assistente'
  const agora = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
  const contexto = [
    `Seu nome é ${nomeAssistente}. O professor se chama ${primeiroNome}.`,
    `Agora: ${agora} (horário de Brasília). Ano letivo: ${anoLetivo}.`,
    escola
      ? `Escola: ${escola.nome}, ${escola.municipio}${escola.uf ? `-${escola.uf}` : ''}.`
      : 'Escola: nenhuma vinculada neste ano.',
    turmas.length
      ? `Turmas: ${turmas.map((t) => `${t.serie} ${t.nome}${t.disciplina ? ` (${t.disciplina})` : ''}`).join('; ')}.`
      : 'Turmas: nenhuma cadastrada neste ano.',
  ].join('\n')

  const historico = lerHistorico(corpo.historico)
  const mensagens: Anthropic.MessageParam[] = []
  for (const item of historico) {
    mensagens.push({
      role: item.autor === 'professor' ? 'user' : 'assistant',
      content: mascarar(item.texto),
    })
  }
  // A conversa precisa começar com o professor
  while (mensagens.length && mensagens[0].role !== 'user') mensagens.shift()
  mensagens.push({ role: 'user', content: mascarar(mensagem) })

  const cliente = new Anthropic({ apiKey: chave })
  try {
    const r = await cliente.messages.create({
      model: Deno.env.get('ANTHROPIC_MODEL') || MODELO_PADRAO,
      max_tokens: 1024,
      // Conversa curta e falada: sem raciocínio estendido, esforço baixo (custo e rapidez)
      thinking: { type: 'disabled' },
      output_config: { effort: 'low' },
      system: [
        { type: 'text', text: REGRAS, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: contexto },
      ],
      messages: mensagens,
    })

    if (r.stop_reason === 'refusal') {
      return resposta(req, { texto: 'Desculpe, não posso ajudar com isso.' })
    }
    const texto = r.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join(' ')
      .trim()
    console.log('assistente: ok', {
      entrada: r.usage.input_tokens,
      cache: r.usage.cache_read_input_tokens,
      saida: r.usage.output_tokens,
    })
    return resposta(req, {
      texto: texto || 'Não consegui pensar numa resposta agora. Pode repetir?',
    })
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) {
      return erro(req, 'Estou recebendo muitos pedidos agora. Tente de novo em instantes.', 429)
    }
    if (e instanceof Anthropic.AuthenticationError) {
      console.error('assistente: chave recusada')
      return erro(req, 'A assistente está com a configuração inválida no servidor.', 500)
    }
    if (e instanceof Anthropic.APIError) {
      console.error('assistente: erro da API', e.status)
      return erro(req, 'Não consegui responder agora. Tente de novo.', 502)
    }
    console.error('assistente: falha de conexão')
    return erro(req, 'Não consegui responder agora. Tente de novo.', 502)
  }
})
