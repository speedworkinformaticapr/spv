// Serviço de dados do onboarding em 3 etapas.
// Tudo passa pelo cliente Supabase com RLS do usuário autenticado.

import { supabase } from '@/lib/supabase/client'
import type { TurmaParseada } from '@/lib/turmas-parser'

/** Linha de referencia.catalogo_inep (schema fora do types público). */
type LinhaCatalogoLocal = Record<
  | 'ano_censo'
  | 'bairro'
  | 'categoria_privada'
  | 'cep'
  | 'cnpj_escola'
  | 'cnpj_mantenedora'
  | 'codigo_inep'
  | 'complemento'
  | 'dependencia_adm'
  | 'distrito'
  | 'email'
  | 'logradouro'
  | 'municipio'
  | 'nome'
  | 'numero'
  | 'porte'
  | 'situacao_funcionamento'
  | 'telefone'
  | 'uf',
  string | null
>

export interface InstituicaoResumo {
  id: string
  nome: string
  municipio: string
  uf: string | null
  codigo_inep: string | null
}

export interface ItemBuscaCadastrada extends InstituicaoResumo {
  origem: 'cadastrada'
}

export interface ItemBuscaCatalogo {
  codigo_inep: string
  nome: string
  municipio: string
  uf: string
}

export interface Turma {
  id: string
  tenant_id: string
  instituicao_id: string
  ano_letivo: number
  nome: string
  serie: string
  disciplina: string
}

export interface Preferencias {
  nome_assistente: string
  voz: 'feminina' | 'masculina' | 'neutra'
  velocidade: 'lenta' | 'normal' | 'rapida'
}

export interface EstadoOnboarding {
  passo: 1 | 2 | 3
  vinculoId: string | null
  instituicao: InstituicaoResumo | null
  anoLetivo: number
}

// ------------------------------------------------------------------
// Busca de escolas
// ------------------------------------------------------------------

export async function buscarEscolasCadastradas(termo: string): Promise<ItemBuscaCadastrada[]> {
  const { data, error } = await supabase.rpc('buscar_escolas', { termo })
  if (error) throw error
  return (data ?? []) as unknown as ItemBuscaCadastrada[]
}

export async function buscarEscolasCatalogo(termo: string): Promise<ItemBuscaCatalogo[]> {
  const { data, error } = await supabase.rpc('buscar_catalogo_inep', { termo })
  if (error) throw error
  return (data ?? []) as unknown as ItemBuscaCatalogo[]
}

/**
 * Escolhe uma escola do catálogo: insere em instituicoes copiando os dados
 * oficiais (on conflict do nothing) e devolve o id pelo codigo_inep.
 * Se já existe, devolve o id existente.
 */
export async function importarDoCatalogo(
  item: ItemBuscaCatalogo,
  criadoPor: string,
): Promise<string> {
  // 1. Já existe? usa direto
  const { data: existente } = await supabase
    .from('instituicoes')
    .select('id')
    .eq('codigo_inep', item.codigo_inep)
    .maybeSingle()
  if (existente) return existente.id

  // 2. Busca a linha completa no catálogo para copiar os dados oficiais.
  // Cast para o tipo da linha do catálogo: o schema referencia/catalogo_inep
  // não está tipado em supabase types (client com Database público só).
  const { data: catalogo } = (await supabase
    .schema('referencia' as 'public')
    .from('catalogo_inep' as 'instituicoes')
    .select('*')
    .eq('codigo_inep', item.codigo_inep)
    .maybeSingle()) as unknown as { data: LinhaCatalogoLocal | null }

  if (catalogo) {
    const { error: insertError } = await supabase.from('instituicoes').upsert(
      {
        nome: catalogo.nome,
        municipio: catalogo.municipio,
        uf: catalogo.uf,
        codigo_inep: catalogo.codigo_inep,
        ano_censo: catalogo.ano_censo as unknown as number,
        cep: (catalogo as unknown as { cep?: string | null }).cep ?? null,
        logradouro: catalogo.logradouro,
        numero: catalogo.numero,
        complemento: catalogo.complemento,
        bairro: catalogo.bairro,
        distrito: catalogo.distrito,
        telefone: catalogo.telefone,
        email: catalogo.email,
        dependencia_adm: catalogo.dependencia_adm,
        categoria_privada: catalogo.categoria_privada,
        porte: catalogo.porte,
        situacao_funcionamento: catalogo.situacao_funcionamento,
        cnpj_escola: catalogo.cnpj_escola,
        cnpj_mantenedora: catalogo.cnpj_mantenedora,
        status: 'verificado',
        origem: 'inep',
        criado_por: criadoPor,
      },
      { onConflict: 'codigo_inep', ignoreDuplicates: true },
    )
    if (insertError) throw insertError
  } else {
    // fallback: insere o mínimo vindo da busca
    const { error: insertError } = await supabase.from('instituicoes').insert({
      nome: item.nome,
      municipio: item.municipio,
      uf: item.uf,
      codigo_inep: item.codigo_inep,
      status: 'verificado',
      origem: 'inep',
      criado_por: criadoPor,
    })
    if (insertError) {
      // Corrida com outra aba/sessão: outro usuário já inseriu esta escola
      const { data: rebusca } = await supabase
        .from('instituicoes')
        .select('id')
        .eq('codigo_inep', item.codigo_inep)
        .maybeSingle()
      if (!rebusca) throw insertError
    }
  }

  // 3. Recupera o id pelo codigo_inep (garante id existente ou recém-inserido)
  const { data: final, error: finalError } = await supabase
    .from('instituicoes')
    .select('id')
    .eq('codigo_inep', item.codigo_inep)
    .maybeSingle()
  if (finalError) throw finalError
  if (!final) throw new Error('Falha ao vincular a escola do catálogo. Tente novamente.')
  return final.id
}

/** Cria instituição manual (sem codigo_inep) com criado_por do usuário. */
export async function criarInstituicaoManual(
  nome: string,
  municipio: string,
  criadoPor: string,
): Promise<InstituicaoResumo> {
  const { data, error } = await supabase
    .from('instituicoes')
    .insert({ nome, municipio, criado_por: criadoPor })
    .select('id, nome, municipio, uf, codigo_inep')
    .single()
  if (error) throw error
  return data as InstituicaoResumo
}

// ------------------------------------------------------------------
// Vínculos
// ------------------------------------------------------------------

export async function gravarVinculo(
  professorId: string,
  instituicaoId: string,
  anoLetivo: number,
): Promise<string> {
  // Se já existe vínculo com a mesma escola/ano, reutiliza (não duplica)
  const { data: existente } = await supabase
    .from('vinculos')
    .select('id')
    .eq('professor_id', professorId)
    .eq('instituicao_id', instituicaoId)
    .eq('ano_letivo', anoLetivo)
    .maybeSingle()
  if (existente) return existente.id

  const { data, error } = await supabase
    .from('vinculos')
    .insert({
      professor_id: professorId,
      instituicao_id: instituicaoId,
      ano_letivo: anoLetivo,
      status: 'ativo',
    })
    .select('id')
    .single()
  if (error) {
    // Se foi corrida com outra aba, tenta buscar de novo
    if (error.code === '23505') {
      const { data: rebusca } = await supabase
        .from('vinculos')
        .select('id')
        .eq('professor_id', professorId)
        .eq('instituicao_id', instituicaoId)
        .eq('ano_letivo', anoLetivo)
        .maybeSingle()
      if (rebusca) return rebusca.id
    }
    throw error
  }
  return data.id
}

/** Vínculo em ano anterior (para o cartão "Continuar em X em <ano atual>"). */
export async function buscarVinculoAnterior(
  professorId: string,
  anoAtual: number,
): Promise<{ instituicao: InstituicaoResumo; anoLetivo: number } | null> {
  const { data, error } = await supabase
    .from('vinculos')
    .select('instituicao_id, ano_letivo, instituicoes(id, nome, municipio, uf, codigo_inep)')
    .eq('professor_id', professorId)
    .eq('status', 'ativo')
    .neq('ano_letivo', anoAtual)
    .order('ano_letivo', { ascending: false })
    .limit(1)
  if (error) throw error
  const row = data?.[0]
  if (!row || !row.instituicoes) return null
  return {
    instituicao: row.instituicoes as unknown as InstituicaoResumo,
    anoLetivo: row.ano_letivo,
  }
}

// ------------------------------------------------------------------
// Turmas
// ------------------------------------------------------------------

export async function listarTurmas(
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
    .order('nome')
  if (error) throw error
  return (data ?? []) as unknown as Turma[]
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
  // onConflict ignora as que já existem
  const { data, error } = await supabase
    .from('turmas')
    .upsert(payload, {
      onConflict: 'tenant_id,instituicao_id,ano_letivo,serie,nome,disciplina',
      ignoreDuplicates: true,
    })
    .select('*')
  if (error) throw error
  return (data ?? []) as unknown as Turma[]
}

export async function removerTurma(id: string): Promise<void> {
  const { error } = await supabase.from('turmas').delete().eq('id', id)
  if (error) throw error
}

// ------------------------------------------------------------------
// Preferências
// ------------------------------------------------------------------

export async function salvarPreferencias(professorId: string, prefs: Preferencias): Promise<void> {
  const { error } = await supabase.from('professor_preferencias').upsert({
    professor_id: professorId,
    nome_assistente: prefs.nome_assistente.trim() || 'Assistente',
    voz: prefs.voz,
    velocidade: prefs.velocidade,
    atualizado_em: new Date().toISOString(),
  })
  if (error) throw error
}

export async function carregarPreferencias(professorId: string): Promise<Preferencias | null> {
  const { data, error } = await supabase
    .from('professor_preferencias')
    .select('*')
    .eq('professor_id', professorId)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    nome_assistente: data.nome_assistente,
    voz: data.voz as Preferencias['voz'],
    velocidade: data.velocidade as Preferencias['velocidade'],
  }
}

// ------------------------------------------------------------------
// Estado do onboarding (retomada)
// ------------------------------------------------------------------

/** Descobre em qual passo o usuário parou, olhando o que já está gravado. */
export async function carregarEstadoOnboarding(
  professorId: string,
  anoAtual: number,
): Promise<EstadoOnboarding> {
  const estado: EstadoOnboarding = {
    passo: 1,
    vinculoId: null,
    instituicao: null,
    anoLetivo: anoAtual,
  }

  // Vínculo no ano atual?
  const { data: vinculos } = await supabase
    .from('vinculos')
    .select('id, ano_letivo, instituicoes(id, nome, municipio, uf, codigo_inep)')
    .eq('professor_id', professorId)
    .eq('status', 'ativo')
    .order('ano_letivo', { ascending: false })
    .order('criado_em', { ascending: false })

  const vinculoAtual = vinculos?.find((v) => v.ano_letivo === anoAtual && v.instituicoes)
  if (vinculoAtual && vinculoAtual.instituicoes) {
    estado.vinculoId = vinculoAtual.id
    estado.instituicao = vinculoAtual.instituicoes as unknown as InstituicaoResumo
    estado.anoLetivo = vinculoAtual.ano_letivo
    estado.passo = 2
  } else if (vinculos && vinculos.length > 0 && vinculos[0].instituicoes) {
    // Tem vínculo em ano anterior: também começa no passo 2 (vínculo atual é
    // criado pelo cartão "continuar" ou pela busca)
    estado.passo = 1
  }

  // Já tem turmas neste vínculo? vai para o passo 3
  if (estado.vinculoId && estado.instituicao) {
    const turmas = await listarTurmas(professorId, estado.instituicao.id, estado.anoLetivo)
    if (turmas.length > 0) estado.passo = 3
  }

  return estado
}

/**
 * O onboarding está concluído? Concluído = vínculo ativo no ano atual
 * E preferências já salvas. Usado pelo Index para decidir entre Início
 * e Onboarding no login.
 */
export async function temOnboardingConcluido(
  professorId: string,
  anoAtual: number,
): Promise<boolean> {
  const { data: vinculo } = await supabase
    .from('vinculos')
    .select('id')
    .eq('professor_id', professorId)
    .eq('status', 'ativo')
    .eq('ano_letivo', anoAtual)
    .limit(1)
    .maybeSingle()
  if (!vinculo) return false

  const prefs = await carregarPreferencias(professorId)
  return prefs !== null
}
