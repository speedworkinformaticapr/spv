-- Restringe a leitura da tabela public.professores.
--
-- Antes: a política "professores_select_authenticated" usava USING (true),
-- então qualquer professor logado conseguia listar nome, e-mail e papel de
-- TODOS os outros professores pela API do Supabase.
--
-- Agora:
--   * cada professor lê apenas a própria linha;
--   * admin, master e suporte continuam lendo todas (painel/atendimento).
--
-- O app só consulta a própria linha (src/hooks/use-auth.tsx, .eq('id', userId)),
-- então nada no front-end depende da leitura aberta.
--
-- public.papel_atual() é SECURITY DEFINER, por isso pode ser usada aqui sem
-- causar recursão de RLS na própria tabela professores.

drop policy if exists "professores_select_authenticated" on public.professores;
drop policy if exists "professores_select_own_ou_equipe" on public.professores;

create policy "professores_select_own_ou_equipe" on public.professores
  for select to authenticated
  using (
    id = auth.uid()
    or public.papel_atual() in ('admin', 'master', 'suporte')
  );
