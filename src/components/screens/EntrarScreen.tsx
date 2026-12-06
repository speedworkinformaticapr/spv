import { useState, useId, FormEvent } from 'react'
import { useAuth } from '@/hooks/use-auth'

interface EntrarScreenProps {
  onGoToCriarConta: () => void
  onSuccess: () => void
  initialEmail?: string
}

export function EntrarScreen({
  onGoToCriarConta,
  onSuccess,
  initialEmail = '',
}: EntrarScreenProps) {
  const { signIn, resendConfirmation, resetPassword } = useAuth()
  const [email, setEmail] = useState(initialEmail)
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [resetting, setResetting] = useState(false)

  // Status messages
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showResendBtn, setShowResendBtn] = useState(false)
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null)

  const emailId = useId()
  const senhaId = useId()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setFeedbackSuccess(null)
    setShowResendBtn(false)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !senha) {
      setErrorMessage('Informe seu e-mail e sua senha para entrar.')
      return
    }

    setLoading(true)
    try {
      const { error } = await signIn(trimmedEmail, senha)

      if (error) {
        // O Supabase (GoTrue) devolve códigos estáveis para cada caso; usamos
        // o código como fonte principal e a mensagem como fallback.
        const code = ((error as unknown as { code?: string }).code || '').toLowerCase()
        const msg = (error.message || '').toLowerCase()

        if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
          setErrorMessage(
            'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada e confirme antes de entrar.',
          )
          setShowResendBtn(true)
        } else if (
          error.status === 429 ||
          code === 'over_request_rate_limit' ||
          code.includes('rate_limit') ||
          msg.includes('rate limit') ||
          msg.includes('too many requests')
        ) {
          setErrorMessage('Muitas tentativas de login. Aguarde alguns minutos e tente novamente.')
        } else if (
          code === 'invalid_credentials' ||
          msg.includes('invalid login credentials') ||
          msg.includes('invalid credentials')
        ) {
          setErrorMessage('E-mail ou senha inválidos. Confira seus dados e tente novamente.')
        } else {
          setErrorMessage('Não foi possível entrar. Verifique seus dados e tente novamente.')
        }
      } else {
        onSuccess()
      }
    } catch {
      setErrorMessage('Erro de conexão com o servidor. Tente novamente em instantes.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setErrorMessage('Informe seu e-mail para reenviar a confirmação.')
      return
    }
    setResending(true)
    setFeedbackSuccess(null)
    try {
      const { error } = await resendConfirmation(trimmedEmail)
      if (error) {
        setErrorMessage(
          'Não foi possível reenviar o link de confirmação. Aguarde alguns minutos e tente novamente.',
        )
      } else {
        setFeedbackSuccess(
          'Reenviamos um novo link de confirmação para o seu e-mail. Verifique sua caixa de entrada.',
        )
        setShowResendBtn(false)
      }
    } catch {
      setErrorMessage('Falha na comunicação. Tente novamente.')
    } finally {
      setResending(false)
    }
  }

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim()
    setErrorMessage(null)
    setFeedbackSuccess(null)
    if (!trimmedEmail) {
      setErrorMessage(
        'Digite seu e-mail no campo acima para receber o link de redefinição de senha.',
      )
      return
    }
    setResetting(true)
    try {
      const { error } = await resetPassword(trimmedEmail)
      if (error) {
        if (error.status === 429) {
          setErrorMessage(
            'Muitas solicitações recentes. Aguarde alguns minutos antes de tentar novamente.',
          )
        } else {
          setErrorMessage(
            'Não foi possível enviar o link de redefinição. Verifique o e-mail informado.',
          )
        }
      } else {
        setFeedbackSuccess(
          'Enviamos um link de redefinição de senha para o seu e-mail. Verifique sua caixa de entrada.',
        )
      }
    } catch {
      setErrorMessage('Falha ao processar o pedido. Verifique sua conexão e tente novamente.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="flex flex-col w-full">
      {/* Brand Header */}
      <header className="mb-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">spv.ia.br</h1>
        <p className="mt-1 text-sm text-[#475569]">Secretária pessoal por voz para professores</p>
      </header>

      <section aria-labelledby="entrar-heading" className="w-full">
        <h2 id="entrar-heading" className="text-xl font-bold text-[#0B2545] mb-2">
          Entrar na sua conta
        </h2>
        <p className="text-sm text-[#475569] mb-6">Acesse com seu e-mail cadastrado e senha.</p>

        {/* Feedback Messages */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-md border border-red-200 bg-red-50 text-red-900 text-sm leading-relaxed"
          >
            <p className="font-medium">{errorMessage}</p>
            {showResendBtn && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="mt-2.5 inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-sm font-semibold rounded bg-red-800 text-white hover:bg-red-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-60 cursor-pointer"
              >
                {resending ? 'Aguarde…' : 'Reenviar confirmação'}
              </button>
            )}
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

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={emailId} className="block text-sm font-semibold text-[#0B2545] mb-1.5">
              E-mail
            </label>
            <input
              id={emailId}
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seuemail@exemplo.com.br"
              className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:border-transparent placeholder:text-[#94A3B8]"
            />
          </div>

          <div>
            <label htmlFor={senhaId} className="block text-sm font-semibold text-[#0B2545] mb-1.5">
              Senha
            </label>
            <div className="relative flex items-center">
              <input
                id={senhaId}
                type={mostrarSenha ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Sua senha de acesso"
                className="w-full min-h-[44px] pl-3.5 pr-24 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:border-transparent placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => setMostrarSenha((v) => !v)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={mostrarSenha}
                className="absolute right-1 min-h-[40px] px-3 text-sm font-semibold text-[#134074] hover:text-[#0B2545] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded cursor-pointer"
              >
                {mostrarSenha ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] px-4 py-2.5 text-base font-semibold text-white bg-[#0B2545] hover:bg-[#134074] active:bg-[#081b33] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {loading ? 'Aguarde…' : 'Entrar'}
            </button>
          </div>
        </form>

        <div className="mt-5 space-y-3 text-center">
          <div>
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={resetting}
              className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-1 py-1 cursor-pointer disabled:opacity-60"
            >
              {resetting ? 'Aguarde…' : 'Esqueci minha senha'}
            </button>
          </div>

          <div className="pt-2 border-t border-[#E2E8F0]">
            <p className="text-sm text-[#475569]">
              Ainda não tem conta?{' '}
              <button
                type="button"
                onClick={onGoToCriarConta}
                className="font-semibold text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-1 py-1 cursor-pointer"
              >
                Criar conta
              </button>
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
