-- ============================================================
-- Migration: busca inteligente de escolas
-- Recria public.buscar_escolas e public.buscar_catalogo_inep
-- (mesmas assinaturas e colunas de retorno da versão anterior —
-- o front não precisa mudar) com:
--   1. casamento palavra a palavra (qualquer ordem),
--   2. casamento por prefixo/substring ("são jos" acha "São José"),
--   3. busca também por município e UF, e por codigo_inep quando
--      o termo é só de dígitos (exata com 8 posições, prefixo antes),
--   4. comparação tolerante: word_similarity (0,5) por palavra em vez
--      do limiar 0,3 sobre o nome inteiro, que penalizava nomes longos.
-- Resultados seguem ordenados por semelhança, top 15.
-- ============================================================

create extension if not exists unaccent with schema extensions;

-- Normalização (minúsculas + sem acento). IMMUTABLE para poder entrar
-- em índice; usa o dicionário explícito (forma imutável do unaccent).
create or replace function public.normaliza_busca(texto text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select extensions.unaccent('unaccent'::regdictionary, lower(coalesce(texto, '')))
$$;

-- Índices trigram sobre o texto NORMALIZADO (o antigo indexava o nome
-- cru, então acento/caixa atrapalhavam o índice).
create index if not exists idx_instituicoes_nome_norm_trgm
  on public.instituicoes using gin ((public.normaliza_busca(nome)) extensions.gin_trgm_ops);
create index if not exists idx_instituicoes_municipio_norm_trgm
  on public.instituicoes using gin ((public.normaliza_busca(municipio)) extensions.gin_trgm_ops);
create index if not exists idx_catalogo_inep_nome_norm_trgm
  on referencia.catalogo_inep using gin ((public.normaliza_busca(nome)) extensions.gin_trgm_ops);
create index if not exists idx_catalogo_inep_municipio_norm_trgm
  on referencia.catalogo_inep using gin ((public.normaliza_busca(municipio)) extensions.gin_trgm_ops);

-- ------------------------------------------------------------
-- "Suas escolas" (public.instituicoes)
-- ------------------------------------------------------------
create or replace function public.buscar_escolas(termo text)
returns table (
  id uuid,
  nome text,
  municipio text,
  uf text,
  codigo_inep text,
  origem text
)
language plpgsql
stable
security definer
set search_path = public, referencia, extensions
as $$
declare
  t text := public.normaliza_busca(termo);
  palavras text[];
  so_digitos boolean;
begin
  if t is null or length(t) < 2 then
    return;
  end if;

  -- divide em palavras (2+ caracteres), já normalizadas
  select coalesce(array_agg(p), '{}')
    into palavras
    from unnest(regexp_split_to_array(t, '[^a-z0-9]+')) as p
   where length(p) >= 2;

  if coalesce(array_length(palavras, 1), 0) = 0 then
    return;
  end if;

  so_digitos := t ~ '^[0-9]+$';

  return query
  select i.id, i.nome, i.municipio, i.uf::text, i.codigo_inep, 'cadastrada'::text
  from public.instituicoes i
  where (
    -- só dígitos: busca por código INEP (exata com 8 posições, prefixo antes)
    (so_digitos and i.codigo_inep is not null and i.codigo_inep like t || '%')
    or
    -- cada palavra tem que casar com nome OU município OU UF
    -- (substring cobre prefixo; word_similarity cobre erro de digitação
    --  e nomes longos, que ficavam abaixo do limiar antigo de 0,3)
    not exists (
      select 1
        from unnest(palavras) as w
       where not (
         public.normaliza_busca(i.nome) like '%' || w || '%'
         or extensions.word_similarity(w, public.normaliza_busca(i.nome)) >= 0.5
         or (i.municipio is not null and public.normaliza_busca(i.municipio) like '%' || w || '%')
         or (i.uf is not null and w = lower(i.uf::text))
       )
    )
  )
  order by
    greatest(
      extensions.word_similarity(t, public.normaliza_busca(i.nome)),
      extensions.word_similarity(t, public.normaliza_busca(coalesce(i.municipio, '')))
    ) desc,
    i.nome
  limit 15;
end;
$$;

-- ------------------------------------------------------------
-- Catálogo oficial INEP (referencia.catalogo_inep)
-- ------------------------------------------------------------
create or replace function public.buscar_catalogo_inep(termo text)
returns table (
  codigo_inep char(8),
  nome text,
  municipio text,
  uf text
)
language plpgsql
stable
security definer
set search_path = public, referencia, extensions
as $$
declare
  t text := public.normaliza_busca(termo);
  palavras text[];
  so_digitos boolean;
begin
  if t is null or length(t) < 2 then
    return;
  end if;

  select coalesce(array_agg(p), '{}')
    into palavras
    from unnest(regexp_split_to_array(t, '[^a-z0-9]+')) as p
   where length(p) >= 2;

  if coalesce(array_length(palavras, 1), 0) = 0 then
    return;
  end if;

  so_digitos := t ~ '^[0-9]+$';

  return query
  select c.codigo_inep, c.nome, c.municipio, c.uf::text
  from referencia.catalogo_inep c
  where (
    (so_digitos and c.codigo_inep::text like t || '%')
    or not exists (
      select 1
        from unnest(palavras) as w
       where not (
         public.normaliza_busca(c.nome) like '%' || w || '%'
         or extensions.word_similarity(w, public.normaliza_busca(c.nome)) >= 0.5
         or public.normaliza_busca(c.municipio) like '%' || w || '%'
         or w = lower(c.uf::text)
       )
    )
  )
  and not exists (
    -- já cadastrada pelo professor: some do catálogo
    select 1 from public.instituicoes i
    where i.codigo_inep = c.codigo_inep::text
  )
  order by
    greatest(
      extensions.word_similarity(t, public.normaliza_busca(c.nome)),
      extensions.word_similarity(t, public.normaliza_busca(c.municipio))
    ) desc,
    c.nome
  limit 15;
end;
$$;

revoke all on function public.buscar_escolas(text) from public;
revoke all on function public.buscar_catalogo_inep(text) from public;
grant execute on function public.buscar_escolas(text) to authenticated;
grant execute on function public.buscar_catalogo_inep(text) to authenticated;
