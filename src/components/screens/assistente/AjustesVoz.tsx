// Ajustes da voz da assistente: qual voz, velocidade e tom, com prévia.
// Voz (feminina/masculina/neutra) e velocidade ficam no banco, como no
// onboarding. Tom e a voz exata do navegador ficam neste aparelho.

import { useEffect, useState } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { listarVozesPortugues, speechSynthesisDisponivel, type TomVoz } from '@/lib/speech'
import type { PreferenciasFala } from '@/lib/fala-fila'

interface AjustesVozProps {
  aberto: boolean
  onFechar: () => void
  prefs: PreferenciasFala
  nomeAssistente: string
  onTestar: (prefs: PreferenciasFala) => void
  onSalvar: (prefs: PreferenciasFala) => Promise<void>
}

const OPCOES_VOZ: Array<{ valor: PreferenciasFala['voz']; rotulo: string }> = [
  { valor: 'feminina', rotulo: 'Feminina' },
  { valor: 'masculina', rotulo: 'Masculina' },
  { valor: 'neutra', rotulo: 'Neutra' },
]
const OPCOES_VELOCIDADE: Array<{ valor: PreferenciasFala['velocidade']; rotulo: string }> = [
  { valor: 'lenta', rotulo: 'Lenta' },
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'rapida', rotulo: 'Rápida' },
]
const OPCOES_TOM: Array<{ valor: TomVoz; rotulo: string }> = [
  { valor: 'grave', rotulo: 'Mais grave' },
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'agudo', rotulo: 'Mais agudo' },
]

function Grupo<T extends string>({
  titulo,
  opcoes,
  valor,
  onMudar,
}: {
  titulo: string
  opcoes: Array<{ valor: T; rotulo: string }>
  valor: T
  onMudar: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-white mb-2">{titulo}</legend>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={titulo}>
        {opcoes.map((op) => {
          const ativo = op.valor === valor
          return (
            <button
              key={op.valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => onMudar(op.valor)}
              className={`min-h-[44px] px-2 text-sm rounded-[24px] border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] ${
                ativo
                  ? 'border-[#26D5C5] bg-[#26D5C5]/15 text-white font-semibold'
                  : 'border-white/[0.12] text-[#CCCCCC]'
              }`}
            >
              {op.rotulo}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function AjustesVoz({
  aberto,
  onFechar,
  prefs,
  nomeAssistente,
  onTestar,
  onSalvar,
}: AjustesVozProps) {
  const [rascunho, setRascunho] = useState<PreferenciasFala>(prefs)
  const [vozes, setVozes] = useState<SpeechSynthesisVoice[]>([])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (aberto) {
      setRascunho(prefs)
      setErro(null)
    }
  }, [aberto, prefs])

  // A lista de vozes do navegador chega depois de carregar (evento voiceschanged)
  useEffect(() => {
    if (!speechSynthesisDisponivel()) return
    const atualizar = () => setVozes(listarVozesPortugues())
    atualizar()
    window.speechSynthesis.addEventListener('voiceschanged', atualizar)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', atualizar)
  }, [])

  const salvar = async () => {
    setSalvando(true)
    setErro(null)
    try {
      await onSalvar(rascunho)
      onFechar()
    } catch {
      setErro('Não foi possível salvar. Tente de novo.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <SheetContent
        side="bottom"
        className="bg-[#141414] border-white/[0.08] text-white max-h-[90vh] overflow-y-auto rounded-t-[20px] sm:max-w-[480px] sm:mx-auto"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="text-white">Voz da {nomeAssistente}</SheetTitle>
          <SheetDescription className="text-[#AAAAAA]">
            Escolha como ela fala. Toque em Ouvir para testar antes de salvar.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 flex flex-col gap-5">
          <Grupo
            titulo="Tipo de voz"
            opcoes={OPCOES_VOZ}
            valor={rascunho.voz}
            onMudar={(voz) => setRascunho((p) => ({ ...p, voz, vozNome: null }))}
          />
          <Grupo
            titulo="Velocidade"
            opcoes={OPCOES_VELOCIDADE}
            valor={rascunho.velocidade}
            onMudar={(velocidade) => setRascunho((p) => ({ ...p, velocidade }))}
          />
          <Grupo
            titulo="Tom"
            opcoes={OPCOES_TOM}
            valor={rascunho.tom}
            onMudar={(tom) => setRascunho((p) => ({ ...p, tom }))}
          />

          {vozes.length > 1 && (
            <div>
              <label htmlFor="voz-exata" className="block text-sm font-semibold text-white mb-2">
                Voz deste aparelho
              </label>
              <select
                id="voz-exata"
                value={rascunho.vozNome ?? ''}
                onChange={(e) => setRascunho((p) => ({ ...p, vozNome: e.target.value || null }))}
                className="w-full min-h-[48px] px-4 text-base text-white bg-[#1E1E1E] border border-white/[0.12] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
              >
                <option value="">Automática (pelo tipo de voz)</option>
                {vozes.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name.replace(/^Microsoft\s+/i, '').replace(/\s+-\s+.*$/, '')}
                    {/^pt[-_]PT/i.test(v.lang) ? ' (Portugal)' : ''}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-[#888888]">
                As vozes mudam de um navegador para outro. Esta escolha vale só neste aparelho.
              </p>
            </div>
          )}

          {erro && (
            <p role="alert" className="text-sm text-red-300">
              {erro}
            </p>
          )}

          <div className="flex gap-3 pt-1 pb-2">
            <button
              type="button"
              onClick={() => onTestar(rascunho)}
              disabled={!speechSynthesisDisponivel()}
              className="flex-1 min-h-[52px] text-base font-semibold text-[#26D5C5] border border-[#26D5C5] rounded-[24px] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Ouvir
            </button>
            <button
              type="button"
              onClick={salvar}
              disabled={salvando}
              className="flex-1 min-h-[52px] text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {salvando ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
