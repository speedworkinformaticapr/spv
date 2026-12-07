// Rodapé de paginação fixo da tela "Consulta catálogo INEP".
// "Página X de Y", total de registros, anterior/próxima e ir para página.

import { useEffect, useState } from 'react'

interface PaginacaoCatalogoProps {
  pagina: number
  totalPaginas: number
  total: number
  carregando: boolean
  onMudarPagina: (p: number) => void
}

function formatarNumero(n: number): string {
  return n.toLocaleString('pt-BR')
}

export function PaginacaoCatalogo({
  pagina,
  totalPaginas,
  total,
  carregando,
  onMudarPagina,
}: PaginacaoCatalogoProps) {
  const [irPara, setIrPara] = useState('')

  // Sincroniza o campo "ir para página" quando a página muda por outro caminho
  // (anterior/próxima, filtros).
  useEffect(() => {
    setIrPara(String(pagina))
  }, [pagina])

  const submitIrPara = () => {
    const n = parseInt(irPara, 10)
    if (!Number.isNaN(n) && n >= 1 && n <= totalPaginas && n !== pagina) {
      onMudarPagina(n)
    }
  }

  const botaoCls =
    'min-h-[40px] px-4 py-1.5 text-sm font-semibold rounded-[14px] border border-white/[0.08] text-white bg-[#1E1E1E] hover:bg-[#2A2A2A] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer'

  return (
    <div className="border-t border-white/[0.08] bg-[#121212] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[#AAAAAA]" aria-live="polite">
          {carregando
            ? 'Carregando…'
            : `Página ${formatarNumero(pagina)} de ${formatarNumero(totalPaginas)} — ${formatarNumero(total)} registros`}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onMudarPagina(pagina - 1)}
            disabled={carregando || pagina <= 1}
            className={botaoCls}
          >
            Anterior
          </button>
          <button
            type="button"
            onClick={() => onMudarPagina(pagina + 1)}
            disabled={carregando || pagina >= totalPaginas}
            className={botaoCls}
          >
            Próxima
          </button>
          <div className="flex items-center gap-1.5">
            <label htmlFor="ir-para-pagina" className="text-sm text-[#AAAAAA] sr-only">
              Ir para página
            </label>
            <input
              id="ir-para-pagina"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={irPara}
              onChange={(e) => setIrPara(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submitIrPara()
                }
              }}
              className="w-16 min-h-[40px] px-2 py-1 text-sm text-center text-white bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
            />
            <button
              type="button"
              onClick={submitIrPara}
              disabled={carregando || totalPaginas <= 1}
              className={botaoCls}
            >
              Ir
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
