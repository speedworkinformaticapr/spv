import { useState, useEffect, useId } from 'react'
import { listarTurmas, criarTurmas, removerTurma, type Turma } from '@/services/onboarding'
import { interpretarTurmas, type TurmaParseada } from '@/lib/turmas-parser'

interface PassoTurmasProps {
  professorId: string
  instituicaoId: string
  anoLetivo: number
  onAvancar: () => void
}

const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-3xl placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

export function PassoTurmas({
  professorId,
  instituicaoId,
  anoLetivo,
  onAvancar,
}: PassoTurmasProps) {
  const [frase, setFrase] = useState('')
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [removendo, setRemovendo] = useState<string | null>(null)
  const [pendentes, setPendentes] = useState<TurmaParseada[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const [mostrarManual, setMostrarManual] = useState(false)
  const [manualDisciplina, setManualDisciplina] = useState('')
  const [manualSerie, setManualSerie] = useState('')
  const [manualNome, setManualNome] = useState('')

  const fraseId = useId()
  const manDiscId = useId()
  const manSerieId = useId()
  const manNomeId = useId()

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    listarTurmas(professorId, instituicaoId, anoLetivo)
      .then((t) => {
        if (ativo) setTurmas(t)
      })
      .catch(() => {
        if (ativo) setErro('Não foi possível carregar suas turmas. Tente recarregar a página.')
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [professorId, instituicaoId, anoLetivo])

  const gravar = async (lista: TurmaParseada[]) => {
    setSalvando(true)
    setErro(null)
    try {
      const criadas = await criarTurmas(professorId, instituicaoId, anoLetivo, lista)
      setTurmas((atuais) => {
        const ids = new Set(atuais.map((t) => t.id))
        return [...atuais, ...criadas.filter((c) => !ids.has(c.id))]
      })
      setPendentes(null)
      setFrase('')
    } catch {
      setErro('Não foi possível criar as turmas. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  const interpretar = () => {
    setErro(null)
    const resultado = interpretarTurmas(frase)
    if (!resultado || resultado.length === 0) {
      setErro(
        'Não conseguimos entender a frase. Diga a disciplina, a série e as turmas — por exemplo: "seis turmas de matemática do 7º ano, A ao F". Ou use os campos separados abaixo.',
      )
      return
    }
    // Confirmação antes de gravar (a lista é mostrada com botão de confirmar)
    setPendentes(resultado)
  }

  const criarManual = async () => {
    const disciplina = manualDisciplina.trim()
    const serie = manualSerie.trim()
    const nome = manualNome.trim()
    if (!disciplina || !serie || !nome) {
      setErro('Preencha disciplina, série e nome da turma.')
      return
    }
    await gravar([{ nome, serie, disciplina }])
    setManualNome('')
  }

  const remover = async (id: string) => {
    setRemovendo(id)
    setErro(null)
    try {
      await removerTurma(id)
      setTurmas((atuais) => atuais.filter((t) => t.id !== id))
    } catch {
      setErro('Não foi possível remover a turma. Tente novamente.')
    } finally {
      setRemovendo(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">O que você ensina?</h2>
        <p className="mt-1 text-sm text-[#AAAAAA]">
          Descreva suas turmas do jeito que pensar e a gente cria todas de uma vez.
        </p>
      </div>

      <div>
        <label htmlFor={fraseId} className="block text-sm font-semibold text-white mb-1.5">
          Descreva suas turmas
        </label>
        <textarea
          id={fraseId}
          rows={3}
          autoComplete="off"
          value={frase}
          onChange={(e) => setFrase(e.target.value)}
          placeholder="Ex.: seis turmas de matemática do 7º ano, A ao F"
          className={`${inputBase} resize-y`}
        />
        <button
          type="button"
          onClick={interpretar}
          disabled={salvando || frase.trim().length < 3}
          className="mt-3 w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          {salvando ? 'Criando turmas…' : 'Criar turmas'}
        </button>
      </div>

      {erro && (
        <div role="alert" className="p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]">
          <p className="text-sm text-red-300">{erro}</p>
        </div>
      )}

      {/* Lista de turmas interpretadas — confirmação antes de gravar */}
      {pendentes && pendentes.length > 0 && (
        <section
          aria-labelledby="turmas-pendentes"
          className="p-4 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]"
        >
          <h3 id="turmas-pendentes" className="text-base font-bold text-white">
            Vamos criar estas turmas:
          </h3>
          <ul className="mt-3 flex flex-col gap-1.5">
            {pendentes.map((t, i) => (
              <li key={`${t.nome}-${i}`} className="text-sm text-[#AAAAAA]">
                Turma {t.nome} — {t.serie} — {t.disciplina}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => gravar(pendentes)}
              disabled={salvando}
              className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              {salvando ? 'Criando turmas…' : 'Confirmar e criar'}
            </button>
            <button
              type="button"
              onClick={() => setPendentes(null)}
              className="w-full min-h-[52px] px-4 py-3 text-base font-medium text-[#AAAAAA] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </section>
      )}

      {/* Lista de turmas gravadas */}
      <section aria-labelledby="minhas-turmas">
        <h3
          id="minhas-turmas"
          className="text-xs font-bold uppercase tracking-wider text-[#AAAAAA] mb-2"
        >
          Minhas turmas
        </h3>
        {carregando ? (
          <p className="text-sm text-[#AAAAAA]">Carregando turmas…</p>
        ) : turmas.length === 0 ? (
          <p className="text-sm text-[#6E6E6E]">Nenhuma turma criada ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {turmas.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 p-3.5 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]"
              >
                <div>
                  <span className="block text-base font-semibold text-white">Turma {t.nome}</span>
                  <span className="block text-sm text-[#AAAAAA] mt-0.5">
                    {t.serie} — {t.disciplina}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => remover(t.id)}
                  disabled={removendo === t.id}
                  aria-label={`Remover turma ${t.nome}`}
                  className="shrink-0 w-10 h-10 flex items-center justify-center rounded-full border border-white/[0.08] text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer disabled:opacity-50"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M3 3l10 10M13 3L3 13"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Alternativa manual */}
      <div className="pt-2">
        {!mostrarManual ? (
          <button
            type="button"
            onClick={() => setMostrarManual(true)}
            className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#26D5C5] bg-transparent border border-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            Prefiro preencher campo por campo
          </button>
        ) : (
          <div className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] flex flex-col gap-4">
            <h3 className="text-base font-bold text-white">Criar turma manualmente</h3>
            <div>
              <label htmlFor={manDiscId} className="block text-sm font-semibold text-white mb-1">
                Disciplina
              </label>
              <input
                id={manDiscId}
                type="text"
                autoComplete="off"
                value={manualDisciplina}
                onChange={(e) => setManualDisciplina(e.target.value)}
                placeholder="Ex.: Matemática"
                className={inputBase}
              />
            </div>
            <div>
              <label htmlFor={manSerieId} className="block text-sm font-semibold text-white mb-1">
                Série
              </label>
              <input
                id={manSerieId}
                type="text"
                autoComplete="off"
                value={manualSerie}
                onChange={(e) => setManualSerie(e.target.value)}
                placeholder="Ex.: 7º ano"
                className={inputBase}
              />
            </div>
            <div>
              <label htmlFor={manNomeId} className="block text-sm font-semibold text-white mb-1">
                Nome da turma
              </label>
              <input
                id={manNomeId}
                type="text"
                autoComplete="off"
                value={manualNome}
                onChange={(e) => setManualNome(e.target.value)}
                placeholder="Ex.: A"
                className={inputBase}
              />
            </div>
            <button
              type="button"
              onClick={criarManual}
              disabled={salvando}
              className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              {salvando ? 'Criando…' : 'Criar turma'}
            </button>
          </div>
        )}
      </div>

      {/* Avançar */}
      {turmas.length > 0 && (
        <button
          type="button"
          onClick={onAvancar}
          className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          Continuar
        </button>
      )}
    </div>
  )
}
