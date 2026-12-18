export const TABLES: ReadonlyArray<{ name: string; sql: string }>;
export const COLUMNS: ReadonlyArray<{ table: string; column: string; ddl: string }>;
export function applySchema(db: unknown): Promise<void>;
