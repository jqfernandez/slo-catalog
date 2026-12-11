# SLO Catalog

A Dynatrace app that shows the environment's service-level objectives (Platform SLO API, `/platform/slo/v1`) as tiles, filterable by one or more app IDs. Selecting a tile opens a details sidebar showing the SLI and tags, where you can edit the notes, target percentage and latency target.

## SLO conventions

The SLO API has no native fields for app ID or latency target, so the catalog reads them from SLO tags:

| Catalog field | Source | Example |
| --- | --- | --- |
| App ID | `appid` tag (repeatable; an SLO can belong to several apps) | `appid:checkout` |
| Target percentage | `target` of the SLO's first criterion | `99.5` |
| Window | `timeframeFrom`/`timeframeTo` of the first criterion | `now-28d` → "28 days" |
| Latency target (ms) | `latency_ms` tag (`300`, `300ms`) | `latency_ms:300` |
| Notes (editable) | SLO description; blank notes remove it | |

The tag keys are defined in `ui/app/slo/model.ts` (`APP_ID_TAG_KEY`, `LATENCY_TAG_KEY`). Targets and notes are edited separately. Each save changes only its own fields (criterion 1's target and the `latency_ms` tag, or the description) and leaves everything else on the SLO unchanged. Updates use optimistic locking, so a concurrent change surfaces as a conflict and doesn't silently overwrite it.

Filters are kept in the URL (`?appid=checkout&appid=payments`), so a filtered view can be shared as a link.

Required scopes: `slo:slos:read`, plus `slo:slos:write` for editing.

## Available Scripts

In the project directory, you can run:

## Environments

`app.config.ts` holds both Dynatrace environment URLs and picks one with the `DT_ENV` environment
variable: `nonprod` (default) or `prod`. Replace the prod placeholder URL there before deploying to prod.

| Command | Environment |
|---|---|
| `npm run start`, `npm run deploy`, `npm run deploy:nonprod` | non-prod |
| `npm run start:prod`, `npm run deploy:prod` | prod |

Any other `dt-app` command follows `DT_ENV` too, e.g. `DT_ENV=prod npm run uninstall`.

The app version comes from `version` in `package.json` (CI overrides it per deploy with
`APP_DEPLOY_VERSION`).

### `npm run start`

Runs the app in the development mode using the Vite dev server. A new browser window with your running app will be automatically opened.

Edit a component file in `ui` and save it. The changes are applied through hot module replacement. You may also see any errors in the console.

### `npm run build`

Builds the app for production to the `dist` folder. It bundles your app with Vite in production mode, using code splitting to optimize the build for the best performance.

### `npm test`

Runs the Vitest suite (unit tests for the SLO model and API layer, and component tests for the tiles, details sidebar and catalog page). Use `npm run test:watch` while developing.

### `npm run deploy`

Builds the app (with Vite and code splitting) and deploys it to the non-prod environment. Use `npm run deploy:prod` for prod.

### `npm run create:function`

Generates a new serverless function for your app in the `api` folder.

### `npm run create:action`

Generates a new custom workflow action for your app in the `actions` folder.

### `npm run uninstall`

Uninstalls the app from the environment selected by `DT_ENV` (non-prod by default).

### `npm run update`

Updates @dynatrace-scoped packages to the latest version and applies automatic migrations.

### `npm run info`

Outputs the CLI and environment information.

### `npm run help`

Outputs help for the Dynatrace App Toolkit.

## CI/CD (GitLab)

`.gitlab-ci.yml` runs **build → test → deploy**:

| Pipeline | Deploy jobs |
|---|---|
| Push to the default branch | Dynatrace **non-prod** + Artifactory upload |
| Push to a `feature/*` branch (or to `main`/`master` when it isn't the default branch) | Dynatrace **non-prod** |
| Merge request from a `feature/*` branch in this project | Dynatrace **non-prod** |
| Tag `vX.Y.Z` or `X.Y.Z` | Dynatrace **prod** |
| Other branches (`fix/*`, `ci/*`, …), their merge requests, fork merge requests, pre-release tags (`v1.2.0-rc.1`) | none (build and test only) |

All of these deploy to the same non-prod app (`my.slo.catalog`), so non-prod shows whichever
branch deployed last.

**App versions.** Dynatrace needs a higher app version for each redeploy, so CI sets it:

- Non-prod: `<package.json version>-dev.<pipeline number>`, e.g. `0.1.0-dev.42`.
- Prod: the tag without the `v`, e.g. tag `v1.2.0` deploys `1.2.0`.

After a release, bump `version` in `package.json` (e.g. to `0.2.0`) so later non-prod builds
sort above the released version.

**Setup in GitLab:**

1. Create two OAuth clients in Dynatrace (one per environment) with at least
   `app-engine:apps:install` and `app-engine:apps:run`.
2. Under **Settings → CI/CD → Variables**, add each of these twice, scoped to the environments
   `dynatrace-nonprod` and `dynatrace-prod`: `DT_APP_OAUTH_CLIENT_ID`,
   `DT_APP_OAUTH_CLIENT_SECRET`. Mark them all *Masked*; mark only the prod ones *Protected*.
   `feature/*` branches aren't protected, so protected non-prod variables would be hidden from them.
   The environment URLs come from `app.config.ts` (each job sets `DT_ENV`).
3. Under **Settings → Repository → Protected tags**, protect your release tags (e.g. `v*`) so tag
   pipelines can read protected variables.
4. Artifactory: `ARTIFACTORY_URL`, `ARTIFACTORY_REPO`, `ARTIFACTORY_TOKEN` (unchanged).

## Learn more

You can find more information on how to use all the features of the new Dynatrace Platform in [Dynatrace Developer](https://dt-url.net/developers).

To learn React, check out the [React documentation](https://reactjs.org/).
