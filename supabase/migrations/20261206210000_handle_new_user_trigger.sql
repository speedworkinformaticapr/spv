-- O gatilho on_auth_user_created (handle_new_user) NÃO existia no banco vivo:
-- sem ele, quem criava conta pela tela não gerava linha em public.professores
-- e ficava sem perfil (nome/papel) após o login. Este migration cria o gatilho
-- de forma idempotente e retroalimenta os usuários que já existiam sem perfil.
-- Papel não é alterado aqui: quem já tem linha mantém seu papel (ex.: master).

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.professores (id, nome, email)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'nome', ''), 'Professor(a)'),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Retroalimenta quem se cadastrou antes do gatilho existir (não toca em papel).
INSERT INTO public.professores (id, nome, email)
SELECT u.id,
       COALESCE(NULLIF(u.raw_user_meta_data ->> 'nome', ''), 'Professor(a)'),
       COALESCE(u.email, '')
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.professores p WHERE p.id = u.id)
  AND u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;
