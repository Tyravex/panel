import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import type { useLocationsManagement } from "../hooks/useLocationsManagement";
type LocationFieldInfoProps = { text: string; title: string };
const LocationFieldInfo = ({ text, title }: LocationFieldInfoProps) => (
  <InfoTip label={title}>{text}</InfoTip>
);

type Props = Pick<
  ReturnType<typeof useLocationsManagement>,
  | "form"
  | "saveLocation"
  | "label"
  | "setForm"
  | "busy"
  | "inputClass"
  | "canReadRegions"
  | "regions"
  | "unsaved"
  | "cancelForm"
>;
export function LocationEditor({
  form,
  saveLocation,
  label,
  setForm,
  busy,
  inputClass,
  canReadRegions,
  regions,
  unsaved,
  cancelForm,
}: Props) {
  return (
    <form
      onSubmit={(event) => void saveLocation(event)}
      className="mt-5 space-y-4"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2">
          <span className="block text-sm">
            {label("name", "Nazwa lokalizacji")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_name", "")}
            />
          </span>
          <input
            required
            maxLength={100}
            value={form.name}
            onChange={(event) =>
              setForm((current) => ({ ...current, name: event.target.value }))
            }
            disabled={busy}
            placeholder={label("exampleName", "Warszawa DC1")}
            className={inputClass}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-sm">
            {label("code", "Kod lokalizacji")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_code", "")}
            />
          </span>
          <input
            required
            minLength={2}
            maxLength={50}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            value={form.code}
            onChange={(event) =>
              setForm((current) => ({ ...current, code: event.target.value }))
            }
            disabled={busy}
            placeholder={label("exampleCode", "waw-dc1")}
            className={inputClass}
          />
        </label>

        <div className="space-y-2">
          <span className="block text-sm" id="location-region-label">
            {label("region", "Region")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_region", "")}
            />
          </span>
          <Listbox
            value={form.regionId}
            onChange={(regionId: string) =>
              setForm((current) => ({ ...current, regionId }))
            }
            disabled={busy || !canReadRegions}
          >
            <div className="relative">
              <ListboxButton
                aria-label={label("region", "Region")}
                className={`${inputClass} flex items-center justify-between gap-3 bg-surface text-left text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50`}
              >
                <span className="truncate">
                  {regions.find((region) => region.id === form.regionId)
                    ? `${regions.find((region) => region.id === form.regionId)!.name} (${regions.find((region) => region.id === form.regionId)!.code})`
                    : form.regionId || label("selectRegion", "Wybierz region")}
                </span>
                <span aria-hidden="true" className="text-text-secondary">
                  ⌄
                </span>
              </ListboxButton>

              <ListboxOptions
                anchor="bottom start"
                className="z-50 mt-1 max-h-64 w-[var(--button-width)] overflow-y-auto rounded-xl border border-border-subtle bg-[#17243a] p-1 text-white shadow-2xl [--anchor-gap:4px] focus:outline-none"
              >
                {regions.map((region) => (
                  <ListboxOption
                    key={region.id}
                    value={region.id}
                    className="cursor-pointer rounded-lg px-3 py-2 text-sm text-white outline-none data-[focus]:bg-white/15 data-[selected]:bg-primary/20"
                  >
                    {region.name} ({region.code})
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </div>
          </Listbox>
          <input
            type="text"
            required
            tabIndex={-1}
            aria-hidden="true"
            value={form.regionId}
            onChange={() => {}}
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        </div>

        <label className="space-y-2">
          <span className="block text-sm">
            {label("continent", "Kontynent")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_continent", "")}
            />
          </span>
          <input
            required
            minLength={2}
            maxLength={100}
            value={form.continent}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                continent: event.target.value,
              }))
            }
            disabled={busy}
            placeholder={label("exampleContinent", "Europa")}
            className={inputClass}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-sm">
            {label("country", "Kraj")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_country", "")}
            />
          </span>
          <input
            required
            minLength={2}
            maxLength={100}
            value={form.country}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                country: event.target.value,
              }))
            }
            disabled={busy}
            placeholder={label("exampleCountry", "Polska")}
            className={inputClass}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-sm">
            {label("state", "Województwo / stan (opcjonalnie)")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_state", "")}
            />
          </span>
          <input
            maxLength={100}
            value={form.state}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                state: event.target.value,
              }))
            }
            disabled={busy}
            placeholder={label("exampleState", "Mazowieckie")}
            className={inputClass}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-sm">
            {label("city", "Miasto (opcjonalnie)")}
            <LocationFieldInfo
              title={label("infoTitle", "Informacje o polu")}
              text={label("info_city", "")}
            />
          </span>
          <input
            maxLength={100}
            value={form.city}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                city: event.target.value,
              }))
            }
            disabled={busy}
            placeholder={label("exampleCity", "Warszawa")}
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-primary px-5 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy
            ? label("saving", "Zapisywanie...")
            : label("save", "Zapisz lokalizację")}
        </button>
        <button
          type="button"
          onClick={() => unsaved.requestAction(cancelForm)}
          disabled={busy}
          className="rounded-xl border border-border-subtle px-5 py-3 disabled:opacity-50"
        >
          {label("cancel", "Anuluj")}
        </button>
      </div>
    </form>
  );
}
