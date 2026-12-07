-- ============================================================
-- Migration: consulta paginada ao catálogo INEP (tela de consulta)
-- Timestamp: 20261207223000
--
-- A tela "Consulta catálogo INEP" (papel master) precisa paginar no
-- banco: o catálogo pode ter ~226 mil linhas. Cria a RPC
-- public.consultar_catalogo_inep com os filtros dos principais campos
-- (nome, municipio, UF e codigo_inep), a mesma busca inteligente das
-- RPCs existentes (normaliza_busca + pg_trgm, palavra por palavra,
-- sem acento, prefixo), paginação limit/offset com total real, e
-- liberação somente para o papel master.
-- ============================================================

-- ------------------------------------------------------------
-- 1. RPC de consulta paginada — só master
-- ------------------------------------------------------------
create or replace function public.consultar_catalogo_inep(
  p_nome text default null,
  p_municipio text default null,
  p_uf text default null,
  p_codigo text default null,
  p_pagina integer default 1,
  p_por_pagina integer default 50
)
returns table (
  total bigint,
  total_paginas integer,
  pagina integer,
  codigo_inep char(8),
  nome text,
  municipio text,
  uf char(2),
  telefone text,
  dependencia_adm text,
  cep text,
  logradouro text,
  numero text,
  bairro text,
  situacao_funcionamento text,
  porte text,
  email text
)
language plpgsql
stable
security definer
set search_path = public, referencia, extensions
as $$
declare
  v_papel text;
  v_limite integer;
  v_offset integer;
  v_nome_norm text;
  v_municipio_norm text;
  v_codigo text;
  v_where boolean;
begin
  -- Liberação: somente o papel master (mesma regra da tela de import).
  v_papel := public.papel_professor(auth.uid());
  if v_papel is distinct from 'master' then
    raise exception 'Somente o usuario master pode consultar o catalogo INEP.'
      using errcode = '42501';
  end if;

  -- Guardas de paginação
  if p_por_pagina is null or p_por_pagina < 1 then
    p_por_pagina := 50;
  end if;
  if p_por_pagina > 200 then
    p_por_pagina := 200;
  end if;
  if p_pagina is null or p_pagina < 1 then
    p_pagina := 1;
  end if;

  v_limite := p_por_pagina;
  v_offset := (p_pagina - 1) * p_por_pagina;

  v_nome_norm := public.normaliza_busca(p_nome);
  v_municipio_norm := public.normaliza_busca(p_municipio);

  -- Código INEP: dígitos apenas. 8 dígitos = busca exata;
  -- menos que 8 = busca por prefixo.
  v_codigo := null;
  if p_codigo is not null then
    v_codigo := regexp_replace(p_codigo, '[^0-9]', '', 'g');
    if v_codigo = '' then
      v_codigo := null;
    end if;
  end if;

  -- Há algum filtro ativo?
  v_where := (v_nome_norm is not null)
          or (v_municipio_norm is not null)
          or (p_uf is not null and length(btrim(p_uf)) = 2)
          or (v_codigo is not null);

  return query
  with filtro as (
    select c.*
    from referencia.catalogo_inep c
    where
      -- UF: comparação exata (2 letras)
      (not (p_uf is not null and length(btrim(p_uf)) = 2)
        or c.uf = upper(btrim(p_uf))::char(2))
      -- Código INEP: 8 dígitos = exato; menos dígitos = prefixo
      and (v_codigo is null
        or (length(v_codigo) = 8
              and c.codigo_inep::text = v_codigo)
        or (length(v_codigo) < 8
              and c.codigo_inep::text like v_codigo || '%'))
      -- Nome: busca inteligente (mesma regra de buscar_catalogo_inep):
      -- toda palavra tem que casar (prefixo ou word_similarity >= 0.5)
      and (
        v_nome_norm is null
        or length(v_nome_norm) < 2
        or not exists (
          select 1
          from unnest(string_to_array(v_nome_norm, ' ')) as w
          where length(w) >= 2
            and not (
              public.normaliza_busca(c.nome) like '%' || w || '%'
              or extensions.word_similarity(w, public.normaliza_busca(c.nome)) >= 0.5
            )
        )
      )
      -- Município: mesma busca inteligente
      and (
        v_municipio_norm is null
        or length(v_municipio_norm) < 2
        or not exists (
          select 1
          from unnest(string_to_array(v_municipio_norm, ' ')) as w
          where length(w) >= 2
            and not (
              public.normaliza_busca(c.municipio) like '%' || w || '%'
              or extensions.word_similarity(w, public.normaliza_busca(c.municipio)) >= 0.5
            )
        )
      )
  ),
  total as (
    select count(*)::bigint as n from filtro
  )
  if exists (select 1 from total where n > 0) then
    return query
    select
      (select n from total),
      greatest(1, ceil(((select n from total))::numeric / p_por_pagina))::integer,
      p_pagina,
      f.codigo_inep,
      f.nome,
      f.municipio,
      f.uf,
      f.telefone,
      f.dependencia_adm,
      f.cep,
      f.logradouro,
      f.numero,
      f.bairro,
      f.situacao_funcionamento,
      f.porte,
      f.email
    from filtro f
    order by f.nome, f.codigo_inep
    limit v_limite
    offset v_offset;
  else
    -- Nenhum registro casou (ou a página pedida ficou além do fim):
    -- devolve UMA linha só de metadados (campos nulos) para que a tela
    -- saiba o total e possa recalcular a paginação.
    return query
    select
      (select n from total),
      greatest(1, ceil(((select n from total))::numeric / p_por_pagina))::integer,
      least(p_pagina, greatest(1, ceil(((select n from total))::numeric / p_por_pagina))::integer),
      null::char(8),
      null::text,
      null::text,
      null::char(2),
      null::text,
      null::text,
      null::text,
      null::text,
      null::text,
      null::text,
      null::text,
      null::text,
      null::text;
  end if;
end;
$$;

revoke all on function public.consultar_catalogo_inep(text, text, text, text, integer, integer)
  from public, anon;
grant execute on function public.consultar_catalogo_inep(text, text, text, text, integer, integer)
  to authenticated;

comment on function public.consultar_catalogo_inep(text, text, text, text, integer, integer) is
  'Consulta paginada ao catalogo INEP com filtros (nome, municipio, uf, codigo_inep). Executavel somente pelo usuario com papel master.';

-- ------------------------------------------------------------
-- 2. Índices para os filtros da tela de consulta
--    (o trgm de municipio já existe; falta prefixo de codigo_inep e UF)
-- ------------------------------------------------------------
create index if not exists idx_catalogo_inep_codigo_prefixo
  on referencia.catalogo_inep (codigo_inep bpchar_pattern_ops);

create index if not exists idx_catalogo_inep_uf
  on referencia.catalogo_inep (uf);
