import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formToObject, runAction, type ActionResult } from "@/lib/action-result";
import { LIMITS } from "@/lib/constants";
import { isDay } from "@/lib/dates";

// Zod pieces for FormData (every value arrives as a string, an empty field as "") and the action wrapper.

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim() : v);

export const requiredText = (max: number = LIMITS.title, label = "This") =>
  z.preprocess(blankToNull, z.string({ error: `${label} is required.` }).max(max, `${label} is too long.`));
export const optionalText = (max: number = LIMITS.text) => z.preprocess(blankToNull, z.string().max(max).nullable()).default(null);
export const id = z.string().min(1).max(64);
export const optionalId = z.preprocess(blankToNull, z.string().max(64).nullable()).default(null);
export const requiredDay = z.preprocess(blankToNull, z.string({ error: "Pick a date." }).refine(isDay, "Pick a valid date."));
export const optionalDay = z.preprocess(blankToNull, z.string().refine(isDay, "Pick a valid date.").nullable()).default(null);
export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** The action skeleton for forms: FormData → zod → run → refresh every screen (they all read live data). */
export async function formAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  form: FormData,
  run: (data: z.infer<S>) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const result = await runAction(name, schema, formToObject(form), run);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
