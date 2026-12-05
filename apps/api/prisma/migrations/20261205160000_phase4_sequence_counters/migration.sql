-- CreateTable
CREATE TABLE "sequence_counters" (
    "id" UUID NOT NULL,
    "scope" VARCHAR(80) NOT NULL,
    "current_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sequence_counters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sequence_counters_scope_key" ON "sequence_counters"("scope");

