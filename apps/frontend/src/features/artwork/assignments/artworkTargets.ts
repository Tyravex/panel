import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
export function sourceTarget(choice: ArtworkChoice) {
  return choice.targetKind.endsWith("_SOURCE");
}
export function targetDetails(
  choice: Pick<ArtworkChoice, "targetKind" | "targetKey">,
  library: ArtworkLibrary,
) {
  if (choice.targetKind === "CATEGORY") {
    const item = library.categories.find(
      (item) => item.id === choice.targetKey,
    );
    return {
      name: item?.name ?? choice.targetKey,
      referenceId: item?.id ?? "",
      profileId: "",
      kind: "CATEGORY",
    };
  }
  if (choice.targetKind === "SERVICE") {
    const item = library.services.find((item) => item.id === choice.targetKey);
    return {
      name: item?.name ?? choice.targetKey,
      referenceId: item?.id ?? "",
      profileId: "",
      kind: "SERVICE",
    };
  }
  try {
    const parts = JSON.parse(choice.targetKey) as string[];
    if (!Array.isArray(parts) || parts.some((part) => typeof part !== "string"))
      throw new Error("Invalid artwork target");
    const source = choice.targetKind.endsWith("_SOURCE");
    const profile = choice.targetKind.startsWith("PROFILE")
      ? parts[source ? 3 : 2]
      : "";
    const egg = library.eggs.find(
      (egg) =>
        egg.repositoryId === parts[0] &&
        egg.key === parts[1] &&
        (!profile || egg.profiles.some((item) => item.id === profile)) &&
        (!source || egg.version === parts[2]),
    );
    const name = egg
      ? `${egg.name}${source ? ` · ${egg.version}` : ""}${profile ? ` · ${egg.profiles.find((item) => item.id === profile)?.name ?? profile}` : ""}`
      : (parts[1] ?? choice.targetKey);
    return {
      name,
      referenceId: egg?.id ?? "",
      profileId: profile ?? "",
      kind: choice.targetKind.startsWith("PROFILE") ? "PROFILE" : "EGG",
      repository: egg?.repositoryName ?? parts[0],
    };
  } catch {
    return {
      name: choice.targetKey,
      referenceId: "",
      profileId: "",
      kind: "EGG",
    };
  }
}
export function matchesArtworkEgg(
  choice: ArtworkChoice,
  library: ArtworkLibrary,
  eggId?: string,
) {
  if (!eggId) return true;
  const egg = library.eggs.find((item) => item.id === eggId);
  if (!egg) return false;
  try {
    const parts = JSON.parse(choice.targetKey);
    return (
      parts[0] === egg.repositoryId &&
      parts[1] === egg.key &&
      (!sourceTarget(choice) || parts[2] === egg.version)
    );
  } catch {
    return false;
  }
}
