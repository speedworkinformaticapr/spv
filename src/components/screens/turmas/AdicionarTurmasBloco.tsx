// Bloco de criação de turmas: formulário manual (disciplina, série, nome)
// ou frase livre interpretada pelo MESMO parser do Passo 2 do onboarding.
// Nada grava no banco aqui — tudo vira itens de rascunho na lista
// "Turmas que serão criadas", gravados só pelo botão Confirmar da tela.

import { useState, useId } from 'react'
import { interpretarTurmas } from '@/lib/turmas-parser'
import type { ItemRascunho, Turma } from '@/services/turmas-config'
import { adicionarAoRascunho } from '@/services/turmas-config'

const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#121212] border border-white/[0.08] rounded-[24px] placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

const labelBase = 'block text-sm font-semibold text-white mb-1'

interface AdicionarTurmasBlocoProps {
  disciplinaPreferida: string
  gravadas: Turma[]
  onAdicionar: (novos: ItemRascunho[], duplicadas: number) => void
}

export function AdicionarTurmasBloco({
  disciplinaPreferida,
  gravadas,
  onAdicionar,
}: AdicionarTurmasBlocoProps) {
  const [modo, setModo] = useState<'frase' | 'manual'>('frase')
  const [frase, setFrase] = useState('')
  const [disciplinaFrase, setDisciplinaFrase] = useState(disciplinaPreferida)
  const [erroFrase, setErroFrase] = useState<string | null>(null)
  const [manual, setManual] = useState<ItemRascunho>({
    serie: '',
    nome: '',
    disciplina: disciplinaPreferida,
  })
  const [erroManual, setErroManual] = useState<string | null>(null)

  const idFrase = useId()
  const idDiscFrase = useId()
  const idDiscM = useId()
  const idSerieM = useId()
  const idNomeM = useId()

  const interpretar = () => {
    setErroFrase(null)
    const texto = frase.trim()
    if (!texto) {
      setErroFrase('Digite a frase com as turmas, por exemplo: 6º A, 6º B, 7º A e 8º C.')
      return
    }
    const disciplina = disciplinaFrase.trim()
    if (!disciplina) {
      setErroFrase('Informe a disciplina das turmas.')
      return
    }
    const turmas = interpretarTurmas(texto)
    if (turmas.length === 0) {
      setErroFrase(
        'Não entendi a frase. Use o padrão "6º A, 6º B, 7º A" ou "6º ano A e 7º ano B" e tente de novo.',
      )
      return
    }
    const novos: ItemRascunho[] = turmas.map((t) => ({
      serie: t.serie,
      nome: t.nome,
      disciplina,
    }))
    const { resultado, duplicadas } = adicionarAoRascunho([], novos, gravadas)
    if (resultado.length === 0) {
      setErroFrase('Todas as turmas dessa frase já estão na lista ou gravadas. Nada a adicionar.')
      return
    }
    onAdicionar(resultado, duplicadas)
    setFrase('')
  }

  const adicionarManual = () => {
    setErroManual(null)
    const serie = manual.serie.trim()
    const nome = manual.nome.trim()
    const disciplina = manual.disciplina.trim()
    if (!serie || !nome || !disciplina) {
      setErroManual('Preencha disciplina, série e nome da turma.')
      return
    }
    const { resultado, duplicadas } = adicionarAoRascunho([], [manual], gravadas)
    if (resultado.length === 0) {
      setErroManual('Essa turma já está gravada. Ajuste os valores para criar outra.')
      return
    }
    onAdicionar(resultado, duplicadas)
    setManual({ serie: '', nome: '', disciplina })
  }

  return (
    <section
      className="mt-6 p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]"
      aria-labelledby="tit-adicionar"
    >
      <h3 id="tit-adicionar" className="text-base font-bold text-white">
        Adicionar turmas
      </h3>

      {/* alternância frase / manual */}
      <div className="mt-3 flex gap-2" role="tablist" aria-label="Modo de adicionar turmas">
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'frase'}
          onClick={() => setModo('frase')}
          className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[24px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
          style={
            modo === 'frase'
              ? { background: '#26D5C5', color: '#0D0D0D', borderColor: '#26D5C5' }
              : {
                  background: 'transparent',
                  color: '#AAAAAA',
                  borderColor: 'rgba(255,255,255,0.08)',
                }
          }
        >
          Por frase
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={modo === 'manual'}
          onClick={() => setModo('manual')}
          className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[24px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
          style={
            modo === 'manual'
              ? { background: '#26D5C5', color: '#0D0D0D', borderColor: '#26D5C5' }
              : {
                  background: 'transparent',
                  color: '#AAAAAA',
                  borderColor: 'rgba(255,255,255,0.08)',
                }
          }
        >
          Manual
        </button>
      </div>

      {modo === 'frase' ? (
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <label htmlFor={idDiscFrase} className={labelBase}>
              Disciplina das turmas
            </label>
            <input
              id={idDiscFrase}
              type="text"
              autoComplete="off"
              value={disciplinaFrase}
              onChange={(e) => setDisciplinaFrase(e.target.value)}
              placeholder="Ex.: Matemática"
              className={inputBase}
            />
          </div>
          <div>
            <label htmlFor={idFrase} className={labelBase}>
              Frase com as turmas
            </label>
            <input
              id={idFrase}
              type="text"
              autoComplete="off"
              value={frase}
              onChange={(e) => setFrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  interpretar()
                }
              }}
              placeholder="Ex.: 6º A, 6º B, 7º A, 7º B, 8º A"
              enterKeyHint="done"
              className={inputBase}
            />
            <p className="mt-1 text-xs text-[#6E6E6E]">
              Entende "6º A, 6º B", "6º ano C", "8A", "A e B" e sequências "A ao F".
            </p>
          </div>
          {erroFrase && (
            <p role="alert" className="text-sm text-red-300">
              {erroFrase}
            </p>
          )}
          <button
            type="button"
            onClick={interpretar}
            className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            Interpretar frase
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <label htmlFor={idDiscM} className={labelBase}>
              Disciplina
            </label>
            <input
              id={idDiscM}
              type="text"
              autoComplete="off"
              value={manual.disciplina}
              onChange={(e) => setManual({ ...manual, disciplina: e.target.value })}
              placeholder="Ex.: Matemática"
              className={inputBase}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={idSerieM} className={labelBase}>
                Série
              </label>
              <input
                id={idSerieM}
                type="text"
                autoComplete="off"
                value={manual.serie}
                onChange={(e) => setManual({ ...manual, serie: e.target.value })}
                placeholder="Ex.: 6º ano"
                className={inputBase}
              />
            </div>
            <div>
              <label htmlFor={idNomeM} className={labelBase}>
                Nome/turma
              </label>
              <input
                id={idNomeM}
                type="text"
                autoComplete="off"
                value={manual.nome}
                onChange={(e) => setManual({ ...manual, nome: e.target.value })}
                placeholder="Ex.: A"
                className={inputBase}
              />
            </div>
          </div>
          {erroManual && (
            <p role="alert" className="text-sm text-red-300">
              {erroManual}
            </p>
          )}
          <button
            type="button"
            onClick={adicionarManual}
            className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            Adicionar à lista
          </button>
        </div>
      )}
    </section>
  )
}
