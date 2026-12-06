// Edge function de teste REAL de autenticacao (temporaria, apenas para QA do dono).
// As credenciais NUNCA ficam em codigo: entram pelas variaveis de ambiente
// SPV_TEST_PASSWORD (master) e SPV_SUPORTE_PASSWORD (suporte), definidas no projeto.
// Responde somente ok/erro, o papel lido via RLS e se escritas foram bloqueadas.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const SUJEITOS = [
  { chave: 'master', email: 'ias2371@gmail.com', senhaEnv: 'SPV_TEST_PASSWORD' },
  { chave: 'suporte', email: 'suporte@spv.ia.br', senhaEnv: 'SPV_SUPORTE_PASSWORD' },
]

Deno.serve(async (_req: Request) => {
  const resultados: Record<string, unknown>[] = []

  const url = Deno.env.get('SUPABASE_URL') ?? ''
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  if (!url || !anon) {
    return new Response(JSON.stringify({ erro: 'env ausente' }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }

  for (const sujeito of SUJEITOS) {
    const senha = Deno.env.get(sujeito.senhaEnv) ?? ''
    if (!senha) {
      resultados.push({ chave: sujeito.chave, login_ok: false, erro: 'env de senha ausente' })
      continue
    }

    // Cliente anon: o teste tem que passar como usuario real, sem service_role.
    const clienteAnon = createClient(url, anon)

    const { data, error } = await clienteAnon.auth.signInWithPassword({
      email: sujeito.email,
      password: senha,
    })

    if (error || !data.session) {
      resultados.push({
        chave: sujeito.chave,
        login_ok: false,
        erro: error?.message ?? 'sem sessao',
        status: error?.status ?? null,
      })
      continue
    }

    // Autenticado: le a propria linha em professores (valida o RLS de SELECT).
    const { data: prof, error: erroProf } = await clienteAnon
      .from('professores')
      .select('id, nome, email, papel')
      .eq('id', data.user.id)
      .maybeSingle()

    // Le a escola/vinculo (valida o RLS de SELECT de vinculos + instituicoes).
    const { data: vinc, error: erroVinc } = await clienteAnon
      .from('vinculos')
      .select('id, ano_letivo, instituicoes(nome, municipio, uf)')
      .eq('professor_id', data.user.id)
      .limit(1)

    // Tentativas de escrita: devem FALHAR (RLS), pois o dono da linha de
    // professores tem papel 'master' e o WITH CHECK exige papel='professor'.
    const { error: erroInsert } = await clienteAnon
      .from('professores')
      .insert({ id: crypto.randomUUID(), nome: 'x', email: 'x@x.x', papel: 'professor' })

    const { error: erroUpdate } = await clienteAnon
      .from('professores')
      .update({ nome: 'x' })
      .eq('email', sujeito.email)

    const { error: erroDelete } = await clienteAnon
      .from('professores')
      .delete()
      .eq('email', sujeito.email)

    resultados.push({
      chave: sujeito.chave,
      login_ok: true,
      user_id: data.user.id,
      perfil_lido: erroProf ? { erro: erroProf.message } : (prof ?? null),
      vinculo_lido: erroVinc ? { erro: erroVinc.message } : (vinc ?? []),
      insert_bloqueado: !!erroInsert,
      update_bloqueado: !!erroUpdate,
      delete_bloqueado: !!erroDelete,
    })

    await clienteAnon.auth.signOut()
  }

  return new Response(JSON.stringify({ resultados }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
