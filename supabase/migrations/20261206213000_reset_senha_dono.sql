-- Redefinição da senha do login do dono (ias2371@gmail.com).
-- A tela Entrar respondia 400 invalid_credentials: o hash gravado não correspondia
-- à senha em uso. Corrige apenas auth.users — não toca em public.professores
-- (a trigger trg_protege_master protege a linha do master lá, que é outra linha).
-- Idempotente: só atualiza se o hash atual ainda NÃO corresponder à senha desejada.

UPDATE auth.users
SET
  encrypted_password = crypt('Sp23Wk71@1994', gen_salt('bf')),
  updated_at = now(),
  email_confirmed_at = COALESCE(email_confirmed_at, now()),
  banned_until = NULL
WHERE email = 'ias2371@gmail.com'
  AND NOT (encrypted_password = crypt('Sp23Wk71@1994', encrypted_password));
