import { motion } from "motion/react";
import { Fragment } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type PathNode = { id: string; name: string; kind?: string; tone?: Tone };

/**
 * Đường đi trong đồ thị: các nút nối bằng thanh có tên quan hệ, hiện lần lượt từng chặng.
 * `links[i]` là quan hệ giữa nút i và i+1.
 */
export function PathLine({ nodes, links, active, onPick, className }: { nodes: readonly PathNode[]; links: readonly string[]; active?: string; onPick?: (id: string) => void; className?: string }) {
  const step = 0.16;
  return (
    <ol className={cn("flex max-md:flex-col md:items-start", className)}>
      {nodes.map((n, i) => {
        const Tag = onPick ? "button" : "span";
        return (
          <Fragment key={n.id}>
            {i ? (
              <li aria-label={links[i - 1]} className="relative max-md:ml-[26px] max-md:flex max-md:h-14 max-md:items-center md:mt-[26px] md:min-w-24 md:flex-1">
                <motion.span aria-hidden initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: (i * 2 - 1) * step, duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="absolute bg-deep/45 max-md:inset-y-0 max-md:left-0 max-md:w-1 max-md:origin-top md:inset-x-0 md:top-0 md:h-1 md:origin-left" />
                <span className="text-sm text-ink-2 max-md:pl-6 md:block md:px-2 md:pt-2 md:text-center">{links[i - 1]}</span>
              </li>
            ) : null}
            <motion.li initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 2 * step, type: "spring", stiffness: 260, damping: 22 }} data-tone={n.tone} className="md:w-32 md:shrink-0">
              <Tag type={onPick ? "button" : undefined} onClick={onPick ? () => onPick(n.id) : undefined} className="group flex w-full items-center gap-4 text-left md:flex-col md:gap-2 md:text-center">
                <span aria-hidden className={cn("size-[54px] shrink-0 rounded-full bg-strong transition-transform duration-200 ease-out", onPick && "group-hover:scale-110", active === n.id && "scale-115 ring-4 ring-deep")} />
                <span><span className="block leading-snug font-semibold">{n.name}</span>{n.kind ? <span className="block text-sm text-ink-2">{n.kind}</span> : null}</span>
              </Tag>
            </motion.li>
          </Fragment>
        );
      })}
    </ol>
  );
}
