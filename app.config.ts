import type { CliOptions } from "dt-app";
import pkg from "./package.json";

/**
 * Dynatrace environments this app is developed against and deployed to.
 * Pick one with the DT_ENV environment variable ("nonprod" or "prod"), e.g.
 * `npm run start:prod`, `npm run deploy:prod`, or DT_ENV in CI. Defaults to non-prod.
 */
const environments = {
  nonprod: "https://wkf10640.apps.dynatrace.com/",
  // TODO: replace with the production environment URL.
  prod: "https://REPLACE-WITH-PROD-ENVIRONMENT.apps.dynatrace.com/",
} as const;

type Environment = keyof typeof environments;

function targetEnvironment(): Environment {
  const value = (process.env.DT_ENV?.trim() || "nonprod").toLowerCase();
  if (value in environments) return value as Environment;
  throw new Error(`Unknown DT_ENV "${value}". Use one of: ${Object.keys(environments).join(", ")}.`);
}

const config: CliOptions = {
  environmentUrl: environments[targetEnvironment()],
  app: {
    name: "SLO Catalog",
    // package.json holds the base version; CI sets APP_DEPLOY_VERSION per deploy
    // (e.g. 0.1.0-dev.42 for non-prod, the tag for prod).
    version: process.env.APP_DEPLOY_VERSION?.trim() || pkg.version,
    description: "Browse, filter and tune service-level objectives by app ID",
    id: "my.slo.catalog",
    scopes: [
      { name: "slo:slos:read", comment: "List and view SLOs in the catalog" },
      { name: "slo:slos:write", comment: "Edit SLO target percentage and latency target" },
    ],
  },
};

export default config;
