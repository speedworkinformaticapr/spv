-- ============================================================
-- Migration: onboarding (turmas, preferências) + catálogo INEP
-- Timestamp: 20261206233000
--
-- Este arquivo é executado UMA ÚNICA VEZ (automático pelo Supabase).
-- A RECARGA ANUAL do catálogo NÃO é feita por aqui: no início de cada
-- ano, o dono roda no SQL Editor do painel do Supabase:
--   1. TRUNCATE TABLE referencia.catalogo_inep;
--   2. Copiar (CSV import) o novo "Catálogo de Escolas" do INEP
--      (dadosabertos.inep.gov.br), colunas na ordem abaixo, tab como
--      separador quando for o caso — o CSV oficial usa ";".
-- ============================================================

create extension if not exists pg_trgm with schema extensions;

-- ------------------------------------------------------------
-- 1. Tabela turmas
-- ------------------------------------------------------------
create table if not exists public.turmas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.professores(id) on delete cascade,
  instituicao_id uuid not null references public.instituicoes(id) on delete cascade,
  ano_letivo integer not null,
  nome text not null,
  serie text not null,
  disciplina text not null,
  criado_em timestamptz not null default now(),
  constraint turmas_unicas unique (tenant_id, instituicao_id, ano_letivo, serie, nome, disciplina)
);

create index if not exists idx_turmas_tenant on public.turmas(tenant_id);
create index if not exists idx_turmas_instituicao on public.turmas(instituicao_id);
create index if not exists idx_turmas_ano on public.turmas(ano_letivo);

-- ------------------------------------------------------------
-- 2. Tabela professor_preferencias
-- ------------------------------------------------------------
create table if not exists public.professor_preferencias (
  professor_id uuid primary key references public.professores(id) on delete cascade,
  nome_assistente text not null default 'Assistente',
  voz text not null default 'feminina',
  velocidade text not null default 'normal',
  atualizado_em timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3. Colunas novas em instituicoes (dados do catálogo INEP)
-- ------------------------------------------------------------
alter table public.instituicoes
  add column if not exists ano_censo integer,
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists distrito text,
  add column if not exists telefone text,
  add column if not exists email text,
  add column if not exists dependencia_adm text,
  add column if not exists categoria_privada text,
  add column if not exists porte text,
  add column if not exists situacao_funcionamento text,
  add column if not exists cnpj_escola text,
  add column if not exists cnpj_mantenedora text,
  add column if not exists status text not null default 'rascunho',
  add column if not exists origem text not null default 'professor',
  add column if not exists enriquecido_em timestamptz,
  add column if not exists criado_por uuid;

-- A coluna criado_por já existe (FK para auth.users) — só reforçar a FK se faltar
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'instituicoes_criado_por_fkey'
      and conrelid = 'public.instituicoes'::regclass
  ) then
    alter table public.instituicoes
      add constraint instituicoes_criado_por_fkey
      foreign key (criado_por) references auth.users(id) on delete set null;
  end if;
end $$;

-- ------------------------------------------------------------
-- 4. Regras de negócio em instituicoes
-- ------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'instituicoes_sem_cnpj_privada_check'
      and conrelid = 'public.instituicoes'::regclass
  ) then
    -- CNPJ só pode existir para escola privada (dependencia_adm = 4)
    alter table public.instituicoes
      add constraint instituicoes_sem_cnpj_privada_check
      check (
        (cnpj_escola is null and cnpj_mantenedora is null)
        or dependencia_adm = '4'
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'instituicoes_verificado_exige_inep_check'
      and conrelid = 'public.instituicoes'::regclass
  ) then
    -- status 'verificado' exige codigo_inep preenchido
    alter table public.instituicoes
      add constraint instituicoes_verificado_exige_inep_check
      check (status <> 'verificado' or codigo_inep is not null);
  end if;
end $$;

-- Índice único parcial em codigo_inep onde não nulo
create unique index if not exists idx_instituicoes_codigo_inep
  on public.instituicoes(codigo_inep)
  where codigo_inep is not null;

-- Similaridade de nome para busca
create index if not exists idx_instituicoes_nome_trgm
  on public.instituicoes using gin (nome extensions.gin_trgm_ops);

-- ------------------------------------------------------------
-- 5. Schema referencia + tabela catalogo_inep
-- ------------------------------------------------------------
create schema if not exists referencia;

create table if not exists referencia.catalogo_inep (
  codigo_inep char(8) primary key,
  nome text not null,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  distrito text,
  municipio text not null,
  uf char(2) not null,
  telefone text,
  email text,
  dependencia_adm text,
  categoria_privada text,
  porte text,
  situacao_funcionamento text,
  cnpj_escola text,
  cnpj_mantenedora text,
  ano_censo integer,
  importado_em timestamptz not null default now()
);

create index if not exists idx_catalogo_inep_nome_trgm
  on referencia.catalogo_inep using gin (nome extensions.gin_trgm_ops);
create index if not exists idx_catalogo_inep_uf_municipio
  on referencia.catalogo_inep (uf, municipio);

-- ------------------------------------------------------------
-- 6. Função RPC de busca (instituicoes + catálogo, sem duplicar)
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
language sql
stable
security definer
set search_path = public, referencia, extensions
as $$
  -- "Suas escolas": já cadastradas em instituicoes
  select i.id, i.nome, i.municipio, i.uf, i.codigo_inep, 'cadastrada'::text as origem
  from public.instituicoes i
  where length(coalesce(termo, '')) >= 2
    and i.nome % coalesce(termo, '')
  order by similarity(i.nome, coalesce(termo, '')) desc
  limit 15;

  -- (segunda consulta no cliente, direto no catálogo)
$$;

create or replace function public.buscar_catalogo_inep(termo text)
returns table (
  codigo_inep char(8),
  nome text,
  municipio text,
  uf text
)
language sql
stable
security definer
set search_path = public, referencia, extensions
as $$
  -- Catálogo oficial: exclui escolas cujo código INEP já está em instituicoes
  select c.codigo_inep, c.nome, c.municipio, c.uf::text
  from referencia.catalogo_inep c
  where length(coalesce(termo, '')) >= 2
    and c.nome % coalesce(termo, '')
    and not exists (
      select 1 from public.instituicoes i
      where i.codigo_inep = c.codigo_inep::text
    )
  order by similarity(c.nome, coalesce(termo, '')) desc
  limit 15;
$$;

revoke all on function public.buscar_escolas(text) from public;
revoke all on function public.buscar_catalogo_inep(text) from public;

-- ------------------------------------------------------------
-- 7. RLS
-- ------------------------------------------------------------
alter table public.turmas enable row level security;
alter table public.professor_preferencias enable row level security;
alter table referencia.catalogo_inep enable row level security;

-- turmas: apenas o próprio professor (tenant)
drop policy if exists "turmas_select_own" on public.turmas;
create policy "turmas_select_own" on public.turmas
  for select to authenticated
  using (tenant_id = auth.uid());

drop policy if exists "turmas_insert_own" on public.turmas;
create policy "turmas_insert_own" on public.turmas
  for insert to authenticated
  with check (tenant_id = auth.uid());

drop policy if exists "turmas_update_own" on public.turmas;
create policy "turmas_update_own" on public.turmas
  for update to authenticated
  using (tenant_id = auth.uid())
  with check (tenant_id = auth.uid());

drop policy if exists "turmas_delete_own" on public.turmas;
create policy "turmas_delete_own" on public.turmas
  for delete to authenticated
  using (tenant_id = auth.uid());

-- professor_preferencias: apenas o próprio professor
drop policy if exists "preferencias_select_own" on public.professor_preferencias;
create policy "preferencias_select_own" on public.professor_preferencias
  for select to authenticated
  using (professor_id = auth.uid());

drop policy if exists "preferencias_insert_own" on public.professor_preferencias;
create policy "preferencias_insert_own" on public.professor_preferencias
  for insert to authenticated
  with check (professor_id = auth.uid());

drop policy if exists "preferencias_update_own" on public.professor_preferencias;
create policy "preferencias_update_own" on public.professor_preferencias
  for update to authenticated
  using (professor_id = auth.uid())
  with check (professor_id = auth.uid());

-- catálogo INEP: leitura para authenticated; nenhuma política de escrita
drop policy if exists "catalogo_inep_select_authenticated" on referencia.catalogo_inep;
create policy "catalogo_inep_select_authenticated" on referencia.catalogo_inep
  for select to authenticated
  using (true);

-- ------------------------------------------------------------
-- 8. Grants (funções RPC chamadas pelo cliente com anon/authenticated)
-- ------------------------------------------------------------
grant execute on function public.buscar_escolas(text) to authenticated;
grant execute on function public.buscar_catalogo_inep(text) to authenticated;
grant usage on schema referencia to authenticated;

-- ------------------------------------------------------------
-- 9. Linhas de EXEMPLO do catálogo (fictícias, não são escolas reais)
--    Importar o CSV oficial do INEP e executar o truncate conforme o
--    cabeçalho deste arquivo para a base real substituir estas.
-- ------------------------------------------------------------
insert into referencia.catalogo_inep (
  codigo_inep, nome, municipio, uf, dependencia_adm, situacao_funcionamento, ano_censo
) values
  ('10000001', 'Escola Municipal Exemplo A', 'São Paulo', 'SP', '3', '1', 2024),
  ('10000002', 'Escola Estadual Exemplo B', 'Belo Horizonte', 'MG', '2', '1', 2024),
  ('10000003', 'Colégio Exemplo C', 'Curitiba', 'PR', '4', '1', 2024),
  ('10000004', 'Escola Municipal Exemplo D', 'Recife', 'PE', '3', '1', 2024),
  ('10000005', 'Instituto Exemplo E', 'Salvador', 'BA', '2', '1', 2024)
on conflict (codigo_inep) do nothing;
