-- Read-only traffic summary for the Supabase SQL Editor.
-- Average focused tabs is a rolling estimate from five complete UTC minutes.
-- Page loads include refreshes. A tab is not a unique visitor.
-- Daily duration includes only reported foreground seconds, booked on receipt.
with clock as (
  select date_trunc('minute', now() at time zone 'UTC') as cutoff
), recent as (
  select day, event, count, cutoff,
    case when event ~ '^focus:[0-9]{4}$'
      then day + make_time(substr(event,7,2)::int,substr(event,9,2)::int,0)
    end as minute_start
  from metrics cross join clock
  where day >= cutoff::date-29 and (event='page_view' or event like 'focus:%')
), activity as (
  select round(coalesce(sum(count) filter (
    where minute_start >= cutoff-interval '5 minutes' and minute_start < cutoff
  ),0)/300.0,2) as avg_focused_tabs_last_5_min
  from recent
), summary as (
  select day, sum(count) filter(where event='page_view') as page_loads,
    sum(count) filter(where minute_start is not null) as seconds
  from recent group by day
)
select day as utc_day,
  case when day=cutoff::date then avg_focused_tabs_last_5_min end as recent_focused_tabs,
  page_loads, round(seconds/60.0,1) as total_focused_minutes,
  round(seconds::numeric/nullif(page_loads,0),1) as seconds_per_load
from summary cross join activity cross join clock order by day desc;
