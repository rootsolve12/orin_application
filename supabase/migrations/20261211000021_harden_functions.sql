-- Hardening: trigger functions are never meant to be called through the API, and
-- touch_updated_at gets a fixed search path.

alter function public.touch_updated_at() set search_path = '';

revoke execute on function
  public.add_circle_creator(),
  public.support_message_effects(),
  public.create_general_channel(),
  public.log_team_activity(),
  public.check_project_links(),
  public.check_task_assignee()
from public, anon, authenticated;
