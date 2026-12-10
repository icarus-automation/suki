-- kg items ordered by the piece: the owner's estimated grams per piece, and the pieces a line asks for.
-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "gramsPerPiece" INTEGER;

-- AlterTable
ALTER TABLE "OrderLine" ADD COLUMN     "orderedPieces" INTEGER;

-- Both are positive whole numbers when set (checked in lib/items/pieces.ts as well).
ALTER TABLE "Item" ADD CONSTRAINT "Item_gramsPerPiece_positive" CHECK ("gramsPerPiece" > 0);
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_orderedPieces_positive" CHECK ("orderedPieces" > 0);
