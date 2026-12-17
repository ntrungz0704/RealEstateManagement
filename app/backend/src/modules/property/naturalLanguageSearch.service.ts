import { eq } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import { propertyTypeConfigs } from "../../core/db/schema.js";
import { parseNaturalLanguageQuery } from "./naturalLanguageSearch.parser.js";
import type { NaturalLanguageParseResult } from "./naturalLanguageSearch.types.js";

export class NaturalLanguageSearchService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  async parseQuery(query: string): Promise<NaturalLanguageParseResult> {
    const activeTypes = await this.db
      .select({
        code: propertyTypeConfigs.code,
        displayName: propertyTypeConfigs.displayName,
      })
      .from(propertyTypeConfigs)
      .where(eq(propertyTypeConfigs.isActive, true));

    return parseNaturalLanguageQuery(query, activeTypes);
  }
}
