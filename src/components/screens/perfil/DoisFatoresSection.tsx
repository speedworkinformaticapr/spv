import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '@/lib/supabase/client'

type EstadoTotp = 'carregando' | 'inativo' | 'ativo' | 'pendente'

interface Inscricao {
  factorId: string
  qrCode: string
  segredo: string
}

const MSG_PENDENTE_TOTP =
  'O app autenticador ainda não está habilitado nesta plataforma. Configuração pendente: peça ao suporte para ativar essa opção no painel do projeto.'

export function DoisFatoresSection() {
  const [estado, setEstado] = useState<EstadoTotp>('carregando')
  const [inscricao, setInscricao] = useState<Inscricao | null>(null)
  const [codigo, setCodigo] = useState('')
  const [processando, setProcessando] = useState(false)
  const [mensagemErro, setMensagemErro] = useState<string | null>(null)
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    const verificar = async () => {
      try {
        const { data, error } = await supabase.auth.mfa.listFactors()
        if (!ativo) return
        if (error) {
          setEstado('inativo')
          return
        }
        const verificado = data.totp.some((f) => f.status === 'verified')
        setEstado(verificado ? 'ativo' : 'inativo')
      } catch {
        if (ativo) setEstado('inativo')
      }
    }
    void verificar()
    return () => {
      ativo = false
    }
  }, [])

  const iniciarConfiguracao = async () => {
    setProcessando(true)
    setMensagemErro(null)
    setMensagemSucesso(null)
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'App autenticador',
      })
      if (error || !data) {
        setEstado('pendente')
        return
      }
      setInscricao({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        segredo: data.totp.secret,
      })
    } catch {
      setMensagemErro('Não foi possível iniciar a configuração. Tente novamente em instantes.')
    } finally {
      setProcessando(false)
    }
  }

  const cancelarConfiguracao = async () => {
    if (!inscricao) return
    setProcessando(true)
    try {
      await supabase.auth.mfa.unenroll({ factorId: inscricao.factorId })
    } catch {
      // Sem ação: a inscrição não verificada não está ativa.
    } finally {
      setInscricao(null)
      setCodigo('')
      setMensagemErro(null)
      setProcessando(false)
    }
  }

  const confirmarCodigo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!inscricao) return
    const codigoLimpo = codigo.replace(/\s/g, '')
    if (codigoLimpo.length !== 6) {
      setMensagemErro('Digite o código de 6 números exibido no seu aplicativo.')
      return
    }
    setProcessando(true)
    setMensagemErro(null)
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: inscricao.factorId,
        code: codigoLimpo,
      })
      if (error) {
        setMensagemErro(
          'Código incorreto ou expirado. Confira o código atual no aplicativo e tente de novo.',
        )
        return
      }
      setInscricao(null)
      setCodigo('')
      setEstado('ativo')
      setMensagemSucesso('App autenticador ativado com sucesso.')
    } catch {
      setMensagemErro('Não foi possível confirmar o código. Tente novamente.')
    } finally {
      setProcessando(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Opção 1: código por e-mail */}
      <div className="p-4 bg-white border border-[#CBD5E1] rounded-lg">
        <h3 className="text-base font-bold text-[#0B2545]">Código por e-mail</h3>
        <p className="mt-1 text-base text-[#475569] leading-relaxed">
          Receba um código no seu e-mail a cada acesso.
        </p>
        <div className="mt-3 p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-md">
          <p className="text-base text-[#92400E] leading-relaxed">
            Configuração pendente: esta opção precisa ser ativada no painel do projeto antes de
            ficar disponível.
          </p>
        </div>
      </div>

      {/* Opção 2: app autenticador */}
      <div className="p-4 bg-white border border-[#CBD5E1] rounded-lg">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0B2545]">App autenticador</h3>
          {estado === 'ativo' && (
            <span className="text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5">
              Ativo
            </span>
          )}
        </div>
        <p className="mt-1 text-base text-[#475569] leading-relaxed">
          Use um aplicativo como Google Authenticator para gerar códigos de acesso.
        </p>

        {estado === 'carregando' && (
          <p className="mt-3 text-base text-[#64748B]">Verificando configuração…</p>
        )}

        {estado === 'pendente' && (
          <div className="mt-3 p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-md">
            <p className="text-base text-[#92400E] leading-relaxed">{MSG_PENDENTE_TOTP}</p>
          </div>
        )}

        {estado === 'inativo' && !inscricao && (
          <button
            type="button"
            onClick={iniciarConfiguracao}
            disabled={processando}
            className="mt-3 w-full min-h-[44px] px-4 py-2 text-base font-semibold text-[#0B2545] bg-[#EEF4FF] hover:bg-[#E0ECFF] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
          >
            {processando ? 'Aguarde…' : 'Configurar app autenticador'}
          </button>
        )}

        {inscricao && (
          <div className="mt-3 space-y-4">
            <p className="text-base text-[#134074] leading-relaxed">
              Abra o aplicativo, escaneie o QR code abaixo ou digite a chave manualmente e, em
              seguida, informe o código de 6 números gerado.
            </p>
            <img
              src={inscricao.qrCode}
              alt="QR code para configurar o app autenticador"
              width={192}
              height={192}
              className="mx-auto bg-white p-2 border border-[#E2E8F0] rounded-md"
            />
            <div>
              <p className="text-sm font-semibold text-[#475569]">Chave manual</p>
              <p className="mt-1 break-all font-mono text-base text-[#0B2545]">
                {inscricao.segredo}
              </p>
            </div>

            <form onSubmit={confirmarCodigo} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="codigo-totp"
                  className="block text-base font-semibold text-[#0B2545]"
                >
                  Código de 6 números
                </label>
                <input
                  id="codigo-totp"
                  name="codigo-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  className="mt-1 w-full min-h-[44px] px-3 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]"
                />
              </div>
              {mensagemErro && (
                <p role="alert" className="text-base text-red-900">
                  {mensagemErro}
                </p>
              )}
              <div className="flex flex-col gap-2">
                <button
                  type="submit"
                  disabled={processando}
                  className="w-full min-h-[44px] px-4 py-2 text-base font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] focus-visible:ring-offset-2 disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {processando ? 'Aguarde…' : 'Confirmar código'}
                </button>
                <button
                  type="button"
                  onClick={cancelarConfiguracao}
                  disabled={processando}
                  className="w-full min-h-[44px] px-4 py-2 text-base font-semibold text-[#0B2545] border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {mensagemErro && !inscricao && (
          <p role="alert" className="mt-3 text-base text-red-900">
            {mensagemErro}
          </p>
        )}
        {mensagemSucesso && (
          <p role="status" className="mt-3 text-base font-medium text-emerald-900">
            {mensagemSucesso}
          </p>
        )}
      </div>

      {/* Opção 3: WhatsApp (em breve) */}
      <div className="p-4 bg-white border border-[#CBD5E1] rounded-lg">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0B2545]">WhatsApp</h3>
          <span className="text-sm font-semibold text-[#134074] bg-[#EEF4FF] border border-[#CBD5E1] rounded px-2 py-0.5">
            Em breve
          </span>
        </div>
        <p className="mt-1 text-base text-[#475569] leading-relaxed">
          Receber o código de acesso pelo WhatsApp será disponibilizado em uma próxima versão.
        </p>
      </div>
    </div>
  )
}
