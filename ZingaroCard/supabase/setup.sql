-- ZingaroCard: run once in your Supabase SQL Editor. No credentials belong in this file.
create table public.fn_templates (owner uuid primary key references auth.users(id), data jsonb not null);
create table public.fn_cards (id uuid primary key, owner uuid not null references auth.users(id), data jsonb not null, revision integer not null default 1, signed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check ((signed_at is null and not (data ? 'signature') and data->>'status'<>'Completed') or (signed_at is not null and data ? 'signature' and data->>'status'='Completed')));
create index on public.fn_cards(owner,updated_at desc);
create table public.fn_attachments (id uuid primary key, card_id uuid not null references public.fn_cards(id), owner uuid not null references auth.users(id), name text not null, mime text not null, size bigint not null, created_at timestamptz not null default now());
create index on public.fn_attachments(card_id,owner);
create table public.fn_audit (id uuid primary key default gen_random_uuid(), card_id uuid not null references public.fn_cards(id), owner uuid not null, event text not null, created_at timestamptz not null default now());
alter table public.fn_templates enable row level security;
alter table public.fn_cards enable row level security;
alter table public.fn_attachments enable row level security;
alter table public.fn_audit enable row level security;
revoke all on public.fn_templates,public.fn_cards,public.fn_attachments,public.fn_audit from anon;
grant select,insert,update on public.fn_templates,public.fn_cards to authenticated;
grant select,insert on public.fn_attachments to authenticated;
grant select on public.fn_audit to authenticated;
create policy own_templates on public.fn_templates for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy read_cards on public.fn_cards for select to authenticated using(owner=auth.uid());
create policy create_cards on public.fn_cards for insert to authenticated with check(owner=auth.uid() and signed_at is null);
create policy edit_cards on public.fn_cards for update to authenticated using(owner=auth.uid() and signed_at is null) with check(owner=auth.uid() and signed_at is null);
create policy read_attachments on public.fn_attachments for select to authenticated using(owner=auth.uid());
create policy create_attachments on public.fn_attachments for insert to authenticated with check(owner=auth.uid() and exists(select 1 from public.fn_cards c where c.id=card_id and c.owner=auth.uid() and c.signed_at is null));
create policy read_audit on public.fn_audit for select to authenticated using(owner=auth.uid());
create function public.fn_card_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and OLD.signed_at is not null then raise exception 'Signed version is locked'; end if;
 if TG_OP='UPDATE' and (NEW.owner<>OLD.owner or NEW.id<>OLD.id) then raise exception 'Ownership cannot change'; end if;
 NEW.updated_at=now();
 if TG_OP='UPDATE' then NEW.revision=OLD.revision+1; end if;
 return NEW;
end; $$;
create trigger card_guard before update on public.fn_cards for each row execute function public.fn_card_guard();
create function public.fn_card_audit() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.fn_audit(card_id,owner,event) values(NEW.id,NEW.owner,case when TG_OP='INSERT' then 'Job card created' when NEW.signed_at is not null then 'Customer sign-off captured; signed version locked' else 'Job details updated' end);return NEW;end; $$;
create trigger card_audit after insert or update on public.fn_cards for each row execute function public.fn_card_audit();
create function public.fn_attachment_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.fn_cards;
begin
 select * into c from public.fn_cards where id=NEW.card_id for update;
 if c.owner<>auth.uid() or NEW.owner<>auth.uid() or c.signed_at is not null then raise exception 'Card is not editable'; end if;
 update public.fn_cards set updated_at=now() where id=c.id;
 insert into public.fn_audit(card_id,owner,event) values(c.id,c.owner,'Attachment added: '||NEW.name);
 return NEW;
end; $$;
create trigger attachment_guard before insert on public.fn_attachments for each row execute function public.fn_attachment_guard();
create function public.fn_sign_card(p_id uuid,p_revision integer,p_name text,p_image text,p_consent boolean) returns public.fn_cards language plpgsql security definer set search_path='' as $$
declare c public.fn_cards; d jsonb; files jsonb; stamp timestamptz=now();
begin
 select * into c from public.fn_cards where id=p_id and owner=auth.uid() for update;
 if c.id is null then raise exception 'Card not found'; end if;
 if c.signed_at is not null or c.revision<>p_revision then raise exception 'Card changed; reload before signing'; end if;
 if p_consent is distinct from true or length(trim(p_name))=0 or length(p_name)>300 or length(p_image)>200000 or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' then raise exception 'Invalid signature'; end if;
 if encode(substring(decode(split_part(p_image,',',2),'base64') from 1 for 8),'hex')<>'89504e470d0a1a0a' then raise exception 'Invalid PNG'; end if;
 if length(trim(coalesce(c.data->>'work','')))=0 then raise exception 'Work completed is required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'mime',mime,'size',size) order by id),'[]'::jsonb) into files from public.fn_attachments where card_id=p_id and owner=auth.uid();
 d=c.data || jsonb_build_object('status','Completed','signedFiles',files,'signature',jsonb_build_object('name',trim(p_name),'image',p_image,'at',stamp,'consent',c.data->'template'->>'terms','recordedBy',auth.jwt()->>'email'));
 update public.fn_cards set data=d,signed_at=stamp where id=p_id returning * into c;
 return c;
end; $$;
revoke all on function public.fn_sign_card(uuid,integer,text,text,boolean) from public,anon;
grant execute on function public.fn_sign_card(uuid,integer,text,text,boolean) to authenticated;
revoke all on function public.fn_card_guard(),public.fn_card_audit(),public.fn_attachment_guard() from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('fieldnote','fieldnote',false,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','application/pdf']);
create policy fn_read_files on storage.objects for select to authenticated using(bucket_id='fieldnote' and (storage.foldername(name))[1]=auth.uid()::text);
create policy fn_add_files on storage.objects for insert to authenticated with check(bucket_id='fieldnote' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.fn_cards c where c.id::text=(storage.foldername(name))[2] and c.owner=auth.uid() and c.signed_at is null));
-- No update/delete policy: uploaded originals cannot be overwritten or removed by app users.
-- Auth: create staff accounts in Authentication > Users; public self-signup should be disabled.
-- Records are owner-scoped in this version. Shared team roles require an additional membership migration.
