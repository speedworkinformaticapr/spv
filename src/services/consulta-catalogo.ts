// Serviço de consulta ao catálogo INEP — somente papel master.
// A consulta paginada com filtros roda no banco via RPC
// public.consultar_catalogo_inep (SECURITY DEFINER, restrita a master),
// porque o catálogo pode ter ~226 mil linhas.

import { supabase } from '@/lib/supabase/client'

export interface FiltrosCatalogo {
  nome: string
  municipio: string
  uf: string // '' = todas
  codigo: string
}

export interface RegistroCatalogo {
  codigo_inep: string
  nome: string
  municipio: string
  uf: string
  telefone: string | null
  dependencia_adm: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  bairro: string | null
  situacao_funcionamento: string | null
  porte: string | null
  email: string | null
}

export interface PaginaCatalogo {
  total: number
  totalPaginas: number
  pagina: number
  registros: RegistroCatalogo[]
}

export const POR_PAGINA = 50

/**
 * Busca uma página do catálogo com filtros. Paginação 100% no banco.
 * Quando nenhum registro casa (ou a página pedida ficou além do fim),
 * a RPC devolve UMA linha só de metadados (campos de registro nulos).
 */
export async function consultarCatalogo(
  filtros: FiltrosCatalogo,
  pagina: number,
  porPagina: number = POR_PAGINA,
): Promise<PaginaCatalogo> {
  const { data, error } = await supabase.rpc('consultar_catalogo_inep', {
    p_nome: filtros.nome.trim() || null,
    p_municipio: filtros.municipio.trim() || null,
    p_uf: filtros.uf.trim() || null,
    p_codigo: filtros.codigo.trim() || null,
    p_pagina: pagina,
    p_por_pagina: porPagina,
  })
  if (error) throw error

  const linhas = (data ?? []) as Array<{
    total: number
    total_paginas: number
    pagina: number
    codigo_inep: string | null
    nome: string | null
    municipio: string | null
    uf: string | null
    telefone: string | null
    dependencia_adm: string | null
    cep: string | null
    logradouro: string | null
    numero: string | null
    bairro: string | null
    situacao_funcionamento: string | null
    porte: string | null
    email: string | null
  }>

  // Sem linha nenhuma = RPC antiga em cache ou resposta inesperada.
  if (linhas.length === 0) {
    return { total: 0, totalPaginas: 0, pagina: 1, registros: [] }
  }

  const total = Number(linhas[0].total ?? 0)
  const totalPaginas = Math.max(1, Number(linhas[0].total_paginas ?? 0))
  const paginaEfetiva = Math.min(Math.max(1, Number(linhas[0].pagina ?? pagina)), totalPaginas)

  // Linha só de metadados: todos os campos de registro nulos → sem registros.
  const registros = linhas
    .filter((l) => l.codigo_inep != null && l.nome != null)
    .map((l) => ({
      codigo_inep: String(l.codigo_inep ?? '').trim(),
      nome: l.nome ?? '',
      municipio: l.municipio ?? '',
      uf: String(l.uf ?? '').trim(),
      telefone: l.telefone,
      dependencia_adm: l.dependencia_adm,
      // Campos extras (cep, logradouro, numero, bairro, situacao_funcionamento,
      // porte, email) podem existir na RPC e vir nulos: leitura segura.
      cep: l.cep ?? null,
      logradouro: l.logradouro ?? null,
      numero: l.numero ?? null,
      bairro: l.bairro ?? null,
      situacao_funcionamento: l.situacao_funcionamento ?? null,
      porte: l.porte ?? null,
      email: l.email ?? null,
    }))

  return { total, totalPaginas, pagina: paginaEfetiva, registros }
}
