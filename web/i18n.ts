import messages from "./translations.json";
import {
  days,
  date as bakuDate,
  time,
  availability as originalAvailability,
  trial as originalTrial,
  type Group,
} from "../shared/domain";

export type SiteLanguage = "az" | "ru" | "en";
const key = "haztap-site-language";
const saved = localStorage.getItem(key);
export let siteLanguage: SiteLanguage =
  saved === "ru" || saved === "en" ? saved : "az";
document.documentElement.lang = siteLanguage;

export function changeLanguage(language: SiteLanguage) {
  siteLanguage = language;
  localStorage.setItem(key, language);
  document.documentElement.lang = language;
}

export function gradeLabel(grade: number) {
  if (siteLanguage === "en") return "Grade " + grade;
  if (siteLanguage === "ru") return grade + "-й класс";
  return grade + (grade === 9 ? "-cu sinif" : "-ci sinif");
}

export function date(at: number) {
  if (siteLanguage === "az") return bakuDate(at);
  return new Intl.DateTimeFormat(
    siteLanguage === "en" ? "en-GB" : siteLanguage,
    {
      day: "numeric",
      month: "long",
      timeZone: "Asia/Baku",
    },
  ).format(at);
}
export const when = (at: number) => date(at) + ", " + time(at);
export const schedule = (g: Group) =>
  g.days
    .split(",")
    .map((day) => t(days[+day]))
    .join(", ");
export function trial(count: number) {
  if (siteLanguage === "az" || !count) return t(originalTrial(count));
  if (siteLanguage === "en")
    return count === 1 ? "1 free trial class" : count + " free trial classes";
  return count === 1
    ? "1 бесплатное пробное занятие"
    : count + " бесплатных пробных занятия";
}
export function availability(g: Group) {
  if (siteLanguage === "az" || g.stale || g.free <= 1)
    return t(originalAvailability(g));
  return siteLanguage === "en"
    ? g.free + " seats available"
    : "Свободных мест: " + g.free;
}
const dictionary: Record<string, string[]> = messages;
export function t(value: string | number | undefined) {
  const original = String(value ?? "");
  if (siteLanguage === "az") return original;
  const key = original.trim();
  const index = siteLanguage === "en" ? 0 : 1;
  const translated = dictionary[key]?.[index];
  if (translated !== undefined) return original.replace(key, () => translated);
  return original;
}
