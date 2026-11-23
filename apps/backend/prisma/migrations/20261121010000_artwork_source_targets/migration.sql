-- Repository artwork is versioned independently from administrator overrides.
ALTER TABLE "ArtworkChoice" DROP CONSTRAINT "ArtworkChoice_target_check";
ALTER TABLE "ArtworkChoice" ADD CONSTRAINT "ArtworkChoice_target_check"
  CHECK ("targetKind" IN ('CATEGORY', 'EGG', 'PROFILE', 'SERVICE', 'EGG_SOURCE', 'PROFILE_SOURCE'));
