import catalog from "./curriculum.json";
export const sectors = catalog.sectors;
const removedSubjects = new Set([
  "alman dili",
  "fransız dili",
  "ərəb dili",
  "fars dili",
  "gürcü dili",
]);
export const selectableSubject = (name: string) =>
  !removedSubjects.has(name.trim().toLocaleLowerCase("az"));
export function examSubjects(grade = "", goal = "") {
  const graduation = goal !== "Qəbul" ? catalog.graduation : [];
  const admission =
    grade !== "9" && goal !== "Buraxılış" ? catalog.admission : [];
  return [...new Set([...graduation, ...admission])];
}
