/** Định dạng thời gian và lịch Pomodoro. Thuần. */

/** 65_000 → "01:05"; có giờ thì "1:00:00"; `tenths` thêm phần mười giây cho bấm giờ. */
export function formatDuration(ms: number, tenths = false): string {
  // đếm ngược làm tròn lên để không hiện 00:00 khi vẫn còn thời gian
  const units = tenths ? Math.floor(ms / 100) : Math.ceil(ms / 1000) * 10;
  const s = Math.floor(units / 10);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const base = `${h > 0 ? `${h}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  return tenths ? `${base},${units % 10}` : base;
}

export const POMODORO = { work: 25, short: 5, long: 15, rounds: 4 } as const;

/** Đang ở chặng nào sau `ms` kể từ lúc bắt đầu. `index` tăng 1 mỗi lần đổi chặng. */
export function pomodoroPhase(ms: number) {
  const { work, short, long, rounds } = POMODORO;
  const phases = Array.from({ length: rounds }, (_, i) => [
    { label: "Tập trung làm việc", minutes: work, round: i + 1 },
    { label: i === rounds - 1 ? "Nghỉ dài" : "Nghỉ ngắn", minutes: i === rounds - 1 ? long : short, round: i + 1 },
  ]).flat();
  const cycle = phases.reduce((s, p) => s + p.minutes * 60_000, 0);
  const loops = Math.floor(ms / cycle);
  let rest = ms - loops * cycle;
  let i = 0;
  while (rest >= phases[i].minutes * 60_000) rest -= phases[i++].minutes * 60_000;
  return { label: phases[i].label, round: loops * rounds + phases[i].round, left: phases[i].minutes * 60_000 - rest, index: loops * phases.length + i };
}
