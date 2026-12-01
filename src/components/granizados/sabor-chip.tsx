// Tarjetica de un sabor con su estado ("🟢 Listo", "🧊 Listo en ~40 min"…)
import { ESTADOS_SABOR, textoSabor, type Sabor } from "@/lib/granizados";
import { cn } from "@/lib/utils";

export function SaborChip({ sabor, seleccionado, onClick }: { sabor: Sabor; seleccionado?: boolean; onClick?: () => void }) {
  const e = ESTADOS_SABOR[sabor.estado];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "grid gap-0.5 rounded-xl border bg-white/5 px-3 py-2.5 text-left transition",
        !e.sePuedePedir && "opacity-55",
        onClick && e.sePuedePedir && "hover:bg-white/10",
        seleccionado && "border-primary bg-primary/15 ring-1 ring-primary",
      )}
    >
      <span className="flex items-center gap-2 font-bold">
        <span className="size-2.5 rounded-full" style={{ background: sabor.color }} />
        {sabor.nombre}
      </span>
      <span className="text-xs font-semibold" style={{ color: e.color }}>{textoSabor(sabor)}</span>
    </Tag>
  );
}
