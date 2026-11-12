-- The composer allows 200-character titles and 5000-character posts; match it.
alter table public.community_posts drop constraint if exists community_posts_title_check;
alter table public.community_posts add constraint community_posts_title_check check (char_length(title) between 3 and 200);
alter table public.community_posts drop constraint if exists community_posts_body_check;
alter table public.community_posts add constraint community_posts_body_check check (char_length(body) between 1 and 5000);
