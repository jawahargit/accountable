import { dayAndDate, plural } from "../../lib/format";

export function greetingFor(now: Date): string {
  const h = now.getHours();
  if (h < 12) return "Good morning.";
  if (h < 18) return "Good afternoon.";
  return "Good evening.";
}

export function attentionLine(overdue: number, late: number): string {
  const fu = overdue === 1 ? "1 follow-up is overdue" : `${overdue} follow-ups are overdue`;
  const dl = late === 1 ? "1 deal is running late" : `${late} deals are running late`;
  if (overdue && late) return `${fu} and ${dl}.`;
  if (overdue) return `${fu}, and no deals are running late.`;
  if (late) return `No follow-ups are overdue, but ${dl}.`;
  return "Nothing is overdue and no deals are running late.";
}

export function Greeting({ now, overdue, late }: { now: Date; overdue: number; late: number }) {
  return (
    <div>
      <h1 className="greeting">{greetingFor(now)}</h1>
      <p data-testid="attention">
        {dayAndDate(now)}. {attentionLine(overdue, late)}
      </p>
    </div>
  );
}

export { plural };
