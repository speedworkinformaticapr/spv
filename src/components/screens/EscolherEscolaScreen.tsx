import { useState, useEffect, useId, FormEvent } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'

export interface Instituicao {
  id: string
  nome: string
  municipio: string
  uf: string | null
  codigo_inep: string | null
}

export interface VinculoWithInstituicao {
  id: string
  professor_id: string
  instituicao_id: string
  ano_letivo: number
  status: string
  instituicoes: Instituicao | null
}

interface EscolherEscolaScreenProps {
  onSuccess: (selectedYear: number) => void
  currentYear: number
  onChangeYear: (year: number) => void
}

export function EscolherEscolaScreen({
  onSuccess,
  currentYear,
  onChangeYear,
}: EscolherEscolaScreenProps) {
  const { user, professor } = useAuth()

  const modoConsulta = professor?.papel === 'suporte'

  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState<Instituicao[]>([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  // Previous year vinculação for highlighted card
  const [previousSchool, setPreviousSchool] = useState<Instituicao | null>(null)
  const [loadingPrevious, setLoadingPrevious] = useState(true)
  const [continuingPrevious, setContinuingPrevious] = useState(false)

  // Selecting school state
  const [savingVinculoId, setSavingVinculoId] = useState<string | null>(null)

  // "Minha escola não está na lista" form state
  const [showNewSchoolForm, setShowNewSchoolForm] = useState(false)
  const [newSchoolNome, setNewSchoolNome] = useState('')
  const [newSchoolMunicipio, setNewSchoolMunicipio] = useState('')
  const [savingNewSchool, setSavingNewSchool] = useState(false)

  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const searchInputId = useId()
  const yearInputId = useId()
  const newNomeId = useId()
  const newMunicipioId = useId()

  // Load previous year vinculação
  useEffect(() => {
    let isMounted = true
    const fetchPreviousVinculo = async () => {
      if (!user) return
      try {
        setLoadingPrevious(true)
        // Busca vínculos anteriores com status ativo
        const { data, error } = await supabase
          .from('vinculos')
          .select(
            'id, instituicao_id, ano_letivo, status, instituicoes(id, nome, municipio, uf, codigo_inep)',
          )
          .eq('professor_id', user.id)
          .eq('status', 'ativo')
          .neq('ano_letivo', currentYear)
          .order('ano_letivo', { ascending: false })
          .limit(1)

        if (!error && data && data.length > 0 && isMounted) {
          const row = data[0]
          if (row.instituicoes) {
            setPreviousSchool(row.instituicoes as unknown as Instituicao)
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar vínculos anteriores:', err)
      } finally {
        if (isMounted) setLoadingPrevious(false)
      }
    }

    void fetchPreviousVinculo()
    return () => {
      isMounted = false
    }
  }, [user, currentYear])

  // Search escolas debounced
  useEffect(() => {
    const term = searchTerm.trim()
    if (!term) {
      setSearchResults([])
      setHasSearched(false)
      return
    }

    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const { data, error } = await supabase
          .from('instituicoes')
          .select('id, nome, municipio, uf, codigo_inep')
          .ilike('nome', `%${term}%`)
          .order('nome', { ascending: true })
          .limit(20)

        if (!error && data) {
          setSearchResults(data as Instituicao[])
        } else {
          setSearchResults([])
        }
        setHasSearched(true)
      } catch {
        setSearchResults([])
      } finally {
        setSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchTerm])

  // Save vinculo
  const handleSelectSchool = async (instituicaoId: string) => {
    if (!user) return
    setSavingVinculoId(instituicaoId)
    setErrorMessage(null)

    try {
      // 1. Check if vinculo already exists for this professor / school / year
      const { data: existing } = await supabase
        .from('vinculos')
        .select('id')
        .eq('professor_id', user.id)
        .eq('instituicao_id', instituicaoId)
        .eq('ano_letivo', currentYear)
        .maybeSingle()

      if (!existing) {
        const { error: insertError } = await supabase.from('vinculos').insert({
          professor_id: user.id,
          instituicao_id: instituicaoId,
          ano_letivo: currentYear,
          status: 'ativo',
        })

        if (insertError) {
          // If conflict duplicate key, treat as success
          if (
            !insertError.message.includes('unique') &&
            !insertError.message.includes('duplicate')
          ) {
            throw insertError
          }
        }
      }

      onSuccess(currentYear)
    } catch (err) {
      console.error('Erro ao salvar vínculo:', err)
      setErrorMessage('Não foi possível registrar o vínculo com esta escola. Tente novamente.')
    } finally {
      setSavingVinculoId(null)
    }
  }

  // Continue with previous school
  const handleContinuePrevious = async () => {
    if (!previousSchool || !user) return
    setContinuingPrevious(true)
    setErrorMessage(null)
    try {
      await handleSelectSchool(previousSchool.id)
    } finally {
      setContinuingPrevious(false)
    }
  }

  // Create new school and link
  const handleCreateNewSchool = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    const trimmedNome = newSchoolNome.trim()
    const trimmedMunicipio = newSchoolMunicipio.trim()

    if (!trimmedNome || !trimmedMunicipio) {
      setErrorMessage('Informe o nome e o município da escola.')
      return
    }

    if (!user) {
      setErrorMessage('Sessão expirada. Faça login novamente.')
      return
    }

    setSavingNewSchool(true)
    try {
      const { data: insertedSchool, error: insertSchoolError } = await supabase
        .from('instituicoes')
        .insert({
          nome: trimmedNome,
          municipio: trimmedMunicipio,
          criado_por: user.id,
        })
        .select('id, nome, municipio, uf, codigo_inep')
        .single()

      if (insertSchoolError || !insertedSchool) {
        throw insertSchoolError || new Error('Falha ao criar instituição.')
      }

      // Automatically create the vinculo for the selected year
      await handleSelectSchool(insertedSchool.id)
    } catch (err) {
      console.error('Erro ao cadastrar escola:', err)
      setErrorMessage(
        'Não foi possível cadastrar a nova escola. Verifique os dados e tente novamente.',
      )
    } finally {
      setSavingNewSchool(false)
    }
  }

  return (
    <div className="flex flex-col w-full">
      <header className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#0B2545]">Onde você leciona?</h1>
        {professor?.nome && (
          <p className="mt-1 text-sm text-[#475569]">
            Olá, <strong>{professor.nome}</strong>. Selecione sua escola para o ano letivo.
          </p>
        )}
      </header>

      {/* Aviso de modo consulta (papel suporte) */}
      {modoConsulta && (
        <div
          role="status"
          className="mb-5 p-3.5 rounded-md border border-[#CBD5E1] bg-[#EEF4FF] text-[#134074] text-sm leading-relaxed"
        >
          <p className="font-semibold">Modo consulta</p>
          <p className="mt-1">
            Você está no modo consulta. Entre em contato com o suporte da plataforma para
            alterações.
          </p>
        </div>
      )}

      {/* Destaque do Ano e seletor */}
      <section
        aria-label="Ano letivo"
        className="mb-6 p-4 bg-white border border-[#CBD5E1] rounded-lg"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="block text-xs uppercase font-bold tracking-wider text-[#64748B]">
              Ano Letivo Selecionado
            </span>
            <span className="text-3xl font-extrabold text-[#134074] leading-tight">
              {currentYear}
            </span>
          </div>

          <div className="text-right">
            <label
              htmlFor={yearInputId}
              className="block text-xs font-semibold text-[#0B2545] mb-1"
            >
              Alterar ano
            </label>
            <input
              id={yearInputId}
              type="number"
              min={2000}
              max={2100}
              value={currentYear}
              disabled={modoConsulta}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10)
                if (!isNaN(val)) onChangeYear(val)
              }}
              className="w-24 min-h-[44px] px-2.5 py-1.5 text-center text-base font-bold text-[#0B2545] bg-[#F8FAFC] border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>
        </div>
      </section>

      {/* Cartão de Continuar na Escola do Ano Anterior */}
      {!loadingPrevious && previousSchool && (
        <section
          aria-labelledby="continuar-escola-heading"
          className="mb-6 p-4 bg-[#EEF4FF] border-l-4 border-[#134074] rounded-r-lg shadow-sm"
        >
          <span className="block text-xs font-bold uppercase tracking-wider text-[#134074] mb-1">
            Vínculo anterior encontrado
          </span>
          <h2 id="continuar-escola-heading" className="text-lg font-bold text-[#0B2545]">
            Continuar em {previousSchool.nome}
          </h2>
          <p className="text-sm text-[#475569] mt-0.5 mb-3">
            {previousSchool.municipio}
            {previousSchool.uf ? ` - ${previousSchool.uf}` : ''}
          </p>
          <button
            type="button"
            onClick={handleContinuePrevious}
            disabled={modoConsulta || continuingPrevious || savingVinculoId === previousSchool.id}
            className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer"
          >
            {continuingPrevious || savingVinculoId === previousSchool.id
              ? 'Aguarde…'
              : `Continuar em ${previousSchool.nome} em ${currentYear}`}
          </button>
        </section>
      )}

      {/* Mensagens de erro */}
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 p-3.5 rounded-md border border-red-200 bg-red-50 text-red-900 text-sm leading-relaxed"
        >
          <p className="font-medium">{errorMessage}</p>
        </div>
      )}

      {/* Campo de Busca de Escola */}
      <section aria-labelledby="busca-escola-heading" className="w-full mb-6">
        <h2 id="busca-escola-heading" className="text-base font-bold text-[#0B2545] mb-2">
          Buscar escola existente
        </h2>

        <div>
          <label
            htmlFor={searchInputId}
            className="block text-sm font-semibold text-[#0B2545] mb-1.5"
          >
            Nome da escola
          </label>
          <input
            id={searchInputId}
            type="search"
            enterKeyHint="search"
            aria-label="Buscar pelo nome da escola"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Digite o nome da escola..."
            className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] placeholder:text-[#94A3B8]"
          />
        </div>

        {/* Live region for results count */}
        <p role="status" className="sr-only">
          {searching
            ? 'Buscando escolas…'
            : hasSearched
              ? `${searchResults.length} escolas encontradas`
              : ''}
        </p>

        {/* Lista de Resultados */}
        <div className="mt-3">
          {searching && <p className="text-sm text-[#64748B] py-2">Buscando escolas…</p>}

          {!searching && hasSearched && searchResults.length === 0 && (
            <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-center">
              <p className="text-sm text-[#475569] font-medium">
                Nenhuma escola encontrada com esse nome.
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Você pode cadastrar sua escola pelo botão abaixo.
              </p>
            </div>
          )}

          {!searching && searchResults.length > 0 && (
            <ul role="list" className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {searchResults.map((escola) => {
                const isSelected = savingVinculoId === escola.id
                return (
                  <li key={escola.id}>
                    <button
                      type="button"
                      aria-label={`Selecionar escola ${escola.nome}, ${escola.municipio}${escola.uf ? ` - ${escola.uf}` : ''}`}
                      onClick={() => handleSelectSchool(escola.id)}
                      disabled={modoConsulta || isSelected || savingVinculoId !== null}
                      className="w-full text-left p-3.5 bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-bold text-[#0B2545] truncate">
                            {escola.nome}
                          </p>
                          <p className="text-sm text-[#64748B] mt-0.5">
                            {escola.municipio}
                            {escola.uf ? ` - ${escola.uf}` : ''}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className="text-xs font-semibold px-2.5 py-1 bg-[#EEF4FF] text-[#134074] rounded shrink-0"
                        >
                          {isSelected ? 'Aguarde…' : 'Selecionar'}
                        </span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Cadastrar Nova Escola */}
      <section aria-labelledby="nova-escola-heading" className="pt-4 border-t border-[#E2E8F0]">
        {modoConsulta ? (
          <div
            role="status"
            className="p-3.5 rounded-md border border-[#CBD5E1] bg-[#EEF4FF] text-[#134074] text-sm leading-relaxed"
          >
            <p className="font-semibold">Modo consulta</p>
            <p className="mt-1">
              Você está no modo consulta. Entre em contato com o suporte da plataforma para
              alterações.
            </p>
          </div>
        ) : !showNewSchoolForm ? (
          <button
            type="button"
            onClick={() => setShowNewSchoolForm(true)}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#0B2545] bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer"
          >
            Minha escola não está na lista
          </button>
        ) : (
          <form
            noValidate
            onSubmit={handleCreateNewSchool}
            className="p-4 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg space-y-4"
          >
            <h2 id="nova-escola-heading" className="text-base font-bold text-[#0B2545]">
              Cadastrar nova escola
            </h2>

            <div>
              <label
                htmlFor={newNomeId}
                className="block text-sm font-semibold text-[#0B2545] mb-1"
              >
                Nome da escola
              </label>
              <input
                id={newNomeId}
                type="text"
                required
                value={newSchoolNome}
                onChange={(e) => setNewSchoolNome(e.target.value)}
                placeholder="Ex: Escola Municipal Cecília Meireles"
                className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]"
              />
            </div>

            <div>
              <label
                htmlFor={newMunicipioId}
                className="block text-sm font-semibold text-[#0B2545] mb-1"
              >
                Município
              </label>
              <input
                id={newMunicipioId}
                type="text"
                required
                value={newSchoolMunicipio}
                onChange={(e) => setNewSchoolMunicipio(e.target.value)}
                placeholder="Ex: Campinas"
                className="w-full min-h-[44px] px-3.5 py-2 text-base text-[#0B2545] bg-white border border-[#CBD5E1] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545]"
              />
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={savingNewSchool}
                className="w-full min-h-[44px] px-4 py-2.5 text-base font-semibold text-white bg-[#0B2545] hover:bg-[#134074] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B2545] disabled:opacity-60 cursor-pointer"
              >
                {savingNewSchool ? 'Aguarde…' : 'Cadastrar escola e vincular'}
              </button>
              <button
                type="button"
                onClick={() => setShowNewSchoolForm(false)}
                className="w-full min-h-[44px] px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0B2545] rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2545] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
