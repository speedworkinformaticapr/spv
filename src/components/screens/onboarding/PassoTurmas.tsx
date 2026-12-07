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

// Chave lógica de uma turma dentro do mesmo vínculo (instituição + ano):
// mesma série + turma + disciplina é duplicata e não pode entrar duas vezes.
function chaveTurma(t: { serie: string; nome: string; disciplina: string }): string {
  return [t.serie, t.nome, t.disciplina].map((p) => p.trim().toLowerCase()).join('|')
}

export function PassoTurmas({
  professorId,
  instituicaoId,
  anoLetivo,
  onAvancar,
}: PassoTurmasProps) {
  const [frase, setFrase] = useState('')
  const [gravadas, setGravadas] = useState<Turma[]>([])
  const [rascunho, setRascunho] = useState<TurmaParseada[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [removendo, setRemovendo] = useState<string | null>(null)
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
        if (ativo) setGravadas(t)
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

  /** Adiciona ao rascunho, sem duplicar o que já está lá ou já foi gravado. */
  function adicionarAoRascunho(atuais: TurmaParseada[], novas: TurmaParseada[]) {
    const chavesGravadas = new Set(gravadas.map((t) => chaveTurma(t)))
    const chavesRascunho = new Set(atuais.map(chaveTurma))
    const resultado = [...atuais]
    let duplicadas = 0
    for (const nova of novas) {
      const chave = chaveTurma(nova)
      if (chavesRascunho.has(chave) || chavesGravadas.has(chave)) {
        duplicadas += 1
        continue
      }
      chavesRascunho.add(chave)
      resultado.push(nova)
    }
    return { resultado, duplicadas }
  }

  const interpretar = () => {
    setErro(null)
    const resultado = interpretarTurmas(frase)
    if (!resultado || resultado.length === 0) {
      setErro(
        'Não conseguimos entender a frase. Diga a série e as turmas — por exemplo: "6º A, 6º B, 7º A, 7º B, 8º A" ou "seis turmas de matemática do 7º ano, A ao F". Ou use os campos separados abaixo.',
      )
      return
    }
    const { resultado: novas, duplicadas } = adicionarAoRascunho(rascunho, resultado)
    if (novas.length === 0) {
      setErro('Essas turmas já estão na lista abaixo — nada novo para adicionar.')
      return
    }
    if (duplicadas > 0) {
      setErro(
        duplicadas === 1
          ? 'Uma das turmas já estava na lista e não foi repetida.'
          : `${duplicadas} turmas já estavam na lista e não foram repetidas.`,
      )
    }
    setRascunho(novas)
  }

  const criarManual = () => {
    const disciplina = manualDisciplina.trim()
    const serie = manualSerie.trim()
    const nome = manualNome.trim()
    if (!disciplina || !serie || !nome) {
      setErro('Preencha disciplina, série e nome da turma.')
      return
    }
    setErro(null)
    const nova = { nome, serie, disciplina }
    const { resultado, duplicadas } = adicionarAoRascunho(rascunho, [nova])
    if (duplicadas > 0) {
      setErro('Essa turma já está na lista. Ajuste a série, o nome ou a disciplina.')
      return
    }
    setRascunho(resultado)
    setManualNome('')
  }

  const gravarRascunho = async () => {
    if (rascunho.length === 0) return
    setSalvando(true)
    setErro(null)
    try {
      const criadas = await criarTurmas(professorId, instituicaoId, anoLetivo, rascunho)
      // ignora o que o banco recusou por já existir (unique)
      setGravadas((atuais) => {
        const ids = new Set(atuais.map((t) => t.id))
        return [...atuais, ...criadas.filter((c) => !ids.has(c.id))]
      })
      setRascunho([])
      setFrase('')
    } catch {
      setErro('Não foi possível criar as turmas. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  const remover = async (id: string) => {
    setRemovendo(id)
    setErro(null)
    try {
      await removerTurma(id)
      setGravadas((atuais) => atuais.filter((t) => t.id !== id))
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
          Descreva suas turmas do jeito que pensar — a lista aparece aqui para você conferir e só é
          gravada quando você confirmar.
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
          placeholder='Ex.: "6º A, 6º B, 7º A, 7º B, 8º A" ou "seis turmas de matemática do 7º ano, A ao F"'
          className={`${inputBase} resize-y`}
        />
        <button
          type="button"
          onClick={interpretar}
          disabled={salvando || frase.trim().length < 3}
          className="mt-3 w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          {salvando ? 'Criando turmas…' : 'Interpretar frase'}
        </button>
      </div>

      {erro && (
        <div role="alert" className="p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]">
          <p className="text-sm text-red-300">{erro}</p>
        </div>
      )}

      {/* Rascunho: nada aqui está no banco ainda */}
      {rascunho.length > 0 && (
        <section
          aria-labelledby="turmas-rascunho"
          className="p-4 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]"
        >
          <h3 id="turmas-rascunho" className="text-base font-bold text-white">
            Turmas que serão criadas ({rascunho.length})
          </h3>
          <ul className="mt-3 flex flex-col gap-2">
            {rascunho.map((t, i) => (
              <li
                key={`${chaveTurma(t)}-${i}`}
                className="flex items-center justify-between gap-3 text-sm text-[#AAAAAA]"
              >
                <span>
                  Turma {t.nome} — {t.serie} — {t.disciplina}
                </span>
                <button
                  type="button"
                  onClick={() => setRascunho((atual) => atual.filter((_, j) => j !== i))}
                  aria-label={`Remover turma ${t.nome} — ${t.serie} da lista`}
                  className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full border border-white/[0.08] text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
          <button
            type="button"
            onClick={gravarRascunho}
            disabled={salvando}
            className="mt-4 w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            {salvando ? 'Gravando turmas…' : 'Confirmar e gravar turmas'}
          </button>
        </section>
      )}

      {/* Turmas já gravadas no banco */}
      <section aria-labelledby="minhas-turmas">
        <h3
          id="minhas-turmas"
          className="text-xs font-bold uppercase tracking-wider text-[#AAAAAA] mb-2"
        >
          Minhas turmas
        </h3>
        {carregando ? (
          <p className="text-sm text-[#AAAAAA]">Carregando turmas…</p>
        ) : gravadas.length === 0 ? (
          <p className="text-sm text-[#6E6E6E]">Nenhuma turma gravada ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {gravadas.map((t) => (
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
            <h3 className="text-base font-bold text-white">Adicionar turma manualmente</h3>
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
              className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            >
              Adicionar à lista
            </button>
          </div>
        )}
      </div>

      {/* Avançar */}
      {gravadas.length > 0 && (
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
