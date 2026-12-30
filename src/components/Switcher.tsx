import { Avatar } from "../mascots/Avatar";
import { HELPERS } from "../mascots/cast";

export function Switcher({ activeId, onPick }: { activeId: string; onPick: (id: string) => void }) {
  return (
    <div className="switcher" role="listbox" aria-label="Active assistant">
      {HELPERS.map((helper) => (
        <button
          key={helper.id}
          className={helper.id === activeId ? "on" : ""}
          onClick={() => onPick(helper.id)}
          title={`${helper.name}: ${helper.personality}`}
          aria-selected={helper.id === activeId}
        >
          <Avatar helper={helper} size={32} />
          <span>{helper.name}</span>
        </button>
      ))}
    </div>
  );
}
