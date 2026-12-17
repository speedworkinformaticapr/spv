-- Camada de papéis do spv.ia.br
-- Papéis: professor (padrão), admin, master, suporte.

-- 1. Coluna papel na tabela professores
ALTER TABLE public.professores
  ADD COLUMN IF NOT EXISTS papel text NOT NULL DEFAULT 'professor';

-- Garante que somente os quatro valores válidos existam
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'professores_papel_check'
  ) THEN
    ALTER TABLE public.professores
      ADD CONSTRAINT professores_papel_check
      CHECK (papel IN ('professor', 'admin', 'master', 'suporte'));
  END IF;
END $$;

-- 2. Função auxiliar: papel do usuário autenticado (STABLE, lê a própria tabela via RLS? não — SECURITY DEFINER para evitar recursão)
CREATE OR REPLACE FUNCTION public.papel_atual()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT papel FROM public.professores WHERE id = auth.uid();
$$;

-- 3. Políticas de professores -------------------------------------------------

-- Leitura: cada professor lê só a própria linha; admin/master/suporte leem todas.
-- (Substituída depois por 20261217030000_restringe_leitura_professores.sql.)
DROP POLICY IF EXISTS "professores_select_authenticated" ON public.professores;
CREATE POLICY "professores_select_authenticated" ON public.professores
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.papel_atual() IN ('admin', 'master', 'suporte'));

-- Inserção: somente o próprio usuário, e nunca com papel diferente de professor
DROP POLICY IF EXISTS "professores_insert_own" ON public.professores;
CREATE POLICY "professores_insert_own" ON public.professores
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id AND (papel IS NULL OR papel = 'professor'));

-- Atualização: o próprio usuário pode atualizar seus dados básicos,
-- mas NUNCA o papel, e NUNCA se rebaixar/promover (papel intocável via API)
DROP POLICY IF EXISTS "professores_update_own" ON public.professores;
CREATE POLICY "professores_update_own" ON public.professores
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND papel = 'professor' AND (SELECT papel FROM professores AS p WHERE p.id = auth.uid()) = 'professor');

-- Exclusão: nenhum usuário autenticado pode excluir professores via API.
-- (Admin não pode excluir o master; nesta versão, exclusão de professores só
-- acontece direto no banco pelo dono, via SQL / service role.)
DROP POLICY IF EXISTS "professores_delete_admin" ON public.professores;
CREATE POLICY "professores_delete_admin" ON public.professores
  FOR DELETE TO authenticated
  USING (false);

-- 4. Políticas de instituicoes ------------------------------------------------

DROP POLICY IF EXISTS "instituicoes_select_authenticated" ON public.instituicoes;
CREATE POLICY "instituicoes_select_authenticated" ON public.instituicoes
  FOR SELECT TO authenticated
  USING (true);

-- Escrita (insert/update/delete): master e admin têm acesso total;
-- professor comum pode cadastrar instituições (comportamento atual);
-- suporte NÃO escreve nada.
DROP POLICY IF EXISTS "instituicoes_insert_authenticated" ON public.instituicoes;
CREATE POLICY "instituicoes_insert_authenticated" ON public.instituicoes
  FOR INSERT TO authenticated
  WITH CHECK (public.papel_atual() IN ('professor', 'admin', 'master'));

DROP POLICY IF EXISTS "instituicoes_update_admin_master" ON public.instituicoes;
CREATE POLICY "instituicoes_update_admin_master" ON public.instituicoes
  FOR UPDATE TO authenticated
  USING (public.papel_atual() IN ('admin', 'master'))
  WITH CHECK (public.papel_atual() IN ('admin', 'master'));

DROP POLICY IF EXISTS "instituicoes_delete_admin_master" ON public.instituicoes;
CREATE POLICY "instituicoes_delete_admin_master" ON public.instituicoes
  FOR DELETE TO authenticated
  USING (public.papel_atual() IN ('admin', 'master'));

-- 5. Políticas de vinculos ----------------------------------------------------

DROP POLICY IF EXISTS "vinculos_select_own" ON public.vinculos;
CREATE POLICY "vinculos_select_own" ON public.vinculos
  FOR SELECT TO authenticated
  USING (
    professor_id = auth.uid()
    OR public.papel_atual() IN ('admin', 'master', 'suporte')
  );

DROP POLICY IF EXISTS "vinculos_insert_own" ON public.vinculos;
CREATE POLICY "vinculos_insert_own" ON public.vinculos
  FOR INSERT TO authenticated
  WITH CHECK (
    professor_id = auth.uid()
    AND public.papel_atual() IN ('professor', 'admin', 'master')
  );

DROP POLICY IF EXISTS "vinculos_update_own" ON public.vinculos;
CREATE POLICY "vinculos_update_own" ON public.vinculos
  FOR UPDATE TO authenticated
  USING (
    professor_id = auth.uid()
    AND public.papel_atual() IN ('professor', 'admin', 'master')
  )
  WITH CHECK (
    professor_id = auth.uid()
    AND public.papel_atual() IN ('professor', 'admin', 'master')
  );

DROP POLICY IF EXISTS "vinculos_delete_admin_master" ON public.vinculos;
CREATE POLICY "vinculos_delete_admin_master" ON public.vinculos
  FOR DELETE TO authenticated
  USING (public.papel_atual() IN ('admin', 'master'));

-- 6. Impede que qualquer usuário autenticado (inclusive admin) altere ou
-- exclua a linha de um master, por camada extra além das políticas acima.
CREATE OR REPLACE FUNCTION public.protege_master()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.papel = 'master' THEN
      RAISE EXCEPTION 'O perfil master não pode ser excluído.';
    END IF;
  ELSE
    IF OLD.papel = 'master' AND NEW.papel IS DISTINCT FROM 'master' THEN
      RAISE EXCEPTION 'O papel master não pode ser alterado.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protege_master ON public.professores;
CREATE TRIGGER trg_protege_master
  BEFORE UPDATE OR DELETE ON public.professores
  FOR EACH ROW
  EXECUTE FUNCTION public.protege_master();

-- 7. Promoção do dono a master (idempotente)
-- O e-mail do dono NÃO fica no código. Para criar/promover a conta do dono num
-- banco novo, defina antes de rodar as migrations:
--   alter database postgres set app.email_master = 'seu-email@exemplo.com';
-- Sem essa configuração, este bloco não faz nada.
UPDATE public.professores
SET papel = 'master'
WHERE id = (SELECT id FROM auth.users
            WHERE email = nullif(current_setting('app.email_master', true), ''))
  AND papel IS DISTINCT FROM 'master';
