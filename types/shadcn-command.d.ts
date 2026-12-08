/** shadcn/ui's command component, which the CLI installs with the command palette. Declared here only for type checks. */
declare module "@/components/ui/command" {
  import type { Command as Primitive } from "cmdk";
  import type { ComponentProps, ComponentType } from "react";

  export const Command: ComponentType<ComponentProps<typeof Primitive>>;
  export const CommandEmpty: ComponentType<ComponentProps<typeof Primitive.Empty>>;
  export const CommandGroup: ComponentType<ComponentProps<typeof Primitive.Group>>;
  export const CommandInput: ComponentType<ComponentProps<typeof Primitive.Input>>;
  export const CommandItem: ComponentType<ComponentProps<typeof Primitive.Item>>;
  export const CommandList: ComponentType<ComponentProps<typeof Primitive.List>>;
  export const CommandSeparator: ComponentType<ComponentProps<typeof Primitive.Separator>>;
}
