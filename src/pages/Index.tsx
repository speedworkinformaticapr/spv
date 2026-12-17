import { useState, useEffect } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { EntrarScreen } from '@/components/screens/EntrarScreen'
import { CriarContaScreen } from '@/components/screens/CriarContaScreen'
import { EscolherEscolaScreen } from '@/components/screens/EscolherEscolaScreen'
import { InicioScreen } from '@/components/screens/InicioScreen'
import { PerfilScreen } from '@/components/screens/PerfilScreen'
import { OnboardingScreen } from '@/components/screens/OnboardingScreen'
import { ImportarInepScreen } from '@/components/screens/ImportarInepScreen'
import { ConsultaCatalogoScreen } from '@/components/screens/ConsultaCatalogoScreen'
import { TurmasDisciplinasScreen } from '@/components/screens/TurmasDisciplinasScreen'
import { AssistenteScreen } from '@/components/screens/AssistenteScreen'
import { temOnboardingConcluido } from '@/services/onboarding'

type ScreenView =
  | 'entrar'
  | 'criar-conta'
  | 'escolher-escola'
  | 'inicio'
  | 'perfil'
  | 'onboarding'
  | 'importar-inep'
  | 'consulta-inep'
  | 'turmas-disciplinas'
  | 'assistente'

export default function Index() {
  const { user, session, loading, professor, perfilCarregado } = useAuth()

  const [currentScreen, setCurrentScreen] = useState<ScreenView>('entrar')
  const [prefilledEmail, setPrefilledEmail] = useState<string>('')
  const [currentYear, setCurrentYear] = useState<number>(new Date().getFullYear())
  const [checandoOnboarding, setChecandoOnboarding] = useState(false)

  // O perfil em memória só vale se for do usuário logado agora.
  const perfilPronto = !!user && perfilCarregado && (professor === null || professor.id === user.id)

  // Handle active session persistence
  useEffect(() => {
    if (!loading) {
      if (session && user) {
        if (!perfilPronto) return

        // Onboarding é só para o papel professor: se outro papel cair nele
        // por qualquer motivo, volta para o Início.
        if (currentScreen === 'onboarding' && professor && professor.papel !== 'professor') {
          setCurrentScreen('inicio')
          return
        }

        // If logged in, ensure we are not on login or signup screen
        if (currentScreen === 'entrar' || currentScreen === 'criar-conta') {
          // O onboarding em 3 etapas é conceito do papel professor.
          // Master, admin e suporte vão direto para a tela Início,
          // sem exigir vínculo com escola.
          if (professor && professor.papel !== 'professor') {
            setCurrentScreen('inicio')
          } else {
            // Papel professor (ou papel ainda não identificado): aplica o
            // fluxo atual — checa se o onboarding está pendente.
            setChecandoOnboarding(true)
            temOnboardingConcluido(user.id, currentYear)
              .then((concluido) => {
                setCurrentScreen(concluido ? 'inicio' : 'onboarding')
              })
              .catch(() => {
                setCurrentScreen('inicio')
              })
              .finally(() => {
                setChecandoOnboarding(false)
              })
          }
        }
      } else {
        // If not logged in, ensure we are not on protected screens
        if (
          currentScreen === 'escolher-escola' ||
          currentScreen === 'inicio' ||
          currentScreen === 'perfil' ||
          currentScreen === 'onboarding' ||
          currentScreen === 'importar-inep' ||
          currentScreen === 'consulta-inep' ||
          currentScreen === 'turmas-disciplinas' ||
          currentScreen === 'assistente'
        ) {
          setCurrentScreen('entrar')
        }
      }
    }
  }, [loading, session, user, currentScreen, professor, perfilPronto, currentYear])

  // Loading state while Supabase checks persisted session in localStorage,
  // ou enquanto o papel do usuário ainda não chegou do banco (a decisão
  // entre onboarding e Início depende do papel).
  if (loading || (session && user && !perfilPronto)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
        <p className="text-base font-semibold text-[#0B2545]">Carregando spv.ia.br…</p>
        <p className="text-xs text-[#64748B] mt-1">Aguarde um instante</p>
      </div>
    )
  }

  return (
    <div className="w-full flex-1 flex flex-col transition-opacity duration-200">
      {currentScreen === 'entrar' && (
        <EntrarScreen
          initialEmail={prefilledEmail}
          onGoToCriarConta={() => {
            setCurrentScreen('criar-conta')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          // O destino após o login (Início ou onboarding) é decidido pelo
          // useEffect acima, que considera o papel do usuário — aqui não
          // navegamos direto para não pular a decisão.
          onSuccess={() => {
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'criar-conta' && (
        <CriarContaScreen
          onGoToEntrar={(email?: string) => {
            if (email) setPrefilledEmail(email)
            setCurrentScreen('entrar')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'escolher-escola' && (
        <EscolherEscolaScreen
          currentYear={currentYear}
          onChangeYear={(y) => setCurrentYear(y)}
          onSuccess={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'onboarding' && user && (
        <OnboardingScreen
          anoAtual={currentYear}
          onConcluido={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'inicio' && (
        <InicioScreen
          currentYear={currentYear}
          onGoToEscolherEscola={() => {
            setCurrentScreen('escolher-escola')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToPerfil={() => {
            setCurrentScreen('perfil')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToImportarInep={() => {
            setCurrentScreen('importar-inep')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToConsultaInep={() => {
            setCurrentScreen('consulta-inep')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToTurmasDisciplinas={() => {
            setCurrentScreen('turmas-disciplinas')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToAssistente={() => {
            setCurrentScreen('assistente')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'assistente' && user && (
        <AssistenteScreen
          currentYear={currentYear}
          onVoltar={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'turmas-disciplinas' && (
        <TurmasDisciplinasScreen
          onVoltar={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'importar-inep' && (
        <ImportarInepScreen
          onVoltar={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToConsulta={() => {
            setCurrentScreen('consulta-inep')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'consulta-inep' && (
        <ConsultaCatalogoScreen
          onVoltar={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
          onGoToImportarInep={() => {
            setCurrentScreen('importar-inep')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}

      {currentScreen === 'perfil' && (
        <PerfilScreen
          currentYear={currentYear}
          onVoltar={() => {
            setCurrentScreen('inicio')
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        />
      )}
    </div>
  )
}
