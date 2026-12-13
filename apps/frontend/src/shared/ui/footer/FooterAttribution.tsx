export function FooterAttribution({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <span className="text-xs text-text-secondary">
      Powered by{" "}
      <strong className="font-semibold text-text-primary">Tyravex</strong>
    </span>
  );
}
