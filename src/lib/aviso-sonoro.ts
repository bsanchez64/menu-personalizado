// Pitido + vibración + notificación del navegador cuando entra un pedido (con el panel abierto)
export function avisarPedidoNuevo(titulo: string, cuerpo: string) {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
  } catch {}
  try { navigator.vibrate?.([300, 150, 300]); } catch {}
  try {
    if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(titulo, { body: cuerpo });
  } catch {}
}
