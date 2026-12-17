-- Conta de suporte (somente leitura) + saneamento de auth.users.
-- Segue as regras do GoTrue: colunas de token de texto NUNCA nulas (usar ''),
-- phone sempre NULL (tem UNIQUE), senha via pgcrypto (crypt/bcrypt).

DO $$
DECLARE
  novo_id uuid;
  sup_id uuid := '00000000-0000-0000-0000-000000000002'::uuid;
BEGIN
  -- 1) Saneamento idempotente: garante que NENHUM usuario tenha tokens nulos
  --    (causa conhecida de "Database error querying schema" no GoTrue).
  UPDATE auth.users
  SET
    confirmation_token = COALESCE(confirmation_token, ''),
    recovery_token = COALESCE(recovery_token, ''),
    email_change_token_new = COALESCE(email_change_token_new, ''),
    email_change = COALESCE(email_change, ''),
    email_change_token_current = COALESCE(email_change_token_current, ''),
    phone_change = COALESCE(phone_change, ''),
    phone_change_token = COALESCE(phone_change_token, ''),
    reauthentication_token = COALESCE(reauthentication_token, '')
  WHERE
    confirmation_token IS NULL OR recovery_token IS NULL
    OR email_change_token_new IS NULL OR email_change IS NULL
    OR email_change_token_current IS NULL
    OR phone_change IS NULL OR phone_change_token IS NULL
    OR reauthentication_token IS NULL;

  -- 2) Conta de suporte: e-mail ja confirmado, senha aleatória (definir pelo painel/recuperação).
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'suporte@spv.ia.br') THEN
    INSERT INTO auth.users (
      id, instance_id, email, encrypted_password, email_confirmed_at,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, role, aud,
      confirmation_token, recovery_token, email_change_token_new,
      email_change, email_change_token_current,
      phone, phone_change, phone_change_token, reauthentication_token
    ) VALUES (
      sup_id,
      '00000000-0000-0000-0000-000000000000',
      'suporte@spv.ia.br',
      -- Senha aleatória e descartável: defina a senha real por "Esqueci minha senha"
      -- ou pelo painel do Supabase. Nunca grave senha aqui.
      crypt(encode(gen_random_bytes(32), 'hex'), gen_salt('bf')),
      NOW(), NOW(), NOW(),
      '{"provider": "email", "providers": ["email"]}',
      '{"nome": "Suporte SPV"}',
      false, 'authenticated', 'authenticated',
      '', '', '', '', '',
      NULL, '', '', ''
    )
    RETURNING id INTO novo_id;

    INSERT INTO public.professores (id, nome, email, papel)
    VALUES (novo_id, 'Suporte SPV', 'suporte@spv.ia.br', 'suporte')
    ON CONFLICT (id) DO NOTHING;
  ELSE
    -- Idempotente: se o usuario ja existe, garante a linha correspondente em professores.
    INSERT INTO public.professores (id, nome, email, papel)
    SELECT u.id, 'Suporte SPV', u.email, 'suporte'
    FROM auth.users u
    WHERE u.email = 'suporte@spv.ia.br'
      AND u.email_confirmed_at IS NOT NULL
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
