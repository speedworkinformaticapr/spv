-- Correção da política de UPDATE de professores: a versão anterior tinha uma
-- subconsulta na própria tabela professores, o que causaria recursão infinita.
-- A proteção correta já está garantida pelo trigger trg_protege_master e pelo
-- WITH CHECK que exige papel = 'professor' (a linha do master falha no check).

DROP POLICY IF EXISTS "professores_update_own" ON public.professores;
CREATE POLICY "professores_update_own" ON public.professores
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND papel = 'professor');
