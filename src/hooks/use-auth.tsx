import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react'
import { User, Session, AuthError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'

export type Papel = 'professor' | 'admin' | 'master' | 'suporte'

export interface ProfessorProfile {
  id: string
  nome: string
  email: string
  criado_em?: string
  papel: Papel
}

const PAPEIS_VALIDOS: Papel[] = ['professor', 'admin', 'master', 'suporte']

const normalizarPapel = (valor: unknown): Papel =>
  PAPEIS_VALIDOS.includes(valor as Papel) ? (valor as Papel) : 'professor'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  professor: ProfessorProfile | null
  /** True depois da primeira tentativa de carregar o papel em professores. */
  perfilCarregado: boolean
  refreshProfessor: () => Promise<ProfessorProfile | null>
  signUp: (
    email: string,
    password: string,
    nome: string,
  ) => Promise<{ user: User | null; error: AuthError | null }>
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>
  signOut: () => Promise<{ error: AuthError | null }>
  resendConfirmation: (email: string) => Promise<{ error: AuthError | null }>
  resetPassword: (email: string) => Promise<{ error: AuthError | null }>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [professor, setProfessor] = useState<ProfessorProfile | null>(null)
  const [perfilCarregado, setPerfilCarregado] = useState(false)
  // Id do usuário cujo perfil está (ou deveria estar) em memória. Serve para
  // descartar perfis antigos ao trocar de conta na mesma aba e para ignorar
  // respostas atrasadas de uma busca feita para o usuário anterior.
  const usuarioAtualRef = useRef<string | null>(null)

  // Ao entrar com outro usuário (ou sair), esquece o perfil anterior e marca
  // que o novo ainda não foi carregado. Sem isso, ao sair de uma conta de
  // professor e entrar como master na mesma aba, o app decidia o destino com
  // perfilCarregado = true e professor = null e mandava o master para o
  // onboarding de professor.
  const trocarUsuario = (novoId: string | null) => {
    if (usuarioAtualRef.current === novoId) return
    usuarioAtualRef.current = novoId
    setProfessor(null)
    setPerfilCarregado(false)
  }

  const fetchProfessor = async (
    userId: string,
    userMeta?: { nome?: string; email?: string },
  ): Promise<ProfessorProfile | null> => {
    try {
      const { data, error } = await supabase
        .from('professores')
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      // Resposta de uma busca feita para um usuário que já saiu: ignora.
      if (usuarioAtualRef.current !== userId) return null

      if (error) {
        console.warn('Erro ao carregar perfil do professor:', error.message)
      }

      if (data) {
        const prof: ProfessorProfile = {
          id: data.id,
          nome: data.nome,
          email: data.email,
          criado_em: data.criado_em,
          papel: normalizarPapel((data as { papel?: unknown }).papel),
        }
        setProfessor(prof)
        return prof
      }

      // Se não encontrou linha em professores ainda, monta a partir dos metadados do auth
      const fallbackProf: ProfessorProfile = {
        id: userId,
        nome: userMeta?.nome || 'Professor',
        email: userMeta?.email || '',
        papel: 'professor',
      }
      setProfessor(fallbackProf)
      return fallbackProf
    } catch (err) {
      console.warn('Exceção ao buscar professor:', err)
      return null
    } finally {
      if (usuarioAtualRef.current === userId) setPerfilCarregado(true)
    }
  }

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      // FORBIDDEN: no async/await inside this callback — sync only
      setSession(newSession)
      setUser(newSession?.user ?? null)
      setLoading(false)

      trocarUsuario(newSession?.user?.id ?? null)

      if (newSession?.user) {
        // Dispara busca assíncrona fora do callback
        const u = newSession.user
        void fetchProfessor(u.id, {
          nome: (u.user_metadata?.nome as string) || (u.user_metadata?.name as string) || '',
          email: u.email ?? '',
        })
      }
    })

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession)
      setUser(initialSession?.user ?? null)
      setLoading(false)
      trocarUsuario(initialSession?.user?.id ?? null)
      if (initialSession?.user) {
        const u = initialSession.user
        void fetchProfessor(u.id, {
          nome: (u.user_metadata?.nome as string) || (u.user_metadata?.name as string) || '',
          email: u.email ?? '',
        })
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const refreshProfessor = async (): Promise<ProfessorProfile | null> => {
    if (!user) return null
    return fetchProfessor(user.id, {
      nome: (user.user_metadata?.nome as string) || '',
      email: user.email ?? '',
    })
  }

  const signUp = async (email: string, password: string, nome: string) => {
    const trimmedEmail = email.trim().toLowerCase()
    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: { nome: nome.trim() },
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    // A linha em professores é criada pelo trigger do banco (handle_new_user),
    // não aqui — o insert direto pelo cliente violaria a policy de papel.
    return { user: data.user, error }
  }

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    return { error }
  }

  const signOut = async () => {
    // Zera o perfil ANTES de sair: se o signOut falhar, o estado do usuário
    // anterior já não fica carregado para vazar na próxima conta.
    trocarUsuario(null)
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  const resendConfirmation = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    return { error }
  }

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/`,
    })
    return { error }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        professor,
        perfilCarregado,
        refreshProfessor,
        signUp,
        signIn,
        signOut,
        resendConfirmation,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
