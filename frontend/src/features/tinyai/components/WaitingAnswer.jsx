/** Typing dots and placeholder lines, shown until the first answer text arrives. */
export function WaitingAnswer({ label }) {
  return (
    <div className="animate-in fade-in space-y-2.5 duration-300">
      <p role="status" className="flex items-center gap-2 text-xs font-medium text-indigo-700">
        <span className="flex items-center gap-1" aria-hidden="true">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="size-1.5 animate-bounce rounded-full bg-indigo-600"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
        {label}
      </p>
      <div className="space-y-2" aria-hidden="true" data-testid="answer-skeleton">
        <div className="tinyai-shimmer h-3 w-11/12 rounded" />
        <div className="tinyai-shimmer h-3 w-4/5 rounded" />
        <div className="tinyai-shimmer h-3 w-3/5 rounded" />
      </div>
    </div>
  );
}
