import type { SaathiBot } from "../lib/bots";
import type { AppSettings } from "../types";
import { BotProfile } from "./BotProfile";

export function PhoneBotProfile({
  bot,
  settings,
  onBack,
  onBot,
  onDuplicate,
  onHide,
  onDelete,
  onOpen,
}: {
  bot: SaathiBot;
  settings: AppSettings;
  onBack: () => void;
  onBot: (next: SaathiBot) => void;
  onDuplicate: (bot: SaathiBot) => void;
  onHide: () => void;
  onDelete: () => void;
  onOpen: (row: string) => void;
}) {
  return (
    <BotProfile
      bot={bot}
      settings={settings}
      phone
      onBack={onBack}
      onBot={onBot}
      onDuplicate={onDuplicate}
      onHide={onHide}
      onDelete={onDelete}
      onOpen={onOpen}
    />
  );
}
