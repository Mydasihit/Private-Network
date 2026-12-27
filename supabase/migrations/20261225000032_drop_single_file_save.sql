-- The one-file version, kept through migration 31 so the app that was live at the time went on working.
drop function public.save_campaign_content(uuid, text, text, text, text, text, boolean);
