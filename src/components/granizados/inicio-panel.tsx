"use client";
// /panel: en un restaurante abre la Cocina; en granizados, los pedidos en vivo
import { Cocina } from "./cocina";
import { usePanel } from "./panel-shell";
import { PedidosEnVivo } from "./pedidos-en-vivo";

export function InicioPanel() {
  const { negocio } = usePanel();
  return negocio.tipo === "restaurante" ? <Cocina /> : <PedidosEnVivo />;
}
