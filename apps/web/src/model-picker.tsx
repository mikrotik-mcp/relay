import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Popover, Tooltip } from "radix-ui";
import { Command } from "@/components/ai-elements/_ui/command";
import {
  ModelSelectorInput,
  ModelSelectorList,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorItem,
} from "@/components/ai-elements/model-selector";
import { brand, catalog } from "./provider-catalog";
import { ids, type Provider } from "./provider-choice";
import { Button as B, useLang } from "./ui";
import "../styles/model-picker.css";

type Props = {
  providers: Provider[];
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
  const [kind, , Mark] = service(selected);
  return (
    <Popover.Root open={open && !disabled} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <B
          type="button"
          className="model-trigger"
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
  selected,
  model,
  select,
  manage,
  account,
  close,
}: Props & { close: () => void }) {
  const t = useLang();
  const [tab, setTab] = useState(service(selected)[0]);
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
  const services = new Map(providers.map((p) => [service(p)[0], service(p)]));
  const sources = providers.filter((p) => service(p)[0] === tab);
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
          <div>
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
          </div>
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
      <div className="picker-panel">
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
                          close();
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
      </div>
    </>
  );
}
