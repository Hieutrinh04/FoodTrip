export const tripToolbar = 'no-print mb-4 grid grid-cols-6 gap-2 rounded-2xl border border-line bg-surface p-2 sm:flex sm:flex-wrap sm:items-center sm:p-3'
const base = 'inline-flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-full px-1 text-sm font-semibold disabled:opacity-60 sm:gap-1.5 sm:px-3 [&>svg]:shrink-0'
const secondary = base + ' border border-line-strong hover:border-chili hover:text-chili'
export const tripActions = {
  live: base + ' col-span-3 bg-herb text-herb-ink hover:shadow-soft',
  map: base + ' col-span-3 first:col-span-full bg-herb/10 text-herb hover:bg-herb/20',
  regular: secondary + ' col-span-3',
  compact: secondary + ' col-span-2',
}
