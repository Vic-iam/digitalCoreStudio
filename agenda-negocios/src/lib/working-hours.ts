export type WorkingHour = {
  enabled: boolean;
  open: string;
  close: string;
};

export type WorkingHours = Record<string, WorkingHour>;

export function getWeekdayKey(date: Date) {
  return new Intl.DateTimeFormat("es-AR", { weekday: "long" })
    .format(date)
    .toLowerCase();
}

export function getScheduleForDate(workingHours: WorkingHours, date: Date) {
  return workingHours[getWeekdayKey(date)];
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minutesToTime(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export function getBusinessTimeSlots(workingHours: WorkingHours) {
  const schedules = Object.values(workingHours).filter(
    (schedule) => schedule.enabled,
  );

  if (schedules.length === 0) return [];

  const opening = Math.min(
    ...schedules.map((schedule) => timeToMinutes(schedule.open)),
  );

  const closing = Math.max(
    ...schedules.map((schedule) => timeToMinutes(schedule.close)),
  );

  return Array.from(
    {
      length: Math.max(0, Math.floor((closing - opening) / 60)),
    },
    (_, index) => minutesToTime(opening + index * 60),
  );
}