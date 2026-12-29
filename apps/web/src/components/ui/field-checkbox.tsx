import type { LucideIcon } from "lucide-react";
import { Checkbox, type CheckboxProps } from "@/components/affect/checkbox";
import "../../../styles/checkbox.css";

export function FieldCheckbox({
  icon: Icon,
  label,
  className = "",
  ...props
}: CheckboxProps & { icon?: LucideIcon }) {
  return (
    <Checkbox
      {...props}
      className={("field-check " + className).trim()}
      label={Icon ? <><Icon aria-hidden size={18}/><bdi>{label}</bdi></> : label}
    />
  );
}
