import terms from "../shared/terms.json" with { type: "json" };
import { fail } from "./service.mjs";

export function requireTerms(version) {
  if (version !== terms.version)
    fail("Qeydiyyat üçün istifadə şərtlərini qəbul et.");
}
