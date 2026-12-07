// Card de uma turma gravada: mostra série, nome, disciplina e ano.
// No ano corrente (professor) permite editar (disciplina e nome/série,
// inline, com rascunho local confirmado pelo botão) e remover.
// Em anos anteriores ou modo consulta: somente leitura.

import { useState, useId } from 'react'
import type { Turma } from '@/services/turmas-config'

const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#121212] border border-white/[0.08] rounded-[24px] placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

interface TurmaCardProps {
  turma: Turma
  podeEditar: boolean
  editando: boolean
  onIniciarEdicao: () => void
  onFecharEdicao: () => void
  onSalvar: (mudancas: { nome: string; serie: string; disciplina: string }) => Promise<void>
  onRemover: () => Promise<void>
}

export function TurmaCard({
  turma,
  podeEditar,
  editando,
  onIniciarEdicao,
  onFecharEdicao,
  onSalvar,
  onRemover,
}: TurmaCardProps) {
  const [nome, setNome] = useState(turma.nome)
  const [serie, setSerie] = useState(turma.serie)
  const [disciplina, setDisciplina] = useState(turma.disciplina)
  const [salvando, setSalvando] = useState(false)
  const [removendo, setRemovendo] = useState(false)
  const [erroLocal, setErroLocal] = useState<string | null>(null)

  const idNome = useId()
  const idSerie = useId()
  const idDisc = useId()

  const salvar = async () => {
    const novoNome = nome.trim()
    const novaSerie = serie.trim()
    const novaDisciplina = disciplina.trim()
    if (!novoNome || !novaSerie || !novaDisciplina) {
      setErroLocal('Preencha disciplina, série e nome da turma.')
      return
    }
    const semMudanca =
      novoNome === turma.nome.trim() &&
      novaSerie === turma.serie.trim() &&
      novaDisciplina === turma.disciplina.trim()
    if (semMudanca) {
      onFecharEdicao()
      return
    }
    setSalvando(true)
    setErroLocal(null)
    try {
      await onSalvar({ nome: novoNome, serie: novaSerie, disciplina: novaDisciplina })
      onFecharEdicao()
    } catch (e) {
      setErroLocal(e instanceof Error ? e.message : 'Não foi possível salvar. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  const remover = async () => {
    setRemovendo(true)
    setErroLocal(null)
    try {
      await onRemover()
    } finally {
      setRemovendo(false)
    }
  }

  if (editando) {
    return (
      <li className="p-4 bg-[#1E1E1E] border border-[#26D5C5]/60 rounded-[14px] flex flex-col gap-3">
        <h4 className="text-base font-bold text-white">Editar turma {turma.nome}</h4>
        <div>
          <label htmlFor={idDisc} className="block text-sm font-semibold text-white mb-1">
            Disciplina
          </label>
          <input
            id={idDisc}
            type="text"
            autoComplete="off"
            value={disciplina}
            onChange={(e) => setDisciplina(e.target.value)}
            className={inputBase}
          />
        </div>
        <div>
          <label htmlFor={idSerie} className="block text-sm font-semibold text-white mb-1">
            Série
          </label>
          <input
            id={idSerie}
            type="text"
            autoComplete="off"
            value={serie}
            onChange={(e) => setSerie(e.target.value)}
            className={inputBase}
          />
        </div>
        <div>
          <label htmlFor={idNome} className="block text-sm font-semibold text-white mb-1">
            Nome da turma
          </label>
          <input
            id={idNome}
            type="text"
            autoComplete="off"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={inputBase}
          />
        </div>
        {erroLocal && (
          <p role="alert" className="text-sm text-red-300">
            {erroLocal}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={salvar}
            disabled={salvando}
            className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            {salvando ? 'Aguarde…' : 'Salvar alterações'}
          </button>
          <button
            type="button"
            onClick={onFecharEdicao}
            disabled={salvando}
            className="w-full min-h-[44px] px-4 py-2 text-sm font-medium text-[#AAAAAA] bg-transparent rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </li>
    )
  }

  return (
    <li className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="block text-base font-semibold text-white">Turma {turma.nome}</span>
          <span className="block text-sm text-[#AAAAAA] mt-0.5">
            {turma.serie} — {turma.disciplina}
          </span>
          <span className="block text-xs text-[#6E6E6E] mt-0.5">Ano letivo {turma.ano_letivo}</span>
        </div>
        {podeEditar && (
          <div className="flex flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={onIniciarEdicao}
              aria-label={`Editar turma ${turma.nome} — ${turma.serie}`}
              className="h-10 w-10 flex items-center justify-center rounded-full border border-white/[0.08] text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M11.3 2.2a1.5 1.5 0 0 1 2.1 2.1L5.8 12l-2.9.8.8-2.9 7.6-7.7Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={remover}
              disabled={removendo}
              aria-label={`Remover turma ${turma.nome} — ${turma.serie}`}
              className="h-10 w-10 flex items-center justify-center rounded-full border border-white/[0.08] text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer disabled:opacity-50"
            >
              {removendo ? (
                '…'
              ) : (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3 3l10 10M13 3L3 13"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          </div>
        )}
      </div>
      {erroLocal && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {erroLocal}
        </p>
      )}
    </li>
  )
}
