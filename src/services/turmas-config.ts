// Serviço da tela "Turmas e disciplinas" (configurações).
// Tudo passa pelo cliente Supabase com RLS do usuário autenticado:
// leitura/escrita limitadas ao vínculo/turmas do próprio professor.

import { supabase } from '@/lib/supabase/client'
import type { TurmaParseada } from '@/lib/turmas-parser'
import type { Turma as TurmaOnboarding, InstituicaoResumo } from './onboarding'

/** Turma da tabela public.turmas (mesma forma de Turma do onboarding). */
export type Turma = TurmaOnboarding

export interface ResumoDisciplina {
  disciplina: string
  turmas: Turma[]
}

export interface VinculoInstituicao {
  instituicaoId: string
  instituicao: InstituicaoResumo | null
  anoLetivo: number
}

/** Anos letivos em que o professor tem vínculo (para o seletor de ano). */
export async function listarAnosComVinculo(professorId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from('vinculos')
    .select('ano_letivo')
    .eq('professor_id', professorId)
    .eq('status', 'ativo')
    .order('ano_letivo', { ascending: false })
  if (error) throw error
  const anos = [...new Set((data ?? []).map((r) => r.ano_letivo as number))]
  return anos
}

/** Vínculo ativo do professor em um ano (instituição resolvida). */
export async function buscarVinculoDoAno(
  professorId: string,
  anoLetivo: number,
): Promise<VinculoInstituicao | null> {
  const { data, error } = await supabase
    .from('vinculos')
    .select('instituicao_id, ano_letivo, instituicoes(id, nome, municipio, uf, codigo_inep)')
    .eq('professor_id', professorId)
    .eq('ano_letivo', anoLetivo)
    .eq('status', 'ativo')
    .order('criado_em', { ascending: false })
    .limit(1)
  if (error) throw error
  const row = data?.[0]
  if (!row) return null
  return {
    instituicaoId: row.instituicao_id,
    instituicao: (row.instituicoes as unknown as InstituicaoResumo) ?? null,
    anoLetivo: row.ano_letivo,
  }
}

/** Lista as turmas do professor (tenant) em uma instituição e ano. */
export async function listarTurmasDoAno(
  professorId: string,
  instituicaoId: string,
  anoLetivo: number,
): Promise<Turma[]> {
  const { data, error } = await supabase
    .from('turmas')
    .select('*')
    .eq('tenant_id', professorId)
    .eq('instituicao_id', instituicaoId)
    .eq('ano_letivo', anoLetivo)
    .order('serie')
    .order('nome')
    .order('disciplina')
  if (error) throw error
  return (data ?? []) as unknown as Turma[]
}

/** Edita disciplina e/ou nome/série de uma turma (RLS limita ao dono). */
export async function atualizarTurma(
  id: string,
  mudancas: { nome?: string; serie?: string; disciplina?: string },
): Promise<void> {
  const { error } = await supabase
    .from('turmas')
    .update({
      ...(mudancas.nome !== undefined ? { nome: mudancas.nome.trim() } : {}),
      ...(mudancas.serie !== undefined ? { serie: mudancas.serie.trim() } : {}),
      ...(mudancas.disciplina !== undefined ? { disciplina: mudancas.disciplina.trim() } : {}),
    })
    .eq('id', id)
  if (error) {
    // unique (tenant, instituicao, ano, serie, nome, disciplina) — virou duplicata
    if (error.code === '23505') {
      throw new Error('Já existe uma turma com essa série, nome e disciplina. Ajuste os valores.')
    }
    throw new Error('Não foi possível salvar a turma. Verifique a conexão e tente novamente.')
  }
}

export async function removerTurma(id: string): Promise<void> {
  const { error } = await supabase.from('turmas').delete().eq('id', id)
  if (error) throw new Error('Não foi possível remover a turma. Tente novamente.')
}

export async function criarTurmas(
  professorId: string,
  instituicaoId: string,
  anoLetivo: number,
  turmas: TurmaParseada[],
): Promise<Turma[]> {
  if (turmas.length === 0) return []
  const payload = turmas.map((t) => ({
    tenant_id: professorId,
    instituicao_id: instituicaoId,
    ano_letivo: anoLetivo,
    nome: t.nome,
    serie: t.serie,
    disciplina: t.disciplina,
  }))
  // unique (tenant, instituicao, ano, serie, nome, disciplina) evita duplicatas;
  // onConflict ignora as que já existem (supabase-js v2: upsert(v, {onConflict, ignoreDuplicates}))
  const { data, error } = await supabase
    .from('turmas')
    .upsert(payload, {
      onConflict: 'tenant_id,instituicao_id,ano_letivo,serie,nome,disciplina',
      ignoreDuplicates: true,
    })
    .select('*')
  if (error) throw new Error('Não foi possível criar as turmas. Tente novamente.')
  return (data ?? []) as unknown as Turma[]
}

// ------------------------------------------------------------------
// Agrupamento por disciplina (visão "Disciplinas")
// ------------------------------------------------------------------

export function agruparPorDisciplina(turmas: Turma[]): ResumoDisciplina[] {
  const mapa = new Map<string, Turma[]>()
  for (const t of turmas) {
    const chave = t.disciplina.trim()
    if (!chave) continue
    const lista = mapa.get(chave) ?? []
    lista.push(t)
    mapa.set(chave, lista)
  }
  return [...mapa.entries()]
    .map(([disciplina, turmas]) => ({ disciplina, turmas }))
    .sort((a, b) => a.disciplina.localeCompare(b.disciplina, 'pt-BR'))
}

// ------------------------------------------------------------------
// Rascunho (nada grava antes da confirmação) — mesma regra do Passo 2
// ------------------------------------------------------------------

export interface ItemRascunho {
  nome: string
  serie: string
  disciplina: string
}

/** Chave lógica da turma dentro do mesmo vínculo: série + nome + disciplina. */
export function chaveTurma(t: { serie: string; nome: string; disciplina: string }): string {
  return [t.serie, t.nome, t.disciplina].map((p) => p.trim().toLowerCase()).join('|')
}

/** Adiciona ao rascunho, sem duplicar o que já está lá ou já foi gravado. */
export function adicionarAoRascunho(
  atuais: ItemRascunho[],
  novas: ItemRascunho[],
  gravadas: Turma[],
): { resultado: ItemRascunho[]; duplicadas: number } {
  const chavesGravadas = new Set(gravadas.map(chaveTurma))
  const chavesRascunho = new Set(atuais.map(chaveTurma))
  const resultado = [...atuais]
  let duplicadas = 0
  for (const nova of novas) {
    const chave = chaveTurma(nova)
    if (chavesRascunho.has(chave) || chavesGravadas.has(chave)) {
      duplicadas += 1
      continue
    }
    chavesRascunho.add(chave)
    resultado.push(nova)
  }
  return { resultado, duplicadas }
}
