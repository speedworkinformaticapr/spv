// Tela da assistente: a "presença" dela (orbe), a conversa, atalhos e a voz.
// Ideias trazidas da Andromeda: a fala começa já na primeira frase e o texto
// aparece junto com a voz; digitar silencia a fala; Esc ou ■ interrompe.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Mic,
  SendHorizontal,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import {
  carregarPreferencias,
  listarTurmas,
  salvarPreferencias,
  type InstituicaoResumo,
  type Turma,
} from '@/services/onboarding'
import { ATALHOS, responder, saudacao, type ContextoAssistente } from '@/services/assistente'
import { FilaDeFala, quebrarEmFrases, type PreferenciasFala } from '@/lib/fala-fila'
import { carregarAjustesLocais, salvarAjustesLocais } from '@/lib/preferencias-voz-local'
import { Gravador, gravacaoDisponivel } from '@/lib/gravador'
import { transcrever } from '@/services/transcricao'
import { AjustesVoz } from './assistente/AjustesVoz'
import { Orbe, type EstadoAssistente } from './assistente/Orbe'

interface AssistenteScreenProps {
  currentYear: number
  onVoltar: () => void
}

interface Mensagem {
  id: number
  autor: 'professor' | 'assistente'
  texto: string
}

const PREFS_PADRAO: PreferenciasFala = {
  voz: 'feminina',
  velocidade: 'normal',
  tom: 'normal',
  vozNome: null,
}

const CHAVE_SOM = 'spv.assistente.som'

export function AssistenteScreen({ currentYear, onVoltar }: AssistenteScreenProps) {
  const { user, professor } = useAuth()
  const professorId = user?.id ?? ''
  const nomeProfessor =
    professor?.nome?.split(' ')[0] || user?.user_metadata?.nome?.split(' ')[0] || 'professor'

  const fila = useMemo(() => new FilaDeFala(), [])
  const gravador = useMemo(() => new Gravador(), [])
  const podeGravar = useMemo(() => gravacaoDisponivel(), [])
  const [nomeAssistente, setNomeAssistente] = useState('Assistente')
  const [prefs, setPrefs] = useState<PreferenciasFala>(PREFS_PADRAO)
  const [escola, setEscola] = useState<InstituicaoResumo | null>(null)
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [pronto, setPronto] = useState(false)

  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [falandoId, setFalandoId] = useState<number | null>(null)
  const [frasesVisiveis, setFrasesVisiveis] = useState(0)
  const [estado, setEstado] = useState<EstadoAssistente>('repouso')
  const [pulso, setPulso] = useState(0)
  const [texto, setTexto] = useState('')
  const [ajustesAbertos, setAjustesAbertos] = useState(false)
  const [transcrevendo, setTranscrevendo] = useState(false)
  const [avisoMicrofone, setAvisoMicrofone] = useState<string | null>(null)
  const [segundos, setSegundos] = useState(0)
  const [somLigado, setSomLigado] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_SOM) !== 'off'
    } catch {
      return true
    }
  })

  const proximoId = useRef(1)
  const fimDaListaRef = useRef<HTMLDivElement>(null)
  const saudou = useRef(false)

  // Carrega preferências, escola e turmas
  useEffect(() => {
    if (!professorId) return
    let ativo = true
    const carregar = async () => {
      const locais = carregarAjustesLocais(professorId)
      try {
        const p = await carregarPreferencias(professorId)
        if (ativo && p) {
          setNomeAssistente(p.nome_assistente || 'Assistente')
          setPrefs({ voz: p.voz, velocidade: p.velocidade, ...locais })
        } else if (ativo) {
          setPrefs({ ...PREFS_PADRAO, ...locais })
        }
      } catch {
        if (ativo) setPrefs({ ...PREFS_PADRAO, ...locais })
      }

      try {
        const { data } = await supabase
          .from('vinculos')
          .select('instituicoes(id, nome, municipio, uf, codigo_inep)')
          .eq('professor_id', professorId)
          .eq('ano_letivo', currentYear)
          .eq('status', 'ativo')
          .order('criado_em', { ascending: false })
          .limit(1)
        const inst = (data?.[0]?.instituicoes ?? null) as unknown as InstituicaoResumo | null
        if (ativo) setEscola(inst)
        if (inst) {
          const t = await listarTurmas(professorId, inst.id, currentYear)
          if (ativo) setTurmas(t)
        }
      } catch {
        // Sem escola ou turmas, ela responde que ainda não há cadastro.
      }
      if (ativo) setPronto(true)
    }
    void carregar()
    return () => {
      ativo = false
    }
  }, [professorId, currentYear])

  // Para a fala e o microfone ao sair da tela
  useEffect(
    () => () => {
      fila.parar()
      gravador.cancelar()
    },
    [fila, gravador],
  )

  // Relógio da gravação
  useEffect(() => {
    if (estado !== 'ouvindo') return
    setSegundos(0)
    const t = window.setInterval(() => setSegundos((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [estado])

  useEffect(() => {
    fimDaListaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [mensagens, frasesVisiveis])

  const contexto = useCallback(
    (): ContextoAssistente => ({
      nomeProfessor,
      nomeAssistente,
      escola,
      turmas,
      anoLetivo: currentYear,
    }),
    [nomeProfessor, nomeAssistente, escola, turmas, currentYear],
  )

  const parar = useCallback(() => {
    fila.parar()
    setFalandoId(null)
    setEstado('repouso')
  }, [fila])

  const dizer = useCallback(
    (resposta: string, prefsFala: PreferenciasFala = prefs) => {
      const id = proximoId.current++
      setMensagens((m) => [...m, { id, autor: 'assistente', texto: resposta }])
      if (!somLigado || !fila.disponivel) {
        setFalandoId(null)
        setEstado('repouso')
        return
      }
      setFalandoId(id)
      setFrasesVisiveis(1)
      setEstado('falando')
      fila.falar(resposta, prefsFala, {
        onFrase: (i) => setFrasesVisiveis(i + 1),
        onPulso: () => setPulso((p) => p + 1),
        onFim: () => {
          setFalandoId((atual) => (atual === id ? null : atual))
          setEstado((e) => (e === 'falando' ? 'repouso' : e))
        },
      })
    },
    [fila, prefs, somLigado],
  )

  // Saudação ao abrir
  useEffect(() => {
    if (!pronto || saudou.current) return
    saudou.current = true
    dizer(saudacao(contexto()))
  }, [pronto, dizer, contexto])

  const enviar = async (mensagem: string) => {
    const limpa = mensagem.trim()
    if (!limpa || estado === 'pensando') return
    parar()
    setTexto('')
    setMensagens((m) => [...m, { id: proximoId.current++, autor: 'professor', texto: limpa }])
    setEstado('pensando')
    try {
      const historico = mensagens.slice(1).map((m) => ({ autor: m.autor, texto: m.texto }))
      const resposta = await responder(limpa, contexto(), historico)
      dizer(resposta)
    } catch {
      setEstado('repouso')
      dizer('Tive um problema para responder agora. Pode tentar de novo?')
    }
  }

  const terminarGravacao = async () => {
    const audio = await gravador.parar()
    if (!audio) {
      setEstado('repouso')
      return
    }
    setTranscrevendo(true)
    setEstado('pensando')
    try {
      const falado = await transcrever(audio)
      setTranscrevendo(false)
      if (!falado) {
        setEstado('repouso')
        setAvisoMicrofone('Não ouvi nada. Tente falar mais perto do microfone.')
        return
      }
      setEstado('repouso')
      await enviar(falado)
    } catch (e) {
      setTranscrevendo(false)
      setEstado('repouso')
      setAvisoMicrofone(e instanceof Error ? e.message : 'Não consegui ouvir agora.')
    }
  }

  const comecarGravacao = async () => {
    setAvisoMicrofone(null)
    parar()
    try {
      await gravador.iniciar(() => void terminarGravacao())
      setEstado('ouvindo')
    } catch (e) {
      const negado = e instanceof DOMException && e.name === 'NotAllowedError'
      setAvisoMicrofone(
        negado
          ? 'O microfone está bloqueado. Libere o acesso nas permissões do navegador.'
          : 'Não encontrei um microfone neste aparelho.',
      )
    }
  }

  const cancelarGravacao = () => {
    gravador.cancelar()
    setEstado('repouso')
  }

  const alternarSom = () => {
    const novo = !somLigado
    setSomLigado(novo)
    if (!novo) parar()
    try {
      localStorage.setItem(CHAVE_SOM, novo ? 'on' : 'off')
    } catch {
      // ok
    }
  }

  const testarVoz = (p: PreferenciasFala) => {
    fila.falar(`Olá, ${nomeProfessor}! É assim que eu vou falar com você.`, p, {
      onPulso: () => setPulso((x) => x + 1),
      onFim: () => setEstado('repouso'),
    })
    setEstado('falando')
  }

  const salvarAjustes = async (p: PreferenciasFala) => {
    await salvarPreferencias(professorId, {
      nome_assistente: nomeAssistente,
      voz: p.voz,
      velocidade: p.velocidade,
    })
    salvarAjustesLocais(professorId, { tom: p.tom, vozNome: p.vozNome })
    setPrefs(p)
  }

  const status =
    estado === 'falando'
      ? 'Falando…'
      : estado === 'ouvindo'
        ? `Ouvindo… ${segundos}s`
        : transcrevendo
          ? 'Entendendo o que você disse…'
          : estado === 'pensando'
            ? 'Pensando…'
            : !pronto
              ? 'Preparando…'
              : podeGravar
                ? 'Toque no microfone, escreva ou use uma sugestão'
                : 'Escreva ou toque numa sugestão'

  return (
    <div className="-mx-5 -my-6 min-h-screen flex flex-col bg-[#0D0D0D] text-white">
      {/* Topo */}
      <header className="flex items-center justify-between px-3 pt-4 pb-2">
        <button
          type="button"
          onClick={() => {
            parar()
            onVoltar()
          }}
          aria-label="Voltar para o início"
          className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <p className="text-xs uppercase tracking-wider text-[#26D5C5] font-semibold">
            Secretária por voz
          </p>
          <h1 className="text-lg font-bold leading-tight">{nomeAssistente}</h1>
        </div>
        <div className="flex">
          <button
            type="button"
            onClick={alternarSom}
            aria-label={somLigado ? 'Desligar a voz' : 'Ligar a voz'}
            aria-pressed={somLigado}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
          >
            {somLigado ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => setAjustesAbertos(true)}
            aria-label="Ajustar a voz"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
          >
            <Settings2 className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Presença da assistente */}
      <div className="flex flex-col items-center pt-1">
        <Orbe estado={estado} pulso={pulso} tamanho={200} />
        <p className="text-sm text-[#AAAAAA] -mt-2" aria-live="polite">
          {status}
        </p>
      </div>

      {/* Conversa */}
      <section
        aria-label="Conversa"
        className="flex-1 overflow-y-auto px-4 pt-4 pb-2 flex flex-col gap-3"
      >
        {mensagens.map((m) => {
          const visivel =
            m.id === falandoId
              ? quebrarEmFrases(m.texto).slice(0, frasesVisiveis).join(' ')
              : m.texto
          return (
            <div
              key={m.id}
              className={`max-w-[85%] px-4 py-3 text-[15px] leading-relaxed rounded-[18px] ${
                m.autor === 'professor'
                  ? 'self-end bg-[#26D5C5] text-[#0D0D0D] rounded-br-md'
                  : 'self-start bg-[#1E1E1E] border border-white/[0.08] rounded-bl-md'
              }`}
            >
              {visivel}
            </div>
          )
        })}
        <div ref={fimDaListaRef} />
      </section>

      {avisoMicrofone && (
        <p
          role="alert"
          className="mx-4 mb-2 px-4 py-2.5 text-sm text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-[14px]"
        >
          {avisoMicrofone}
        </p>
      )}

      {/* Atalhos */}
      <div className="px-4 pb-2 flex gap-2 overflow-x-auto" aria-label="Sugestões">
        {ATALHOS.map((a) => (
          <button
            key={a.rotulo}
            type="button"
            onClick={() => void enviar(a.mensagem)}
            disabled={!pronto || estado === 'pensando' || estado === 'ouvindo'}
            className="shrink-0 min-h-[40px] px-4 text-sm text-[#DDDDDD] border border-white/[0.12] rounded-full hover:border-[#26D5C5] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {/* Entrada */}
      <form
        className="px-3 pb-5 pt-1 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void enviar(texto)
        }}
      >
        {podeGravar && estado !== 'ouvindo' && (
          <button
            type="button"
            onClick={() => void comecarGravacao()}
            disabled={!pronto || estado === 'pensando'}
            aria-label="Falar pelo microfone"
            className="w-[52px] h-[52px] shrink-0 flex items-center justify-center rounded-full bg-[#1E1E1E] border border-white/[0.12] text-[#26D5C5] cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
          >
            <Mic className="w-5 h-5" />
          </button>
        )}
        {estado === 'ouvindo' ? (
          <>
            <button
              type="button"
              onClick={cancelarGravacao}
              aria-label="Cancelar a gravação"
              className="w-[52px] h-[52px] shrink-0 flex items-center justify-center rounded-full bg-[#1E1E1E] border border-white/[0.12] text-[#CCCCCC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void terminarGravacao()}
              className="flex-1 min-h-[52px] px-4 flex items-center justify-center gap-2 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[26px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse"
              />
              Pronto, enviar
            </button>
          </>
        ) : (
          <>
            <label htmlFor="mensagem-assistente" className="sr-only">
              Mensagem para a {nomeAssistente}
            </label>
            <textarea
              id="mensagem-assistente"
              rows={1}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value)
                // Começar a digitar silencia a voz, como na Andromeda
                if (estado === 'falando') parar()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void enviar(texto)
                } else if (e.key === 'Escape') {
                  parar()
                }
              }}
              placeholder={`Fale com a ${nomeAssistente}…`}
              className="flex-1 resize-none max-h-32 min-h-[52px] px-4 py-3.5 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-[26px] placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]"
            />
            {estado === 'falando' ? (
              <button
                type="button"
                onClick={parar}
                aria-label="Parar a fala"
                className="w-[52px] h-[52px] shrink-0 flex items-center justify-center rounded-full border border-[#26D5C5] text-[#26D5C5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label="Enviar"
                disabled={!texto.trim() || estado === 'pensando'}
                className="w-[52px] h-[52px] shrink-0 flex items-center justify-center rounded-full bg-[#26D5C5] text-[#0D0D0D] cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <SendHorizontal className="w-5 h-5" />
              </button>
            )}
          </>
        )}
      </form>

      <AjustesVoz
        aberto={ajustesAbertos}
        onFechar={() => setAjustesAbertos(false)}
        prefs={prefs}
        nomeAssistente={nomeAssistente}
        onTestar={testarVoz}
        onSalvar={salvarAjustes}
      />
    </div>
  )
}
