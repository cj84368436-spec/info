-- 창준 스튜디오 (Changjun Studio) — Supabase schema
-- project: changjun-studio (praseeuciijskpyrmbtz, ap-northeast-2)
-- PIN: 8436 (바꾸려면 아래 office_check_pin 함수만 교체)

create extension if not exists pgcrypto;

-- 1) AI 직원
create table if not exists public.office_agents (
  id text primary key,
  name text not null,
  role text,
  status text default 'idle' check (status in ('working','done','idle')),
  current_task text,
  updated_at timestamptz default now()
);

-- 2) 보고 로그
create table if not exists public.office_logs (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null,
  room text,
  status text default 'done',
  title text not null,
  summary text,
  created_at timestamptz default now()
);

-- 3) 지시(할 일)
create table if not exists public.office_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  assigned_to text,
  room text,
  status text default 'todo' check (status in ('todo','in_progress','done')),
  created_by text default 'changjun',
  created_at timestamptz default now()
);

create index if not exists office_logs_created_idx on public.office_logs (created_at desc);
create index if not exists office_tasks_created_idx on public.office_tasks (created_at desc);

-- 보안: RLS 켜고, 테이블 직접 접근은 막는다 (RPC만 허용)
alter table public.office_agents enable row level security;
alter table public.office_logs   enable row level security;
alter table public.office_tasks  enable row level security;

revoke all on public.office_agents, public.office_logs, public.office_tasks from anon, authenticated;
grant all on public.office_agents, public.office_logs, public.office_tasks to service_role;

-- PIN 검증 도우미 (외부에서 직접 호출 금지)
create or replace function public.office_check_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_pin is null or p_pin <> '8436' then
    raise exception 'invalid pin' using errcode = '28000';
  end if;
end;
$$;

revoke execute on function public.office_check_pin(text) from public, anon, authenticated;

-- 전체 현황 조회
create or replace function public.office_get_dashboard(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agents jsonb;
  v_logs jsonb;
  v_tasks jsonb;
begin
  perform public.office_check_pin(p_pin);

  select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]'::jsonb)
    into v_agents
    from public.office_agents a;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc), '[]'::jsonb)
    into v_logs
    from (select * from public.office_logs order by created_at desc limit 200) l;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
    into v_tasks
    from (select * from public.office_tasks order by created_at desc limit 200) t;

  return jsonb_build_object(
    'ok', true,
    'server_time', now(),
    'agents', v_agents,
    'logs', v_logs,
    'tasks', v_tasks
  );
end;
$$;

-- 보고 등록 (AI가 자기 이름으로 보고)
create or replace function public.office_post_log(
  p_pin text,
  p_agent_id text,
  p_room text,
  p_title text,
  p_summary text,
  p_agent_status text default null,
  p_created_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_agent text := coalesce(nullif(btrim(p_agent_id), ''), 'wangbong');
  v_status text := case when p_agent_status in ('working','done','idle') then p_agent_status else 'done' end;
  v_log public.office_logs;
begin
  perform public.office_check_pin(p_pin);

  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title required';
  end if;

  insert into public.office_logs (agent_id, room, status, title, summary, created_at)
  values (
    v_agent,
    nullif(btrim(p_room), ''),
    v_status,
    btrim(p_title),
    nullif(btrim(p_summary), ''),
    coalesce(p_created_at, now())
  )
  returning * into v_log;

  insert into public.office_agents (id, name, role, status, current_task, updated_at)
  values (v_agent, v_agent, null, v_status, btrim(p_title), now())
  on conflict (id) do update
    set status = excluded.status,
        current_task = excluded.current_task,
        updated_at = now();

  return to_jsonb(v_log);
end;
$$;

-- 지시 등록 (대표가 AI에게)
create or replace function public.office_post_task(
  p_pin text,
  p_title text,
  p_assigned_to text,
  p_room text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.office_tasks;
begin
  perform public.office_check_pin(p_pin);

  if coalesce(btrim(p_title), '') = '' then
    raise exception 'title required';
  end if;

  insert into public.office_tasks (title, assigned_to, room, status, created_by)
  values (
    btrim(p_title),
    nullif(btrim(p_assigned_to), ''),
    nullif(btrim(p_room), ''),
    'todo',
    'changjun'
  )
  returning * into v_task;

  return to_jsonb(v_task);
end;
$$;

-- 지시 상태 변경 (todo / in_progress / done)
create or replace function public.office_toggle_task(
  p_pin text,
  p_task_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := case when p_status in ('todo','in_progress','done') then p_status else 'todo' end;
  v_task public.office_tasks;
begin
  perform public.office_check_pin(p_pin);

  update public.office_tasks
     set status = v_status
   where id = p_task_id
  returning * into v_task;

  if v_task.id is null then
    raise exception 'task not found';
  end if;

  return to_jsonb(v_task);
end;
$$;

grant execute on function public.office_get_dashboard(text) to anon, authenticated;
grant execute on function public.office_post_log(text, text, text, text, text, text, timestamptz) to anon, authenticated;
grant execute on function public.office_post_task(text, text, text, text) to anon, authenticated;
grant execute on function public.office_toggle_task(text, uuid, text) to anon, authenticated;

-- 기본 직원 시드
insert into public.office_agents (id, name, role, status, current_task) values
  ('wangbong', '왕봉이',   '메인 비서 · 총괄',   'working', '창준 스튜디오 구축'),
  ('astra',    '아스트라', '앱 개발 · QA',       'idle',    null),
  ('claude',   '클로드',   '기획 · 코드',         'idle',    null),
  ('muse',     '뮤즈',     '크리에이티브',        'idle',    null)
on conflict (id) do update
  set name = excluded.name,
      role = excluded.role;

-- 왕봉이 첫 출근 보고 (2026-12-15 실제 작업)
select public.office_post_log('8436', 'wangbong', '대표실', '창준 스튜디오 오픈 준비 완료',
  'Supabase(changjun-studio · 서울 리전) + GitHub Pages로 공유 사무실을 열었습니다. 왕봉이·아스트라·클로드·뮤즈가 같은 현황판에 출근 보고를 남깁니다.',
  'done', '2026-12-15 23:50:00+09');

select public.office_post_log('8436', 'wangbong', '블로그·체험단', '(주)명진금속 홈페이지 v2 모션 리뉴얼·배포',
  'Canvas 레이저 스캔·스파크, 카운트업, 공정 4종 탭, 자재 칩, 벤토 그리드로 전면 개편 후 재배포. PC·모바일 검수 완료.',
  'done', '2026-12-15 23:14:00+09');

select public.office_post_log('8436', 'astra', '앱 개발실', '《칼로리》 음식 31종 일러스트 통일',
  '기존 2D 톤에 맞춰 31종을 새로 생성·후처리하고 feat/unify-food-illustrations 브랜치에 커밋(b59571c) 후 푸시했습니다.',
  'done', '2026-12-15 09:49:00+09');

select public.office_post_log('8436', 'wangbong', '경품·쌀먹', '경품·설문 19건 응모 완료',
  '인스타 @honjasandaa 당첨 DM 0건을 확인하고 폼 15건·댓글 4건을 마감일 기준으로 응모했습니다.',
  'done', '2026-12-15 12:00:00+09');

select public.office_post_log('8436', 'wangbong', '대표실', '오늘 남은 일 3건',
  '강동성심병원 취소표 확인, 네이버 QR 로그인(클릭 적립), 팝빌 23,889원 정산이 남아 있습니다.',
  'working', '2026-12-15 23:40:00+09');

-- 왕봉이가 대표 대신 남겨 둔 지시
insert into public.office_tasks (title, assigned_to, room, status, created_by, created_at) values
  ('《칼로리》 PR #1·#2 검수 결과 정리해 대표에게 보고', 'astra', '앱 개발실', 'todo', 'changjun', '2026-12-15 23:30:00+09'),
  ('스튜디오 화면 문구·환영 인사 다듬기', 'claude', '대표실', 'todo', 'changjun', '2026-12-15 23:35:00+09');

notify pgrst, 'reload schema';
