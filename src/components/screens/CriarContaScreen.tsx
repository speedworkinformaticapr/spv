import { useState, useId, FormEvent } from 'react'
import { useAuth } from '@/hooks/use-auth'

interface CriarContaScreenProps {
  onGoToEntrar: (email?: string) => void
  onSuccessRegistered?: () => void
}

export function CriarContaScreen({ onGoToEntrar }: CriarContaScreenProps) {
  const { signUp } = useAuth()

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacaoSenha, setConfirmacaoSenha] = useState('')
  const [aceitouTermos, setAceitouTermos] = useState(false)
  const [aceitouAudio, setAceitouAudio] = useState(false)

  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successConfirmation, setSuccessConfirmation] = useState(false)
  const [isExistingUserError, setIsExistingUserError] = useState(false)

  const nomeId = useId()
  const emailId = useId()
  const senhaId = useId()
  const confirmacaoSenhaId = useId()
  const termosId = useId()
  const audioId = useId()

  const canSubmit = aceitouTermos && aceitouAudio && !loading

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setIsExistingUserError(false)

    const trimmedNome = nome.trim()
    const trimmedEmail = email.trim()

    if (!trimmedNome || !trimmedEmail || !senha || !confirmacaoSenha) {
      setErrorMessage('Preencha todos os campos para criar sua conta.')
      return
    }

    if (senha.length < 6) {
      setErrorMessage('A senha deve ter pelo menos 6 caracteres.')
      return
    }

    if (senha !== confirmacaoSenha) {
      setErrorMessage('As senhas não coincidem. Digite a mesma senha nos dois campos.')
      return
    }

    if (!aceitouTermos || !aceitouAudio) {
      setErrorMessage('Você deve aceitar os Termos de Uso e o consentimento de gravação de áudio.')
      return
    }

    setLoading(true)
    try {
      const { user, error } = await signUp(trimmedEmail, senha, trimmedNome)

      if (error) {
        const msg = (error.message || '').toLowerCase()
        const code = (error as unknown as { code?: string }).code || ''

        if (
          code === 'user_already_exists' ||
          msg.includes('user already registered') ||
          msg.includes('already registered') ||
          msg.includes('user already exists')
        ) {
          setIsExistingUserError(true)
          setErrorMessage('Este e-mail já tem conta. Use a opção Entrar ou recupere sua senha.')
        } else if (
          error.status === 429 ||
          code.includes('rate_limit') ||
          msg.includes('rate limit') ||
          msg.includes('too many requests')
        ) {
          setErrorMessage(
            'Muitas tentativas em pouco tempo. Aguarde alguns minutos antes de tentar novamente.',
          )
        } else {
          setErrorMessage(
            error.message && error.message.length > 5 && !error.message.includes('Database')
              ? error.message
              : 'Não foi possível criar a conta. Verifique sua conexão e tente novamente.',
          )
        }
      } else {
        // Sucesso: mostre a mensagem "Enviamos um link de confirmação para o seu e-mail"
        // e botão "Já confirmei, entrar"
        // Note: Se o Supabase tiver "confirm email" desabilitado ou habilitado, o retorno tem user
        // Mesmo em ambos, a spec exige mostrar essa confirmação.
        if (user && user.identities && user.identities.length === 0) {
          // Supabase returns an empty identities array when user already exists with email confirmations on
          setIsExistingUserError(true)
          setErrorMessage('Este e-mail já tem conta. Use a opção Entrar ou recupere sua senha.')
        } else {
          setSuccessConfirmation(true)
        }
      }
    } catch {
      setErrorMessage('Falha na comunicação com o servidor. Tente novamente em instantes.')
    } finally {
      setLoading(false)
    }
  }

  if (successConfirmation) {
    return (
      <div className="flex flex-col w-full text-center">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">spv.ia.br</h1>
        </header>

        <section
          aria-labelledby="sucesso-heading"
          className="p-6 bg-emerald-50 border border-emerald-200 rounded-lg"
        >
          <h2 id="sucesso-heading" className="text-xl font-bold text-emerald-950 mb-3">
            Conta criada com sucesso!
          </h2>
          <p className="text-base text-emerald-900 mb-6 leading-relaxed">
            Enviamos um link de confirmação para o seu e-mail.
          </p>
          <p className="text-sm text-emerald-800 mb-6">
            Abra sua caixa de entrada no e-mail <strong>{email.trim()}</strong>, clique no link de
            ativação e em seguida entre no sistema.
          </p>
          <button
            type="button"
            onClick={() => onGoToEntrar(email.trim())}
            className="w-full min-h-[44px] px-4 py-2.5 text-base font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B2545] cursor-pointer"
          >
            Já confirmei, entrar
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full">
      {/* Brand Header */}
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">spv.ia.br</h1>
        <p className="mt-1 text-sm text-[#475569]">Secretária pessoal por voz para professores</p>
      </header>

      <section aria-labelledby="criar-conta-heading" className="w-full">
        <h2 id="criar-conta-heading" className="text-xl font-bold text-[#0B2545] mb-2">
          Criar nova conta
        </h2>
        <p className="text-sm text-[#475569] mb-5">
          Cadastre-se para vincular suas escolas e organizar sua rotina docente.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-md border border-red-200 bg-red-50 text-red-900 text-sm leading-relaxed"
          >
            <p className="font-medium">{errorMessage}</p>
            {isExistingUserError && (
              <button
                type="button"
                onClick={() => onGoToEntrar(email.trim())}
                className="mt-2.5 inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 text-sm font-semibold rounded bg-[#0B2545] text-white hover:bg-[#134074] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer"
              >
                Ir para o login
              </button>
            )}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor={nomeId} className="block text-sm font-semibold text-[#0B2545] mb-1.5">
              Nome completo
            </label>
            <input
              id={nomeId}
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Maria de Souza Silva"
              className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:border-transparent placeholder:text-[#94A3B8]"
            />
          </div>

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
              Senha (mínimo de 6 caracteres)
            </label>
            <input
              id={senhaId}
              type="password"
              autoComplete="new-password"
              enterKeyHint="next"
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Crie uma senha segura"
              className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:border-transparent placeholder:text-[#94A3B8]"
            />
          </div>

          <div>
            <label
              htmlFor={confirmacaoSenhaId}
              className="block text-sm font-semibold text-[#0B2545] mb-1.5"
            >
              Confirme a senha
            </label>
            <input
              id={confirmacaoSenhaId}
              type="password"
              autoComplete="new-password"
              enterKeyHint="done"
              required
              value={confirmacaoSenha}
              onChange={(e) => setConfirmacaoSenha(e.target.value)}
              placeholder="Repita a mesma senha"
              className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:border-transparent placeholder:text-[#94A3B8]"
            />
          </div>

          {/* Termos de Uso */}
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
              Termos de Uso
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              Ao criar sua conta, você concorda em utilizar o spv.ia.br para fins educacionais,
              manter seus dados de vínculo escolar atualizados e não compartilhar seu acesso com
              terceiros.
            </p>
            <div className="flex items-start gap-2.5 pt-1">
              <input
                id={termosId}
                type="checkbox"
                checked={aceitouTermos}
                onChange={(e) => setAceitouTermos(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-[#CBD5E1] text-[#0B2545] focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer"
              />
              <label
                htmlFor={termosId}
                className="text-sm font-medium text-[#0B2545] cursor-pointer select-none"
              >
                Li e aceito os Termos de Uso.
              </label>
            </div>
          </div>

          {/* Consentimento de Gravação de Áudio */}
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B2545]">
              Consentimento de gravação de áudio
            </h3>
            <p className="text-xs text-[#475569] leading-relaxed">
              A versão completa do spv.ia.br grava sua voz para transcrever e organizar suas
              tarefas. Nesta versão nenhum áudio é gravado. Você concorda que, quando esse recurso
              for liberado, seus áudios poderão ser gravados e processados para gerar registros de
              atividades.
            </p>
            <div className="flex items-start gap-2.5 pt-1">
              <input
                id={audioId}
                type="checkbox"
                checked={aceitouAudio}
                onChange={(e) => setAceitouAudio(e.target.checked)}
                className="mt-1 h-5 w-5 rounded border-[#CBD5E1] text-[#0B2545] focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer"
              />
              <label
                htmlFor={audioId}
                className="text-sm font-medium text-[#0B2545] cursor-pointer select-none"
              >
                Autorizo a gravação de voz para uso da assistente.
              </label>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full min-h-[44px] px-4 py-2.5 text-base font-semibold text-white bg-[#0B2545] hover:bg-[#134074] active:bg-[#081b33] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B2545] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {loading ? 'Aguarde…' : 'Criar conta'}
            </button>
            {(!aceitouTermos || !aceitouAudio) && (
              <p className="mt-2 text-xs text-center text-[#64748B]">
                Marque os dois aceites acima para habilitar a criação da conta.
              </p>
            )}
          </div>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => onGoToEntrar()}
            className="text-sm font-medium text-[#134074] hover:text-[#0B2545] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] rounded px-2 py-1 cursor-pointer"
          >
            Voltar para o login
          </button>
        </div>
      </section>
    </div>
  )
}
