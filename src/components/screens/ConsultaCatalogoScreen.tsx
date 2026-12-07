// Tela "Consulta catálogo INEP" — somente papel master.
// Cabeçalho fixo no topo (título + filtros), lista rolável no meio,
// paginação fixa no rodapé. Ocupa a largura máxima da janela (exceção
// ao mobile first de 480px deste app). Consulta paginada no banco via RPC.

import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  consultarCatalogo,
  POR_PAGINA,
  type FiltrosCatalogo,
  type PaginaCatalogo,
} from '@/services/consulta-catalogo'
import { FiltrosCatalogoForm } from './consulta-catalogo/FiltrosCatalogoForm'
import { PaginacaoCatalogo } from './consulta-catalogo/PaginacaoCatalogo'
import { ListaCatalogo } from './consulta-catalogo/ListaCatalogo'

interface ConsultaCatalogoScreenProps {
  onVoltar: () => void
  onGoToImportarInep: () => void
}

const FILTROS_VAZIOS: FiltrosCatalogo = { nome: '', municipio: '', uf: '', codigo: '' }

export function ConsultaCatalogoScreen({
  onVoltar,
  onGoToImportarInep,
}: ConsultaCatalogoScreenProps) {
  const { professor } = useAuth()
  const isMaster = professor?.papel === 'master'

  // Filtros digitados (rascunho) e filtros aplicados (disparam a consulta).
  const [rascunho, setRascunho] = useState<FiltrosCatalogo>(FILTROS_VAZIOS)
  const [filtros, setFiltros] = useState<FiltrosCatalogo>(FILTROS_VAZIOS)
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<PaginaCatalogo | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // Controle de concorrência: só a última consulta vale.
  const consultaIdRef = useRef(0)

  // Hooks SEMPRE chamados; a condição de acesso (master) fica DENTRO do efeito
  // (mesma regra da tela de import — evita erro de hooks condicionais).
  useEffect(() => {
    if (!isMaster) return
    const meuId = ++consultaIdRef.current
    setCarregando(true)
    setErro(null)
    consultarCatalogo(filtros, pagina)
      .then((r) => {
        if (consultaIdRef.current !== meuId) return
        setResultado(r)
      })
      .catch(() => {
        if (consultaIdRef.current !== meuId) return
        setResultado(null)
        setErro('Não foi possível consultar o catálogo agora. Verifique a conexão e tente de novo.')
      })
      .finally(() => {
        if (consultaIdRef.current === meuId) setCarregando(false)
      })
  }, [isMaster, filtros, pagina])

  useEffect(() => {
    document.title = 'Consulta catálogo INEP | spv.ia.br'
  }, [])

  // Guarda: papel diferente de master → Acesso restrito (mesma regra da import).
  if (!isMaster) {
    return (
      <div className="min-h-dvh bg-[#121212] text-white px-5 py-6">
        <div
          role="alert"
          className="mx-auto w-full max-w-[480px] p-5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px] text-center"
        >
          <h1 className="text-xl font-bold text-white">Acesso restrito</h1>
          <p className="mt-2 text-sm text-[#AAAAAA]">
            Esta tela é exclusiva do usuário master da plataforma.
          </p>
          <button
            type="button"
            onClick={onVoltar}
            className="mt-6 text-sm font-medium text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded px-3 py-2 cursor-pointer"
          >
            Voltar
          </button>
        </div>
      </div>
    )
  }

  const aplicar = () => {
    setFiltros(rascunho)
    setPagina(1) // ao filtrar, volta à página 1
  }

  const limpar = () => {
    setRascunho(FILTROS_VAZIOS)
    setFiltros(FILTROS_VAZIOS)
    setPagina(1)
  }

  const irParaPagina = (p: number) => {
    setPagina(Math.max(1, p))
  }

  const totalPaginas = Math.max(1, resultado?.totalPaginas ?? 1)
  const paginaSegura = Math.min(pagina, totalPaginas)

  return (
    <div className="w-full h-dvh bg-[#121212] text-white flex flex-col">
      {/* ---------- Cabeçalho fixo: título + filtros ---------- */}
      <header className="shrink-0 border-b border-white/[0.08] bg-[#121212] px-4 pt-4 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onVoltar}
              className="shrink-0 flex items-center gap-1 text-sm font-medium text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded px-2 py-1 cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M10 3L5 8l5 5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Voltar
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToImportarInep}
              className="min-h-[40px] px-4 py-1.5 text-sm font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] hover:bg-[#22BFB0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              Importar catálogo
            </button>
          </div>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-white tracking-tight">
          Consulta catálogo INEP
        </h1>
        <p className="mt-1 text-sm text-[#AAAAAA]">
          Catálogo oficial de escolas do INEP com{' '}
          {resultado ? resultado.total.toLocaleString('pt-BR') : '—'} registros.
        </p>
        <div className="mt-3">
          <FiltrosCatalogoForm
            rascunho={rascunho}
            onChange={setRascunho}
            onAplicar={aplicar}
            onLimpar={limpar}
            carregando={carregando}
          />
        </div>
      </header>

      {/* ---------- Lista rolável no meio ---------- */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {erro && (
          <div
            role="alert"
            className="m-3 p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]"
          >
            <p className="text-sm text-red-300">{erro}</p>
          </div>
        )}
        {carregando && !resultado && (
          <p role="status" className="p-8 text-center text-sm text-[#AAAAAA]">
            Carregando registros…
          </p>
        )}
        {resultado && <ListaCatalogo registros={resultado.registros} />}
      </div>

      {/* ---------- Paginação fixa no rodapé ---------- */}
      <footer className="shrink-0">
        <PaginacaoCatalogo
          pagina={paginaSegura}
          totalPaginas={totalPaginas}
          total={resultado?.total ?? 0}
          carregando={carregando}
          onMudarPagina={irParaPagina}
        />
      </footer>
    </div>
  )
}
