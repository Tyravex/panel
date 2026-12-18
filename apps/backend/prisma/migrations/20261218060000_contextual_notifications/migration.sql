-- Extend severity without reclassifying or deleting existing events.
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_severity_check";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_severity_check" CHECK ("severity" IN ('info','success','warning','error','critical'));
CREATE INDEX "Notification_userId_read_audience_severity_idx" ON "Notification"("userId","read","audience","severity");

-- Extend only the preference JSON contract. Existing choices and event history remain intact.
ALTER TABLE "NotificationPreference" DROP CONSTRAINT "NotificationPreference_value_check";
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_value_check" CHECK (
  jsonb_typeof("value")='object'
  AND "value" - ARRAY['showSuccess','categories','channels','severities','hideContent','sound','quietHours']='{}'::jsonb
  AND (NOT "value" ? 'showSuccess' OR jsonb_typeof("value"->'showSuccess')='boolean')
  AND (NOT "value" ? 'hideContent' OR jsonb_typeof("value"->'hideContent')='boolean')
  AND (NOT "value" ? 'categories' OR (jsonb_typeof("value"->'categories')='object' AND ("value"->'categories') - ARRAY['ACCOUNT','SERVICE','INFRASTRUCTURE','BACKUP','UPDATE','SECURITY','PLUGIN','GENERAL']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.categories.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'channels' OR (jsonb_typeof("value"->'channels')='object' AND ("value"->'channels') - ARRAY['panel','toast','email','discord','sound']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.channels.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'severities' OR (jsonb_typeof("value"->'severities')='object' AND ("value"->'severities') - ARRAY['info','success','warning','error','critical']='{}'::jsonb AND NOT jsonb_path_exists("value", '$.severities.* ? (@.type() != "boolean")')))
  AND (NOT "value" ? 'sound' OR (
    jsonb_typeof("value"->'sound')='object' AND ("value"->'sound') - ARRAY['tone','volume']='{}'::jsonb
    AND (NOT ("value"->'sound') ? 'tone' OR COALESCE("value"->'sound'->>'tone','') IN ('soft','chime','pulse'))
    AND (NOT ("value"->'sound') ? 'volume' OR (jsonb_typeof("value"->'sound'->'volume')='number' AND ("value"->'sound'->>'volume')::numeric BETWEEN 0 AND 100 AND mod(("value"->'sound'->>'volume')::numeric,1)=0))
  ))
  AND (NOT "value" ? 'quietHours' OR (
    jsonb_typeof("value"->'quietHours')='object' AND ("value"->'quietHours') - ARRAY['enabled','start','end','days','timeZone']='{}'::jsonb
    AND (NOT ("value"->'quietHours') ? 'enabled' OR jsonb_typeof("value"->'quietHours'->'enabled')='boolean')
    AND (NOT ("value"->'quietHours') ? 'start' OR COALESCE("value"->'quietHours'->>'start','') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    AND (NOT ("value"->'quietHours') ? 'end' OR COALESCE("value"->'quietHours'->>'end','') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    AND (NOT ("value"->'quietHours') ? 'timeZone' OR (jsonb_typeof("value"->'quietHours'->'timeZone')='string' AND length("value"->'quietHours'->>'timeZone') BETWEEN 1 AND 100))
    AND (NOT ("value"->'quietHours') ? 'days' OR (jsonb_typeof("value"->'quietHours'->'days')='array' AND jsonb_array_length("value"->'quietHours'->'days') BETWEEN 1 AND 7 AND NOT jsonb_path_exists("value", '$.quietHours.days[*] ? (@.type() != "number" || (@ != 1 && @ != 2 && @ != 3 && @ != 4 && @ != 5 && @ != 6 && @ != 7))')))
  ))
);
