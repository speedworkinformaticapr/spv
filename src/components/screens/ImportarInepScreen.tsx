import { useState, useRef, useEffect, useId } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { lerCsvInep, type ResumoLeitura } from '@/lib/csv-inep'
import {
  contarCatalogo,
  listarCodigosCatalogo,
  importarCatalogo,
  type ProgressoImportacao,
} from '@/services/import-catalogo'

interface ImportarInepScreenProps {
  onVoltar: () => void
  onGoToConsulta?: () => void
}

type Etapa = 'selecao' | 'resumo' | 'gravando' | 'sucesso' | 'erro'

const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-3xl placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

const btnPrimario =
  'w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer disabled:cursor-not-allowed'

const btnSecundario =
  'w-full min-h-[52px] px-4 py-3 text-base font-medium text-[#AAAAAA] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer'

const btnPerigo =
  'w-full min-h-[52px] px-4 py-3 text-base font-semibold text-red-300 bg-transparent border border-red-400/60 rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer'

function formatarNumero(n: number): string {
  return n.toLocaleString('pt-BR')
}

export function ImportarInepScreen({ onVoltar, onGoToConsulta }: ImportarInepScreenProps) {
  const { user, professor } = useAuth()

  const isMaster = professor?.papel === 'master'

  const [etapa, setEtapa] = useState<Etapa>('selecao')
  const [substituir, setSubstituir] = useState(false)
  const [resumo, setResumo] = useState<ResumoLeitura | null>(null)
  const [codigosExistentes, setCodigosExistentes] = useState<Set<string> | null>(null)
  const [catalogoAtual, setCatalogoAtual] = useState<number>(0)
  const [carregando, setCarregando] = useState(false)
  const [progresso, setProgresso] = useState<ProgressoImportacao | null>(null)
  const [resultado, setResultado] = useState<{
    inseridas: number
    atualizadas: number
    ignoradas: number
  } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmarSubstituir, setConfirmarSubstituir] = useState(false)
  const [lendo, setLendo] = useState(false)
  const [lidasProgresso, setLidasProgresso] = useState(0)

  const inputArquivoRef = useRef<HTMLInputElement>(null)
  const inputArquivoId = useId()
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null)

  // Carrega o catálogo atual e os códigos já existentes ao abrir a tela.
  // Hooks devem ser chamados incondicionalmente: a condição de acesso fica DENTRO do efeito.
  useEffect(() => {
    if (!isMaster) return
    let ativo = true
    setCarregando(true)
    Promise.all([contarCatalogo(), listarCodigosCatalogo()])
      .then(([contagem, codigos]) => {
        if (!ativo) return
        setCatalogoAtual(contagem)
        setCodigosExistentes(codigos)
      })
      .catch(() => {
        if (ativo) setErro('Não foi possível ler o catálogo atual. Tente novamente.')
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [isMaster])

  // Guarda: se não é master, recusa com mensagem clara
  if (!isMaster) {
    return (
      <div className="flex flex-col min-h-dvh bg-[#121212] text-white px-5 py-6">
        <div
          role="alert"
          className="mx-auto w-full max-w-[480px] p-5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px] text-center"
        >
          <h1 className="text-xl font-bold text-white">Acesso restrito</h1>
          <p className="mt-2 text-sm text-[#AAAAAA]">
            Esta tela é exclusiva do usuário master da plataforma.
          </p>
          <button type="button" onClick={onVoltar} className={`${btnSecundario} mt-6`}>
            Voltar
          </button>
        </div>
      </div>
    )
  }

  const processarArquivo = async (arquivo: File) => {
    setErro(null)
    if (!arquivo.name.toLowerCase().endsWith('.csv')) {
      setErro('Envie um arquivo no formato CSV (o arquivo do INEP costuma terminar em .csv).')
      return
    }
    setNomeArquivo(arquivo.name)
    setLendo(true)
    setLidasProgresso(0)
    try {
      const codigos = codigosExistentes ?? new Set<string>()
      const r = await lerCsvInep(arquivo, codigos, (lidas) => setLidasProgresso(lidas))
      if (r.totalLinhas === 0) {
        setErro('O arquivo não tem linhas de escolas. Verifique se é o CSV correto do INEP.')
        setLendo(false)
        return
      }
      setResumo(r)
      setEtapa('resumo')
      setConfirmarSubstituir(false)
    } catch {
      setErro('Não foi possível ler o arquivo. Verifique se é um CSV válido e tente de novo.')
    } finally {
      setLendo(false)
    }
  }

  const iniciarImportacao = async () => {
    if (!resumo || !user) return
    if (substituir && !confirmarSubstituir) {
      setConfirmarSubstituir(true)
      return
    }
    setEtapa('gravando')
    setErro(null)
    setProgresso(null)
    try {
      const r = await importarCatalogo(resumo.linhas, substituir, setProgresso)
      setResultado({
        inseridas: r.inseridas,
        atualizadas: r.atualizadas,
        ignoradas: resumo.invalidas,
      })
      setEtapa('sucesso')
    } catch (err) {
      const gravadas = progresso?.gravadas ?? 0
      setEtapa('erro')
      setErro(
        gravadas > 0
          ? `A importação parou no meio. Foram gravadas ${formatarNumero(gravadas)} de ${formatarNumero(resumo.linhas.length)} escolas. Você pode repetir o import no modo "Adicionar ao atual" para continuar de onde parou.`
          : 'Não foi possível gravar. Nenhuma escola foi importada. Verifique a conexão e tente de novo.',
      )
      // evita warning de variável não usada no catch
      void err
    }
  }

  const recomecar = () => {
    setEtapa('selecao')
    setResumo(null)
    setResultado(null)
    setProgresso(null)
    setSubstituir(false)
    setConfirmarSubstituir(false)
    setNomeArquivo(null)
    setErro(null)
    if (inputArquivoRef.current) inputArquivoRef.current.value = ''
  }

  const percentualGravado =
    progresso && progresso.total > 0 ? Math.round((progresso.gravadas / progresso.total) * 100) : 0

  return (
    <div className="min-h-dvh bg-[#121212] text-white">
      <div className="mx-auto w-full max-w-[480px] px-5 pt-6 pb-10 flex flex-col">
        {/* Cabeçalho */}
        <div className="mb-6">
          <button
            type="button"
            onClick={onVoltar}
            disabled={etapa === 'gravando'}
            className="flex items-center gap-1 text-sm font-medium text-[#AAAAAA] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded px-2 py-1 cursor-pointer disabled:opacity-60"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M10 3L5 8l5 5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Voltar ao início
          </button>
          <h1 className="mt-3 text-2xl font-bold text-white tracking-tight">
            Importar escolas do INEP
          </h1>
          <p className="mt-1 text-sm text-[#AAAAAA]">
            Recarga anual do catálogo oficial de escolas.
          </p>
        </div>

        {/* Estado do catálogo */}
        <div className="mb-5 p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
          <p className="text-sm text-[#AAAAAA]">Catálogo atual</p>
          <p className="text-2xl font-bold text-[#26D5C5]">
            {carregando ? 'Carregando…' : `${formatarNumero(catalogoAtual)} escolas`}
          </p>
          {onGoToConsulta && (
            <button
              type="button"
              onClick={onGoToConsulta}
              disabled={etapa === 'gravando'}
              className="mt-3 w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-transparent border border-white/[0.08] rounded-[24px] hover:bg-[#2A2A2A] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
            >
              Consultar catálogo
            </button>
          )}
        </div>

        {erro && (
          <div
            role="alert"
            className="mb-5 p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]"
          >
            <p className="text-sm text-red-300">{erro}</p>
          </div>
        )}

        {/* ---------------- Etapa: seleção ---------------- */}
        {etapa === 'selecao' && (
          <div className="flex flex-col gap-5">
            <div>
              <label
                htmlFor={inputArquivoId}
                className="block text-sm font-semibold text-white mb-1.5"
              >
                Arquivo CSV do INEP
              </label>
              <input
                ref={inputArquivoRef}
                id={inputArquivoId}
                type="file"
                accept=".csv,text/csv"
                disabled={lendo || carregando}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void processarArquivo(f)
                }}
                className="block w-full text-sm text-[#AAAAAA] file:mr-3 file:py-2.5 file:px-4 file:rounded-[24px] file:border-0 file:text-sm file:font-semibold file:bg-[#26D5C5] file:text-[#0D0D0D] file:cursor-pointer cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] rounded-[24px]"
              />
              {nomeArquivo && !lendo && (
                <p className="mt-2 text-sm text-[#6E6E6E]">Arquivo: {nomeArquivo}</p>
              )}
            </div>

            {lendo && (
              <div
                role="status"
                className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]"
              >
                <p className="text-sm text-white">
                  Lendo arquivo… {formatarNumero(lidasProgresso)} linhas processadas
                </p>
              </div>
            )}

            {/* Modo de importação */}
            <fieldset className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
              <legend className="text-sm font-semibold text-white px-1">Modo de importação</legend>
              <div
                className="mt-2 flex flex-col gap-2"
                role="radiogroup"
                aria-label="Modo de importação"
              >
                <label
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-[24px] border cursor-pointer ${
                    !substituir ? 'border-[#26D5C5] bg-[#26D5C5]/10' : 'border-white/[0.08]'
                  }`}
                >
                  <span>
                    <span className="block text-base text-white">Adicionar ao atual</span>
                    <span className="block text-sm text-[#6E6E6E]">
                      Insere as escolas novas e atualiza as que já existem.
                    </span>
                  </span>
                  <input
                    type="radio"
                    name="modo"
                    checked={!substituir}
                    onChange={() => {
                      setSubstituir(false)
                      setConfirmarSubstituir(false)
                    }}
                    className="mt-1 w-5 h-5 shrink-0 accent-[#26D5C5]"
                  />
                </label>
                <label
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-[24px] border cursor-pointer ${
                    substituir ? 'border-red-400/60 bg-red-400/10' : 'border-white/[0.08]'
                  }`}
                >
                  <span>
                    <span className="block text-base text-white">Substituir catálogo</span>
                    <span className="block text-sm text-[#6E6E6E]">
                      Apaga TUDO o que existe hoje e grava só o que vier no arquivo.
                    </span>
                  </span>
                  <input
                    type="radio"
                    name="modo"
                    checked={substituir}
                    onChange={() => setSubstituir(true)}
                    className="mt-1 w-5 h-5 shrink-0 accent-red-400"
                  />
                </label>
              </div>
            </fieldset>

            {substituir && !confirmarSubstituir && (
              <div className="p-3.5 bg-[#1E1E1E] border border-yellow-400/40 rounded-[14px]">
                <p className="text-sm text-yellow-200">
                  Atenção: no modo substituir, as {formatarNumero(catalogoAtual)} escolas do
                  catálogo atual serão apagadas antes de gravar o arquivo novo.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ---------------- Etapa: resumo ---------------- */}
        {etapa === 'resumo' && resumo && (
          <div className="flex flex-col gap-5">
            <div className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
              <h2 className="text-base font-bold text-white mb-3">Resumo do arquivo</h2>
              <p className="text-sm text-[#6E6E6E] break-all">Arquivo: {nomeArquivo}</p>
              <dl className="mt-3 space-y-2">
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Linhas lidas</dt>
                  <dd className="text-sm font-semibold text-white">
                    {formatarNumero(resumo.totalLinhas)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Escolas novas a inserir</dt>
                  <dd className="text-sm font-semibold text-[#26D5C5]">
                    {formatarNumero(resumo.novas)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Escolas já existentes a atualizar</dt>
                  <dd className="text-sm font-semibold text-white">
                    {formatarNumero(resumo.atualizadas)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Linhas inválidas / ignoradas</dt>
                  <dd className="text-sm font-semibold text-yellow-300">
                    {formatarNumero(resumo.invalidas)}
                  </dd>
                </div>
              </dl>
              {resumo.exemplosInvalidas.length > 0 && (
                <p className="mt-3 text-xs text-[#6E6E6E]">
                  Exemplos ignorados: {resumo.exemplosInvalidas.join(', ')}
                </p>
              )}
            </div>

            {substituir && !confirmarSubstituir && (
              <div className="p-3.5 bg-[#1E1E1E] border border-yellow-400/40 rounded-[14px]">
                <p className="text-sm text-yellow-200">
                  Modo substituir: as {formatarNumero(catalogoAtual)} escolas atuais serão apagadas
                  antes de gravar o arquivo novo.
                </p>
              </div>
            )}

            {substituir && confirmarSubstituir && (
              <div className="p-3.5 bg-[#1E1E1E] border border-red-400/60 rounded-[14px]">
                <p className="text-sm text-red-300">
                  Você confirmou que quer APAGAR o catálogo atual ({formatarNumero(catalogoAtual)}{' '}
                  escolas) e gravar só o conteúdo deste arquivo?
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={iniciarImportacao}
                className={substituir && !confirmarSubstituir ? btnPerigo : btnPrimario}
              >
                {substituir && !confirmarSubstituir
                  ? 'Substituir catálogo (apaga o atual)'
                  : 'Importar agora'}
              </button>
              <button type="button" onClick={recomecar} className={btnSecundario}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* ---------------- Etapa: gravando ---------------- */}
        {etapa === 'gravando' && (
          <div className="flex flex-col gap-5">
            <div className="p-4 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]">
              <p className="text-sm text-white" role="status">
                {progresso
                  ? `Gravadas ${formatarNumero(progresso.gravadas)} de ${formatarNumero(progresso.total)}…`
                  : substituir
                    ? 'Apagando catálogo atual…'
                    : 'Preparando gravação…'}
              </p>
              <div
                className="mt-3 h-2 w-full rounded-full bg-[#1E1E1E] border border-white/[0.08] overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percentualGravado}
                aria-label="Progresso da gravação"
              >
                <div
                  className="h-full rounded-full bg-[#26D5C5] transition-all duration-200 motion-reduce:transition-none"
                  style={{ width: `${percentualGravado}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[#6E6E6E]">
                {progresso
                  ? `Lote ${progresso.loteAtual} de ${progresso.totalLotes}`
                  : 'Isso pode levar alguns minutos. Não feche esta tela.'}
              </p>
            </div>
          </div>
        )}

        {/* ---------------- Etapa: sucesso ---------------- */}
        {etapa === 'sucesso' && resultado && (
          <div className="flex flex-col gap-5">
            <div
              role="status"
              className="p-5 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px] text-center"
            >
              <h2 className="text-xl font-bold text-[#26D5C5]">Importação concluída!</h2>
              <p className="mt-2 text-sm text-white">
                {substituir
                  ? 'Catálogo substituído com sucesso.'
                  : 'Catálogo atualizado com sucesso.'}
              </p>
              <dl className="mt-4 space-y-2 text-left">
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Escolas inseridas</dt>
                  <dd className="text-sm font-semibold text-white">
                    {formatarNumero(resultado.inseridas)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Escolas atualizadas</dt>
                  <dd className="text-sm font-semibold text-white">
                    {formatarNumero(resultado.atualizadas)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-sm text-[#AAAAAA]">Linhas ignoradas</dt>
                  <dd className="text-sm font-semibold text-white">
                    {formatarNumero(resultado.ignoradas)}
                  </dd>
                </div>
              </dl>
            </div>
            <button type="button" onClick={recomecar} className={btnPrimario}>
              Importar outro arquivo
            </button>
            <button type="button" onClick={onVoltar} className={btnSecundario}>
              Voltar ao início
            </button>
          </div>
        )}

        {/* ---------------- Etapa: erro ---------------- */}
        {etapa === 'erro' && (
          <div className="flex flex-col gap-5">
            <div role="alert" className="p-5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]">
              <h2 className="text-base font-bold text-red-300">A importação não terminou</h2>
              <p className="mt-2 text-sm text-[#AAAAAA]">{erro}</p>
            </div>
            <button type="button" onClick={recomecar} className={btnPrimario}>
              Tentar de novo
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
