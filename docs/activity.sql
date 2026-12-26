-- Run in Supabase SQL Editor. Read-only. Each row is a UTC date.
-- A player is a stored profile, not necessarily a unique human.
-- Opening Daily creates an attempt. Active play requires a guess or extra clue.
-- NULL site totals mean no counter was recorded. Shares count actions, not deliveries.
with days as (
 select (now() at time zone 'UTC')::date - n as day from generate_series(0,29) n
), games as (
 select a.*, coalesce(json_array_length((a.run::json)->'cleared'),0) as cleared,
        a.misses > 0 or a.extras > 0 or a.finished or
        coalesce(json_array_length((a.run::json)->'cleared'),0)>0 as played
 from game_attempts a where a.date >= (select min(day)-1 from days)
), players as (
 select distinct date, "user" from games where played
), retention as (
 select p.date, count(*) as players, count(y."user") as also_played_yesterday
 from players p left join players y on y."user"=p."user" and y.date=p.date-1
 group by p.date
), totals as (
 select date, count(*) as opened, count(*) filter(where played) as played,
 count(*) filter (where finished) as finished,
 count(*) filter (where finished and (case when run is null then misses<5 else cleared=3 end)) as wins,
 sum(misses + cleared + case when run is null and finished and misses<5 then 1 else 0 end) as guesses,
 sum(extras) as hints, round(avg(score) filter(where finished and mode='daily')) as avg_daily_score,
 count(*) filter(where mode='daily' and played) as daily_played,
 count(*) filter(where cleared>=1) as easy_passed,
 count(*) filter(where cleared>=2) as medium_passed,
 count(*) filter(where cleared=3) as hard_passed,
 count(*) filter(where mode='practice' and played) as mixed_practice,
 count(*) filter(where mode like 'topic:%' and played) as category_played
 from games group by date
), categories as (
 select date, json_object_agg(topic,n) as by_category from (
 select date, (array['World Events','Technology','Sports','Movies','Music','Science','Economy','Pop Culture'])[split_part(mode,':',2)::int+1] as topic, count(*) n
 from games where played and mode like 'topic:%' group by 1,2
 ) x group by date
)
select d.day, v.count as page_loads, s.count as share_actions,
 coalesce(r.players,0) as active_profiles, r.also_played_yesterday,
 t.opened, t.played, t.finished, t.wins, t.guesses, t.hints,
 t.daily_played,t.easy_passed,t.medium_passed,t.hard_passed,t.avg_daily_score,
 t.mixed_practice,t.category_played,c.by_category
from days d
left join metrics v on v.day=d.day and v.event='page_view'
left join metrics s on s.day=d.day and s.event='share_action'
left join totals t on t.date=d.day
left join categories c on c.date=d.day
left join retention r on r.date=d.day
order by d.day desc;
