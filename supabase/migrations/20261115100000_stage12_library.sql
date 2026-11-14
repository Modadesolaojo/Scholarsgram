-- Stage 12: BETA Library (winning documents) + consented AI review corpus.
-- Members who are 18+, accepted the guidelines and joined the beta can read approved documents and contribute their own.
-- Only redacted TEXT is stored (never the original file). Every document is reviewed by an admin before it appears.
-- Two separate permissions the owner can change any time: (a) show in the Library, (b) help train the AI reviewer.
-- Nothing returns the owner's id to anyone but the owner's own rows; admins see the document, not who wrote it.
-- All access is through the functions below; the tables themselves are closed to the app.

create table if not exists public.library_docs (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users(id) on delete cascade,
  doc_type        text not null check (doc_type in ('CV','Essay','SOP','Cover letter')),
  application     text not null check (char_length(application) between 3 and 120),
  category        text not null check (char_length(category) between 2 and 30),
  year            smallint not null check (year between 2000 and 2100),
  outcome         text not null check (outcome in ('accepted','offer','shortlisted','rejected')),
  had_interview   boolean not null default false,
  notes           text check (notes is null or char_length(notes) <= 1200),
  redacted_text   text not null check (char_length(redacted_text) between 50 and 60000),
  file_name       text check (file_name is null or char_length(file_name) <= 120),
  status          text not null default 'pending' check (status in ('pending','changes','approved','rejected','removed')),
  reviewer_note   text check (reviewer_note is null or char_length(reviewer_note) <= 600),
  reviewed_at     timestamptz,
  show_in_library boolean not null default false,
  show_consent_at timestamptz,
  train_ai        boolean not null default false,
  train_consent_at timestamptz,
  self_redacted_at timestamptz not null,
  pii_warnings    int not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists library_docs_status_idx on public.library_docs (status, created_at desc);
create index if not exists library_docs_owner_idx on public.library_docs (owner_id, created_at desc);
alter table public.library_docs enable row level security;
revoke all on public.library_docs from anon, authenticated;

create table if not exists public.library_reports (
  doc_id      uuid not null references public.library_docs(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason      text not null check (char_length(reason) between 2 and 200),
  created_at  timestamptz not null default now(),
  primary key (doc_id, reporter_id)
);
alter table public.library_reports enable row level security;
revoke all on public.library_reports from anon, authenticated;

-- Readers: eligible, in the beta, and the Library switch is on.
create or replace function public.library_require_reader() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_eligible();
  if not coalesce((select enabled from public.feature_flags where key = 'library'), false) then
    raise exception 'The Library is switched off right now.'; end if;
  if not exists (select 1 from public.profiles where user_id = auth.uid() and beta_opt_in_at is not null) then
    raise exception 'Join the beta from your account to use the Library.'; end if;
end $$;
revoke all on function public.library_require_reader() from public, anon, authenticated;

-- A rough private-info count, the same families the browser highlights (email, phone, link). Reviewers see the number.
create or replace function public.library_pii_count(t text) returns int
language sql immutable set search_path = public as $$
  select (select count(*) from regexp_matches(t, '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', 'g'))::int
       + (select count(*) from regexp_matches(t, '(\+?\d[\d\s().-]{8,}\d)', 'g'))::int
       + (select count(*) from regexp_matches(t, '(https?://|www\.)\S+', 'gi'))::int;
$$;

create or replace function public.library_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.library_require_reader();
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.doc_type, 'application', d.application, 'category', d.category,
      'year', d.year::text, 'outcome', d.outcome, 'interview', d.had_interview, 'notes', coalesce(d.notes, ''), 'at', public.ms(d.created_at)) order by d.reviewed_at desc nulls last)
    from public.library_docs d where d.status = 'approved' and d.show_in_library), '[]'::jsonb);
end $$;

create or replace function public.library_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d public.library_docs;
begin
  perform public.library_require_reader();
  select * into d from public.library_docs where id = p_id and (owner_id = auth.uid() or (status = 'approved' and show_in_library));
  if not found then raise exception 'That document is not available.'; end if;
  return jsonb_build_object('id', d.id, 'text', d.redacted_text);
end $$;

create or replace function public.library_mine() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.library_require_reader();
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.doc_type, 'application', d.application, 'category', d.category,
      'year', d.year::text, 'outcome', d.outcome, 'interview', d.had_interview, 'notes', coalesce(d.notes, ''), 'text', d.redacted_text, 'fileName', d.file_name,
      'status', d.status, 'note', d.reviewer_note, 'showInLibrary', d.show_in_library, 'trainAI', d.train_ai, 'createdAt', public.ms(d.created_at)) order by d.created_at desc)
    from public.library_docs d where d.owner_id = auth.uid() and d.status <> 'removed'), '[]'::jsonb);
end $$;

create or replace function public.library_submit(p_type text, p_application text, p_category text, p_year int, p_outcome text, p_interview boolean,
  p_notes text, p_text text, p_file_name text, p_redacted boolean, p_show boolean, p_train boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_text, '')); app text := btrim(coalesce(p_application, '')); new_id uuid;
begin
  perform public.library_require_reader();
  if p_type not in ('CV','Essay','SOP','Cover letter') then raise exception 'Pick a document type.'; end if;
  if char_length(app) < 3 or char_length(app) > 120 then raise exception 'Which application was this for?'; end if;
  if p_year is null or p_year < 2000 or p_year > 2100 then raise exception 'Add the year, e.g. 2026.'; end if;
  if p_outcome not in ('accepted','offer','shortlisted','rejected') then raise exception 'Pick an outcome.'; end if;
  if char_length(t) < 50 then raise exception 'That document is too short.'; end if;
  if char_length(t) > 60000 then raise exception 'That document is too long.'; end if;
  if char_length(coalesce(p_notes, '')) > 1200 then raise exception 'Please keep the notes under 1200 characters.'; end if;
  if not coalesce(p_redacted, false) then raise exception 'Please confirm you removed your private information.'; end if;
  if not (coalesce(p_show, false) or coalesce(p_train, false)) then raise exception 'Choose at least one permission, (a) or (b).'; end if;
  if (select count(*) from public.library_docs where owner_id = auth.uid() and status in ('pending','changes')) >= 5 then
    raise exception 'You have 5 documents waiting. Please wait for those to be reviewed first.'; end if;
  if (select count(*) from public.library_docs where owner_id = auth.uid() and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'That is plenty for today. Thank you.'; end if;
  insert into public.library_docs (owner_id, doc_type, application, category, year, outcome, had_interview, notes, redacted_text, file_name,
      show_in_library, show_consent_at, train_ai, train_consent_at, self_redacted_at, pii_warnings)
    values (auth.uid(), p_type, app, left(coalesce(nullif(btrim(p_category), ''), 'general'), 30), p_year, p_outcome, coalesce(p_interview, false), nullif(btrim(coalesce(p_notes, '')), ''), t, left(p_file_name, 120),
      coalesce(p_show, false), case when p_show then now() end, coalesce(p_train, false), case when p_train then now() end, now(), public.library_pii_count(t))
    returning library_docs.id into new_id;
  return new_id;
end $$;

create or replace function public.library_set_permission(p_id uuid, p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.library_require_reader();
  if p_key not in ('showInLibrary','trainAI') then raise exception 'Unknown permission.'; end if;
  if p_key = 'showInLibrary' then
    update public.library_docs set show_in_library = coalesce(p_on, false), show_consent_at = case when p_on then now() end where id = p_id and owner_id = auth.uid();
  else
    update public.library_docs set train_ai = coalesce(p_on, false), train_consent_at = case when p_on then now() end where id = p_id and owner_id = auth.uid();
  end if;
  if not found then raise exception 'Document not found.'; end if;
end $$;

create or replace function public.library_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.library_docs where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'Document not found.'; end if;
end $$;

create or replace function public.library_report(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.library_require_reader();
  if not exists (select 1 from public.library_docs where id = p_id and status = 'approved' and show_in_library) then raise exception 'That document is not available.'; end if;
  insert into public.library_reports (doc_id, reporter_id, reason) values (p_id, auth.uid(), left(coalesce(nullif(btrim(p_reason), ''), 'Library document'), 200))
    on conflict (doc_id, reporter_id) do nothing;
end $$;

-- ---------- admin ----------
-- Pending (and reported) documents. No owner id, no email: the reviewer judges the document only.
create or replace function public.admin_library_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'type', d.doc_type, 'application', d.application, 'category', d.category, 'year', d.year::text,
      'outcome', d.outcome, 'interview', d.had_interview, 'notes', coalesce(d.notes, ''), 'text', d.redacted_text, 'status', d.status,
      'showInLibrary', d.show_in_library, 'trainAI', d.train_ai, 'createdAt', public.ms(d.created_at), 'warnings', d.pii_warnings,
      'reports', (select count(*) from public.library_reports r where r.doc_id = d.id)) order by d.created_at)
    from public.library_docs d
    where d.status = 'pending' or (d.status = 'approved' and exists (select 1 from public.library_reports r where r.doc_id = d.id))), '[]'::jsonb);
end $$;

create or replace function public.admin_library_decide(p_id uuid, p_to text, p_note text default '', p_text text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d public.library_docs; n text := btrim(coalesce(p_note, '')); t text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_to not in ('approved','changes','rejected','removed') then raise exception 'Unknown decision.'; end if;
  if p_to in ('changes','rejected') and char_length(n) < 5 then raise exception 'Add a short note for the contributor.'; end if;
  if t is not null and (char_length(t) < 50 or char_length(t) > 60000) then raise exception 'The edited text has the wrong length.'; end if;
  update public.library_docs set status = p_to, reviewer_note = nullif(n, ''), reviewed_at = now(),
      redacted_text = case when p_to = 'approved' and t is not null then t else redacted_text end
    where id = p_id returning * into d;
  if not found then raise exception 'Document not found.'; end if;
  if p_to in ('removed','approved') then delete from public.library_reports where doc_id = p_id; end if;
  perform public.adm_audit('Library ' || p_to, d.application, n);
end $$;

create or replace function public.admin_library_corpus_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object('total', (select count(*) from public.library_docs where status = 'approved' and train_ai and train_consent_at is not null),
    'byOutcome', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) n from public.library_docs
        where status = 'approved' and train_ai and train_consent_at is not null group by outcome) x), '{}'::jsonb));
end $$;

-- Consented documents only; every export is written to the audit log.
create or replace function public.admin_review_corpus_export() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'type', d.doc_type, 'category', d.category, 'application', d.application, 'year', d.year::text,
      'outcome', d.outcome, 'interview', d.had_interview, 'notes', coalesce(d.notes, ''), 'redacted_text', d.redacted_text, 'consent_at', d.train_consent_at) order by d.created_at), '[]'::jsonb)
    into r from public.library_docs d where d.status = 'approved' and d.train_ai and d.train_consent_at is not null;
  perform public.adm_audit('Exported AI training set', jsonb_array_length(r) || ' documents', '');
  return r;
end $$;

do $$ declare f text; begin
  foreach f in array array['library_list()','library_get(uuid)','library_mine()','library_submit(text,text,text,int,text,boolean,text,text,text,boolean,boolean,boolean)',
    'library_set_permission(uuid,text,boolean)','library_delete(uuid)','library_report(uuid,text)','admin_library_queue()','admin_library_decide(uuid,text,text,text)',
    'admin_library_corpus_stats()','admin_review_corpus_export()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
