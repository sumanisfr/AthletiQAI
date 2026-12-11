import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Badge, Button, Card, Skeleton } from "@/components/ui/Primitives";
import { api } from "@/services/api";

export function SportInfoPage() {
  const { sportId } = useParams<{ sportId: string }>();
  const { data, isLoading } = useQuery({
    queryKey: ["schemas"],
    queryFn: async () => (await api.get("/schemas")).data.data,
  });

  const sport = sportId ? data?.sportSchemas?.sports?.[sportId] : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3B82F6] hover:underline">
        <ArrowLeft className="h-4 w-4" /> Back to Home
      </Link>

      {isLoading ? (
        <div className="mt-6 space-y-4">
          <Skeleton className="h-10 w-60" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : !sport ? (
        <Card className="mt-6">
          <h1 className="text-xl font-bold">Sport not found</h1>
          <p className="mt-2 text-sm text-slate-500">Supported sports: Cricket, Football, Basketball, Athletics.</p>
        </Card>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Badge tone="emerald">Schema v{data.sportSchemas.schemaVersion}</Badge>
              <h1 className="mt-2 font-display text-3xl font-bold">{sport.name} Evaluation Schema</h1>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {data.sportSchemas.benchmarkDisclaimer}
              </p>
            </div>
            <Link to="/register?role=athlete">
              <Button>Create {sport.name} Profile</Button>
            </Link>
          </div>

          <Card>
            <h2 className="text-lg font-bold">Supported Positions / Events</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(sport.positions as Array<{ id: string; label: string }>).map((p) => (
                <Badge key={p.id} tone="blue">{p.label}</Badge>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="mb-3 text-lg font-bold">Configured Metrics & Definitions</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-4 font-semibold">Metric</th>
                    <th className="py-2 pr-4 font-semibold">Unit</th>
                    <th className="py-2 pr-4 font-semibold">Direction</th>
                    <th className="py-2 pr-4 font-semibold">Type</th>
                    <th className="py-2 font-semibold">Definition</th>
                  </tr>
                </thead>
                <tbody>
                  {(sport.metrics as Array<Record<string, unknown>>).map((m) => (
                    <tr key={String(m.key)} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 pr-4 font-medium">{String(m.label)}</td>
                      <td className="py-2 pr-4 text-slate-500">{String(m.unit || "-")}</td>
                      <td className="py-2 pr-4">
                        <Badge tone={m.direction === "lower_is_better" ? "amber" : "neutral"}>
                          {String(m.direction).replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-2 pr-4 text-xs text-slate-500">
                        {m.derived ? "Derived" : m.required ? "Required" : "Optional"}
                      </td>
                      <td className="py-2 text-xs text-slate-600 dark:text-slate-300">{String(m.definition)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
