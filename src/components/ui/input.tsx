import * as React from "react";
import { cn, soloNumeros, soloLetras, soloDecimales } from "@/lib/utils";

export type InputFilterMode = "numeric" | "letters" | "decimal";

export interface InputProps extends React.ComponentProps<"input"> {
  filterMode?: InputFilterMode;
}

function Input({ className, type, filterMode, onChange, ...props }: InputProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (filterMode === "numeric") {
      e.target.value = soloNumeros(e.target.value);
    } else if (filterMode === "letters") {
      e.target.value = soloLetras(e.target.value);
    } else if (filterMode === "decimal") {
      e.target.value = soloDecimales(e.target.value);
    }
    onChange?.(e);
  };

  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1.5 text-sm shadow-2xs dark:shadow-none transition-[color,box-shadow,border-color] duration-150 outline-none placeholder:text-muted-foreground file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:cursor-not-allowed disabled:opacity-40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className,
      )}
      onChange={filterMode ? handleChange : onChange}
      {...props}
    />
  );
}

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm shadow-2xs dark:shadow-none outline-none transition-[color,box-shadow,border-color] duration-150 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}

/** Select nativo con nativo (rápido y accesible en formularios y pantallas táctiles). */
function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "flex h-10 w-full rounded-lg border border-input bg-card px-3 py-1.5 text-sm shadow-2xs dark:shadow-none outline-none transition-[color,box-shadow,border-color] duration-150 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export { Input, Textarea, NativeSelect };
