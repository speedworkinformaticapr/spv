// Filtros da tela "Consulta catálogo INEP": nome, município, UF e código.
// Labels associados por htmlFor/id, botão Limpar acessível.

import { useId } from 'react'
import type { FiltrosCatalogo } from '@/services/consulta-catalogo'

// 27 unidades federativas (26 estados + DF), ordem oficial do IBGE.
const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
]

const inputCls =
  'w-full min-h-[44px] px-3 py-2 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] focus-visible:border-transparent'

const labelCls = 'block text-sm font-semibold text-white mb-1.5'

interface FiltrosCatalogoFormProps {
  rascunho: FiltrosCatalogo
  onChange: (f: FiltrosCatalogo) => void
  onAplicar: () => void
  onLimpar: () => void
  carregando: boolean
}

export function FiltrosCatalogoForm({
  rascunho,
  onChange,
  onAplicar,
  onLimpar,
  carregando,
}: FiltrosCatalogoFormProps) {
  const idNome = useId()
  const idMunicipio = useId()
  const idUf = useId()
  const idCodigo = useId()

  const temFiltro =
    rascunho.nome.trim() !== '' ||
    rascunho.municipio.trim() !== '' ||
    rascunho.uf !== '' ||
    rascunho.codigo.trim() !== ''

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onAplicar()
      }}
      className="flex flex-col gap-3"
      aria-label="Filtros da consulta"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor={idNome} className={labelCls}>
            Nome da escola
          </label>
          <input
            id={idNome}
            type="text"
            autoComplete="off"
            value={rascunho.nome}
            onChange={(e) => onChange({ ...rascunho, nome: e.target.value })}
            placeholder="Ex.: Municipal"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={idMunicipio} className={labelCls}>
            Município
          </label>
          <input
            id={idMunicipio}
            type="text"
            autoComplete="off"
            value={rascunho.municipio}
            onChange={(e) => onChange({ ...rascunho, municipio: e.target.value })}
            placeholder="Ex.: São Paulo"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={idUf} className={labelCls}>
            UF
          </label>
          <select
            id={idUf}
            value={rascunho.uf}
            onChange={(e) => onChange({ ...rascunho, uf: e.target.value })}
            className={inputCls}
          >
            <option value="">Todas as UFs</option>
            {UFS.map((sigla) => (
              <option key={sigla} value={sigla}>
                {sigla}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={idCodigo} className={labelCls}>
            Código INEP
          </label>
          <input
            id={idCodigo}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={rascunho.codigo}
            onChange={(e) => onChange({ ...rascunho, codigo: e.target.value })}
            placeholder="8 dígitos"
            className={inputCls}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={carregando}
          className="min-h-[44px] px-5 py-2 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          {carregando ? 'Buscando…' : 'Buscar'}
        </button>
        <button
          type="button"
          onClick={onLimpar}
          disabled={!temFiltro}
          className="min-h-[44px] px-5 py-2 text-base font-medium text-[#AAAAAA] bg-transparent rounded-[24px] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
        >
          Limpar filtros
        </button>
      </div>
    </form>
  )
}
