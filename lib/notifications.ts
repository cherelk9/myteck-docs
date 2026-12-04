export type NotificationKind = "success" | "error" | "info";

function inferNotificationKind(message: string): NotificationKind {
  return /erreur|impossible|échec|échoué|introuvable|refusé|expiré|indisponible|invalide|invalid|failed|error|denied|expired|not found|unable|cannot|violates|exceeds|doit être|doit contenir|ne correspondent pas|ne peut pas|vérifiez|dépasse|supérieur à zéro|choisissez|saisissez|confirmez d’abord|ajoutez d’abord/i.test(message)
    ? "error"
    : "success";
}

export function notifyUser(message: string, kind?: NotificationKind, title?: string): void {
  if (typeof window === "undefined" || !message.trim()) return;
  const resolvedKind = kind ?? inferNotificationKind(message);
  const defaultTitle = resolvedKind === "error" ? "Une erreur est survenue" : resolvedKind === "info" ? "Information" : "Opération réussie";
  window.dispatchEvent(new CustomEvent("myteck:notify", {
    detail: { kind: resolvedKind, title: title ?? defaultTitle, message }
  }));
}
