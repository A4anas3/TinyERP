import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { sections } from "./showcaseSections";
import { Feedback, PersonCard } from "./Showcase";
import { useShowcase } from "./showcaseApi";

export default function ShowcaseDirectory({ kind }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const query = useShowcase(kind);
  const { title, subtitle, empty } = sections[kind];
  return (
    <main className="min-h-dvh bg-background px-4 py-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <button type="button" className="flex min-h-11 items-center gap-2 text-primary dark:text-cyan-300"
          onClick={() => state?.fromPipit ? navigate(-1) : navigate("/")}>
          <ArrowLeft size={18} aria-hidden="true" /> Back
        </button>
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold text-primary dark:text-emerald-300">{title}</h1>
          {subtitle && <p className="text-muted-foreground dark:text-cyan-300"><em>{subtitle}</em></p>}
        </header>
        <Feedback query={query} circles empty={!query.data?.length && empty} />
        {query.data?.map(person => <PersonCard key={person.id} person={person} />)}
      </div>
    </main>
  );
}
