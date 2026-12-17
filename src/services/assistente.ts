// Respostas da assistente.
//
// Perguntas simples (escola, turmas, data, hora, agradecimento) são respondidas
// aqui mesmo, de graça e na hora. O resto vai para a IA no servidor (Edge
// Function `assistente`). Se o servidor falhar, cai na resposta local.

import { supabase } from '@/lib/supabase/client'
import type { InstituicaoResumo, Turma } from '@/services/onboarding'

export interface ContextoAssistente {
  nomeProfessor: string
  nomeAssistente: string
  escola: InstituicaoResumo | null
  turmas: Turma[]
  agora?: Date
  anoLetivo?: number
}

export interface ItemHistorico {
  autor: 'professor' | 'assistente'
  texto: string
}

export interface Atalho {
  rotulo: string
  mensagem: string
}

export const ATALHOS: Atalho[] = [
  { rotulo: 'Minhas turmas', mensagem: 'Quais são as minhas turmas?' },
  { rotulo: 'Minha escola', mensagem: 'Em qual escola eu estou?' },
  { rotulo: 'Que dia é hoje?', mensagem: 'Que dia é hoje?' },
  { rotulo: 'O que você faz?', mensagem: 'O que você sabe fazer?' },
]

const normalizar = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios)

function descreverTurmas(turmas: Turma[]): string {
  if (turmas.length === 0) {
    return 'Você ainda não tem turmas cadastradas neste ano. Dá para cadastrar em Turmas e disciplinas, na tela inicial.'
  }
  const lista = turmas
    .slice(0, 6)
    .map((t) => `${t.serie} ${t.nome}${t.disciplina ? `, de ${t.disciplina}` : ''}`)
    .join('; ')
  const resto = turmas.length > 6 ? ` E mais ${turmas.length - 6}.` : ''
  return `Você tem ${turmas.length} ${plural(turmas.length, 'turma', 'turmas')}: ${lista}.${resto}`
}

/** Saudação de abertura da tela, conforme a hora do dia. */
export function saudacao(ctx: ContextoAssistente): string {
  const hora = (ctx.agora ?? new Date()).getHours()
  const periodo = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  return `${periodo}, ${ctx.nomeProfessor}! Eu sou a ${ctx.nomeAssistente}. Em que posso ajudar?`
}

/**
 * Resposta local para perguntas simples. Devolve null quando a pergunta
 * precisa da IA. Sempre curto, em frases faladas, sem markdown.
 */
export function responderLocal(mensagem: string, ctx: ContextoAssistente): string | null {
  const m = normalizar(mensagem)
  const agora = ctx.agora ?? new Date()

  // Só perguntas curtas e diretas ficam aqui; o resto vai para a IA.
  if (m.split(/\s+/).length > 8) return null

  if (/\b(quais|quantas|minhas)\b.*\bturmas?\b/.test(m)) {
    return descreverTurmas(ctx.turmas)
  }
  if (/\b(qual|que|minha)\b.*\b(escola|colegio)\b/.test(m)) {
    if (!ctx.escola) {
      return 'Você ainda não tem escola vinculada neste ano. Escolha a escola na tela inicial.'
    }
    const local = ctx.escola.uf ? `${ctx.escola.municipio}, ${ctx.escola.uf}` : ctx.escola.municipio
    return `Você está na ${ctx.escola.nome}, em ${local}.`
  }
  if (/\b(que|qual)\b.*\b(dia|data)\b/.test(m)) {
    const data = agora.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    return `Hoje é ${data}.`
  }
  if (/\b(que|quantas)\b.*\bhoras?\b/.test(m)) {
    const h = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    return `Agora são ${h}.`
  }
  if (/^(oi|ola|bom dia|boa tarde|boa noite)[\s!.,]*$/.test(m)) {
    return `Olá, ${ctx.nomeProfessor}! Em que posso ajudar?`
  }
  if (/^(muito )?(obrigad[oa]|valeu)[\s!.,]*$/.test(m)) {
    return 'De nada! Estou por aqui.'
  }
  return null
}

const FORA_DO_AR =
  'Agora não consigo pensar em respostas mais longas. Por enquanto eu falo sobre a sua escola, as suas turmas e a data de hoje.'

/** Responde a uma mensagem do professor: local quando dá, IA no servidor no resto. */
export async function responder(
  mensagem: string,
  ctx: ContextoAssistente,
  historico: ItemHistorico[] = [],
): Promise<string> {
  const local = responderLocal(mensagem, ctx)
  if (local) return local

  const { data, error } = await supabase.functions.invoke<{ texto?: string; erro?: string }>(
    'assistente',
    { body: { mensagem, historico: historico.slice(-10), anoLetivo: ctx.anoLetivo } },
  )
  if (error) {
    try {
      const ctxErro = (error as { context?: Response }).context
      const corpo = ctxErro ? ((await ctxErro.json()) as { erro?: string }) : null
      if (corpo?.erro) return corpo.erro
    } catch {
      // usa a mensagem padrão
    }
    return FORA_DO_AR
  }
  return data?.texto?.trim() || FORA_DO_AR
}
