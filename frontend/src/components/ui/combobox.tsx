import * as React from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"

// -------------------------------------------------
// Combobox: lista desplegable con búsqueda
// -------------------------------------------------
//
// Es un `SelectField` en el que se puede escribir para acotar las opciones.
// Sólo se puede elegir una opción de la lista: lo que se tipea es una búsqueda,
// no un valor. Si se sale del campo sin elegir, vuelve a mostrar la opción
// elegida (o queda vacío).
//
// Accesibilidad (patrón combobox de WAI-ARIA 1.2): el input tiene
// `role="combobox"`, `aria-expanded`, `aria-controls` y `aria-activedescendant`;
// la lista es un `role="listbox"` con `role="option"`. Teclado: flechas para
// moverse (abren la lista), Inicio/Fin, Enter elige, Escape cierra.

interface ComboboxOption {
  value: string
  label: string
  /** Texto gris a la derecha de la opción (p. ej. el departamento). */
  hint?: string
  disabled?: boolean
}

interface ComboboxProps {
  value: string
  onValueChange: (value: string) => void
  options: readonly ComboboxOption[]
  /** Texto gris mientras no hay nada elegido. */
  placeholder?: string
  /**
   * Agrega una opción elegible con valor `''` (p. ej. "Todas las localidades"),
   * que además permite volver a "sin filtro".
   */
  emptyOptionLabel?: string
  /** Texto de la lista cuando la búsqueda no encuentra nada. */
  emptyText?: string
  id?: string
  name?: string
  disabled?: boolean
  className?: string
  listClassName?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean
}

/** Minúsculas y sin tildes, para que "pirane" encuentre "Pirané". */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
}

const VACIO = "__vacio__"

function Combobox({
  value,
  onValueChange,
  options,
  placeholder,
  emptyOptionLabel,
  emptyText = "No hay opciones que coincidan.",
  id,
  name,
  disabled,
  className,
  listClassName,
  ...aria
}: ComboboxProps) {
  const reactId = React.useId()
  const inputId = id ?? `${reactId}-input`
  const listId = `${reactId}-list`
  const wrapperRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLUListElement>(null)

  const [abierto, setAbierto] = React.useState(false)
  const [busqueda, setBusqueda] = React.useState("")
  const [activo, setActivo] = React.useState(0)

  const elegida = options.find((o) => o.value === value)
  const textoElegido = elegida?.label ?? ""

  // Opciones visibles: la "vacía" (si hay) más las que coinciden con la búsqueda.
  const visibles = React.useMemo(() => {
    const consulta = normalizar(busqueda)
    const filtradas = consulta
      ? options.filter((o) => normalizar(`${o.label} ${o.hint ?? ""}`).includes(consulta))
      : options
    const lista: ComboboxOption[] = []
    if (emptyOptionLabel !== undefined && !consulta) {
      lista.push({ value: VACIO, label: emptyOptionLabel })
    }
    return [...lista, ...filtradas]
  }, [options, busqueda, emptyOptionLabel])

  const cerrar = React.useCallback(() => {
    setAbierto(false)
    setBusqueda("")
  }, [])

  // Cierra al tocar fuera del campo.
  React.useEffect(() => {
    if (!abierto) return
    const alTocar = (evento: PointerEvent) => {
      if (!wrapperRef.current?.contains(evento.target as Node)) cerrar()
    }
    document.addEventListener("pointerdown", alTocar)
    return () => document.removeEventListener("pointerdown", alTocar)
  }, [abierto, cerrar])

  // Mantiene a la vista la opción activa al moverse con el teclado.
  React.useEffect(() => {
    if (!abierto) return
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activo}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [abierto, activo])

  const abrir = () => {
    if (disabled) return
    if (!abierto) {
      setAbierto(true)
      const indice = visibles.findIndex((o) =>
        value === "" ? o.value === VACIO : o.value === value,
      )
      setActivo(indice >= 0 ? indice : 0)
    }
  }

  const elegir = (opcion: ComboboxOption | undefined) => {
    if (!opcion || opcion.disabled) return
    onValueChange(opcion.value === VACIO ? "" : opcion.value)
    cerrar()
  }

  const alTeclear = (evento: React.KeyboardEvent<HTMLInputElement>) => {
    switch (evento.key) {
      case "ArrowDown":
        evento.preventDefault()
        if (!abierto) abrir()
        else setActivo((i) => Math.min(i + 1, Math.max(visibles.length - 1, 0)))
        break
      case "ArrowUp":
        evento.preventDefault()
        if (!abierto) abrir()
        else setActivo((i) => Math.max(i - 1, 0))
        break
      case "Home":
        if (abierto) {
          evento.preventDefault()
          setActivo(0)
        }
        break
      case "End":
        if (abierto) {
          evento.preventDefault()
          setActivo(Math.max(visibles.length - 1, 0))
        }
        break
      case "Enter":
        if (abierto) {
          evento.preventDefault()
          elegir(visibles[activo])
        }
        break
      case "Escape":
        if (abierto) {
          evento.preventDefault()
          cerrar()
        }
        break
      case "Tab":
        cerrar()
        break
    }
  }

  const alCambiar = (evento: React.ChangeEvent<HTMLInputElement>) => {
    setBusqueda(evento.target.value)
    setActivo(0)
    if (!abierto) setAbierto(true)
  }

  const idOpcion = (indice: number) => `${listId}-${indice}`

  return (
    <div ref={wrapperRef} className="relative w-full" data-slot="combobox">
      <input
        ref={inputRef}
        id={inputId}
        name={name}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={abierto}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={abierto && visibles.length > 0 ? idOpcion(activo) : undefined}
        disabled={disabled}
        placeholder={abierto && elegida ? elegida.label : placeholder}
        // Abierto se muestra lo que se tipea; cerrado, la opción elegida.
        value={abierto ? busqueda : textoElegido}
        onChange={alCambiar}
        onFocus={abrir}
        onClick={abrir}
        onKeyDown={alTeclear}
        className={cn(
          "h-11 w-full min-w-0 rounded-xl border border-primary-200 bg-white py-2 pr-9 pl-3 text-sm font-medium text-primary-900 shadow-xs outline-none transition-[color,box-shadow] placeholder:text-primary-400 hover:border-primary-300 focus-visible:border-primary-500 focus-visible:ring-[3px] focus-visible:ring-primary-500/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 sm:h-10",
          className,
        )}
        {...aria}
      />
      <ChevronDownIcon
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-primary-500 transition-transform",
          abierto && "rotate-180",
        )}
      />
      {abierto && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={aria["aria-label"]}
          className={cn(
            "absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-primary-100 bg-popover p-1 text-popover-foreground shadow-md",
            listClassName,
          )}
        >
          {visibles.length === 0 ? (
            <li role="presentation" className="px-3 py-2 text-sm text-primary-500">
              {emptyText}
            </li>
          ) : (
            visibles.map((opcion, indice) => {
              const seleccionada =
                opcion.value === VACIO ? value === "" : opcion.value === value
              return (
                <li
                  key={opcion.value}
                  id={idOpcion(indice)}
                  role="option"
                  data-index={indice}
                  aria-selected={seleccionada}
                  aria-disabled={opcion.disabled || undefined}
                  // `mousedown` y no `click`: el input no pierde el foco antes de elegir.
                  onMouseDown={(evento) => {
                    evento.preventDefault()
                    elegir(opcion)
                  }}
                  onMouseMove={() => setActivo(indice)}
                  className={cn(
                    "relative flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm select-none pointer-coarse:min-h-11",
                    indice === activo && "bg-accent text-accent-foreground",
                    opcion.disabled && "pointer-events-none opacity-50",
                  )}
                >
                  <span className="truncate">{opcion.label}</span>
                  {opcion.hint && (
                    <span className="ml-auto shrink-0 text-xs text-primary-500">{opcion.hint}</span>
                  )}
                  {seleccionada && (
                    <CheckIcon
                      aria-hidden="true"
                      className="absolute right-2 size-4 text-primary-600"
                    />
                  )}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}

export { Combobox }
export type { ComboboxOption, ComboboxProps }
