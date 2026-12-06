-- Ajuste de RLS em instituicoes para o onboarding:
-- leitura compartilhada (todo autenticado), escrita apenas pelo criador.
-- Admin/master continuam podendo tudo.

-- INSERT: somente o próprio usuário cria com criado_por = auth.uid()
drop policy if exists "instituicoes_insert_authenticated" on public.instituicoes;
create policy "instituicoes_insert_criador" on public.instituicoes
  for insert to authenticated
  with check (criado_por = auth.uid());

-- UPDATE: o criador edita a própria instituição; admin/master editam todas
drop policy if exists "instituicoes_update_admin_master" on public.instituicoes;
create policy "instituicoes_update_criador_ou_admin" on public.instituicoes
  for update to authenticated
  using (criado_por = auth.uid() or public.papel_atual() in ('admin', 'master'))
  with check (criado_por = auth.uid() or public.papel_atual() in ('admin', 'master'));

-- SELECT: catálogo compartilhado — todo autenticado lê todas
drop policy if exists "instituicoes_select_authenticated" on public.instituicoes;
create policy "instituicoes_select_authenticated" on public.instituicoes
  for select to authenticated
  using (true);
