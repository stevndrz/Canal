import { afterEach, expect, it, vi } from "vitest";
import { vigilarCorte } from "./vigia-corte";

afterEach(() => {
  vi.useRealTimers();
});

it("los avisos repetidos disparan una sola recuperación desde el primero", () => {
  vi.useFakeTimers();
  const recuperar = vi.fn();
  const corte = vigilarCorte(recuperar);
  corte.esperar();
  vi.advanceTimersByTime(19_999);
  corte.esperar();
  expect(recuperar).not.toHaveBeenCalled();
  vi.advanceTimersByTime(30_000);
  expect(recuperar).toHaveBeenCalledTimes(1);
});

it("al avanzar, pausar o cambiar de canal se cancela la espera pendiente", () => {
  vi.useFakeTimers();
  const recuperar = vi.fn();
  const corte = vigilarCorte(recuperar);
  corte.esperar();
  corte.cancelar();
  vi.advanceTimersByTime(30_000);
  expect(recuperar).not.toHaveBeenCalled();
  corte.esperar();
  vi.advanceTimersByTime(20_000);
  expect(recuperar).toHaveBeenCalledOnce();
});
