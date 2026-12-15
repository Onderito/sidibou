begin;
-- Review translations and prices with the kitchen before live service.
insert into kitchen.items(id, name_th, name_ar, price_satang) values
  ('a86b5e7a-18d1-4890-8d70-000000000001', 'สลัดตูนิเซีย', 'سلطة تونسية', 15000),
  ('a86b5e7a-18d1-4890-8d70-000000000002', 'บริกตูนิเซีย', 'بريك تونسي', 20000),
  ('a86b5e7a-18d1-4890-8d70-000000000003', 'บริกไก่', 'بريك بالدجاج', 20000),
  ('a86b5e7a-18d1-4890-8d70-000000000004', 'สลัดผักย่าง', 'سلطة مشوية', 24000),
  ('a86b5e7a-18d1-4890-8d70-000000000005', 'ทาจีนตูนิเซีย', 'طاجن تونسي', 12000),
  ('a86b5e7a-18d1-4890-8d70-000000000006', 'ถั่วขาวตุ๋นเนื้อ', 'فاصوليا باللحم', 32000),
  ('a86b5e7a-18d1-4890-8d70-000000000007', 'สตูถั่วลันเตา', 'يخنة البازلاء', 36000),
  ('a86b5e7a-18d1-4890-8d70-000000000008', 'พาสต้าตูนิเซีย', 'معكرونة تونسية', 38000),
  ('a86b5e7a-18d1-4890-8d70-000000000009', 'คูสคูส', 'كسكس', 48000),
  ('a86b5e7a-18d1-4890-8d70-000000000010', 'โมโลเคีย', 'ملوخية', 36000),
  ('a86b5e7a-18d1-4890-8d70-000000000011', 'เคฟตาจี', 'كفتاجي', 30000),
  ('a86b5e7a-18d1-4890-8d70-000000000012', 'แซนด์วิชไก่เสียบไม้', 'شطيرة شيش الدجاج', 30000),
  ('a86b5e7a-18d1-4890-8d70-000000000013', 'แซนด์วิชเนื้อวากิว', 'شطيرة لحم واغيو', 37000),
  ('a86b5e7a-18d1-4890-8d70-000000000014', 'แซนด์วิชเคฟตา', 'شطيرة كفتة', 35000),
  ('a86b5e7a-18d1-4890-8d70-000000000015', 'แซนด์วิชไส้กรอกเมอร์เกซ', 'شطيرة مرقاز', 35000),
  ('a86b5e7a-18d1-4890-8d70-000000000016', 'แซนด์วิชรวม', 'شطيرة مشكلة', 45000),
  ('a86b5e7a-18d1-4890-8d70-000000000017', 'ไก่เสียบไม้ย่าง', 'أسياخ دجاج', 36000),
  ('a86b5e7a-18d1-4890-8d70-000000000018', 'เนื้อวากิวเสียบไม้ย่าง', 'أسياخ لحم واغيو', 47000),
  ('a86b5e7a-18d1-4890-8d70-000000000019', 'ไส้กรอกเมอร์เกซย่าง', 'نقانق مرقاز مشوية', 45000),
  ('a86b5e7a-18d1-4890-8d70-000000000020', 'เคฟตาย่าง', 'كفتة مشوية', 45000),
  ('a86b5e7a-18d1-4890-8d70-000000000021', 'เนื้อย่างรวม', 'مشاوي مشكلة', 60000),
  ('a86b5e7a-18d1-4890-8d70-000000000022', 'ชาปาตีตูนิเซีย', 'شباتي تونسي', 35000),
  ('a86b5e7a-18d1-4890-8d70-000000000023', 'ฟริคาสซีตูนิเซีย', 'فريكاسي تونسي', 15000),
  ('a86b5e7a-18d1-4890-8d70-000000000024', 'เฟรนช์ฟรายส์โฮมเมด', 'بطاطس مقلية منزلية', 10000),
  ('a86b5e7a-18d1-4890-8d70-000000000025', 'ทีรามิสุนูเทลลา', 'تيراميسو بالنوتيلا', 15000),
  ('a86b5e7a-18d1-4890-8d70-000000000026', 'ทีรามิสุสเปคูลูส', 'تيراميسو بسكويت سبيكولوس', 15000),
  ('a86b5e7a-18d1-4890-8d70-000000000027', 'กาแฟ', 'قهوة', 6000),
  ('a86b5e7a-18d1-4890-8d70-000000000028', 'น้ำเปล่า', 'ماء', 4000),
  ('a86b5e7a-18d1-4890-8d70-000000000029', 'โค้ก', 'كوكا كولا', 7000),
  ('a86b5e7a-18d1-4890-8d70-000000000030', 'แฟนต้าส้ม', 'فانتا برتقال', 7000),
  ('a86b5e7a-18d1-4890-8d70-000000000031', 'สไปรท์', 'سبرايت', 7000)
on conflict (id) do nothing;

create or replace function public.menu_table(p_token uuid) returns text
language sql stable security definer set search_path = '' as $$
  select label from kitchen.dining_tables where active and qr_token = p_token;
$$;

create or replace function public.place_menu_order(p_token uuid, p_request uuid, p_cart jsonb, p_note text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  dining_id bigint;
  previous bigint;
  num bigint;
  normalized jsonb;
  note text := trim(coalesce(p_note,''));
begin
  select id into strict dining_id from kitchen.dining_tables where qr_token=p_token and active for update;
  select id into previous from kitchen.orders where table_id=dining_id and request_id=p_request;
  if length(note)>200 or jsonb_typeof(p_cart) is distinct from 'array' or jsonb_array_length(p_cart) not between 1 and 31 then
    raise exception 'invalid cart';
  end if;
  if previous is null then
    if (select count(*) from kitchen.print_jobs j join kitchen.orders o on o.id=j.order_id
        where o.table_id=dining_id and (j.ticket->>'created_at')::timestamptz > now()-interval '1 minute') >= 5 then
      raise exception 'too many orders';
    end if;
    if exists(select from jsonb_array_elements(p_cart) line left join kitchen.items i on i.id=(line->>'item_id')::uuid
      where i.available is not true or i.price_satang is distinct from (line->>'price')::int * 100) then
      raise exception 'menu changed';
    end if;
  elsif (select coalesce(ticket->>'note','') from kitchen.print_jobs where order_id=previous) <> note then
    raise exception 'different note';
  end if;
  select jsonb_agg(line - 'price' order by pos) into normalized
    from jsonb_array_elements(p_cart) with ordinality as data(line,pos);
  num := public.submit_kitchen_order(p_token,p_request,normalized);
  if previous is null then
    update kitchen.print_jobs set ticket=ticket || jsonb_build_object('note',note) where order_id=num;
  end if;
  return num;
end;
$$;
revoke all on function public.menu_table(uuid), public.place_menu_order(uuid,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.menu_table(uuid), public.place_menu_order(uuid,uuid,jsonb,text) to service_role;

commit;
