import { AppLink } from "./link";
import { Logo } from "./logo";
import { GROUPS } from "./sections";

export function Footer() {
  return (
    <footer className="band no-print pt-16 pb-28 lg:pb-12" data-fill="solid">
      <div className="wrap grid gap-x-8 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="flex items-center gap-3 font-display text-2xl font-bold tracking-tight"><Logo className="size-11" />DiaNexus</p>
          <p className="mt-4 max-w-[34ch] text-ink-2">Thông tin ở đây để tham khảo. Đừng tự đổi thuốc khi chưa gặp bác sĩ.</p>
          <p className="mt-3 max-w-[34ch] text-ink-2">Lơ mơ, co giật, nôn liên tục hoặc thở nhanh sâu: gọi <a href="tel:115" className="font-semibold text-ink underline underline-offset-4">115</a>.</p>
        </div>
        <nav aria-label="Mọi trang" className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
          {GROUPS.map((g) => (
            <div key={g.label}>
              <p className="font-display text-lg font-bold">{g.label}</p>
              <ul className="mt-2">
                {g.items.map((s) => <li key={s.to}><AppLink to={s.to} className="inline-block py-1.5 text-ink-2 underline-offset-4 hover:text-ink hover:underline">{s.label}</AppLink></li>)}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
