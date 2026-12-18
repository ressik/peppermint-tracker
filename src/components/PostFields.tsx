import { Smile, Trophy } from 'lucide-react';

const postTypes = [
  { label: 'Fun post', steal: false, Icon: Smile },
  { label: 'Steal', steal: true, Icon: Trophy },
];

export default function PostFields({
  isSteal, setIsSteal, address, setAddress, disabled, editing = false,
}: {
  isSteal: boolean;
  setIsSteal: (value: boolean) => void;
  address: string;
  setAddress: (value: string) => void;
  disabled: boolean;
  editing?: boolean;
}) {
  const AddressField = editing ? 'textarea' : 'input';
  return (
    <>
      <fieldset disabled={disabled} aria-describedby="post-hint">
        <legend className="sr-only">Post type</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0c192e] p-1">
          {postTypes.map(({ label, steal, Icon }) => (
            <label key={label} className="relative h-11">
              <input
                className="peer absolute inset-0 h-full w-full cursor-pointer touch-manipulation appearance-none rounded-lg bg-transparent checked:bg-[#ff7976] [-webkit-tap-highlight-color:transparent]"
                type="radio"
                name="postType"
                value={steal ? 'steal' : 'fun'}
                defaultChecked={isSteal === steal}
                onChange={() => setIsSteal(steal)}
              />
              <span className="pointer-events-none relative flex h-full items-center justify-center gap-2 text-sm font-semibold text-white/70 peer-checked:text-[#0c192e]">
                <Icon size={18} aria-hidden="true" />
                {label}
              </span>
            </label>
          ))}
        </div>
        <p id="post-hint" aria-live="polite" className="mt-2 text-sm text-white/80">
          {isSteal
            ? (editing ? 'This counts as a steal at the original post time.' : 'Took Peppermint home? This updates the map and counts toward the leaderboard.')
            : editing ? 'Saving as a fun post clears the address and removes this steal from the map and leaderboard.'
            : 'Share a photo or a doorbell video without changing the map or leaderboard.'}
        </p>
      </fieldset>

      {/* Address (shown only when counting as steal) */}
      {isSteal && (
        <div>
          <label
            htmlFor="post-address"
            className="block text-sm font-medium text-white/80 mb-1"
          >
            Street address *
          </label>
          <AddressField
            id="post-address"
            rows={editing ? 2 : undefined}
            maxLength={editing ? 300 : 250}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={disabled}
            required={!editing}
            className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/70 focus:outline-hidden focus:border-[#ffd700]"
            placeholder="123 Main St"
          />
          <p className="text-xs text-white/70 mt-1">
            {editing ? 'Include the house number and street. West Jordan, UT 84081 is added if omitted.' : 'West Jordan, UT 84081'}
          </p>
        </div>
      )}
    </>
  );
}
