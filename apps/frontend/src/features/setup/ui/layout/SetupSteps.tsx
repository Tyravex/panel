import { CheckCircle2 } from "lucide-react";

export function SetupSteps({
  labels,
  current,
  label,
}: {
  labels: readonly string[];
  current: number;
  label: string;
}) {
  return (
    <ol className="setup-steps" aria-label={label}>
      {labels.map((text, index) => (
        <li
          key={text}
          className="setup-step"
          aria-current={index === current ? "step" : undefined}
          data-state={index < current ? "done" : undefined}
        >
          <span className="setup-step-index">
            {index < current ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              index + 1
            )}
          </span>
          {text}
        </li>
      ))}
    </ol>
  );
}
