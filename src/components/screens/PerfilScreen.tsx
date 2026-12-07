import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuth, type Papel } from '@/hooks/use-auth'
import { DoisFatoresSection } from '@/components/screens/perfil/DoisFatoresSection'

interface PerfilScreenProps {
  onVoltar: () => void
  currentYear: number
}

interface VinculoPerfil {
  anoLetivo: number
  nomeEscola: string
  municipio: string | null
  uf: string | null
}

const ROTULO_PAPEL: Record<Papel, string> = {
  professor: 'Professor(a)',
  admin: 'Administrador(a)',
  master: 'Master',
  suporte: 'Suporte (somente consulta)',
}

export function PerfilScreen({ onVoltar, currentYear }: PerfilScreenProps) {
  const { user, professor, resetPassword } = useAuth()

  const [vinculo, setVinculo] = useState<VinculoPerfil | null>(null)
  const [loadingVinculo, setLoadingVinculo] = useState(true)
  const [enviandoReset, setEnviandoReset] = useState(false)
  const [mensagemReset, setMensagemReset] = useState<string | null>(null)
  const [erroReset, setErroReset] = useState<string | null>(null)

  const email = professor?.email || user?.email || ''
  const nome = professor?.nome || (user?.user_metadata?.nome as string | undefined) || '—'
  const papel = professor?.papel ?? 'professor'
  // Escola é conceito do professor: master, admin e suporte não veem o campo.
  const isProfessor = papel === 'professor'

  useEffect(() => {
    let ativo = true
    const carregarVinculo = async () => {
      if (!user || !isProfessor) {
        setLoadingVinculo(false)
        return
      }
      try {
        setLoadingVinculo(true)
        // Vínculo do ano atual; se não houver, o mais recente (com o ano indicado).
        const { data: doAno, error: erroAno } = await supabase
          .from('vinculos')
          .select('ano_letivo, criado_em, instituicoes(nome, municipio, uf)')
          .eq('professor_id', user.id)
          .eq('ano_letivo', currentYear)
          .order('criado_em', { ascending: false })
          .limit(1)

        let linha = !erroAno && doAno && doAno.length > 0 ? doAno[0] : null

        if (!linha) {
          const { data: recente, error: erroRecente } = await supabase
            .from('vinculos')
            .select('ano_letivo, criado_em, instituicoes(nome, municipio, uf)')
            .eq('professor_id', user.id)
            .order('ano_letivo', { ascending: false })
            .order('criado_em', { ascending: false })
            .limit(1)
          if (!erroRecente && recente && recente.length > 0) linha = recente[0]
        }

        if (!ativo) return
        const inst = linha?.instituicoes as unknown as
          | { nome: string; municipio: string; uf: string | null }
          | null
          | undefined
        if (linha && inst) {
          setVinculo({
            anoLetivo: linha.ano_letivo,
            nomeEscola: inst.nome,
            municipio: inst.municipio,
            uf: inst.uf,
          })
        } else {
          setVinculo(null)
        }
      } catch (err) {
        console.warn('Erro ao carregar vínculo do perfil:', err)
        if (ativo) setVinculo(null)
      } finally {
        if (ativo) setLoadingVinculo(false)
      }
    }
    void carregarVinculo()
    return () => {
      ativo = false
    }
  }, [user, currentYear, isProfessor])

  const handleTrocarSenha = async () => {
    if (!email) {
      setErroReset('Não foi possível identificar o seu e-mail. Saia e entre novamente.')
      return
    }
    setEnviandoReset(true)
    setErroReset(null)
    setMensagemReset(null)
    try {
      const { error } = await resetPassword(email)
      if (error) {
        setErroReset(
          error.status === 429
            ? 'Muitas solicitações recentes. Aguarde alguns instantes antes de tentar novamente.'
            : 'Não foi possível enviar o e-mail agora. Tente novamente em instantes.',
        )
      } else {
        setMensagemReset('Enviamos um link para o seu e-mail para redefinir a senha.')
      }
    } catch {
      setErroReset('Falha na comunicação. Verifique sua conexão e tente novamente.')
    } finally {
      setEnviandoReset(false)
    }
  }

  return (
    <div className="flex flex-col w-full">
      <header className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-[#E2E8F0]">
        <div className="min-w-0">
          <span className="text-xs uppercase font-bold tracking-wider text-[#64748B]">
            spv.ia.br
          </span>
          <h1 className="text-xl font-bold text-[#0B2545] leading-tight">Meu perfil</h1>
        </div>
        <button
          type="button"
          onClick={onVoltar}
          className="min-h-[44px] px-3.5 py-1.5 text-base font-semibold text-[#0B2545] hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer transition-colors"
        >
          Voltar
        </button>
      </header>

      {/* Bloco Dados (somente leitura) */}
      <section
        aria-labelledby="dados-heading"
        className="mb-8 p-4 bg-white border border-[#CBD5E1] rounded-lg"
      >
        <h2 id="dados-heading" className="text-lg font-bold text-[#0B2545]">
          Dados
        </h2>
        <dl className="mt-3 space-y-3">
          <div>
            <dt className="text-sm font-semibold text-[#475569]">Nome</dt>
            <dd className="text-base text-[#0B2545] break-words">{nome}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-[#475569]">E-mail</dt>
            <dd className="text-base text-[#0B2545] break-all">{email || '—'}</dd>
          </div>
          <div>
            <dt className="text-sm font-semibold text-[#475569]">Papel</dt>
            <dd className="text-base text-[#0B2545]">{ROTULO_PAPEL[papel]}</dd>
          </div>
          {isProfessor && (
            <div>
              <dt className="text-sm font-semibold text-[#475569]">Escola</dt>
              <dd className="text-base text-[#0B2545]">
                {loadingVinculo
                  ? 'Carregando…'
                  : vinculo
                    ? `${vinculo.nomeEscola}${vinculo.municipio ? ` — ${vinculo.municipio}` : ''}${vinculo.uf ? ` - ${vinculo.uf}` : ''}`
                    : 'Nenhuma escola vinculada'}
              </dd>
              {!loadingVinculo && vinculo && vinculo.anoLetivo !== currentYear && (
                <dd className="mt-1 text-sm text-[#92400E]">
                  Vínculo do ano letivo {vinculo.anoLetivo} (não há vínculo em {currentYear}).
                </dd>
              )}
            </div>
          )}
        </dl>
      </section>

      {/* Bloco Segurança */}
      <section aria-labelledby="seguranca-heading" className="mb-6">
        <h2 id="seguranca-heading" className="text-lg font-bold text-[#0B2545] mb-3">
          Segurança
        </h2>

        <div className="p-4 bg-white border border-[#CBD5E1] rounded-lg">
          <h3 className="text-base font-bold text-[#0B2545]">Trocar senha</h3>
          <p className="mt-1 text-base text-[#475569] leading-relaxed">
            Enviaremos um link para o seu e-mail para você criar uma nova senha.
          </p>
          {mensagemReset && (
            <div
              role="status"
              className="mt-3 p-3 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-900 text-base leading-relaxed"
            >
              {mensagemReset}
            </div>
          )}
          {erroReset && (
            <div
              role="alert"
              className="mt-3 p-3 rounded-md border border-red-200 bg-red-50 text-red-900 text-base leading-relaxed"
            >
              {erroReset}
            </div>
          )}
          <button
            type="button"
            onClick={handleTrocarSenha}
            disabled={enviandoReset}
            className="mt-3 w-full min-h-[44px] px-4 py-2 text-base font-semibold text-[#0B2545] bg-[#EEF4FF] hover:bg-[#E0ECFF] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
          >
            {enviandoReset ? 'Aguarde…' : 'Enviar link para trocar a senha'}
          </button>
        </div>

        <h3 className="mt-6 mb-3 text-base font-bold text-[#0B2545]">Dupla autenticação (2FA)</h3>
        <DoisFatoresSection />
      </section>
    </div>
  )
}
