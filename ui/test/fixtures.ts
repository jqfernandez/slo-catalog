import type { Slo } from "@dynatrace-sdk/client-service-level-objectives";

let counter = 0;

export function makeSlo(overrides: Partial<Slo> = {}): Slo {
  counter += 1;
  return {
    id: `slo-${counter}`,
    version: `v${counter}`,
    name: `SLO ${counter}`,
    description: "Owned by the checkout team.",
    customSli: { indicator: "timeseries sli=avg(dt.service.request.success_rate)" },
    criteria: [{ timeframeFrom: "now-28d", timeframeTo: "now", target: 99.5, warning: 99.8 }],
    tags: ["appid:checkout", "latency_ms:300", "team:payments"],
    ...overrides,
  };
}
