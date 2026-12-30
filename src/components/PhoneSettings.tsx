const ROWS = [
  ["account", "Account"],
  ["usage", "Usage"],
  ["notifications", "Notifications"],
  ["appearance", "Appearance"],
  ["language", "Language"],
  ["plugins", "Connect apps"],
  ["permissions", "Permissions"],
  ["autoreview", "Auto-review"],
  ["rules", "Custom rules"],
  ["timezone", "Time zone"],
  ["devices", "Manage devices"],
  ["memory", "Import memory"],
  ["vault", "Vault"],
  ["computer", "Bot's computer"],
  ["help", "Help Center"],
  ["legal", "Legal"],
] as const;

export function PhoneSettings({
  name,
  onOpen,
}: {
  name: string;
  onOpen: (id: (typeof ROWS)[number][0]) => void;
}) {
  return (
    <div className="page phone-settings">
      <h1>Settings</h1>
      <button className="phone-settings-row" onClick={() => onOpen("account")}>
        <strong>{name}</strong>
        <span className="muted">Account</span>
      </button>
      {ROWS.filter((row) => row[0] !== "account").map(([id, label]) => (
        <button key={id} className="phone-settings-row" onClick={() => onOpen(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
