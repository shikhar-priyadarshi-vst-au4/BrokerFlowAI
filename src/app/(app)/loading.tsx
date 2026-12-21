import { Skeleton } from "@/components/ui/primitives";
export default function Loading() {
  return <div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-48" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-64" /></div>;
}
