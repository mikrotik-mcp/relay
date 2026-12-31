import { ScrollArea } from "@/components/ui/scroll-area";
import { Check, ChevronDown } from "lucide-react";
import { Select } from "radix-ui";

export function FieldSelect({
  value,
  onChange,
  options,
  label,
  disabled,
  placeholder,
  className = "",
  dir,
}: {
  value: string;
  onChange: (value: string) => void;
  options: [string, string, string?][];
  label?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  dir?: "rtl" | "ltr";
}) {
  // Radix reserves "" for a placeholder. Relay also has selectable empty values.
  const selected = options.some(([id]) => id === value);
  return (
    <Select.Root
      dir={dir}
      disabled={disabled || !options.length}
      value={selected ? "v:" + value : ""}
      onValueChange={(id) => {
        if (id.startsWith("v:")) onChange(id.slice(2));
      }}
    >
      <Select.Trigger
        aria-label={label}
        className={("field-select " + className).trim()}
      >
        <Select.Value placeholder={placeholder ?? "—"} />
        <ChevronDown aria-hidden />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="picker-options"
          position="popper"
          sideOffset={4}
          align="end"
          collisionPadding={10}
        >
          <ScrollArea className="picker-scroll">
            <Select.Viewport>
              {options.map(([id, name, hint]) => (
                <Select.Item
                  key={id}
                  value={"v:" + id}
                  textValue={name}
                  className="picker-option"
                >
                  <span>
                    <Select.ItemText>{name}</Select.ItemText>
                    {hint && <small>{hint}</small>}
                  </span>
                  <Select.ItemIndicator>
                    <Check />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </ScrollArea>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
