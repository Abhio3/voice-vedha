import { Mic } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-white px-5 text-ink">
      <div className="flex flex-1 flex-col">{children}</div>
      {footer ? <div className="sticky bottom-0 bg-white pt-3 pb-5">{footer}</div> : null}
    </main>
  )
}

export function Pill({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`h-14 w-full rounded-full bg-royal px-6 text-lg font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal disabled:opacity-40 ${className}`}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`h-12 rounded-full px-4 text-lg font-semibold text-royal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal ${className}`}
    />
  )
}

export function MicMark({ className = '' }: { className?: string }) {
  return (
    <div className={`grid place-items-center rounded-full bg-soft text-royal ${className}`}>
      <Mic className="h-1/2 w-1/2" strokeWidth={1.75} aria-hidden />
    </div>
  )
}

export function Bars() {
  return (
    <div className="flex h-10 items-center gap-1" aria-hidden>
      {[0, 1, 2, 3, 4].map((bar) => (
        <span key={bar} className="vv-bar h-8 w-1.5 rounded-full bg-royal" style={{ animationDelay: `${bar * 0.12}s` }} />
      ))}
    </div>
  )
}
