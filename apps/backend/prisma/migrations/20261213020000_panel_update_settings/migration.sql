-- Extend configuration without changing existing settings or enabling installation.
ALTER TABLE "SystemConfiguration" DROP CONSTRAINT "SystemConfiguration_section_check";
ALTER TABLE "SystemConfiguration" ADD CONSTRAINT "SystemConfiguration_section_check"
CHECK ("section" IN ('maintenance','security','mail','backups','alerts','operations','resources','updates'));
