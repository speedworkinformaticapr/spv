import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import type { Instituicao } from './EscolherEscolaScreen'

interface InicioScreenProps {
  onGoToEscolherEscola: () => void
  onGoToPerfil: () => void
  currentYear: number
  onGoToImportarInep?: () => void
  onGoToConsultaInep?: () => void
  onGoToTurmasDisciplinas?: () => void
  onGoToAssistente?: () => void
}

export function InicioScreen({
  onGoToEscolherEscola,
  onGoToPerfil,
  onGoToImportarInep,
  onGoToConsultaInep,
  onGoToTurmasDisciplinas,
  onGoToAssistente,
  currentYear,
}: InicioScreenProps) {
  const { user, professor, signOut, resetPassword } = useAuth()

  const modoConsulta = professor?.papel === 'suporte'
  const isMaster = professor?.papel === 'master'
  // Escola é conceito do professor: master, admin e suporte não veem
  // vínculo escolar nem botões como "Trocar de escola".
  const isProfessor = (professor?.papel ?? 'professor') === 'professor'

  const [escolaAtual, setEscolaAtual] = useState<Instituicao | null>(null)
  const [loadingVinculo, setLoadingVinculo] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [resettingPassword, setResettingPassword] = useState(false)

  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    const fetchCurrentVinculo = async () => {
      if (!user || !isProfessor) {
        setLoadingVinculo(false)
        return
      }

      try {
        setLoadingVinculo(true)
        const { data, error } = await supabase
          .from('vinculos')
          .select(
            'id, instituicao_id, ano_letivo, status, instituicoes(id, nome, municipio, uf, codigo_inep)',
          )
          .eq('professor_id', user.id)
          .eq('ano_letivo', currentYear)
          .eq('status', 'ativo')
          .order('criado_em', { ascending: false })
          .limit(1)

        if (!error && data && data.length > 0 && isMounted) {
          const row = data[0]
          if (row.instituicoes) {
            setEscolaAtual(row.instituicoes as unknown as Instituicao)
          } else {
            setEscolaAtual(null)
          }
        } else if (isMounted) {
          setEscolaAtual(null)
        }
      } catch (err) {
        console.warn('Erro ao carregar vínculo atual:', err)
      } finally {
        if (isMounted) setLoadingVinculo(false)
      }
    }

    void fetchCurrentVinculo()
    return () => {
      isMounted = false
    }
  }, [user, currentYear, isProfessor])

  const handleSignOut = async () => {
    setSigningOut(true)
    setErrorMessage(null)
    try {
      await signOut()
      // AuthProvider subscription handles route change back to 'entrar'
    } catch {
      setErrorMessage('Não foi possível encerrar a sessão. Tente novamente.')
    } finally {
      setSigningOut(false)
    }
  }

  const handleForgotPassword = async () => {
    const userEmail = user?.email || professor?.email
    if (!userEmail) {
      setErrorMessage('E-mail do usuário não identificado.')
      return
    }

    setResettingPassword(true)
    setErrorMessage(null)
    setFeedbackSuccess(null)
    try {
      const { error } = await resetPassword(userEmail)
      if (error) {
        if (error.status === 429) {
          setErrorMessage(
            'Muitas solicitações recentes. Aguarde alguns instantes antes de tentar novamente.',
          )
        } else {
          setErrorMessage('Não foi possível enviar o e-mail de redefinição de senha.')
        }
      } else {
        setFeedbackSuccess(
          'Enviamos as instruções de redefinição de senha para o seu e-mail cadastrado.',
        )
      }
    } catch {
      setErrorMessage('Falha na comunicação ao tentar redefinir senha.')
    } finally {
      setResettingPassword(false)
    }
  }

  const displayName =
    professor?.nome || user?.user_metadata?.nome || user?.email?.split('@')[0] || 'Professor(a)'

  return (
    <div className="flex flex-col w-full">
      {/* Top bar with greeting and Sair button */}
      <header className="flex items-center justify-between pb-4 mb-5 border-b border-[#E2E8F0]">
        <div>
          <span className="text-xs uppercase font-bold tracking-wider text-[#64748B]">
            spv.ia.br
          </span>
          <h1 className="text-xl font-bold text-[#0B2545] leading-tight">Olá, {displayName}</h1>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="min-h-[44px] px-3.5 py-1.5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
        >
          {signingOut ? 'Aguarde…' : 'Sair'}
        </button>
      </header>

      {/* Aviso de modo consulta (papel suporte) */}
      {modoConsulta && (
        <div
          role="status"
          className="mb-5 p-3.5 rounded-md border border-[#CBD5E1] bg-[#EEF4FF] text-[#134074] text-sm leading-relaxed"
        >
          <p className="font-semibold">Modo consulta</p>
          <p className="mt-1">
            Você está no modo consulta. Entre em contato com o suporte da plataforma para
            alterações.
          </p>
        </div>
      )}

      {/* Feedback Messages */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 p-3.5 rounded-md border border-red-200 bg-red-50 text-red-900 text-sm leading-relaxed"
        >
          <p className="font-medium">{errorMessage}</p>
        </div>
      )}

      {feedbackSuccess && (
        <div
          role="status"
          className="mb-5 p-3.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-900 text-sm leading-relaxed"
        >
          <p className="font-medium">{feedbackSuccess}</p>
        </div>
      )}

      {/* Cartão de Vínculo Atual (somente para o papel professor) */}
      {isProfessor && (
        <section
          aria-labelledby="vinculo-heading"
          className="mb-6 p-4 bg-white border border-[#CBD5E1] rounded-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Ano Letivo {currentYear}
              </span>
              <h2 id="vinculo-heading" className="text-lg font-bold text-[#0B2545] mt-1 truncate">
                {loadingVinculo
                  ? 'Carregando escola…'
                  : escolaAtual
                    ? escolaAtual.nome
                    : 'Nenhum vínculo neste ano'}
              </h2>
              {escolaAtual && (
                <p className="text-sm text-[#475569] mt-0.5">
                  {escolaAtual.municipio}
                  {escolaAtual.uf ? ` - ${escolaAtual.uf}` : ''}
                </p>
              )}
            </div>
          </div>

          {!loadingVinculo && !escolaAtual && (
            <div className="mt-3 p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-md">
              <p className="text-sm text-[#92400E]">
                Você ainda não tem vínculo cadastrado para o ano de {currentYear}. Vincule sua
                escola para continuar.
              </p>
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[#E2E8F0]">
            {!modoConsulta && (
              <button
                type="button"
                onClick={onGoToEscolherEscola}
                className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-[#0B2545] bg-[#EEF4FF] hover:bg-[#E0ECFF] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer transition-colors"
              >
                {escolaAtual ? 'Trocar de escola' : 'Escolher escola'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Entrada para a assistente de voz */}
      <section
        aria-labelledby="assistente-heading"
        className="mb-6 p-5 rounded-lg bg-[#0D0D0D] text-white flex items-center gap-4"
      >
        <span
          aria-hidden="true"
          className="w-14 h-14 shrink-0 rounded-full bg-[radial-gradient(circle,#ffffff_0%,#26D5C5_35%,rgba(38,213,197,0)_70%)] animate-pulse"
        />
        <div className="min-w-0 flex-1">
          <h2 id="assistente-heading" className="text-base font-bold">
            Secretária por Voz
          </h2>
          <p className="text-sm text-[#AAAAAA] leading-snug">
            Converse com a sua assistente. Ela responde falando.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onGoToAssistente?.()}
          className="min-h-[44px] px-4 text-sm font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[22px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Abrir
        </button>
      </section>

      {/* Redefinição de senha e utilidades */}
      <footer className="mt-auto pt-6 border-t border-[#E2E8F0] text-center space-y-3">
        {isMaster && onGoToImportarInep && (
          <div>
            <button
              type="button"
              onClick={onGoToImportarInep}
              className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer"
            >
              Importar catálogo INEP
            </button>
          </div>
        )}
        {isMaster && onGoToConsultaInep && (
          <div>
            <button
              type="button"
              onClick={onGoToConsultaInep}
              className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer"
            >
              Consulta catálogo INEP
            </button>
          </div>
        )}
        <div>
          <button
            type="button"
            onClick={() => onGoToTurmasDisciplinas?.()}
            className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer"
          >
            Turmas e disciplinas
          </button>
        </div>
        <div>
          <button
            type="button"
            onClick={onGoToPerfil}
            className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer"
          >
            Meu perfil
          </button>
        </div>
        <div>
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={resettingPassword}
            className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer disabled:opacity-60"
          >
            {resettingPassword ? 'Aguarde…' : 'Esqueci minha senha'}
          </button>
        </div>
        <p className="text-xs text-[#94A3B8]">spv.ia.br — Sistema para Professores</p>
      </footer>
    </div>
  )
}
