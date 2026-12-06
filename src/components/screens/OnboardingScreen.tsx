import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  carregarEstadoOnboarding,
  type InstituicaoResumo,
  type EstadoOnboarding,
} from '@/services/onboarding'
import { PassoEscola } from './onboarding/PassoEscola'
import { PassoTurmas } from './onboarding/PassoTurmas'
import { PassoAssistente } from './onboarding/PassoAssistente'

interface OnboardingScreenProps {
  anoAtual: number
  onConcluido: () => void
}

const TITULOS: Record<1 | 2 | 3, string> = {
  1: 'Onde você leciona',
  2: 'O que você ensina',
  3: 'Como a assistente fala com você',
}

export function OnboardingScreen({ anoAtual, onConcluido }: OnboardingScreenProps) {
  const { user, professor } = useAuth()

  const [preparando, setPreparando] = useState(true)
  const [passo, setPasso] = useState<1 | 2 | 3>(1)
  const [instituicao, setInstituicao] = useState<InstituicaoResumo | null>(null)
  const [anoLetivo, setAnoLetivo] = useState<number>(anoAtual)

  // Retomada: descobre em que passo o usuário parou
  useEffect(() => {
    let ativo = true
    if (!user) return
    setPreparando(true)
    carregarEstadoOnboarding(user.id, anoAtual)
      .then((estado: EstadoOnboarding) => {
        if (!ativo) return
        if (estado.passo >= 4) {
          onConcluido()
          return
        }
        setPasso(estado.passo)
        if (estado.instituicao) setInstituicao(estado.instituicao)
        setAnoLetivo(estado.anoLetivo || anoAtual)
      })
      .catch(() => {
        // Sem estado salvo: começa do passo 1
      })
      .finally(() => {
        if (ativo) setPreparando(false)
      })
    return () => {
      ativo = false
    }
    // onConcluido é estável o suficiente; roda só na montagem/usuario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, anoAtual])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [passo])

  const voltar = () => {
    setPasso((p) => (p === 3 ? 2 : 1))
  }

  if (preparando) {
    return (
      <div className="min-h-dvh bg-[#121212] flex items-center justify-center">
        <p className="text-base text-[#AAAAAA]">Preparando seu onboarding…</p>
      </div>
    )
  }

  const nomeProfessor =
    professor?.nome || user?.user_metadata?.nome || user?.email?.split('@')[0] || ''

  return (
    <div className="min-h-dvh bg-[#121212] text-white">
      <div className="mx-auto w-full max-w-[480px] px-5 pt-6 pb-10 flex flex-col">
        {/* Indicador de progresso + voltar */}
        <div className="mb-7">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#AAAAAA]" aria-current="step">
              {passo} de 3
            </span>
            {passo > 1 && (
              <button
                type="button"
                onClick={voltar}
                aria-label="Voltar para a etapa anterior"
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
            )}
          </div>
          <div
            className="mt-3 h-1.5 w-full rounded-full bg-[#1E1E1E] overflow-hidden"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={passo}
            aria-label={`Etapa ${passo} de 3: ${TITULOS[passo]}`}
          >
            <div
              className="h-full rounded-full bg-[#26D5C5] transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${(passo / 3) * 100}%` }}
            />
          </div>
        </div>

        {passo === 1 && (
          <PassoEscola
            anoLetivo={anoLetivo}
            onChangeAno={setAnoLetivo}
            onAvancar={(inst, ano) => {
              setInstituicao(inst)
              setAnoLetivo(ano)
              setPasso(2)
            }}
          />
        )}

        {passo === 2 && instituicao && user && (
          <PassoTurmas
            professorId={user.id}
            instituicaoId={instituicao.id}
            anoLetivo={anoLetivo}
            onAvancar={() => setPasso(3)}
          />
        )}

        {passo === 3 && instituicao && user && (
          <PassoAssistente
            professorId={user.id}
            nomeProfessor={nomeProfessor}
            instituicao={instituicao}
            anoLetivo={anoLetivo}
            onConcluir={onConcluido}
          />
        )}
      </div>
    </div>
  )
}
