-- Pin search_path on the incident trigger function, like every other function.
alter function public.stamp_incident_resolved() set search_path = '';
