// The quiet "Powered by MavenOS" line, matching the one on MavenOS's own public pages (mark + name, one link).
export default function PoweredByMavenOs({ source }: { source: string }) {
  return (
    <p className="mt-6 text-center text-xs text-ink-muted">
      <a
        href={`https://mavenx.co/mavenos?ref=${source}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-sm hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-3 text-foreground">
          <path d="M26 43.5H4.5V4.5H43.5V26" fill="none" stroke="currentColor" strokeWidth={5} />
          <rect x={30} y={30} width={16} height={16} fill="#C6F06A" />
        </svg>
        <span>Powered by MavenOS</span>
      </a>
    </p>
  );
}
