// Respostas da assistente.
//
// Etapa 1: respostas montadas aqui mesmo, com os dados que o app já tem
// (escola e turmas). Nenhum texto sai do aparelho.
// Etapa 3: esta função passa a chamar a IA no servidor (Edge Function do
// Supabase), com a mesma assinatura, e a tela não muda.

import type { InstituicaoResumo, Turma } from '@/services/onboarding'

export interface ContextoAssistente {
  nomeProfessor: string
  nomeAssistente: string
  escola: InstituicaoResumo | null
  turmas: Turma[]
  agora?: Date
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

/** Responde a uma mensagem do professor. Sempre curto, em frases faladas, sem markdown. */
export async function responder(mensagem: string, ctx: ContextoAssistente): Promise<string> {
  const m = normalizar(mensagem)
  const agora = ctx.agora ?? new Date()

  if (/\b(turma|turmas|classe|classes|serie|series)\b/.test(m)) {
    return descreverTurmas(ctx.turmas)
  }
  if (/\b(escola|colegio|instituicao)\b/.test(m)) {
    if (!ctx.escola) {
      return 'Você ainda não tem escola vinculada neste ano. Escolha a escola na tela inicial.'
    }
    const local = ctx.escola.uf ? `${ctx.escola.municipio}, ${ctx.escola.uf}` : ctx.escola.municipio
    return `Você está na ${ctx.escola.nome}, em ${local}.`
  }
  if (/\b(dia|data|hoje)\b/.test(m)) {
    const data = agora.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    return `Hoje é ${data}.`
  }
  if (/\b(hora|horas)\b/.test(m)) {
    const h = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    return `Agora são ${h}.`
  }
  if (/\b(o que (voce )?(sabe|faz|pode)|ajuda|ajudar)\b/.test(m)) {
    return (
      'Por enquanto eu falo sobre a sua escola, as suas turmas e a data de hoje. ' +
      'Em breve vou ouvir o que você ditar, lançar chamada e notas com a sua confirmação e ajudar a planejar aulas.'
    )
  }
  if (/\b(oi|ola|bom dia|boa tarde|boa noite)\b/.test(m)) {
    return `Olá, ${ctx.nomeProfessor}! Em que posso ajudar?`
  }
  if (/\b(obrigad[oa]|valeu)\b/.test(m)) {
    return 'De nada! Estou por aqui.'
  }
  return (
    'Ainda não sei responder isso. Por enquanto eu falo sobre a sua escola, as suas turmas e a data de hoje. ' +
    'Logo vou entender pedidos mais livres.'
  )
}
