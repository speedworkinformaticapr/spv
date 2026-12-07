// Serviço de importação do catálogo INEP — somente papel master.
// Toda a escrita passa pelas funções SECURITY DEFINER restritas a master
// (truncar_catalogo_inep, upsert_catalogo_inep, contar_catalogo_inep).

import { supabase } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/types'
import type { LinhaCatalogo } from '@/lib/csv-inep'

export interface ProgressoImportacao {
  loteAtual: number
  totalLotes: number
  gravadas: number
  total: number
}

export interface ResultadoImportacao {
  inseridas: number
  atualizadas: number
  gravadas: number
}

const TAMANHO_LOTE = 500

/** Quantas escolas já estão no catálogo (para o resumo novas/atualizadas). */
export async function contarCatalogo(): Promise<number> {
  const { data, error } = await supabase.rpc('contar_catalogo_inep')
  if (error) throw error
  return (data as number) ?? 0
}

/** Códigos INEP já existentes no catálogo, em pedaços, para montar o resumo. */
export async function listarCodigosCatalogo(): Promise<Set<string>> {
  const codigos = new Set<string>()
  const TAMANHO_PAGINA = 50000
  let de = 0
  // Loop de paginação: range de até 50k por chamada
  for (;;) {
    // Cast manual: o schema referencia/catalogo_inep não está no types
    // público do cliente supabase (client criado com Database de public só).
    const { data, error } = (await supabase
      .schema('referencia' as 'public')
      .from('catalogo_inep' as 'instituicoes')
      .select('codigo_inep')
      .range(de, de + TAMANHO_PAGINA - 1)) as unknown as {
      data: Array<{ codigo_inep: string }> | null
      error: { message: string } | null
    }
    if (error) throw error
    if (!data || data.length === 0) break
    for (const r of data) codigos.add(r.codigo_inep.trim())
    if (data.length < TAMANHO_PAGINA) break
    de += TAMANHO_PAGINA
  }
  return codigos
}

/** Apaga todo o catálogo (modo substituir). Função no banco, só master. */
export async function truncarCatalogo(): Promise<void> {
  const { error } = await supabase.rpc('truncar_catalogo_inep')
  if (error) throw error
}

/** Grava um lote em modo adicionar (upsert por codigo_inep). */
async function gravarLote(
  linhas: LinhaCatalogo[],
): Promise<{ inseridas: number; atualizadas: number }> {
  const { data, error } = await supabase.rpc('upsert_catalogo_inep', {
    lote: linhas as unknown as Json,
  })
  if (error) throw error
  const resultado = (
    data as unknown as Array<{ inseridas: number; atualizadas: number }> | null
  )?.[0]
  return { inseridas: resultado?.inseridas ?? 0, atualizadas: resultado?.atualizadas ?? 0 }
}

/**
 * Gravação em lotes com progresso. Em modo substituir, apaga o catálogo
 * antes de começar. Sempre em modo adicionar/atualizar dentro do import
 * (o truncate já aconteceu, se for o caso).
 */
export async function importarCatalogo(
  linhas: LinhaCatalogo[],
  substituir: boolean,
  aoProgresso?: (p: ProgressoImportacao) => void,
): Promise<ResultadoImportacao> {
  if (substituir) {
    await truncarCatalogo()
  }

  const totalLotes = Math.max(1, Math.ceil(linhas.length / TAMANHO_LOTE))
  let inseridas = 0
  let atualizadas = 0
  let gravadas = 0

  for (let i = 0; i < linhas.length; i += TAMANHO_LOTE) {
    const lote = linhas.slice(i, i + TAMANHO_LOTE)
    const r = await gravarLote(lote)
    inseridas += r.inseridas
    atualizadas += r.atualizadas
    gravadas = Math.min(gravadas + lote.length, linhas.length)
    aoProgresso?.({
      loteAtual: Math.floor(i / TAMANHO_LOTE) + 1,
      totalLotes,
      gravadas,
      total: linhas.length,
    })
    // yield ao event loop entre lotes
    await new Promise((resolve) => setTimeout(resolve, 0))
  }

  return { inseridas, atualizadas, gravadas }
}
