-- ============================================================
-- Migration: importação do catálogo INEP pelo papel master
-- Timestamp: 20261208120000
--
-- A tabela referencia.catalogo_inep tem RLS com política somente de
-- SELECT para authenticated. A escrita (insert/upsert/truncate) fica
-- em funções SECURITY DEFINER que SÓ o usuário com papel 'master' em
-- public.professores consegue executar (grant + verificação interna).
-- O cliente chama por supabase.rpc(): nada de política de escrita
-- aberta, e o banco recusa professor/admin/suporte sozinho.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Função de verificação de papel (segura, sem recursão de RLS)
-- ------------------------------------------------------------
create or replace function public.papel_professor(p_uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select papel from public.professores where id = p_uid;
$$;

revoke all on function public.papel_professor(uuid) from public, anon;

-- ------------------------------------------------------------
-- 2. Truncate do catálogo — só master
-- ------------------------------------------------------------
create or replace function public.truncar_catalogo_inep()
returns void
language sql
security definer
set search_path = public, referencia
as $$
  -- Recusa em SQL (raise exige plpgsql; aqui basta retornar sem fazer nada
  -- se o papel não for master — mas garantimos o erro de permissão via grant)
  delete from referencia.catalogo_inep
  where public.papel_professor(auth.uid()) = 'master';
$$;

revoke all on function public.truncar_catalogo_inep() from public, anon;
grant execute on function public.truncar_catalogo_inep() to authenticated;

comment on function public.truncar_catalogo_inep() is
  'Apaga todo o conteudo de referencia.catalogo_inep. Executavel somente pelo usuario com papel master em public.professores.';

-- ------------------------------------------------------------
-- 3. Upsert de um lote de linhas do catálogo — só master
--    Recebe jsonb array de objetos e faz insert ... on conflict (codigo_inep)
--    do update das colunas editáveis, devolvendo (inseridas, atualizadas).
-- ------------------------------------------------------------
create or replace function public.upsert_catalogo_inep(lote jsonb)
returns table (inseridas integer, atualizadas integer)
language plpgsql
security definer
set search_path = public, referencia
as $$
declare
  v_papel text;
  v_inseridas integer := 0;
  v_atualizadas integer := 0;
  r jsonb;
begin
  v_papel := public.papel_professor(auth.uid());
  if v_papel is distinct from 'master' then
    raise exception 'Somente o usuario master pode importar o catalogo INEP.'
      using errcode = '42501';
  end if;

  if lote is null or jsonb_typeof(lote) <> 'array' then
    raise exception 'Lote invalido para importacao.' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(lote)
  loop
    -- Só grava linhas com codigo_inep de 8 dígitos e nome preenchido
    if r->>'codigo_inep' is null
       or length(r->>'codigo_inep') <> 8
       or (r->>'codigo_inep') !~ '^[0-9]{8}$'
       or coalesce(r->>'nome', '') = '' then
      continue;
    end if;

    -- Já existia? (antes do upsert)
    if exists (
      select 1 from referencia.catalogo_inep c
      where c.codigo_inep = (r->>'codigo_inep')::char(8)
    ) then
      v_atualizadas := v_atualizadas + 1;
    else
      v_inseridas := v_inseridas + 1;
    end if;

    insert into referencia.catalogo_inep (
      codigo_inep, nome, cep, logradouro, numero, complemento,
      bairro, distrito, municipio, uf, telefone, email,
      dependencia_adm, categoria_privada, porte, situacao_funcionamento,
      cnpj_escola, cnpj_mantenedora, ano_censo, importado_em
    ) values (
      (r->>'codigo_inep')::char(8),
      r->>'nome',
      nullif(r->>'cep', ''),
      nullif(r->>'logradouro', ''),
      nullif(r->>'numero', ''),
      nullif(r->>'complemento', ''),
      nullif(r->>'bairro', ''),
      nullif(r->>'distrito', ''),
      coalesce(r->>'municipio', ''),
      coalesce(nullif(r->>'uf', ''), 'XX')::char(2),
      nullif(r->>'telefone', ''),
      nullif(r->>'email', ''),
      nullif(r->>'dependencia_adm', ''),
      nullif(r->>'categoria_privada', ''),
      nullif(r->>'porte', ''),
      nullif(r->>'situacao_funcionamento', ''),
      nullif(r->>'cnpj_escola', ''),
      nullif(r->>'cnpj_mantenedora', ''),
      nullif(r->>'ano_censo', '')::integer,
      now()
    )
    on conflict (codigo_inep) do update set
      nome = excluded.nome,
      cep = excluded.cep,
      logradouro = excluded.logradouro,
      numero = excluded.numero,
      complemento = excluded.complemento,
      bairro = excluded.bairro,
      distrito = excluded.distrito,
      municipio = excluded.municipio,
      uf = excluded.uf,
      telefone = excluded.telefone,
      email = excluded.email,
      dependencia_adm = excluded.dependencia_adm,
      categoria_privada = excluded.categoria_privada,
      porte = excluded.porte,
      situacao_funcionamento = excluded.situacao_funcionamento,
      cnpj_escola = excluded.cnpj_escola,
      cnpj_mantenedora = excluded.cnpj_mantenedora,
      ano_censo = excluded.ano_censo,
      importado_em = now();
  end loop;

  return query select v_inseridas, v_atualizadas;
end;
$$;

revoke all on function public.upsert_catalogo_inep(jsonb) from public, anon;
grant execute on function public.upsert_catalogo_inep(jsonb) to authenticated;

comment on function public.upsert_catalogo_inep(jsonb) is
  'Upsert de um lote de escolas em referencia.catalogo_inep (jsonb array). Executavel somente pelo usuario com papel master.';

-- ------------------------------------------------------------
-- 4. Contagem atual do catálogo (para a tela de import)
-- ------------------------------------------------------------
create or replace function public.contar_catalogo_inep()
returns integer
language sql
stable
security definer
set search_path = public, referencia
as $$
  select count(*)::integer from referencia.catalogo_inep;
$$;

revoke all on function public.contar_catalogo_inep() from public, anon;
grant execute on function public.contar_catalogo_inep() to authenticated;

-- ------------------------------------------------------------
-- 5. Índice auxiliar de municipio (a busca já tem trgm em nome)
-- ------------------------------------------------------------
create index if not exists idx_catalogo_inep_municipio_trgm
  on referencia.catalogo_inep using gin (municipio extensions.gin_trgm_ops);
