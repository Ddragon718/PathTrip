-- Existing and newly added stops have NULL position and follow ordered stops by id.
ALTER TABLE "places" ADD COLUMN "position" INTEGER;
ALTER TYPE "OptimizationType" ADD VALUE 'MANUAL';
