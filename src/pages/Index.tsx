import { useState, useEffect } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { EntrarScreen } from '@/components/screens/EntrarScreen'
import { CriarContaScreen } from '@/components/screens/CriarContaScreen'
import { EscolherEscolaScreen } from '@/components/screens/EscolherEscolaScreen'
import { InicioScreen } from '@/components/screens/InicioScreen'
import { PerfilScreen } from '@/components/screens/PerfilScreen'
import { OnboardingScreen } from '@/components/screens/OnboardingScreen'
import { ImportarInepScreen } from '@/components/screens/ImportarInepScreen'
import { temOnboardingConcluido } from '@/services/onboarding'

type ScreenView =
  | 'entrar'
  | 'criar-conta'
  | 'escolher-escola'
  | 'inicio'
  | 'perfil'
  | 'onboarding'
  | 'importar-inep'

export default function Index() {
  const { user, session, loading } = useAuth()

  const [currentScreen, setCurrentScreen] = useState<ScreenView>('entrar')
  const [prefilledEmail, setPrefilledEmail] = useState<string>('')
  const [currentYear, setCurrentYear] = useState<number>(new Date().getFullYear())
  const [checandoOnboarding, setChecandoOnboarding] = useState(false)

  // Handle active session persistence
  useEffect(() => {
    if (!loading) {
      if (session && user) {
        // If logged in, ensure we are not on login or signup screen
        if (currentScreen === 'entrar' || currentScreen === 'criar-conta') {
          // Antes de ir ao Início, checa se o onboarding em 3 etapas está pendente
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
      } else {
        // If not logged in, ensure we are not on protected screens
        if (
          currentScreen === 'escolher-escola' ||
          currentScreen === 'inicio' ||
          currentScreen === 'perfil' ||
          currentScreen === 'onboarding' ||
          currentScreen === 'importar-inep'
        ) {
          setCurrentScreen('entrar')
        }
      }
    }
  }, [loading, session, user, currentScreen])

  // Loading state while Supabase checks persisted session in localStorage
  if (loading) {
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
          onSuccess={() => {
            setCurrentScreen('inicio')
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
        />
      )}

      {currentScreen === 'importar-inep' && (
        <ImportarInepScreen
          onVoltar={() => {
            setCurrentScreen('inicio')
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
