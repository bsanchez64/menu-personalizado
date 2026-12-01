"use client";
// /panel: en un restaurante abre la Cocina (o la pantalla del Mesero si ese es su rol);
// en granizados, los pedidos en vivo
import { Cocina } from "./cocina";
import { Mesero } from "./mesero";
import { usePanel } from "./panel-shell";
import { PedidosEnVivo } from "./pedidos-en-vivo";

export function InicioPanel() {
  const { negocio, rol } = usePanel();
  if (negocio.tipo !== "restaurante") return <PedidosEnVivo />;
  return rol === "mesero" ? <Mesero /> : <Cocina />;
}