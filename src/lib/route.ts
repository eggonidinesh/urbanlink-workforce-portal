import "server-only";
import { UserError } from "@/lib/auth";

/** Gives a readable answer when a download fails. */
export async function respond(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof UserError) return new Response(error.message, { status: 403 });
    console.error(error);
    return new Response("The file could not be created. Go back and try again.", { status: 500 });
  }
}
