import { useState, useEffect, useId, FormEvent } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  buscarEscolasCadastradas,
  buscarEscolasCatalogo,
  importarDoCatalogo,
  criarInstituicaoManual,
  gravarVinculo,
  buscarVinculoAnterior,
  type ItemBuscaCadastrada,
  type ItemBuscaCatalogo,
  type InstituicaoResumo,
} from '@/services/onboarding'

interface PassoEscolaProps {
  anoLetivo: number
  onChangeAno: (ano: number) => void
  onAvancar: (instituicao: InstituicaoResumo, anoLetivo: number) => void
}

// Cores do design system (fundo escuro do onboarding)
const inputBase =
  'w-full min-h-[52px] px-4 py-3 text-base text-white bg-[#1E1E1E] border border-white/[0.08] rounded-3xl placeholder:text-[#6E6E6E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5]'

export function PassoEscola({ anoLetivo, onChangeAno, onAvancar }: PassoEscolaProps) {
  const { user } = useAuth()

  const [termo, setTermo] = useState('')
  const [cadastradas, setCadastradas] = useState<ItemBuscaCadastrada[]>([])
  const [catalogo, setCatalogo] = useState<ItemBuscaCatalogo[]>([])
  const [buscando, setBuscando] = useState(false)
  const [jaBuscou, setJaBuscou] = useState(false)

  const [salvandoId, setSalvandoId] = useState<string | null>(null)

  const [anterior, setAnterior] = useState<InstituicaoResumo | null>(null)
  const [carregandoAnterior, setCarregandoAnterior] = useState(true)
  const [continuandoAnterior, setContinuandoAnterior] = useState(false)

  const [mostrarNovaEscola, setMostrarNovaEscola] = useState(false)
  const [novaNome, setNovaNome] = useState('')
  const [novaMunicipio, setNovaMunicipio] = useState('')
  const [salvandoNova, setSalvandoNova] = useState(false)

  const [erro, setErro] = useState<string | null>(null)
  const [confirmacao, setConfirmacao] = useState<string | null>(null)

  const buscaId = useId()
  const anoId = useId()
  const novaNomeId = useId()
  const novaMunicipioId = useId()

  // Cartão do vínculo em ano anterior
  useEffect(() => {
    let ativo = true
    if (!user) return
    setCarregandoAnterior(true)
    buscarVinculoAnterior(user.id, anoLetivo)
      .then((r) => {
        if (ativo) setAnterior(r?.instituicao ?? null)
      })
      .catch(() => {
        if (ativo) setAnterior(null)
      })
      .finally(() => {
        if (ativo) setCarregandoAnterior(false)
      })
    return () => {
      ativo = false
    }
  }, [user, anoLetivo])

  // Busca com debounce (mínimo 2 caracteres), duas consultas
  useEffect(() => {
    const t = termo.trim()
    if (t.length < 2) {
      setCadastradas([])
      setCatalogo([])
      setJaBuscou(false)
      return
    }
    let ativo = true
    const timer = setTimeout(async () => {
      setBuscando(true)
      setErro(null)
      try {
        const [cads, cats] = await Promise.all([
          buscarEscolasCadastradas(t),
          buscarEscolasCatalogo(t),
        ])
        if (ativo) {
          setCadastradas(cads)
          setCatalogo(cats)
          setJaBuscou(true)
        }
      } catch {
        if (ativo) {
          setCadastradas([])
          setCatalogo([])
          setJaBuscou(true)
          setErro('Não foi possível buscar escolas agora. Verifique sua conexão e tente de novo.')
        }
      } finally {
        if (ativo) setBuscando(false)
      }
    }, 350)
    return () => {
      ativo = false
      clearTimeout(timer)
    }
  }, [termo])

  const criarVinculo = async (instituicao: InstituicaoResumo, ano: number): Promise<void> => {
    if (!user) throw new Error('Sessão expirada. Faça login novamente.')
    await gravarVinculo(user.id, instituicao.id, ano)
  }

  const escolherCadastrada = async (item: ItemBuscaCadastrada) => {
    setSalvandoId(item.id)
    setErro(null)
    try {
      await criarVinculo(item, anoLetivo)
      setConfirmacao(`Vínculo criado: ${item.nome}, ${anoLetivo}.`)
      onAvancar(item, anoLetivo)
    } catch (err) {
      setErro(
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível registrar o vínculo. Tente novamente.',
      )
    } finally {
      setSalvandoId(null)
    }
  }

  const escolherCatalogo = async (item: ItemBuscaCatalogo) => {
    if (!user) {
      setErro('Sessão expirada. Faça login novamente.')
      return
    }
    setSalvandoId(item.codigo_inep)
    setErro(null)
    try {
      const id = await importarDoCatalogo(item, user.id)
      const instituicao: InstituicaoResumo = {
        id,
        nome: item.nome,
        municipio: item.municipio,
        uf: item.uf,
        codigo_inep: item.codigo_inep,
      }
      await criarVinculo(instituicao, anoLetivo)
      setConfirmacao(`Vínculo criado: ${item.nome}, ${anoLetivo}.`)
      onAvancar(instituicao, anoLetivo)
    } catch (err) {
      setErro(
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível registrar o vínculo. Tente novamente.',
      )
    } finally {
      setSalvandoId(null)
    }
  }

  const continuarAnterior = async () => {
    if (!anterior || !user) return
    setContinuandoAnterior(true)
    setErro(null)
    try {
      await criarVinculo(anterior, anoLetivo)
      onAvancar(anterior, anoLetivo)
    } catch {
      setErro('Não foi possível continuar nesta escola. Tente novamente.')
    } finally {
      setContinuandoAnterior(false)
    }
  }

  const cadastrarNovaEscola = async (e: FormEvent) => {
    e.preventDefault()
    setErro(null)
    const nome = novaNome.trim()
    const municipio = novaMunicipio.trim()
    if (!nome || !municipio) {
      setErro('Preencha o nome da escola e o município para cadastrá-la.')
      return
    }
    if (!user) {
      setErro('Sessão expirada. Faça login novamente.')
      return
    }
    setSalvandoNova(true)
    try {
      const instituicao = await criarInstituicaoManual(nome, municipio, user.id)
      await criarVinculo(instituicao, anoLetivo)
      onAvancar(instituicao, anoLetivo)
    } catch {
      setErro('Não foi possível cadastrar a escola. Verifique os dados e tente novamente.')
    } finally {
      setSalvandoNova(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">Onde você leciona?</h2>
        <p className="mt-1 text-sm text-[#AAAAAA]">
          Busque sua escola pelo nome. Se não achar, você pode cadastrá-la.
        </p>
      </div>

      {/* Ano letivo */}
      <div className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px]">
        <label
          htmlFor={anoId}
          className="block text-xs font-semibold uppercase tracking-wider text-[#AAAAAA]"
        >
          Ano letivo
        </label>
        <div className="mt-2 flex items-center gap-3">
          <input
            id={anoId}
            type="number"
            min={2000}
            max={2100}
            inputMode="numeric"
            value={anoLetivo}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10)
              if (!Number.isNaN(v)) onChangeAno(v)
            }}
            className={`${inputBase} w-32 text-center text-xl font-bold`}
          />
          <span className="text-sm text-[#6E6E6E]">Editável, se precisar.</span>
        </div>
      </div>

      {/* Cartão do vínculo anterior */}
      {!carregandoAnterior && anterior && (
        <section
          aria-labelledby="continuar-anterior"
          className="p-4 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]"
        >
          <span className="block text-xs font-bold uppercase tracking-wider text-[#26D5C5]">
            Você lecionou aqui em {anoLetivo - 1}
          </span>
          <h3 id="continuar-anterior" className="mt-1 text-base font-bold text-white">
            {anterior.nome}
          </h3>
          <p className="text-sm text-[#AAAAAA]">
            {anterior.municipio}
            {anterior.uf ? ` - ${anterior.uf}` : ''}
          </p>
          <button
            type="button"
            onClick={continuarAnterior}
            disabled={continuandoAnterior || salvandoId !== null}
            className="mt-3 w-full min-h-[52px] px-4 py-2.5 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            {continuandoAnterior
              ? 'Criando vínculo…'
              : `Continuar em ${anterior.nome} em ${anoLetivo}`}
          </button>
        </section>
      )}

      {/* Busca */}
      <div>
        <label htmlFor={buscaId} className="block text-sm font-semibold text-white mb-1.5">
          Nome da escola
        </label>
        <input
          id={buscaId}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Digite o nome da escola"
          className={inputBase}
        />
        <p role="status" className="sr-only">
          {buscando ? 'Buscando escolas…' : ''}
        </p>
      </div>

      {erro && (
        <div role="alert" className="p-3.5 bg-[#1E1E1E] border border-red-400/40 rounded-[14px]">
          <p className="text-sm text-red-300">{erro}</p>
        </div>
      )}
      {confirmacao && (
        <div role="status" className="p-3.5 bg-[#1E1E1E] border border-[#26D5C5]/40 rounded-[14px]">
          <p className="text-sm text-[#26D5C5]">{confirmacao}</p>
        </div>
      )}

      {/* Resultados */}
      <div className="flex flex-col gap-4">
        {buscando && <p className="text-sm text-[#AAAAAA]">Buscando escolas…</p>}

        {!buscando && termo.trim().length < 2 && (
          <p className="text-sm text-[#6E6E6E]">Digite o nome da escola (mínimo 2 letras).</p>
        )}

        {!buscando && jaBuscou && cadastradas.length === 0 && catalogo.length === 0 && (
          <p className="text-sm text-[#AAAAAA]">
            Não encontramos essa escola. Use o botão abaixo para cadastrá-la.
          </p>
        )}

        {!buscando && cadastradas.length > 0 && (
          <section aria-labelledby="secao-suas">
            <h3
              id="secao-suas"
              className="text-xs font-bold uppercase tracking-wider text-[#AAAAAA] mb-2"
            >
              Suas escolas
            </h3>
            <ul className="flex flex-col gap-2">
              {cadastradas.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => escolherCadastrada(item)}
                    disabled={salvandoId !== null}
                    className="w-full text-left p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] disabled:opacity-60 cursor-pointer"
                  >
                    <span className="block text-base font-semibold text-white">{item.nome}</span>
                    <span className="block text-sm text-[#AAAAAA] mt-0.5">
                      {item.municipio}
                      {item.uf ? ` - ${item.uf}` : ''}
                    </span>
                    <span className="block mt-2 text-sm font-semibold text-[#26D5C5]">
                      {salvandoId === item.id ? 'Registrando…' : 'Selecionar'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!buscando && catalogo.length > 0 && (
          <section aria-labelledby="secao-catalogo">
            <h3
              id="secao-catalogo"
              className="text-xs font-bold uppercase tracking-wider text-[#AAAAAA] mb-2"
            >
              Escolas no catálogo oficial
            </h3>
            <ul className="flex flex-col gap-2">
              {catalogo.map((item) => (
                <li key={item.codigo_inep}>
                  <button
                    type="button"
                    onClick={() => escolherCatalogo(item)}
                    disabled={salvandoId !== null}
                    className="w-full text-left p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] disabled:opacity-60 cursor-pointer"
                  >
                    <span className="block text-base font-semibold text-white">{item.nome}</span>
                    <span className="block text-sm text-[#AAAAAA] mt-0.5">
                      {item.municipio} - {item.uf}
                    </span>
                    <span className="block mt-2 text-sm font-semibold text-[#26D5C5]">
                      {salvandoId === item.codigo_inep ? 'Registrando…' : 'Selecionar'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Nova escola manual */}
      <div className="pt-2">
        {!mostrarNovaEscola ? (
          <button
            type="button"
            onClick={() => setMostrarNovaEscola(true)}
            className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#26D5C5] bg-transparent border border-[#26D5C5] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          >
            Minha escola não está na lista
          </button>
        ) : (
          <form
            noValidate
            onSubmit={cadastrarNovaEscola}
            className="p-4 bg-[#1E1E1E] border border-white/[0.08] rounded-[14px] flex flex-col gap-4"
          >
            <h3 className="text-base font-bold text-white">Cadastrar minha escola</h3>
            <div>
              <label htmlFor={novaNomeId} className="block text-sm font-semibold text-white mb-1">
                Nome da escola
              </label>
              <input
                id={novaNomeId}
                type="text"
                autoComplete="off"
                value={novaNome}
                onChange={(e) => setNovaNome(e.target.value)}
                placeholder="Ex.: Escola Municipal Flores"
                className={inputBase}
              />
            </div>
            <div>
              <label
                htmlFor={novaMunicipioId}
                className="block text-sm font-semibold text-white mb-1"
              >
                Município
              </label>
              <input
                id={novaMunicipioId}
                type="text"
                autoComplete="off"
                value={novaMunicipio}
                onChange={(e) => setNovaMunicipio(e.target.value)}
                placeholder="Ex.: Campinas"
                className={inputBase}
              />
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={salvandoNova}
                className="w-full min-h-[52px] px-4 py-3 text-base font-semibold text-[#0D0D0D] bg-[#26D5C5] rounded-[24px] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                {salvandoNova ? 'Cadastrando…' : 'Cadastrar e vincular'}
              </button>
              <button
                type="button"
                onClick={() => setMostrarNovaEscola(false)}
                className="w-full min-h-[52px] px-4 py-3 text-base font-medium text-[#AAAAAA] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#26D5C5] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
