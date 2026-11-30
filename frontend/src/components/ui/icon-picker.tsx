import * as React from "react"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import { Search, X } from "lucide-react"

import { cn } from "@/lib/utils"

interface IconPickerOption {
  key: string
  label: string
  Icon: React.ComponentType<{ className?: string }>
}

interface IconPickerProps {
  options: readonly IconPickerOption[]
  /** Clave elegida; `null`/`undefined` = ninguna. */
  value?: string | null
  /** `null` cuando se quita la elección. */
  onValueChange: (key: string | null) => void
  /** Nombre accesible del grupo (si no hay `aria-labelledby`). */
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-invalid"?: boolean
  id?: string
  disabled?: boolean
  searchPlaceholder?: string
  emptyText?: string
  /** Texto del botón que quita la elección (no aparece sin elección). */
  clearLabel?: string
  className?: string
}

/** Minúsculas y sin tildes: "futbol" encuentra "Fútbol". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

/**
 * Selector de icono: grilla de botones con semántica de `radiogroup`.
 * Las flechas mueven la selección (roving focus de Radix), Tab entra y sale
 * del grupo. Se puede filtrar por etiqueta; la opción elegida sigue visible
 * aunque el filtro no la incluya, para que no "desaparezca" la selección.
 */
function IconPicker({
  options,
  value,
  onValueChange,
  id,
  disabled,
  searchPlaceholder = "Buscar icono…",
  emptyText = "No hay iconos con ese nombre.",
  clearLabel = "Quitar elección",
  className,
  ...aria
}: IconPickerProps) {
  const autoId = React.useId()
  const baseId = id ?? autoId
  const searchId = `${baseId}-search`
  const statusId = `${baseId}-status`
  const [query, setQuery] = React.useState("")

  const visible = React.useMemo(() => {
    const needle = normalize(query.trim())
    if (!needle) return options
    return options.filter(
      (option) => normalize(option.label).includes(needle) || option.key.includes(needle)
    )
  }, [options, query])

  const selected = value ? options.find((option) => option.key === value) : undefined
  // La elegida no se esconde con el filtro.
  const shown =
    selected && !visible.some((option) => option.key === selected.key)
      ? [selected, ...visible]
      : visible

  return (
    <div data-slot="icon-picker" className={cn("space-y-2", className)}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary-400"
          aria-hidden="true"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          aria-controls={baseId}
          autoComplete="off"
          className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent pl-9 pr-3 text-base shadow-xs outline-none transition-[color,box-shadow] duration-120 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11 md:text-sm"
        />
      </div>

      <p id={statusId} role="status" aria-live="polite" className="sr-only">
        {shown.length === 0 ? emptyText : `${shown.length} iconos`}
      </p>

      {shown.length === 0 ? (
        <p className="rounded-md border border-dashed border-primary-200 p-4 text-center text-sm text-primary-600">
          {emptyText}
        </p>
      ) : (
        <RadioGroupPrimitive.Root
          id={baseId}
          data-slot="icon-picker-group"
          value={value ?? ""}
          onValueChange={(next) => onValueChange(next || null)}
          disabled={disabled}
          aria-label={aria["aria-label"]}
          aria-labelledby={aria["aria-labelledby"]}
          aria-invalid={aria["aria-invalid"]}
          aria-describedby={statusId}
          className="grid max-h-60 grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2 overflow-y-auto rounded-md border border-primary-100 bg-white p-2"
        >
          {shown.map(({ key, label, Icon }) => (
            <RadioGroupPrimitive.Item
              key={key}
              value={key}
              aria-label={label}
              title={label}
              className={cn(
                "group flex min-h-[4.25rem] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-1 py-2 text-primary-700 outline-none",
                "transition-[background-color,border-color,color,box-shadow] duration-120 ease-out-soft motion-reduce:transition-none",
                "hover:border-primary-200 hover:bg-primary-50",
                "focus-visible:border-primary-500 focus-visible:ring-[3px] focus-visible:ring-primary-500/40",
                "data-[state=checked]:border-primary-600 data-[state=checked]:bg-primary-100 data-[state=checked]:text-primary-900",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-transparent disabled:hover:bg-transparent",
                "pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              )}
            >
              <Icon className="size-6 shrink-0" />
              <span className="line-clamp-2 w-full text-center text-[11px] font-medium leading-tight">
                {label}
              </span>
            </RadioGroupPrimitive.Item>
          ))}
        </RadioGroupPrimitive.Root>
      )}

      {selected && !disabled && (
        <button
          type="button"
          onClick={() => onValueChange(null)}
          className="inline-flex items-center gap-1 rounded text-xs font-bold text-primary-600 outline-none transition-colors duration-120 hover:text-primary-900 focus-visible:ring-2 focus-visible:ring-primary-500 pointer-coarse:min-h-11"
        >
          <X className="size-3.5" aria-hidden="true" />
          {clearLabel}
        </button>
      )}
    </div>
  )
}

export { IconPicker }
export type { IconPickerOption, IconPickerProps }
