CREATE TABLE "ServicePresentation" (
    "serviceId" TEXT NOT NULL,
    "links" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ServicePresentation_pkey" PRIMARY KEY ("serviceId"),
    CONSTRAINT "ServicePresentation_links_check" CHECK (
        jsonb_typeof("links") = 'array' AND jsonb_array_length("links") <= 3
    )
);

ALTER TABLE "ServicePresentation" ADD CONSTRAINT "ServicePresentation_serviceId_fkey"
FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
