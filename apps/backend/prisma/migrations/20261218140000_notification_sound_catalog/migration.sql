-- Additive sound catalogue extension for personal, administrative and service preferences.
-- Existing values and unrelated preference checks remain unchanged.
CREATE FUNCTION tyravex_notification_sound_valid(input jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
BEGIN
 IF jsonb_typeof(input) IS DISTINCT FROM 'object' OR input - ARRAY['tone','volume'] <> '{}'::jsonb THEN RETURN FALSE; END IF;
 IF input ? 'tone' THEN
  IF jsonb_typeof(input->'tone') IS DISTINCT FROM 'string' OR NOT (input->>'tone')=ANY(ARRAY['soft','chime','pulse','ping','bell','sparkle','digital','droplet','marimba']) THEN RETURN FALSE; END IF;
 END IF;
 IF input ? 'volume' THEN
  IF jsonb_typeof(input->'volume') IS DISTINCT FROM 'number' THEN RETURN FALSE; END IF;
  IF NOT (input->>'volume')::numeric BETWEEN 0 AND 100 OR mod((input->>'volume')::numeric,1) <> 0 THEN RETURN FALSE; END IF;
 END IF;
 RETURN TRUE;
END $$;
ALTER TABLE "NotificationPreference" DROP CONSTRAINT "NotificationPreference_value_check";
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_value_check" CHECK (
  jsonb_typeof("value")='object'
  AND "value" - ARRAY['showSuccess','categories','channels','severities','hideContent','hideServiceName','hideTechnicalDetails','categoryOverrides','sound','quietHours']='{}'::jsonb
  AND (NOT "value" ? 'showSuccess' OR jsonb_typeof("value"->'showSuccess')='boolean')
  AND (NOT "value" ? 'hideContent' OR jsonb_typeof("value"->'hideContent')='boolean')
  AND (NOT "value" ? 'categories' OR (jsonb_typeof("value"->'categories')='object' AND ("value"->'categories') - ARRAY['ACCOUNT','SERVICE','INFRASTRUCTURE','BACKUP','UPDATE','SECURITY','PLUGIN','GENERAL']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.categories.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'channels' OR (jsonb_typeof("value"->'channels')='object' AND ("value"->'channels') - ARRAY['panel','toast','email','discord','sound']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.channels.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'severities' OR (jsonb_typeof("value"->'severities')='object' AND ("value"->'severities') - ARRAY['info','success','warning','error','critical']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.severities.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'sound' OR tyravex_notification_sound_valid("value"->'sound'))
  AND (NOT "value" ? 'quietHours' OR (
    jsonb_typeof("value"->'quietHours')='object' AND ("value"->'quietHours') - ARRAY['enabled','start','end','days','timeZone']='{}'::jsonb
    AND (NOT ("value"->'quietHours') ? 'enabled' OR jsonb_typeof("value"->'quietHours'->'enabled')='boolean')
    AND (NOT ("value"->'quietHours') ? 'start' OR COALESCE("value"->'quietHours'->>'start','') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    AND (NOT ("value"->'quietHours') ? 'end' OR COALESCE("value"->'quietHours'->>'end','') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    AND (NOT ("value"->'quietHours') ? 'timeZone' OR (jsonb_typeof("value"->'quietHours'->'timeZone')='string' AND length("value"->'quietHours'->>'timeZone') BETWEEN 1 AND 100))
    AND (NOT ("value"->'quietHours') ? 'days' OR (jsonb_typeof("value"->'quietHours'->'days')='array' AND jsonb_array_length("value"->'quietHours'->'days') BETWEEN 1 AND 7 AND NOT jsonb_path_exists("value", '$.quietHours.days[*] ? (@.type() != "number" || (@ != 1 && @ != 2 && @ != 3 && @ != 4 && @ != 5 && @ != 6 && @ != 7))')))
  ))
  AND (NOT "value" ? 'hideServiceName' OR jsonb_typeof("value"->'hideServiceName')='boolean')
  AND (NOT "value" ? 'hideTechnicalDetails' OR jsonb_typeof("value"->'hideTechnicalDetails')='boolean')
  AND (NOT "value" ? 'categoryOverrides' OR tyravex_notification_category_overrides_valid("value"->'categoryOverrides'))
);
