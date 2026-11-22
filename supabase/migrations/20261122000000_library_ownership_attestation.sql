-- Library: the contributor must confirm the document is their own, or that they have permission to share it.
-- Required by the server, not only the form. The date of the confirmation is stored with the document.
-- Older documents (submitted before this change) have no confirmation date.

alter table public.library_docs add column if not exists ownership_attested_at timestamptz;

drop function if exists public.library_submit(text, text, text, int, text, boolean, text, text, text, boolean, boolean, boolean);

create or replace function public.library_submit(p_type text, p_application text, p_category text, p_year int, p_outcome text, p_interview boolean,
  p_notes text, p_text text, p_file_name text, p_redacted boolean, p_show boolean, p_train boolean, p_own boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare t text := btrim(coalesce(p_text, '')); app text := btrim(coalesce(p_application, '')); new_id uuid;
begin
  perform public.library_require_reader();
  if not coalesce(p_own, false) then raise exception 'Please confirm this is your own work, or that you have permission to share it.'; end if;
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
      show_in_library, show_consent_at, train_ai, train_consent_at, self_redacted_at, ownership_attested_at, pii_warnings)
    values (auth.uid(), p_type, app, left(coalesce(nullif(btrim(p_category), ''), 'general'), 30), p_year, p_outcome, coalesce(p_interview, false), nullif(btrim(coalesce(p_notes, '')), ''), t, left(p_file_name, 120),
      coalesce(p_show, false), case when p_show then now() end, coalesce(p_train, false), case when p_train then now() end, now(), now(), public.library_pii_count(t))
    returning library_docs.id into new_id;
  return new_id;
end $$;
revoke all on function public.library_submit(text, text, text, int, text, boolean, text, text, text, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.library_submit(text, text, text, int, text, boolean, text, text, text, boolean, boolean, boolean, boolean) to authenticated;
