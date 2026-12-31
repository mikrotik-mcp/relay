import { useUrlTab } from "./use-url-tab";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Popover, Tooltip } from "radix-ui";
import { FieldSelect } from "@/components/ui/field-select";
import { Command } from "@/components/ai-elements/_ui/command";
import {
  ModelSelectorInput,
  ModelSelectorList,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorItem,
} from "@/components/ai-elements/model-selector";
import { brand, catalog } from "./provider-catalog";
import { ids, tuning, type Provider, type Selection } from "./provider-choice";
import { Button as B, useLang } from "./ui";
import "../styles/model-picker.css";

type Props = {
  providers: Provider[];
  prefs: Selection;
  updatePrefs: (prefs: Selection) => void;
  selected: Provider;
  model: string;
  defaultPicker?: boolean;
  disabled: boolean;
  select: (key: string, model: string) => void;
  manage: () => void;
  account?: string;
};

function service(p: Provider) {
  const name = brand(p);
  return (
    catalog.find(([id]) => id === name) ??
    catalog.find(([id]) => id === "custom")!
  );
}

export function Models(props: Props) {
  const { selected, model, defaultPicker, disabled } = props;
  const t = useLang();
  const [open, setOpen] = useState(false);
  const title = defaultPicker
    ? t("Default model", "مدل پیش‌فرض")
    : t("Select model", "انتخاب مدل");
  const spec = selected.models?.find((m) => m.id === model);
  const settings = tuning(selected, model, props.prefs)?.options;
  const [kind, , Mark] = service(selected);
  return (
    <Popover.Root open={open && !disabled} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <B
          type="button"
          className="model-trigger"
          data-plan={settings ? true : undefined}
          variant="ghost"
          disabled={disabled}
          aria-label={title}
          title={selected.name + " · " + model}
        >
          <Mark key={selected.key} aria-hidden="true" />
          <bdi key={model}>
            {kind === "custom" && selected.name + " / "}
            {spec?.name || model.split("/").at(-1) || selected.name}
          </bdi>
          {spec?.effort && <small> · {spec.effort}</small>}
          {settings && (
            <small>
              {settings.effort && " · " + settings.effort}
              {settings.speed !== "standard" && " · " + settings.speed}
            </small>
          )}
          <ChevronDown />
        </B>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="model-picker"
          aria-label={title}
          dir={t("ltr", "rtl")}
          align="end"
          sideOffset={5}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <PickerBody {...props} close={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function PickerBody({
  providers,
  prefs,
  updatePrefs,
  defaultPicker,
  selected,
  model,
  select,
  manage,
  account,
  close,
}: Props & { close: () => void }) {
  const t = useLang();
  const services = new Map(providers.map((p) => [service(p)[0], service(p)]));
  const [tab, setTab] = useUrlTab(service(selected)[0], [...services.keys()], "providerTab");
  const [query, search] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const searching = !!query.trim();
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    if (searching) return;
    // Wait for cmdk to register the options before revealing a late selection.
    const frame = requestAnimationFrame(() => {
      input.current
        ?.closest("[cmdk-root]")
        ?.querySelector('[data-current="true"]')
        ?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, searching]);
  const sources = providers.filter((p) => service(p)[0] === tab);
  const owns = sources.includes(selected);
  const target = owns ? selected : sources[0];
  const targetModel = owns ? model : target?.model;
  const settings = tuning(target, targetModel, prefs);
  function configure(change: Partial<NonNullable<typeof settings>["options"]>) {
    if (!settings) return;
    if (!owns && !defaultPicker) select(target.key, targetModel);
    updatePrefs({
      ...prefs,
      ...(defaultPicker ? { key: target.key, model: targetModel } : {}),
      tuning: {
        ...prefs.tuning,
        [targetModel]: { ...settings.options, ...change },
      },
    });
  }
  const custom = tab === "custom";
  const add = t("Add provider", "افزودن ارائه‌دهنده");
  const description = custom
    ? sources.length +
      t(sources.length === 1 ? " endpoint" : " endpoints", " نشانی")
    : tab === "chatgpt" &&
        account &&
        sources.some((p) => p.key === "local-codex")
      ? account
      : sources.map((p) => p.name).join(" · ");
  const heading = custom ? t("Custom", "سفارشی") : services.get(tab)?.[1];
  return (
    <>
      <div
        className="picker-rail"
        role="group"
        aria-label={t("Model providers", "ارائه‌دهندگان مدل")}
      >
        <Tooltip.Provider delayDuration={260}>
          <ScrollArea className="picker-services"><div>
            {Array.from(services.values()).map(([key, name, Icon]) => (
              <Tooltip.Root key={key}>
                <Tooltip.Trigger asChild>
                  <button
                    type="button"
                    aria-label={name}
                    aria-pressed={tab === key}
                    onClick={() => {
                      search("");
                      setTab(key);
                    }}
                  >
                    <Icon />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className="picker-tip"
                    side={t("en", "fa") === "fa" ? "left" : "right"}
                    sideOffset={8}
                  >
                    {name}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            ))}
          </div></ScrollArea>
        </Tooltip.Provider>
        <button
          type="button"
          title={add}
          aria-label={add}
          onClick={() => {
            close();
            manage();
          }}
        >
          <Plus />
        </button>
      </div>
      <ScrollArea className="picker-panel-area"><div className="picker-panel">
        <div className="picker-heading">
          <strong>
            {searching ? t("Search results", "نتایج جست‌وجو") : heading}
          </strong>
          <span>
            {searching ? (
              t("All providers", "همهٔ ارائه‌دهندگان")
            ) : (
              <bdi>{description}</bdi>
            )}
          </span>
        </div>
        <Command
          key={tab}
          loop
          defaultValue={
            sources.includes(selected) ? selected.key + " " + model : undefined
          }
          filter={(_, query, keywords) => {
            const label = keywords?.join(" ").toLowerCase() ?? "";
            return query
              .trim()
              .toLowerCase()
              .split(/\s+/)
              .every((word) => label.includes(word))
              ? 1
              : 0;
          }}
        >
          <ModelSelectorInput
            ref={input}
            value={query}
            onValueChange={search}
            placeholder={t("Search models", "جست‌وجوی مدل‌ها")}
            aria-label={t("Search models", "جست‌وجوی مدل‌ها")}
            dir={t("ltr", "rtl")}
          />
          <ModelSelectorList>
            <ModelSelectorEmpty>
              {t("No models match your search.", "مدلی پیدا نشد.")}
            </ModelSelectorEmpty>
            {(searching ? providers : sources).map((p) => {
              const entries = ids(p);
              const specs = new Map(p.models?.map((m) => [m.id, m]));
              const label = service(p)[1];
              return (
                <ModelSelectorGroup
                  key={p.key}
                  value={p.key}
                  heading={
                    custom || searching || sources.length > 1
                      ? p.name + " · " + entries.length
                      : undefined
                  }
                >
                  {entries.map((id) => {
                    const current = selected.key === p.key && model === id;
                    const spec = specs.get(id);
                    return (
                      <ModelSelectorItem
                        key={id}
                        value={p.key + " " + id}
                        data-current={current}
                        title={id}
                        keywords={[
                          label,
                          p.name,
                          spec?.name || "",
                          id,
                          id.replace(/[-_/]/g, " "),
                        ]}
                        onSelect={() => {
                          select(p.key, id);
                          if (service(p)[0] !== tab) setTab(service(p)[0]);
                          if (spec?.plan && !current) {
                            search("");
                          } else close();
                        }}
                      >
                        <i aria-hidden="true">{current && <Check />}</i>
                        <bdi>{spec?.name || id}</bdi>
                        {spec?.effort && <small>{spec.effort}</small>}
                      </ModelSelectorItem>
                    );
                  })}
                </ModelSelectorGroup>
              );
            })}
          </ModelSelectorList>
        </Command>
        {settings && !searching && (
          <div className="picker-settings">
            {settings.options.effort && (
              <Setting
                label={t("Reasoning effort", "سطح استدلال")}
                items={settings.plan.efforts}
                value={settings.options.effort}
                change={(effort) => configure({ effort })}
              />
            )}
            {owns && settings.plan.speeds.length > 1 && (
              <Setting
                label={t("Speed", "سرعت")}
                items={settings.plan.speeds}
                value={settings.options.speed}
                change={(speed) => configure({ speed })}
              />
            )}
          </div>
        )}
      </div></ScrollArea>
    </>
  );
}

function Setting<T extends string>({
  label,
  items,
  value,
  change,
}: {
  label: string;
  items: T[];
  value: T;
  change: (item: T) => void;
}) {
  const t = useLang();
  const names: Record<string, string> = {
    none: t("None", "بدون استدلال"),
    minimal: t("Minimal", "حداقل"),
    low: t("Low", "کم"),
    medium: t("Medium", "متوسط"),
    high: t("High", "زیاد"),
    xhigh: t("Extra high", "خیلی زیاد"),
    max: t("Max", "حداکثر"),
    ultra: t("Ultra", "فوق‌العاده"),
    persistent: t("Persistent", "پیوسته"),
    standard: t("Standard", "استاندارد"),
    fast: t("Fast", "سریع"),
    ultrafast: t("Ultrafast", "فوق‌سریع"),
  };
  const hints: Record<string, string> = {
    standard: t("Default speed", "سرعت پیش‌فرض"),
    fast: t(
      "Faster replies with higher usage",
      "پاسخ سریع‌تر با مصرف بیشتر از سهمیه",
    ),
    ultrafast: t(
      "Fastest replies with much higher usage",
      "بالاترین سرعت با مصرف بسیار بیشتر از سهمیه",
    ),
  };
  return (
    <div>
      <span>{label}</span>
      <FieldSelect
        label={label}
        value={value}
        options={items.map((id) => [id, names[id] ?? id, hints[id]])}
        onChange={(v) => {
          const item = items.find((id) => id === v);
          if (item) change(item);
        }}
      />
    </div>
  );
}
