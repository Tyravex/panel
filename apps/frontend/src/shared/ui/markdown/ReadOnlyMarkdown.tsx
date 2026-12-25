import Markdown from "react-markdown";

const elements = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "ul",
  "ol",
  "li",
  "strong",
  "em",
  "code",
  "pre",
  "blockquote",
  "a",
  "hr",
  "br",
];

/** Remote descriptions are display-only: no raw HTML, embedded media or executable URLs. */
export function ReadOnlyMarkdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 space-y-3 break-words text-sm leading-7 text-text-secondary [overflow-wrap:anywhere] [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-text-primary [&_h4]:font-semibold [&_h4]:text-text-primary [&_h5]:font-semibold [&_h6]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_li>p]:my-1 [&_strong]:font-semibold [&_strong]:text-text-primary [&_code]:rounded [&_code]:bg-surface-elevated [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface-elevated [&_pre]:p-3 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/40 [&_blockquote]:pl-3 [&_hr]:border-border-subtle">
      <Markdown
        skipHtml
        allowedElements={elements}
        unwrapDisallowed
        urlTransform={(value) => {
          try {
            const url = new URL(value);
            return url.protocol === "https:" && !url.username && !url.password
              ? url.href
              : undefined;
          } catch {
            return undefined;
          }
        }}
        components={{
          h1: "h3",
          h2: "h4",
          h3: "h5",
          h4: "h6",
          h5: "h6",
          h6: "h6",
          a: ({ href, children }) =>
            href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 hover:brightness-125"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
