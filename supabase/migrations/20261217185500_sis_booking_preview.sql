-- Preview-only: records are constrained to the SIS organization and fixed QA ID.
create or replace function public.capture_sis_booking_preview(
  p_request_id text, p_company text, p_contact text, p_email text, p_service text, p_details text
) returns table (lead_id uuid, created boolean, notified boolean)
language plpgsql security definer set search_path = '' as $$
declare oid uuid; cid uuid; existing_id uuid; sent boolean;
begin
  if p_request_id is distinct from 'sis-booking-preview-pewters-preschool-v1'
     or p_company is distinct from 'Pewter''s Preschool Academy'
     or p_email is distinct from 'party-test@example.invalid'
     or p_service is null or p_service not in ('Splatter Paint Party', 'Paint Your Own Sign')
     or p_details is null or length(p_details) > 1512 then
    raise exception 'Invalid SIS preview request';
  end if;
  select id into strict oid from public.organizations where slug = 'sis-custom-creations';
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(oid::text || ':' || p_request_id, 0));
  select id, raw_payload @> '{"notification_sent":true}'::jsonb into existing_id, sent
    from public.organization_sis_leads where organization_id = oid and source_request_id = p_request_id;
  if found then
    return query select existing_id, false, sent; return;
  end if;
  insert into public.organization_sis_customers
    (organization_id, display_name, business_name, email, source_label, metadata)
    values (oid, p_company, p_company, p_email, 'SIS booking preview test', '{"test":true}'::jsonb)
    returning id into cid;
  insert into public.organization_sis_leads
    (organization_id, customer_id, offer, details, source_label, source_request_id, raw_payload)
    values (oid, cid, p_service, p_details, 'SIS booking preview test', p_request_id,
      pg_catalog.jsonb_build_object('test', true, 'contact_name', p_contact))
    returning id into existing_id;
  return query select existing_id, true, false;
end; $$;
create or replace function public.mark_sis_booking_preview_notified(p_request_id text)
returns void language sql security definer set search_path = '' as $$
  update public.organization_sis_leads lead
  set raw_payload = lead.raw_payload || '{"notification_sent":true}'::jsonb
  from public.organizations org
  where lead.organization_id = org.id and org.slug = 'sis-custom-creations'
    and p_request_id = 'sis-booking-preview-pewters-preschool-v1'
    and lead.source_request_id = p_request_id and lead.raw_payload @> '{"test":true}'::jsonb;
$$;
revoke execute on function public.capture_sis_booking_preview(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.capture_sis_booking_preview(text,text,text,text,text,text) to service_role;
revoke execute on function public.mark_sis_booking_preview_notified(text) from public, anon, authenticated;
grant execute on function public.mark_sis_booking_preview_notified(text) to service_role;
