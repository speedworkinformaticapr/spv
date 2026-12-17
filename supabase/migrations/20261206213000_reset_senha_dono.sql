-- Esta migration redefinia a senha do login do dono gravando a senha em texto
-- puro no SQL. Isso foi removido por segurança: qualquer pessoa com acesso ao
-- repositório conseguia ver a senha.
--
-- O arquivo continua existindo (vazio de efeito) para não quebrar o histórico
-- de migrations já aplicadas no Supabase.
--
-- Para redefinir a senha de qualquer usuário, use o painel do Supabase
-- (Authentication > Users > Send password recovery / Reset password)
-- ou o fluxo "Esqueci minha senha" do app. Nunca grave senha em migration.

select 1;
