CREATE TABLE "UserServiceOrganization" (
    "userId" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserServiceOrganization_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "UserServiceOrganization_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "UserServiceOrganization_data_check" CHECK (
        jsonb_typeof("data") = 'object'
        AND jsonb_typeof("data"->'groups') IS NOT DISTINCT FROM 'array'
        AND jsonb_typeof("data"->'order') IS NOT DISTINCT FROM 'array'
        AND jsonb_typeof("data"->'preferences') IS NOT DISTINCT FROM 'object'
    ),
    CONSTRAINT "UserServiceOrganization_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
