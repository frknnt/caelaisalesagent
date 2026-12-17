-- "Kuruldu" means the widget really loaded on the customer's site.
--
-- The setup wizard used to let an owner declare the assistant installed with
-- a button. Now the first widget session of a site (a bootstrap accepted from
-- one of the site's allowed hosts) marks its setup installed, and the manual
-- declaration is withdrawn from the browser. Later sessions change nothing.

create function private.mark_setup_installed_on_first_load()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.assistant_setups
    set status = 'installed', installed_at = new.created_at, updated_at = now()
    where site_id = new.site_id and status = 'draft';
  return null;
end;
$$;
revoke all on function private.mark_setup_installed_on_first_load() from public, anon, authenticated;

create trigger widget_sessions_mark_setup_installed
  after insert on public.widget_sessions
  for each row execute function private.mark_setup_installed_on_first_load();

revoke execute on function public.mark_assistant_installed(uuid) from authenticated;
