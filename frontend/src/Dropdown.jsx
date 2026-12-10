import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

// Radix reserves an empty string for a placeholder. Our filters use it for "All".
const allOptionsValue = "__all__";

export default function Dropdown({
  label,
  options,
  value,
  onChange,
  disabled,
  align = "start",
}) {
  return (
    <Select.Root
      value={value || allOptionsValue}
      onValueChange={(next) => onChange(next === allOptionsValue ? "" : next)}
      disabled={disabled}
    >
      <Select.Trigger className="dropdown-trigger" aria-label={label}>
        <span className="dropdown-value">
          <Select.Value />
        </span>
        <Select.Icon asChild>
          <ChevronDown className="dropdown-caret" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="dropdown-menu"
          aria-label={label}
          position="popper"
          align={align}
          sideOffset={5}
          collisionPadding={8}
        >
          <Select.ScrollUpButton className="dropdown-scroll">
            <ChevronUp aria-hidden="true" />
          </Select.ScrollUpButton>
          <Select.Viewport className="dropdown-options">
            {Object.entries(options).map(([id, text]) => (
              <Select.Item key={id} value={id || allOptionsValue} className="dropdown-option">
                <Select.ItemText>{text}</Select.ItemText>
                <Select.ItemIndicator asChild>
                  <Check aria-hidden="true" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="dropdown-scroll">
            <ChevronDown aria-hidden="true" />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
