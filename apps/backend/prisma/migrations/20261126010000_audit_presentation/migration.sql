ALTER TABLE "AdminAuditLog" ADD COLUMN "actorSnapshot" JSONB, ADD COLUMN "targetSnapshot" JSONB;

CREATE TABLE "AuditSettings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "retentionDays" INTEGER,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AuditSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuditSettings_singleton_check" CHECK ("id" = 1),
  CONSTRAINT "AuditSettings_days_check" CHECK ("retentionDays" IS NULL OR "retentionDays" IN (30, 90, 180, 365))
);

-- Apply the same protection to every producer, including plugin lifecycle code.
CREATE FUNCTION tyravex_audit_redact(value JSONB, depth INTEGER DEFAULT 0) RETURNS JSONB
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE result JSONB; pair RECORD;
BEGIN
  IF depth > 20 THEN RETURN '"[REDACTED]"'::JSONB; END IF;
  IF jsonb_typeof(value) = 'object' THEN
    result := '{}'::JSONB;
    FOR pair IN SELECT * FROM jsonb_each(value) LOOP
      result := result || jsonb_build_object(pair.key,
        CASE WHEN pair.key ~* '(password|passwd|secret|token|api.?key|access.?key|authorization|cookie|credential|private.?key|connection.?string|mongo.?uri|database.?url|environment.?values|file.?content)'
          THEN '"[REDACTED]"'::JSONB ELSE tyravex_audit_redact(pair.value, depth + 1) END);
    END LOOP;
    RETURN result;
  ELSIF jsonb_typeof(value) = 'array' THEN
    SELECT COALESCE(jsonb_agg(tyravex_audit_redact(item, depth + 1)), '[]'::JSONB)
      INTO result FROM jsonb_array_elements(value) AS items(item);
    RETURN result;
  ELSIF jsonb_typeof(value) = 'string' AND (value #>> '{}') ~* '(://[^/[:space:]]+@|[?&](token|key|api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|signature|authorization)=|-----BEGIN .*PRIVATE KEY|^Bearer[[:space:]])' THEN
    RETURN '"[REDACTED]"'::JSONB;
  END IF;
  RETURN value;
END $$;

CREATE FUNCTION tyravex_audit_capture() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE display_name TEXT; actor_name TEXT;
BEGIN
  NEW.metadata := tyravex_audit_redact(NEW.metadata);
  IF NEW."actorId" IS NOT NULL THEN
    SELECT username INTO actor_name FROM "User" WHERE id = NEW."actorId";
    NEW."actorSnapshot" := jsonb_build_object('id', NEW."actorId", 'username', actor_name, 'usernameSearch', lower(actor_name));
  END IF;
  CASE upper(NEW."targetType")
    WHEN 'USER' THEN
      SELECT username INTO display_name FROM "User" WHERE id =
        CASE WHEN NEW."targetId" ~ '^[1-9][0-9]{0,9}$' THEN
          CASE WHEN NEW."targetId"::BIGINT <= 2147483647 THEN NEW."targetId"::INTEGER END
        END;
    WHEN 'ROLE' THEN SELECT name INTO display_name FROM "Role" WHERE id = NEW."targetId";
    WHEN 'SERVICE' THEN SELECT name INTO display_name FROM "Service" WHERE id = NEW."targetId";
    WHEN 'NODE' THEN SELECT name INTO display_name FROM "Node" WHERE id = NEW."targetId";
    WHEN 'REGION' THEN SELECT name INTO display_name FROM "Region" WHERE id = NEW."targetId";
    WHEN 'LOCATION' THEN SELECT name INTO display_name FROM "Location" WHERE id = NEW."targetId";
    WHEN 'EGG' THEN SELECT name INTO display_name FROM "Egg" WHERE id = NEW."targetId";
    WHEN 'EGG_TAG' THEN SELECT name INTO display_name FROM "EggTag" WHERE id = NEW."targetId";
    WHEN 'EGG_REPOSITORY' THEN SELECT name INTO display_name FROM "EggRepository" WHERE id = NEW."targetId";
    WHEN 'ARTWORK_ASSET' THEN SELECT name INTO display_name FROM "ArtworkAsset" WHERE id = NEW."targetId";
    WHEN 'ARTWORK_CHOICE' THEN SELECT name INTO display_name FROM "ArtworkChoice" WHERE id = NEW."targetId";
    WHEN 'PANEL_THEME' THEN SELECT name INTO display_name FROM "PanelTheme" WHERE id = NEW."targetId";
    WHEN 'DOMAIN' THEN SELECT hostname INTO display_name FROM "DomainZone" WHERE id = NEW."targetId";
    ELSE display_name := NULL;
  END CASE;
  display_name := COALESCE(display_name, NEW.metadata->>'name', NEW.metadata->>'username');
  IF display_name IS NOT NULL THEN NEW."targetSnapshot" := jsonb_build_object('name', left(display_name, 256), 'nameSearch', lower(left(display_name, 256))); END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "AdminAuditLog_capture" BEFORE INSERT ON "AdminAuditLog"
FOR EACH ROW EXECUTE FUNCTION tyravex_audit_capture();
