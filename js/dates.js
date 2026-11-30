export function clampDueDate(period, day) {
  const [year, month] = period.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const dueDay = Math.min(Math.max(Number(day) || 1, 1), lastDay);
  return `${year}-${String(month).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;
}

export function isRecurrentActiveInPeriod(recurrent, period) {
  if (!recurrent?.activo) return false;
  const activeFrom = recurrent.activoDesde || recurrent.creadoEn?.slice(0, 7);
  return !activeFrom || period >= activeFrom;
}
