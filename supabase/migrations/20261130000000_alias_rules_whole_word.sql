-- Pseudonym rules: short reserved/rude words only block a name when they are a whole word
-- (so Modupe, Dickson, Essex, Commodore are fine; Mod_7, Admin and Sex_Bot are not).
-- Longer, distinctive words still block anywhere in the name. Mirrors aliasCheck() in js/profile.js.
create or replace function public.alias_problem(p text)
returns text language plpgsql immutable set search_path = public as $$
declare
  a   text := btrim(coalesce(p, ''));
  low text := lower(btrim(coalesce(p, '')));
  toks text[] := regexp_split_to_array(lower(btrim(coalesce(p, ''))), '[._0-9]+');
  w   text;
begin
  if char_length(a) < 3  then return 'At least 3 characters.'; end if;
  if char_length(a) > 24 then return 'At most 24 characters.'; end if;
  if a ~ '@' or low ~ '[a-z0-9._%+-]+(at|\.)(gmail|yahoo|outlook|hotmail)' then return 'Don''t use an email address.'; end if;
  if low ~ '(https?|www\.|\.(com|ng|org|net|io|co)\y)' then return 'Don''t use a link.'; end if;
  if regexp_replace(a, '[._]', '', 'g') ~ '\d{7,}' then return 'Don''t use a phone number.'; end if;
  if a !~ '^[A-Za-z0-9_.]+$' then return 'Letters, numbers, underscore and dot only.'; end if;
  if a ~ '^[._]|[._]$' then return 'Start and end with a letter or number.'; end if;
  foreach w in array array['administrator','scholarsgram','moderator','anonymous'] loop
    if position(w in low) > 0 then return 'That name is reserved.'; end if;
  end loop;
  foreach w in array array['admin','mod','support','staff','official'] loop
    if w = any(toks) then return 'That name is reserved.'; end if;
  end loop;
  foreach w in array array['fuck','shit','bitch','bastard','asshole','pussy','cunt','slut','whore','wanker','porn'] loop
    if position(w in low) > 0 then return 'Please choose a different name.'; end if;
  end loop;
  foreach w in array array['dick','sex'] loop
    if w = any(toks) then return 'Please choose a different name.'; end if;
  end loop;
  return null;
end $$;
revoke all on function public.alias_problem(text) from public, anon, authenticated;
