// Lista de registros do catálogo INEP: tabela em telas largas,
// cartões empilhados em telas estreitas. Apenas esta área rola.

import type { RegistroCatalogo } from '@/services/consulta-catalogo'

interface ListaCatalogoProps {
  registros: RegistroCatalogo[]
}

function formatarNumero(n: number): string {
  return n.toLocaleString('pt-BR')
}

export function ListaCatalogo({ registros }: ListaCatalogoProps) {
  if (registros.length === 0) {
    return (
      <div className="p-8 text-center">
        <h2 className="text-base font-bold text-white">Nenhum registro encontrado</h2>
        <p className="mt-2 text-sm text-[#AAAAAA]">
          O catálogo está vazio ou nenhum registro corresponde aos filtros. Use o botão
          &ldquo;Importar catálogo&rdquo; acima para gravar o CSV do INEP.
        </p>
      </div>
    )
  }

  return (
    <>
      {/* Tabela em telas médias e largas */}
      <table className="hidden md:table w-full text-sm">
        <caption className="sr-only">Registros do catálogo de escolas do INEP</caption>
        <thead className="sticky top-0 z-10 bg-[#1E1E1E]">
          <tr>
            {['Código INEP', 'Nome da escola', 'Município', 'UF', 'Telefone', 'Dependência'].map(
              (titulo) => (
                <th
                  key={titulo}
                  scope="col"
                  className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wider text-[#AAAAAA] border-b border-white/[0.08]"
                >
                  {titulo}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {registros.map((r) => (
            <tr key={r.codigo_inep} className="border-b border-white/[0.06] hover:bg-[#1E1E1E]">
              <td className="px-3 py-2.5 font-mono text-[#26D5C5] whitespace-nowrap">
                {formatarNumero(Number(r.codigo_inep))}
              </td>
              <td className="px-3 py-2.5 text-white max-w-[24rem] lg:max-w-[32rem]">
                <span className="block truncate" title={r.nome}>
                  {r.nome}
                </span>
              </td>
              <td className="px-3 py-2.5 text-[#DDDDDD] max-w-[14rem]">
                <span className="block truncate" title={r.municipio}>
                  {r.municipio}
                </span>
              </td>
              <td className="px-3 py-2.5 text-[#DDDDDD] whitespace-nowrap">{r.uf}</td>
              <td className="px-3 py-2.5 text-[#DDDDDD] whitespace-nowrap">{r.telefone ?? '—'}</td>
              <td className="px-3 py-2.5 text-[#DDDDDD] whitespace-nowrap">
                {r.dependencia_adm ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Cartões em telas estreitas */}
      <ul className="md:hidden flex flex-col gap-2 p-3" role="list">
        {registros.map((r) => (
          <li
            key={r.codigo_inep}
            className="p-3.5 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]"
          >
            <p className="font-mono text-[#26D5C5] text-sm">
              {formatarNumero(Number(r.codigo_inep))}
            </p>
            <h3 className="mt-0.5 text-base font-semibold text-white leading-snug break-words">
              {r.nome}
            </h3>
            <p className="mt-1 text-sm text-[#AAAAAA]">
              {r.municipio} - {r.uf}
            </p>
            {(r.telefone || r.dependencia_adm) && (
              <p className="mt-0.5 text-xs text-[#6E6E6E]">
                {[r.telefone, r.dependencia_adm].filter(Boolean).join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
