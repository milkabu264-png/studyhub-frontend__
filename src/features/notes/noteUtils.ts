//«Сегодня, 12:40» / «Вчера, 09:10» / «16 октября»
export function getNoteDateLabel(isoDate: string): string {
  const date = new Date(isoDate);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const day = new Date(date);
  day.setHours(0, 0, 0, 0);

  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);

  const time = date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (days === 0) return `Сегодня, ${time}`;
  if (days === 1) return `Вчера, ${time}`;

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });
}

