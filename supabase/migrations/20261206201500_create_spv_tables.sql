-- Migration: create tables professores, instituicoes, vinculos with RLS policies and seeds
-- Timestamp: 20261206201500

-- 1. Create tables
CREATE TABLE IF NOT EXISTS public.professores (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.instituicoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  municipio TEXT NOT NULL,
  uf TEXT,
  codigo_inep TEXT,
  criado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.vinculos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  professor_id UUID NOT NULL REFERENCES public.professores(id) ON DELETE CASCADE,
  instituicao_id UUID NOT NULL REFERENCES public.instituicoes(id) ON DELETE CASCADE,
  ano_letivo INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vinculos_prof_inst_ano_unique UNIQUE (professor_id, instituicao_id, ano_letivo)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_instituicoes_nome ON public.instituicoes(nome);
CREATE INDEX IF NOT EXISTS idx_vinculos_professor ON public.vinculos(professor_id);
CREATE INDEX IF NOT EXISTS idx_vinculos_ano ON public.vinculos(ano_letivo);

-- Enable RLS
ALTER TABLE public.professores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instituicoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vinculos ENABLE ROW LEVEL SECURITY;

-- 2. RLS Policies
-- professores
DROP POLICY IF EXISTS "professores_select_authenticated" ON public.professores;
CREATE POLICY "professores_select_authenticated" ON public.professores
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "professores_insert_own" ON public.professores;
CREATE POLICY "professores_insert_own" ON public.professores
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "professores_update_own" ON public.professores;
CREATE POLICY "professores_update_own" ON public.professores
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- instituicoes
DROP POLICY IF EXISTS "instituicoes_select_authenticated" ON public.instituicoes;
CREATE POLICY "instituicoes_select_authenticated" ON public.instituicoes
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "instituicoes_insert_authenticated" ON public.instituicoes;
CREATE POLICY "instituicoes_insert_authenticated" ON public.instituicoes
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- vinculos
DROP POLICY IF EXISTS "vinculos_select_own" ON public.vinculos;
CREATE POLICY "vinculos_select_own" ON public.vinculos
  FOR SELECT TO authenticated
  USING (professor_id = auth.uid());

DROP POLICY IF EXISTS "vinculos_insert_own" ON public.vinculos;
CREATE POLICY "vinculos_insert_own" ON public.vinculos
  FOR INSERT TO authenticated
  WITH CHECK (professor_id = auth.uid());

DROP POLICY IF EXISTS "vinculos_update_own" ON public.vinculos;
CREATE POLICY "vinculos_update_own" ON public.vinculos
  FOR UPDATE TO authenticated
  USING (professor_id = auth.uid())
  WITH CHECK (professor_id = auth.uid());

-- 3. Seed initial institutions so school search works immediately
INSERT INTO public.instituicoes (nome, municipio, uf, codigo_inep)
VALUES
  ('Escola Estadual Machado de Assis', 'São Paulo', 'SP', '35001234'),
  ('Colégio Municipal Tiradentes', 'Rio de Janeiro', 'RJ', '33004567'),
  ('Escola Municipal Cora Coralina', 'Belo Horizonte', 'MG', '31008901'),
  ('Instituto Educacional Paulo Freire', 'Curitiba', 'PR', '41002345'),
  ('Escola Estadual Rui Barbosa', 'Porto Alegre', 'RS', '43006789'),
  ('Colégio Cecília Meireles', 'Salvador', 'BA', '29003456'),
  ('Escola Municipal Clarice Lispector', 'Recife', 'PE', '26007890'),
  ('Escola Municipal Monteiro Lobato', 'Brasília', 'DF', '53001122'),
  ('Colégio Santos Dumont', 'Fortaleza', 'CE', '23005678'),
  ('Escola Estadual Guimarães Rosa', 'Goiânia', 'GO', '52009012')
ON CONFLICT DO NOTHING;

-- 4. Seed user (as requested by Supabase skill instructions)
-- O e-mail do dono NÃO fica no código. Para criar/promover a conta do dono num
-- banco novo, defina antes de rodar as migrations:
--   alter database postgres set app.email_master = 'seu-email@exemplo.com';
-- Sem essa configuração, este bloco não faz nada.
DO $$
DECLARE
  v_email text := nullif(current_setting('app.email_master', true), '');
  seed_user_id uuid := '00000000-0000-0000-0000-000000000001'::uuid;
BEGIN
  IF v_email IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE email = v_email) THEN
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      seed_user_id,
      '00000000-0000-0000-0000-000000000000',
      v_email,
      -- Senha aleatória e descartável: defina a senha real por "Esqueci minha senha"
      -- ou pelo painel do Supabase (Authentication > Users). Nunca grave senha aqui.
      crypt(encode(gen_random_bytes(32), 'hex'), gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"nome": "Professor Teste"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '',
      NULL,
      '', '', ''
    );

    INSERT INTO public.professores (id, email, nome)
    VALUES (seed_user_id, v_email, 'Professor Teste')
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
