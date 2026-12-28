import "server-only";
import { UserError } from "@/lib/auth";

type DbError = { message: string; code?: string; details?: string | null };
type Result = { data: unknown; error: DbError | null };

const CONSTRAINTS: [RegExp, string][] = [
  [/employees_number_key/, "That employee ID is already in use."],
  [/employees_email_key/, "That email is already used by another employee."],
  [/projects_code_key/, "That project ID is already in use."],
  [/holidays_key/, "There is already a holiday on that date."],
  [/_name_key/, "That name is already in the list."],
];

/** Turns a database error into something a person can act on. */
export function explain(error: DbError): string {
  if (error.code === "P0001") return error.message; // raised on purpose in SQL
  const text = `${error.message} ${error.details ?? ""}`;
  if (error.code === "23505") {
    return CONSTRAINTS.find(([re]) => re.test(text))?.[1] ?? "That record already exists.";
  }
  if (error.code === "23503") return "This is still in use, so it can't be removed.";
  if (error.code === "23514") return "One of the values isn't allowed. Check the dates and required fields.";
  if (error.code === "42501") return "You don't have permission to do this.";
  if (error.code === "22P02" || error.code === "22007" || error.code === "22008") {
    return "One of the values has the wrong format.";
  }
  console.error("Database error", error.code, error.message);
  return "Something went wrong while saving. Try again.";
}

export async function run<T = unknown>(query: PromiseLike<Result>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new UserError(explain(error));
  return data as T;
}

/** Reads every row, in pages, because the API returns at most 1,000 at a time. */
export async function all<T>(
  page: (from: number, to: number) => PromiseLike<Result>,
): Promise<T[]> {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const batch = await run<T[]>(page(from, from + size - 1));
    rows.push(...batch);
    if (batch.length < size) return rows;
  }
}
