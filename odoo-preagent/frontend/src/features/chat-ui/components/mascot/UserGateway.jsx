import { useState } from "react";
import {
  CalendarDays, CheckCheck, Cloud, ContactRound, Instagram, ListTodo,
  Mail, MailOpen, MessageCircle, NotebookPen, Search, Send, Triangle,
} from "lucide-react";

function telegramInvite(value) {
  try {
    const url = new URL(value);
    if (url.origin === "https://t.me" && url.pathname.length > 1 && !url.username && !url.password) return url.href;
  } catch { /* Use the same public channel as the mobile menu. */ }
  return "https://t.me/TinyERP";
}

const channels = [
  { name: "Instagram", href: "https://www.instagram.com/tinyerp.in/", icon: Instagram, color: "text-rose-600 dark:text-rose-400" },
  { name: "WhatsApp", href: "https://chat.whatsapp.com/LcgxZkWhxU44ytR5mP6sHH", icon: MessageCircle, color: "text-emerald-700 dark:text-emerald-400" },
  { name: "Telegram", href: telegramInvite(import.meta.env.VITE_PIPIT_TELEGRAM_URL), icon: Send, color: "text-sky-700 dark:text-cyan-400" },
];

const connectors = [
  ["Gmail", Mail, "text-red-600 dark:text-rose-400"],
  ["Google Calendar", CalendarDays, "text-blue-600 dark:text-sky-400"],
  ["Google Drive", Triangle, "text-emerald-700 dark:text-emerald-400"],
  ["Google Contacts", ContactRound, "text-blue-600 dark:text-sky-400"],
  ["Google Tasks", ListTodo, "text-sky-700 dark:text-cyan-300"],
  ["Microsoft Outlook", MailOpen, "text-blue-700 dark:text-sky-400"],
  ["Microsoft OneDrive", Cloud, "text-sky-700 dark:text-cyan-400"],
  ["Microsoft To Do", CheckCheck, "text-blue-600 dark:text-sky-400"],
  ["Notion", NotebookPen, "text-primary dark:text-amber-400"],
  ["Todoist", ListTodo, "text-red-600 dark:text-rose-400"],
];

function searchKey(value) {
  return value.toLowerCase().replace(/[\s-]+/g, "");
}

function Connectors() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const term = searchKey(search);
  const matches = connectors.filter(([name]) => searchKey(name).includes(term));

  return (
    <section aria-label="Connectors" className="space-y-3 border-t border-sky-border pt-4">
      <h3 className="text-sm font-semibold text-primary dark:text-emerald-300">Connectors</h3>
      <label className="flex items-center gap-3 rounded-full bg-muted/40 px-4 text-primary ring-1 ring-sky-border focus-within:ring-2 focus-within:ring-primary dark:text-cyan-300">
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label="Search connectors" placeholder="Search" value={search}
          onChange={event => { setSearch(event.target.value); setSelected(null); }}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none dark:placeholder:text-sky-400" />
      </label>
      <div className="max-h-80 overflow-y-auto">
        {matches.map(([name, icon, color]) => {
          const Icon = icon;
          return (
            <button key={name} type="button" onClick={() => setSelected(name)}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-primary hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary dark:text-cyan-300">
              <Icon size={21} className={"shrink-0 " + color} aria-hidden="true" />
              <span className="flex-1">{name}</span>
              <span role="status" className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                {selected === name && "Coming soon"}
              </span>
            </button>
          );
        })}
        {!matches.length && <p role="status" className="p-3 text-sm text-primary dark:text-cyan-300">No matching connectors.</p>}
      </div>
    </section>
  );
}

export function UserGateway() {
  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-3 text-sm font-semibold text-primary dark:text-emerald-300">Connect with TinyERP</h3>
        <div className="grid grid-cols-3 gap-2">
          {channels.map(({ name, href, icon, color }) => {
            const Icon = icon;
            return (
              <a key={name} href={href} target="_blank" rel="noopener noreferrer"
                className={"flex flex-col items-center gap-2 rounded-xl border border-sky-border bg-card py-3 text-xs font-semibold hover:bg-muted/40 " + color}>
                <Icon size={22} aria-hidden="true" />{name}
              </a>
            );
          })}
        </div>
      </section>
      <Connectors />
    </div>
  );
}
