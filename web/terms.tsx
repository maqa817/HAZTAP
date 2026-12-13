import terms from "../shared/terms.json";
import { siteLanguage, t as tr } from "./i18n";

export function TermsText() {
  return (
    <div className="terms-text">
      <time dateTime={terms.version}>
        {siteLanguage === "az"
          ? terms.version.split("-").reverse().join(".")
          : new Date(terms.version).toLocaleDateString(siteLanguage, {
              dateStyle: "long",
              timeZone: "UTC",
            })}
      </time>
      {terms[siteLanguage].map(([heading, body]) => (
        <section key={heading}>
          <h3>{heading}</h3>
          <p>{body}</p>
        </section>
      ))}
    </div>
  );
}

export function TermsPage() {
  return (
    <article className="terms-page">
      <h1>{tr("İstifadə şərtləri")}</h1>
      <TermsText />
    </article>
  );
}
