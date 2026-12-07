// Tela "Turmas e disciplinas" (configurações).
// professor: vê e edita suas turmas do vínculo ativo (seletor de ano —
//   anos anteriores somente leitura); cria turmas por frase ou manual,
//   sempre com rascunho confirmado antes de gravar no banco.
// suporte: vê tudo em modo consulta (sem botões de ação).
// admin/master: estado vazio explicativo (turmas são conceito do professor).

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { interpretarTurmas } from '@/lib/turmas-parser'
import {
  listarAnosComVinculo,
  buscarVinculoDoAno,
  listarTurmasDoAno,
  atualizarTurma,
  removerTurma,
  criarTurmas,
  agruparPorDisciplina,
  adicionarAoRascunho,
  type ItemRascunho,
  type Turma,
  type VinculoInstituicao,
} from '@/services/turmas-config'
import { TurmaCard } from './turmas/TurmaCard'
import { AdicionarTurmasBloco } from './turmas/AdicionarTurmasBloco'
import { VisaoDisciplinas } from './turmas/VisaoDisciplinas'

interface TurmasDisciplinasScreenProps {
  onVoltar: () => void
}

const ANO_ATUAL = new Date().getFullYear()

export function TurmasDisciplinasScreen({ onVoltar }: TurmasDisciplinasScreenProps) {
  const { professor } = useAuth()
  const papel = professor?.papel ?? 'professor'
  const modoConsulta = papel === 'suporte'
  const semVinculo = papel === 'admin' || papel === 'master'

  const [aba, setAba] = useState<'turmas' | 'disciplinas'>('turmas')
  const [anoSelecionado, setAnoSelecionado] = useState<number | null>(null)
  const [anos, setAnos] = useState<number[]>([])
  const [vinculo, setVinculo] = useState<VinculoInstituicao | null>(null)
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [rascunho, setRascunho] = useState<ItemRascunho[]>([])
  const [idEditando, setIdEditando] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmarRemocao, setConfirmarRemocao] = useState<string | null>(null)

  const podeGerenciar = papel === 'professor' && anoSelecionado === ANO_ATUAL

  // Recarrega vínculo + turmas quando muda o ano (ou o papel entra pronto).
  const carregar = useCallback(
    async (ano: number | null) => {
      if (!professor) return
      setCarregando(true)
      setErro(null)
      try {
        const anosDisp = await listarAnosComVinculo(professor.id)
        setAnos(anosDisp)
        const alvo = ano ?? (anosDisp.includes(ANO_ATUAL) ? ANO_ATUAL : (anosDisp[0] ?? null))
        setAnoSelecionado(alvo)
        if (alvo === null) {
          setVinculo(null)
          setTurmas([])
          return
        }
        const v = await buscarVinculoDoAno(professor.id, alvo)
        setVinculo(v)
        if (v) {
          setTurmas(await listarTurmasDoAno(professor.id, v.instituicaoId, alvo))
        } else {
          setTurmas([])
        }
      } catch {
        setErro('Não foi possível carregar suas turmas agora. Verifique a conexão e tente de novo.')
      } finally {
        setCarregando(false)
      }
    },
    [professor],
  )

  useEffect(() => {
    if (!professor) return
    void carregar(null)
    document.title = 'Turmas e disciplinas | spv.ia.br'
  }, [professor, carregar])

  const recarregar = () => carregar(anoSelecionado)

  const adicionarRascunho = (novos: ItemRascunho[], duplicadas: number) => {
    const { resultado } = adicionarAoRascunho(rascunho, novos, turmas)
    setRascunho(resultado)
    setAviso(
      duplicadas > 0
        ? `${duplicadas} ${duplicadas === 1 ? 'turma repetida foi ignorada' : 'turmas repetidas foram ignoradas'}.`
        : null,
    )
  }

  const confirmarCriacao = async () => {
    if (!professor || !vinculo || rascunho.length === 0) return
    setGravando(true)
    setErro(null)
    try {
      const parseadas = rascunho.map((r) => ({
        serie: r.serie,
        nome: r.nome,
        disciplina: r.disciplina,
      }))
      await criarTurmas(professor.id, vinculo.instituicaoId, anoSelecionado!, parseadas)
      setRascunho([])
      await recarregar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível criar as turmas. Tente novamente.')
    } finally {
      setGravando(false)
    }
  }

  const salvarEdicao = async (
    id: string,
    mudancas: { nome: string; serie: string; disciplina: string },
  ) => {
    await atualizarTurma(id, mudancas)
    await recarregar()
  }

  const remover = async (id: string) => {
    try {
      await removerTurma(id)
      setConfirmarRemocao(null)
      await recarregar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível remover a turma.')
    }
  }

  // ---------------------------------------------------------------
  // master / admin: sem vínculo escolar — estado vazio explicativo
  // ---------------------------------------------------------------
  if (semVinculo) {
    return (
      <div className="min-h-dvh bg-[#121212] text-white px-5 py-6">
        <div className="mx-auto w-full max-w-[480px]">
          <button
            type="button"
            onClick={onVoltar}
            className="flex items-center gap-1 text-sm font-medium text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded px-2 py-1 cursor-pointer"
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
          <div className="mt-6 p-5 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] text-center">
            <h1 className="text-xl font-bold text-white">Turmas e disciplinas</h1>
            <p className="mt-2 text-sm text-[#AAAAAA]">
              Turmas e disciplinas pertencem ao perfil professor, ligadas à escola do vínculo ativo.
              Seu papel de {papel === 'master' ? 'master' : 'admin'} gerencia a plataforma como um
              todo e não tem turmas próprias.
            </p>
          </div>
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------
  // professor / suporte
  // ---------------------------------------------------------------
  const resumo = agruparPorDisciplina(turmas)
  const ehAnoAnterior = anoSelecionado !== null && anoSelecionado !== ANO_ATUAL

  return (
    <div className="min-h-dvh bg-[#121212] text-white px-5 py-6">
      <div className="mx-auto w-full max-w-[480px]">
        <button
          type="button"
          onClick={onVoltar}
          className="flex items-center gap-1 text-sm font-medium text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded px-2 py-1 cursor-pointer"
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

        <h1 className="mt-2 text-2xl font-bold text-white tracking-tight">Turmas e disciplinas</h1>
        <p className="mt-1 text-sm text-[#AAAAAA]">
          {vinculo?.instituicao
            ? `${vinculo.instituicao.nome} — ${vinculo.instituicao.municipio}${vinculo.instituicao.uf ? '/' + vinculo.instituicao.uf : ''}`
            : 'Nenhuma escola vinculada neste ano.'}
        </p>

        {modoConsulta && (
          <div
            role="note"
            className="mt-3 p-3 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px] text-sm text-[#26D5C5]"
          >
            Modo consulta — você pode ver as turmas, mas não alterá-las.
          </div>
        )}

        {/* seletor de ano letivo */}
        <div className="mt-4">
          <label htmlFor="select-ano" className="block text-sm font-semibold text-white mb-1">
            Ano letivo
          </label>
          <select
            id="select-ano"
            value={anoSelecionado ?? ''}
            onChange={(e) => {
              setRascunho([])
              setIdEditando(null)
              void carregar(Number(e.target.value))
            }}
            disabled={carregando}
            className="w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
          >
            {anos.length === 0 && <option value="">Nenhum ano com vínculo</option>}
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
                {a === ANO_ATUAL ? ' (ano corrente)' : ''}
              </option>
            ))}
          </select>
        </div>

        {carregando && (
          <p role="status" className="mt-6 text-sm text-[#AAAAAA]">
            Carregando turmas…
          </p>
        )}

        {!carregando && erro && (
          <div
            role="alert"
            className="mt-4 p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]"
          >
            <p className="text-sm text-red-300">{erro}</p>
            <button
              type="button"
              onClick={recarregar}
              className="mt-2 text-sm font-medium text-[#26D5C5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded cursor-pointer"
            >
              Tentar de novo
            </button>
          </div>
        )}

        {!carregando && !erro && (
          <>
            {ehAnoAnterior && (
              <p role="note" className="mt-3 text-xs text-[#6E6E6E]">
                Ano anterior — somente visualização. Para ajustar, selecione o ano corrente.
              </p>
            )}

            {/* abas Turmas / Disciplinas */}
            <div
              className="mt-4 flex gap-2"
              role="tablist"
              aria-label="Visões de turmas e disciplinas"
            >
              <button
                type="button"
                role="tab"
                aria-selected={aba === 'turmas'}
                onClick={() => setAba('turmas')}
                className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[24px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
                style={
                  aba === 'turmas'
                    ? { background: '#26D5C5', color: '#0D0D0D', borderColor: '#26D5C5' }
                    : {
                        background: 'transparent',
                        color: '#AAAAAA',
                        borderColor: 'rgba(255,255,255,0.08)',
                      }
                }
              >
                Turmas ({turmas.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={aba === 'disciplinas'}
                onClick={() => setAba('disciplinas')}
                className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[24px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
                style={
                  aba === 'disciplinas'
                    ? { background: '#26D5C5', color: '#0D0D0D', borderColor: '#26D5C5' }
                    : {
                        background: 'transparent',
                        color: '#AAAAAA',
                        borderColor: 'rgba(255,255,255,0.08)',
                      }
                }
              >
                Disciplinas ({resumo.length})
              </button>
            </div>

            {aba === 'turmas' ? (
              <>
                {turmas.length === 0 ? (
                  <p className="mt-6 text-sm text-[#AAAAAA]">
                    Nenhuma turma neste ano. Use "Adicionar turmas" abaixo para criar.
                  </p>
                ) : (
                  <ul className="mt-4 flex flex-col gap-3">
                    {turmas.map((t) => (
                      <TurmaCard
                        key={t.id}
                        turma={t}
                        podeEditar={podeGerenciar && !modoConsulta}
                        editando={idEditando === t.id}
                        onIniciarEdicao={() => setIdEditando(t.id)}
                        onFecharEdicao={() => setIdEditando(null)}
                        onSalvar={(m) => salvarEdicao(t.id, m)}
                        onRemover={async () => {
                          if (!modoConsulta && confirmarRemocao === t.id) {
                            await remover(t.id)
                          } else {
                            setConfirmarRemocao(t.id)
                          }
                        }}
                      />
                    ))}
                  </ul>
                )}

                {rascunho.length > 0 && (
                  <section className="mt-6" aria-labelledby="tit-rascunho">
                    <h3 id="tit-rascunho" className="text-base font-bold text-white">
                      Turmas que serão criadas
                    </h3>
                    <ul className="mt-2 flex flex-col gap-2">
                      {rascunho.map((r, i) => (
                        <li
                          key={`${r.serie}-${r.nome}-${r.disciplina}-${i}`}
                          className="flex items-center justify-between gap-3 p-3 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]"
                        >
                          <span className="text-sm text-white">
                            {r.serie} {r.nome} — {r.disciplina}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remover ${r.serie} ${r.nome} da lista`}
                            onClick={() => setRascunho(rascunho.filter((_, idx) => idx !== i))}
                            className="shrink-0 h-9 w-9 flex items-center justify-center rounded-full border border-white/[0.08] text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                            >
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
                    <div className="mt-3 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={confirmarCriacao}
                        disabled={gravando}
                        className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                      >
                        {gravando
                          ? 'Aguarde…'
                          : `Confirmar criação de ${rascunho.length} ${rascunho.length === 1 ? 'turma' : 'turmas'}`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRascunho([])}
                        disabled={gravando}
                        className="w-full min-h-[44px] px-4 py-2 text-sm font-medium text-[#AAAAAA] bg-transparent rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
                      >
                        Limpar lista
                      </button>
                    </div>
                  </section>
                )}

                {podeGerenciar && !modoConsulta && vinculo && (
                  <AdicionarTurmasBloco
                    disciplinaPreferida={turmas[0]?.disciplina ?? ''}
                    gravadas={turmas}
                    onAdicionar={adicionarRascunho}
                  />
                )}
              </>
            ) : (
              <div className="mt-4">
                <VisaoDisciplinas resumo={resumo} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
