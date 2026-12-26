import { sections } from "./showcaseSections";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, CreditCard, Megaphone, Trophy, Users } from "lucide-react";
import { ContributeForm } from "./ContributeForm";
import { StoryForm } from "./StoryForm";
import { useShowcase, webUrl } from "./showcaseApi";

const card = "rounded-xl border border-sky-border bg-card p-3 text-sm break-words";
const heading = "flex items-center gap-2 text-sm font-semibold";
const note = "text-sm leading-relaxed text-muted-foreground dark:text-cyan-300";

export function Feedback({ query, empty, circles }) {
  if (query.isPending && circles) return <Circles />;
  if (query.isPending) return <p role="status" className={note}>Loading…</p>;
  if (query.isError) return (
    <p role="alert" className={note}>
      {query.error.response?.status === 404 ? "Unavailable." : "Couldn’t load this right now."}{" "}
      <button type="button" className="underline" onClick={() => query.refetch()}>Retry</button>
    </p>
  );
  return empty ? <p className={note}>{empty}</p> : null;
}

function ExternalLink({ url, label, icon = ArrowUpRight }) {
  const Icon = icon;
  const href = webUrl(url);
  return href && (
    <a className="flex min-h-11 items-center gap-2 break-all text-sm font-medium text-primary hover:underline"
      href={href} target="_blank" rel="noopener noreferrer">
      <Icon size={16} className="shrink-0" aria-hidden="true" />{label}
    </a>
  );
}

export function AdsPanel() {
  const query = useShowcase("config");
  const links = query.data?.filter(({ key, url }) =>
    (key === "ads" || key.startsWith("ads-")) && webUrl(url)
  );
  return (
    <section className={card}>
      <h3 className={heading}>Ads</h3>
      <Feedback query={query} empty={!links?.length && "No ads right now."} />
      {links?.map(({ key, url, label, icon }) => (
        <ExternalLink key={key} url={url} label={label}
          icon={icon === "megaphone" ? Megaphone : icon === "credit-card" ? CreditCard : ArrowUpRight} />
      ))}
    </section>
  );
}

function Circles() {
  return (
    <div role="status" aria-label="Loading profiles" className="grid grid-cols-3 py-2">
      {[0, 1, 2].map(i => (
        <span key={i} className="mx-auto size-16 rounded-full bg-cyan-500/25 blur-sm motion-safe:animate-pulse" />
      ))}
    </div>
  );
}

function Portrait({ person }) {
  const photo = webUrl(person.photo_url);
  const [failed, setFailed] = useState(null);
  return (
    <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-xl font-semibold text-primary ring-2 ring-emerald-500 ring-offset-2 ring-offset-card dark:text-emerald-300">
      {photo && failed !== photo ? (
        <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(photo)}
          className="size-full object-cover" />
      ) : person.name.slice(0, 1)}
    </span>
  );
}

export function PersonCard({ person, portrait = true }) {
  return (
    <article className={card + " space-y-3"}>
      <div className="flex items-center gap-4">
        {portrait && <Portrait person={person} />}
        <div className="min-w-0">
          <h3 className="font-semibold text-primary dark:text-emerald-300">{person.name}</h3>
          <p className={note}>{person.role || [person.board, person.entry].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <p className="whitespace-pre-wrap leading-relaxed dark:text-cyan-200">{person.bio || person.quote || person.story}</p>
      {Object.entries(person.links || {}).map(([label, url]) => (
        <ExternalLink key={label} label={label} url={url} />
      ))}
    </article>
  );
}

function Preview({ kind }) {
  const section = useRef(null);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  const query = useShowcase(kind, visible);
  const Icon = kind === "contributors" ? Users : Trophy;
  const { title, subtitle, moreLabel, empty } = sections[kind];
  const people = query.data || [];
  const active = people.find(person => person.id === selected);
  return (
    <section ref={section} aria-label={title} className="space-y-2">
      <div className="flex items-center justify-between text-primary dark:text-emerald-300">
        <h3 className={heading}><Icon size={16} className="shrink-0" aria-hidden="true" />{title}</h3>
        <Link to={"/community/" + kind} state={{ fromPipit: true }} aria-label={moreLabel}
          className="flex min-h-11 items-center text-sm font-semibold dark:text-cyan-300">
          More <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {subtitle && <p className={note}><em>{subtitle}</em></p>}
      <Feedback query={query} circles empty={!people.length && empty} />
      {!!people.length && (
        <div className="flex snap-x snap-mandatory overflow-x-auto py-2">
          {people.map(person => (
            <button type="button" key={person.id} aria-pressed={active === person}
              onClick={() => setSelected(active === person ? null : person.id)}
              className="flex min-w-0 shrink-0 basis-1/3 snap-start flex-col items-center gap-2 rounded-lg px-1 py-2 text-xs font-semibold text-primary hover:bg-muted/40 aria-pressed:bg-muted dark:text-amber-400">
              <Portrait person={person} />
              <span className="w-full truncate">{person.name}</span>
            </button>
          ))}
        </div>
      )}
      {active && <PersonCard person={active} portrait={false} />}
    </section>
  );
}

export function Showcase() {
  return (
    <div className="space-y-4">
      <Preview kind="selected-students" />
      <details className={card}>
        <summary className="cursor-pointer font-semibold text-primary dark:text-cyan-300">Share how TinyERP helped you</summary>
        <StoryForm />
      </details>
      <details className={card}>
        <summary className="cursor-pointer font-semibold text-primary dark:text-cyan-300">Contribute to Recent Ask</summary>
        <ContributeForm />
      </details>
    </div>
  );
}

export function ContributorsPanel() {
  return (
    <div className="space-y-4">
      <Preview kind="contributors" />
      <details className={card}>
        <summary className="cursor-pointer font-semibold text-primary dark:text-cyan-300">Want to contribute?</summary>
        <ContributeForm />
      </details>
    </div>
  );
}
