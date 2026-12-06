// Teste REAL de autenticacao contra o Supabase do projeto (executado durante o QA).
// Credenciais NUNCA em codigo versionado: entram por variaveis de ambiente
// temporarias (SPV_TEST_PASSWORD / SPV_SUPORTE_PASSWORD) definidas apenas para
// este run e removidas em seguida. Sem as variaveis, o teste e pulado.
import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const env = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
const url = env.VITE_SUPABASE_URL ?? '';
const anon = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

const CASOS = [
  {
    chave: 'master (dono)',
    email: 'ias2371@gmail.com',
    senhaEnv: 'SPV_TEST_PASSWORD',
  },
  {
    chave: 'suporte',
    email: 'suporte@spv.ia.br',
    senhaEnv: 'SPV_SUPORTE_PASSWORD',
  },
].map((c) => ({ ...c, senha: process.env[c.senhaEnv] ?? '' }));

const podeRodar = !!url && !!anon && CASOS.every((c) => !!c.senha);

describe.skipIf(!podeRodar)('login real no Supabase (contas master e suporte)', () => {
  for (const caso of CASOS) {
    it(`autentica ${caso.chave} e le a propria linha em professores via RLS`, async () => {
      const cliente = createClient(url, anon);

      const { data, error } = await cliente.auth.signInWithPassword({
        email: caso.email,
        password: caso.senha,
      });
      expect(error, `falha no sign-in: ${error?.message}`).toBeNull();
      expect(data.session).toBeTruthy();

      const papelEsperado = caso.email === 'suporte@spv.ia.br' ? 'suporte' : 'master';
      const { data: prof, error: erroProf } = await cliente
        .from('professores')
        .select('id, nome, email, papel')
        .eq('id', data.user.id)
        .maybeSingle();
      expect(erroProf, erroProf?.message).toBeNull();
      expect(prof?.papel).toBe(papelEsperado);

      // Escola/vinculo quando houver (RLS SELECT de vinculos + instituicoes).
      const { data: vinculos, error: erroVinc } = await cliente
        .from('vinculos')
        .select('id, ano_letivo, instituicoes(nome, municipio, uf)')
        .eq('professor_id', data.user.id)
        .limit(1);
      expect(erroVinc, erroVinc?.message).toBeNull();
      expect(Array.isArray(vinculos)).toBe(true);
    });
  }

  it('bloqueia INSERT e UPDATE da conta de suporte (RLS)', async () => {
    const cliente = createClient(url, anon);
    const { error: erroLogin } = await cliente.auth.signInWithPassword({
      email: 'suporte@spv.ia.br',
      password: CASOS[1].senha,
    });
    expect(erroLogin, erroLogin?.message).toBeNull();

    const { error: erroInsert } = await cliente.from('professores').insert({
      id: crypto.randomUUID(),
      nome: 'x',
      email: 'x@x.x',
      papel: 'professor',
    });
    expect(erroInsert, 'INSERT deveria ser bloqueado pelo RLS').toBeTruthy();

    const { data: linha } = await cliente
      .from('professores')
      .select('id')
      .eq('email', 'suporte@spv.ia.br')
      .single();
    const { error: erroUpdate } = await cliente
      .from('professores')
      .update({ nome: 'x' })
      .eq('id', linha!.id);
    expect(erroUpdate, 'UPDATE deveria ser bloqueado pelo RLS').toBeTruthy();

    const { error: erroDelete } = await cliente
      .from('professores')
      .delete()
      .eq('id', linha!.id);
    expect(erroDelete, 'DELETE deveria ser bloqueado pelo RLS').toBeTruthy();
  });
});
