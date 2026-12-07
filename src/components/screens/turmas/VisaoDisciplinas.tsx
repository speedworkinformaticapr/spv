// Visão por disciplina: agrupa as turmas do professor no ano/instituição
// e mostra em quantas turmas cada disciplina é lecionada,
// ex. "Matemática — 5 turmas", com a lista de turmas aberta.

import type { ResumoDisciplina } from '@/services/turmas-config'

interface VisaoDisciplinasProps {
  resumo: ResumoDisciplina[]
}

export function VisaoDisciplinas({ resumo }: VisaoDisciplinasProps) {
  if (resumo.length === 0) {
    return (
      <p className="text-sm text-[#AAAAAA]">
        Nenhuma disciplina ainda. Elas aparecem aqui depois que você cria turmas.
      </p>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {resumo.map((r) => (
        <li
          key={r.disciplina}
          className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-base font-semibold text-white">{r.disciplina}</span>
            <span className="shrink-0 text-sm text-[#26D5C5] font-semibold">
              {r.turmas.length} {r.turmas.length === 1 ? 'turma' : 'turmas'}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#AAAAAA]">
            {r.turmas.map((t) => `${t.serie} ${t.nome}`.trim()).join(', ')}
          </p>
        </li>
      ))}
    </ul>
  )
}
