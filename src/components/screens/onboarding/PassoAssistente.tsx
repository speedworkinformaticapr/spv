import { useState, useEffect, useId } from 'react'
import {
  carregarPreferencias,
  salvarPreferencias,
  listarTurmas,
  type Preferencias,
  type Turma,
  type InstituicaoResumo,
} from '@/services/onboarding'
import { falar, pararDeFalar, speechSynthesisDisponivel } from '@/lib/speech'
import { useAuth } from '@/hooks/use-auth'

interface PassoAssistenteProps {
  professorId: string
  nomeProfessor: string
  instituicao: InstituicaoResumo
  anoLetivo: number
  onConcluir: () => void
}

const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-3xl placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

const OPCOES_VOZ: Array<{ valor: Preferencias['voz']; rotulo: string }> = [
  { valor: 'feminina', rotulo: 'Voz feminina' },
  { valor: 'masculina', rotulo: 'Voz masculina' },
  { valor: 'neutra', rotulo: 'Voz neutra' },
]

const OPCOES_VELOCIDADE: Array<{ valor: Preferencias['velocidade']; rotulo: string }> = [
  { valor: 'lenta', rotulo: 'Lenta' },
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'rapida', rotulo: 'Rápida' },
]

function frasesDeTeste(nomeAssistente: string, nomeProfessor: string): string {
  return `Olá, ${nomeProfessor || 'professor'}! Eu sou a ${nomeAssistente}. Assim vou falar com você todos os dias.`
}

export function PassoAssistente({
  professorId,
  nomeProfessor,
  instituicao,
  anoLetivo,
  onConcluir,
}: PassoAssistenteProps) {
  const { user } = useAuth()
  const [prefs, setPrefs] = useState<Preferencias>({
    nome_assistente: 'Assistente',
    voz: 'feminina',
    velocidade: 'normal',
  })
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [falando, setFalando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [concluido, setConcluido] = useState<{ mensagem: string; prefs: Preferencias } | null>(null)
  const [turmas, setTurmas] = useState<Turma[]>([])

  const nomeId = useId()

  useEffect(() => {
    let ativo = true
    setCarregando(true)
    carregarPreferencias(professorId)
      .then((p) => {
        if (ativo && p) setPrefs(p)
      })
      .catch(() => undefined)
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
      pararDeFalar()
    }
  }, [professorId])

  // Turmas criadas no passo 2, para a frase final de demonstração
  useEffect(() => {
    let ativo = true
    listarTurmas(professorId, instituicao.id, anoLetivo)
      .then((t) => {
        if (ativo) setTurmas(t)
      })
      .catch(() => undefined)
    return () => {
      ativo = false
    }
  }, [professorId, instituicao.id, anoLetivo])

  const ouvirExemplo = () => {
    setErro(null)
    if (!speechSynthesisDisponivel()) {
      setErro(
        'Este navegador não tem síntese de voz. A preferência será salva, mas sem prévia sonora.',
      )
      return
    }
    setFalando(true)
    falar(frasesDeTeste(prefs.nome_assistente, nomeProfessor), prefs, () => setFalando(false))
  }

  const concluir = async (padroes: boolean) => {
    setErro(null)
    if (!user) {
      setErro('Sessão expirada. Faça login novamente.')
      return
    }
    const finais: Preferencias = padroes
      ? { nome_assistente: 'Assistente', voz: 'feminina', velocidade: 'normal' }
      : prefs
    setSalvando(true)
    try {
      await salvarPreferencias(professorId, finais)
      setPrefs(finais)
      const primeiraTurma = turmas[0]
      const mensagem =
        `Pronto, ${nomeProfessor || 'professor'}. ` +
        `Você tem ${turmas.length} turma${turmas.length === 1 ? '' : 's'} na ${instituicao.nome}. ` +
        (primeiraTurma
          ? `Quer que eu monte a primeira atividade do ${primeiraTurma.serie}, turma ${primeiraTurma.nome}?`
          : 'Quer que eu monte a primeira atividade?')
      setConcluido({ mensagem, prefs: finais })
      setFalando(true)
      falar(mensagem, finais, () => setFalando(false))
    } catch {
      setErro('Não foi possível salvar suas preferências. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  const handleConcluir = () => concluir(false)
  const handleAgoraNao = () => concluir(true)

  if (concluido) {
    return (
      <div className="flex flex-col gap-5">
        <h2 className="text-2xl font-bold text-white tracking-tight">Tudo pronto!</h2>
        <div
          role="status"
          aria-live="polite"
          className="p-5 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px] flex flex-col items-center gap-4"
        >
          <span
            aria-hidden="true"
            className={`w-14 h-14 rounded-full border border-[#26D5C5]/40 flex items-center justify-center ${
              falando ? 'animate-pulse' : ''
            }`}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"
                stroke="#26D5C5"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <p className="text-base text-white text-center leading-relaxed">{concluido.mensagem}</p>
          <p className="text-sm text-[#6E6E6E] text-center">
            {falando ? 'Falando…' : 'Tocar de novo:'}
          </p>
          <button
            type="button"
            onClick={() => {
              setFalando(true)
              falar(concluido.mensagem, concluido.prefs, () => setFalando(false))
            }}
            className="min-h-[52px] px-6 py-3 text-base font-semibold text-[#26D5C5] bg-transparent border border-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            Ouvir de novo
          </button>
        </div>
        <button
          type="button"
          onClick={onConcluir}
          className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          Começar a usar
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">
          Como você quer que eu fale com você?
        </h2>
        <p className="mt-1 text-sm text-[#AAAAAA]">
          Personalize a voz da sua secretária. Você pode pular e ajustar depois.
        </p>
      </div>

      {erro && (
        <div role="alert" className="p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]">
          <p className="text-sm text-red-300">{erro}</p>
        </div>
      )}

      <div>
        <label htmlFor={nomeId} className="block text-sm font-semibold text-white mb-1.5">
          Nome da assistente
        </label>
        <input
          id={nomeId}
          type="text"
          autoComplete="off"
          value={prefs.nome_assistente}
          onChange={(e) => setPrefs((p) => ({ ...p, nome_assistente: e.target.value }))}
          placeholder="Assistente"
          className={inputBase}
        />
      </div>

      <fieldset className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
        <legend className="text-sm font-semibold text-white px-1">Voz</legend>
        <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="Voz">
          {OPCOES_VOZ.map((op) => (
            <label
              key={op.valor}
              className={`flex items-center justify-between p-3.5 rounded-[24px] border cursor-pointer ${
                prefs.voz === op.valor
                  ? 'border-[#26D5C5] bg-[#26D5C5]/10'
                  : 'border-white/[0.08] bg-transparent'
              }`}
            >
              <span className="text-base text-white">{op.rotulo}</span>
              <input
                type="radio"
                name="voz"
                value={op.valor}
                checked={prefs.voz === op.valor}
                onChange={() => setPrefs((p) => ({ ...p, voz: op.valor }))}
                className="w-5 h-5 accent-[#26D5C5]"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
        <legend className="text-sm font-semibold text-white px-1">Velocidade</legend>
        <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="Velocidade">
          {OPCOES_VELOCIDADE.map((op) => (
            <label
              key={op.valor}
              className={`flex items-center justify-between p-3.5 rounded-[24px] border cursor-pointer ${
                prefs.velocidade === op.valor
                  ? 'border-[#26D5C5] bg-[#26D5C5]/10'
                  : 'border-white/[0.08] bg-transparent'
              }`}
            >
              <span className="text-base text-white">{op.rotulo}</span>
              <input
                type="radio"
                name="velocidade"
                value={op.valor}
                checked={prefs.velocidade === op.valor}
                onChange={() => setPrefs((p) => ({ ...p, velocidade: op.valor }))}
                className="w-5 h-5 accent-[#26D5C5]"
              />
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={ouvirExemplo}
        disabled={falando || carregando}
        className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#26D5C5] bg-transparent border border-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
      >
        {falando ? 'Falando…' : 'Ouvir exemplo'}
      </button>

      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={handleConcluir}
          disabled={salvando || carregando}
          className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
        >
          {salvando ? 'Salvando…' : 'Concluir'}
        </button>
        <button
          type="button"
          onClick={handleAgoraNao}
          disabled={salvando || carregando}
          className="w-full min-h-[36px] px-4 py-2 text-sm text-[#6E6E6E] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded cursor-pointer"
        >
          Agora não
        </button>
      </div>
    </div>
  )
}
