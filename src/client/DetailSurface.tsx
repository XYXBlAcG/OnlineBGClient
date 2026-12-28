import {
  cloneElement,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Popover from "@radix-ui/react-popover";

export function DetailSurface({
  label,
  title,
  description,
  children,
  buttonClassName = "card-detail-button",
  buttonLabel = `查看${title}`,
}: {
  label: string;
  title: string;
  description: ReactNode;
  children: (button: ReactNode) => ReactElement;
  buttonClassName?: string;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = children(
    <button
      className={buttonClassName}
      aria-label={buttonLabel}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        setOpen(true);
      }}
    >
      ⓘ
    </button>,
  );
  return (
    <Tooltip.Provider delayDuration={300}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Root>
          <Popover.Anchor asChild>
            <Tooltip.Trigger asChild>
              {cloneElement(trigger as ReactElement<Record<string, unknown>>, {
                tabIndex: 0,
                "aria-label": label,
              })}
            </Tooltip.Trigger>
          </Popover.Anchor>
          <Tooltip.Portal>
            <Tooltip.Content data-motion-scope="ui"
              className="ui-tooltip"
              sideOffset={8}
              collisionPadding={12}
            >
              {description}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
        <Popover.Portal>
          <Popover.Content data-motion-scope="ui"
            className="ui-tooltip detail-popover"
            aria-label={title}
            sideOffset={8}
            collisionPadding={12}
          >
            <Popover.Close
              className="icon-button icon-button-small"
              aria-label="关闭说明"
            >
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M2.5 2.5l7 7M9.5 2.5l-7 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </Popover.Close>
            {description}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Tooltip.Provider>
  );
}
